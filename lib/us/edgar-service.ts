import type { SecFilingItem } from './types.ts';
import { getSecTickerCandidates } from './us-security.ts';

export interface SecTickerEntry {
  cik: string; // 10-digit zero-padded
  ticker: string;
  title: string;
}

const SEC_USER_AGENT =
  (process.env.SEC_EDGAR_USER_AGENT || '').trim() ||
  'FairValueTerminal/1.0 (research@fairvalueterminal.com)';

// Token-bucket style sequential rate limiter: max ~7.5 req/sec (safely below SEC 10 req/sec limit)
let nextAvailableSlotMs = 0;
const MIN_REQUEST_INTERVAL_MS = 135;

async function waitForSecRateSlot(): Promise<void> {
  const now = Date.now();
  const scheduled = Math.max(now, nextAvailableSlotMs);
  nextAvailableSlotMs = scheduled + MIN_REQUEST_INTERVAL_MS;
  const waitMs = scheduled - now;
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

async function fetchSecJson<T>(url: string, timeoutMs = 15000): Promise<T | null> {
  await waitForSecRateSlot();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': SEC_USER_AGENT,
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 24h cache for SEC company_tickers.json
let tickerDirectoryCache: { entries: SecTickerEntry[]; byTicker: Map<string, SecTickerEntry>; ts: number } | null = null;
const DIRECTORY_TTL_MS = 24 * 60 * 60 * 1000;

export async function fetchSecTickerDirectory(): Promise<SecTickerEntry[]> {
  const now = Date.now();
  if (tickerDirectoryCache && now - tickerDirectoryCache.ts < DIRECTORY_TTL_MS) {
    return tickerDirectoryCache.entries;
  }

  const raw = await fetchSecJson<Record<string, { cik_str: number; ticker: string; title: string }>>(
    'https://www.sec.gov/files/company_tickers.json',
    15000
  );
  if (!raw || typeof raw !== 'object') {
    return tickerDirectoryCache?.entries || [];
  }

  const entries: SecTickerEntry[] = [];
  const byTicker = new Map<string, SecTickerEntry>();

  for (const item of Object.values(raw)) {
    if (!item || !item.ticker || item.cik_str == null) continue;
    const entry: SecTickerEntry = {
      cik: String(item.cik_str).padStart(10, '0'),
      ticker: String(item.ticker).toUpperCase().trim(),
      title: String(item.title || '').trim(),
    };
    entries.push(entry);
    byTicker.set(entry.ticker, entry);
  }

  tickerDirectoryCache = { entries, byTicker, ts: now };
  return entries;
}

export async function resolveCikForTicker(ticker: string): Promise<SecTickerEntry | null> {
  await fetchSecTickerDirectory();
  if (!tickerDirectoryCache) return null;
  for (const cand of getSecTickerCandidates(ticker)) {
    const match = tickerDirectoryCache.byTicker.get(cand);
    if (match) return match;
  }
  return null;
}

export async function searchSecTickers(query: string, limit = 12): Promise<SecTickerEntry[]> {
  const q = String(query || '').trim().toUpperCase();
  if (!q) return [];
  const entries = await fetchSecTickerDirectory();

  const exact: SecTickerEntry[] = [];
  const prefix: SecTickerEntry[] = [];
  const contains: SecTickerEntry[] = [];

  for (const e of entries) {
    if (e.ticker === q) {
      exact.push(e);
    } else if (e.ticker.startsWith(q)) {
      prefix.push(e);
    } else if (e.ticker.includes(q) || e.title.toUpperCase().includes(q)) {
      contains.push(e);
    }
    if (exact.length + prefix.length >= limit * 2) break;
  }

  return [...exact, ...prefix, ...contains].slice(0, limit);
}

// 6h cache for CompanyFacts & Submissions
const factsCache = new Map<string, { data: any; ts: number }>();
const submissionsCache = new Map<string, { data: any; ts: number }>();
const SEC_DATA_TTL_MS = 6 * 60 * 60 * 1000;

export async function fetchSecCompanyFacts(cik: string): Promise<any | null> {
  const padded = cik.padStart(10, '0');
  const now = Date.now();
  const cached = factsCache.get(padded);
  if (cached && now - cached.ts < SEC_DATA_TTL_MS) {
    return cached.data;
  }
  const data = await fetchSecJson<any>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${padded}.json`, 18000);
  if (data) {
    factsCache.set(padded, { data, ts: now });
  }
  return data;
}

export interface SecSubmissionsSummary {
  cik: string;
  name: string;
  sic: string;
  sicDescription: string;
  exchange: string;
  fiscalYearEnd: string;
  website?: string;
  filings: SecFilingItem[];
}

export async function fetchSecSubmissions(cik: string): Promise<SecSubmissionsSummary | null> {
  const padded = cik.padStart(10, '0');
  const now = Date.now();
  const cached = submissionsCache.get(padded);
  if (cached && now - cached.ts < SEC_DATA_TTL_MS) {
    return cached.data;
  }

  const raw = await fetchSecJson<any>(`https://data.sec.gov/submissions/CIK${padded}.json`, 15000);
  if (!raw) return null;

  const recent = raw?.filings?.recent || {};
  const forms: string[] = Array.isArray(recent.form) ? recent.form : [];
  const filingDates: string[] = Array.isArray(recent.filingDate) ? recent.filingDate : [];
  const reportDates: string[] = Array.isArray(recent.reportDate) ? recent.reportDate : [];
  const accessionNumbers: string[] = Array.isArray(recent.accessionNumber) ? recent.accessionNumber : [];
  const primaryDocuments: string[] = Array.isArray(recent.primaryDocument) ? recent.primaryDocument : [];
  const descriptions: string[] = Array.isArray(recent.primaryDocDescription) ? recent.primaryDocDescription : [];

  const intCik = String(Number(padded));
  const filings: SecFilingItem[] = [];
  const targetForms = new Set(['10-K', '10-Q', '8-K', '20-F', '6-K']);

  for (let i = 0; i < forms.length && filings.length < 18; i++) {
    const form = String(forms[i] || '').toUpperCase();
    if (!targetForms.has(form)) continue;
    const accNo = String(accessionNumbers[i] || '');
    const primaryDoc = String(primaryDocuments[i] || '');
    if (!accNo || !primaryDoc) continue;
    const accNoClean = accNo.replace(/-/g, '');
    filings.push({
      form,
      filingDate: String(filingDates[i] || ''),
      reportDate: String(reportDates[i] || ''),
      accessionNumber: accNo,
      primaryDocument: primaryDoc,
      description: String(descriptions[i] || form),
      url: `https://www.sec.gov/Archives/edgar/data/${intCik}/${accNoClean}/${primaryDoc}`,
    });
  }

  const exchanges = Array.isArray(raw.exchanges) ? raw.exchanges : [];
  const summary: SecSubmissionsSummary = {
    cik: padded,
    name: String(raw.name || ''),
    sic: String(raw.sic || ''),
    sicDescription: String(raw.sicDescription || ''),
    exchange: String(exchanges[0] || 'NYSE/NASDAQ'),
    fiscalYearEnd: String(raw.fiscalYearEnd || '1231'),
    website: raw.website ? String(raw.website) : undefined,
    filings,
  };

  submissionsCache.set(padded, { data: summary, ts: now });
  return summary;
}
