import type { UsMacroSnapshot } from './types.ts';
import { fetchUsMarketIndices } from './yahoo-service.ts';

const DEFAULT_10Y_UST_PCT = 4.25;
const DEFAULT_US_ERP_PCT = 4.50;

export async function fetchUsMacroSnapshot(): Promise<UsMacroSnapshot> {
  const indices = await fetchUsMarketIndices();
  const liveRf = indices.tenYearYield?.price;
  const riskFreeRatePct =
    typeof liveRf === 'number' && Number.isFinite(liveRf) && liveRf >= 1.0 && liveRf <= 10.0
      ? Number(liveRf.toFixed(2))
      : DEFAULT_10Y_UST_PCT;

  // Nominal US terminal growth cap: long-term US nominal GDP (~3.0%-3.25%), strictly below Rf - 0.5%
  const terminalGrowthCapPct = Number(
    Math.min(3.25, Math.max(2.0, riskFreeRatePct - 0.75)).toFixed(2)
  );

  return {
    riskFreeRatePct,
    erpPct: DEFAULT_US_ERP_PCT,
    terminalGrowthCapPct,
    sp500: indices.sp500,
    nasdaq100: indices.nasdaq100,
    dowJones: indices.dowJones,
    russell2000: indices.russell2000,
    tenYearYield: indices.tenYearYield,
    vix: indices.vix,
    source: indices.tenYearYield ? 'Yahoo Finance (^TNX / ^GSPC / ^NDX / ^DJI / ^VIX)' : 'US Macro Baseline',
    fetchedAt: new Date().toISOString(),
  };
}
