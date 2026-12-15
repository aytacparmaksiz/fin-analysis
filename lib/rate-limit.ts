export interface DistributedRateLimitInput {
  key: string;
  limit: number;
  windowMs?: number;
  fetchImpl?: typeof fetch;
}

export interface DistributedRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: 'upstash-redis' | 'memory';
}

const memoryBuckets = new Map<string, number[]>();
const MAX_MEMORY_BUCKETS = 2500;

export function resetDistributedRateLimitMemory(): void {
  memoryBuckets.clear();
}

export function isDistributedRateLimitConfigured(): boolean {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  return Boolean(url && token && !url.includes('your-upstash'));
}

function checkMemoryRateLimit(key: string, limit: number, windowMs: number): DistributedRateLimitResult {
  const now = Date.now();
  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    for (const [k, stamps] of memoryBuckets.entries()) {
      const fresh = stamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) memoryBuckets.delete(k);
      else memoryBuckets.set(k, fresh);
    }
  }

  const history = (memoryBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= limit) {
    const oldest = history[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    memoryBuckets.set(key, history);
    return { allowed: false, remaining: 0, retryAfterSec, backend: 'memory' };
  }

  history.push(now);
  memoryBuckets.set(key, history);
  return {
    allowed: true,
    remaining: Math.max(0, limit - history.length),
    retryAfterSec: 0,
    backend: 'memory',
  };
}

/**
 * Çoklu serverless instance (Vercel) altında dağıtık Upstash Redis REST pipeline
 * tabanlı hız sınırlayıcı. Env yapılandırılmamışsa veya Redis geçici ulaşılamazsa
 * bellek içi sliding-window fallback'ine güvenle düşer.
 */
export async function checkDistributedRateLimit(
  input: DistributedRateLimitInput
): Promise<DistributedRateLimitResult> {
  const limit = Math.max(1, Math.floor(input.limit));
  const windowMs = Math.max(1000, Math.floor(input.windowMs ?? 60_000));
  const restUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const restToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

  if (!restUrl || !restToken || restUrl.includes('your-upstash')) {
    return checkMemoryRateLimit(input.key, limit, windowMs);
  }

  const fetcher = input.fetchImpl ?? fetch;
  const redisKey = `fv:rl:${input.key}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);

  try {
    const res = await fetcher(`${restUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PTTL', redisKey],
      ]),
      signal: controller.signal,
    });

    if (!res.ok) {
      return checkMemoryRateLimit(input.key, limit, windowMs);
    }

    const payload = (await res.json()) as Array<{ result?: number; error?: string }>;
    const count = Number(payload?.[0]?.result ?? 0);
    let pttl = Number(payload?.[1]?.result ?? -1);

    if (!Number.isFinite(count) || count <= 0) {
      return checkMemoryRateLimit(input.key, limit, windowMs);
    }

    if (!Number.isFinite(pttl) || pttl < 0) {
      pttl = windowMs;
      void fetcher(`${restUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${restToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['PEXPIRE', redisKey, String(windowMs)]]),
      }).catch(() => {});
    }

    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
        backend: 'upstash-redis',
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSec: 0,
      backend: 'upstash-redis',
    };
  } catch {
    return checkMemoryRateLimit(input.key, limit, windowMs);
  } finally {
    clearTimeout(timeout);
  }
}
