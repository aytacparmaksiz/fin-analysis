import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';
import { pathToFileURL } from 'node:url';

if (!globalThis.__finAnalizHooksRegistered && typeof module.registerHooks === 'function') {
  globalThis.__finAnalizHooksRegistered = true;
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('@/')) {
        const rel = specifier.slice(2);
        const direct = path.resolve(process.cwd(), rel);
        const candidate =
          fs.existsSync(direct) && fs.statSync(direct).isFile()
            ? direct
            : fs.existsSync(`${direct}.ts`)
              ? `${direct}.ts`
              : fs.existsSync(`${direct}.tsx`)
                ? `${direct}.tsx`
                : path.join(direct, 'index.ts');
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      if (specifier === 'next/server') {
        return nextResolve('next/server.js', context);
      }
      return nextResolve(specifier, context);
    },
  });
}
import {
  checkDistributedRateLimit,
  resetDistributedRateLimitMemory,
} from '../lib/rate-limit.ts';
import {
  parseFinancialNumber,
  calculateEarningsQuality,
  calculateDuPont5Step,
  calculateValuationSensitivityMatrix,
  calculateProbabilisticExpectedValue,
  calculateFundamentalMomentum,
  calculateConsensusComparison,
  calculateCompanyMultiples,
  SECTOR_MULTIPLE_BENCHMARKS,
} from '../lib/valuation.ts';

test('Elevation 95+: Single Source, Modularity, Distributed Rate Limit, Auth/RBAC & Cron Sync', async (t) => {
  await t.test('A.1 Single-source invariant: src/ removed and vercel.json defines only app/api + sync cron', () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'src')), false, 'Duplicate src/ folder must not exist');
    const vercel = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'));
    assert.ok(vercel.functions['app/api/**/*'], 'vercel.json must configure app/api/**/*');
    assert.equal(Boolean(vercel.functions['src/app/api/**/*']), false, 'vercel.json must not reference src/app/api/**/*');
    assert.ok(
      Array.isArray(vercel.crons) && vercel.crons.some((c) => c.path === '/api/cron/sync-market'),
      'vercel.json must register /api/cron/sync-market cron schedule'
    );
  });

  await t.test('A.2 Modularized files exist and valuation.ts re-exports all extracted modules cleanly', () => {
    for (const rel of [
      'lib/valuation/types.ts',
      'lib/valuation/parsers-and-formatters.ts',
      'lib/valuation/analytics-modules.ts',
      'lib/terminal-formatters.ts',
      'app/components/terminal-dialogs.tsx',
      'app/simply/simply-formatters.ts',
      'lib/rate-limit.ts',
      'app/api/auth/session/route.ts',
      'app/api/cron/sync-market/route.ts',
    ]) {
      assert.ok(fs.existsSync(path.join(process.cwd(), rel)), `Missing extracted module: ${rel}`);
    }

    assert.equal(parseFinancialNumber('1.250,50'), 1250.5);
    assert.equal(typeof calculateEarningsQuality, 'function');
    assert.equal(typeof calculateDuPont5Step, 'function');
    assert.equal(typeof calculateValuationSensitivityMatrix, 'function');
    assert.equal(typeof calculateProbabilisticExpectedValue, 'function');
    assert.equal(typeof calculateFundamentalMomentum, 'function');
    assert.equal(typeof calculateConsensusComparison, 'function');
    assert.equal(typeof calculateCompanyMultiples, 'function');
    assert.ok(SECTOR_MULTIPLE_BENCHMARKS.INDUSTRIAL.peMedian > 0);
  });

  await t.test('B.1 Distributed rate limiter uses Upstash REST when configured and falls back cleanly to memory', async () => {
    resetDistributedRateLimitMemory();
    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
    const prevKvUrl = process.env.KV_REST_API_URL;
    const prevKvTok = process.env.KV_REST_API_TOKEN;

    try {
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      delete process.env.KV_REST_API_URL;
      delete process.env.KV_REST_API_TOKEN;
      const mem1 = await checkDistributedRateLimit({ key: 'unit-mem-test', limit: 2, windowMs: 60_000 });
      assert.equal(mem1.backend, 'memory');
      assert.equal(mem1.allowed, true);
      assert.equal(mem1.remaining, 1);

      process.env.UPSTASH_REDIS_REST_URL = 'https://example-upstash.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token-123';

      let calls = 0;
      const mockFetch = async () => {
        calls++;
        const count = calls === 1 ? 1 : 3;
        return new Response(JSON.stringify([{ result: count }, { result: 45_000 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const redisOk = await checkDistributedRateLimit({
        key: 'unit-redis-test',
        limit: 2,
        windowMs: 60_000,
        fetchImpl: mockFetch,
      });
      assert.equal(redisOk.backend, 'upstash-redis');
      assert.equal(redisOk.allowed, true);
      assert.equal(redisOk.remaining, 1);

      const redisBlocked = await checkDistributedRateLimit({
        key: 'unit-redis-test',
        limit: 2,
        windowMs: 60_000,
        fetchImpl: mockFetch,
      });
      assert.equal(redisBlocked.backend, 'upstash-redis');
      assert.equal(redisBlocked.allowed, false);
      assert.ok(redisBlocked.retryAfterSec >= 1);

      // Vercel Upstash KV integration env names fallback
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      process.env.KV_REST_API_URL = 'https://kv-fallback.upstash.io';
      process.env.KV_REST_API_TOKEN = 'kv-token-123';
      calls = 0;
      const kvFallbackOk = await checkDistributedRateLimit({
        key: 'unit-kv-fallback-test',
        limit: 2,
        windowMs: 60_000,
        fetchImpl: mockFetch,
      });
      assert.equal(kvFallbackOk.backend, 'upstash-redis');
      assert.equal(kvFallbackOk.allowed, true);
    } finally {
      if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      else delete process.env.UPSTASH_REDIS_REST_URL;
      if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
      else delete process.env.UPSTASH_REDIS_REST_TOKEN;
      if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
      else delete process.env.KV_REST_API_URL;
      if (prevKvTok !== undefined) process.env.KV_REST_API_TOKEN = prevKvTok;
      else delete process.env.KV_REST_API_TOKEN;
    }
  });

  await t.test('B.2 Auth session route, LoginModal Supabase Auth flow, and Cron secret guard work properly', async () => {
    const authSessionRoute = await import('../app/api/auth/session/route.ts');
    const unauthRes = await authSessionRoute.GET(new Request('http://localhost:3000/api/auth/session'));
    assert.equal(unauthRes.status, 200);
    const unauthJson = await unauthRes.json();
    assert.equal(unauthJson.authenticated, false);
    assert.equal(unauthJson.user, null);

    const cronRoute = await import('../app/api/cron/sync-market/route.ts');
    const cronUnauth = await cronRoute.GET(new Request('http://localhost:3000/api/cron/sync-market'));
    assert.equal(cronUnauth.status, 401);

    const loginSrc = fs.readFileSync(path.join(process.cwd(), 'app/components/login-modal.tsx'), 'utf8');
    assert.ok(loginSrc.includes('signInWithPassword'), 'LoginModal must integrate Supabase signInWithPassword');
    assert.ok(loginSrc.includes('signUp('), 'LoginModal must integrate Supabase signUp');
  });
});
