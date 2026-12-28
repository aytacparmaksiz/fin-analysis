-- Isolated US Valuation Reports table (completely separate from BIST valuation_reports)
CREATE TABLE IF NOT EXISTS public.us_valuation_reports (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL,
  cik TEXT NOT NULL,
  company_name TEXT NOT NULL,
  exchange TEXT DEFAULT 'NYSE/NASDAQ',
  sector_archetype TEXT NOT NULL,
  sector_label TEXT,
  price_usd NUMERIC NOT NULL,
  fair_value_usd NUMERIC NOT NULL,
  target_price_12m_usd NUMERIC NOT NULL,
  upside_pct NUMERIC,
  wacc_usd_pct NUMERIC,
  roic_pct NUMERIC,
  sbc_to_revenue_pct NUMERIC,
  total_shareholder_yield_pct NUMERIC,
  decision TEXT NOT NULL,
  score INTEGER NOT NULL,
  period TEXT NOT NULL,
  report TEXT NOT NULL,
  extracted_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_us_valuation_reports_ticker ON public.us_valuation_reports (ticker);
CREATE INDEX IF NOT EXISTS idx_us_valuation_reports_updated_at ON public.us_valuation_reports (updated_at DESC);

ALTER TABLE public.us_valuation_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on us_valuation_reports" ON public.us_valuation_reports;
CREATE POLICY "Allow public read on us_valuation_reports"
  ON public.us_valuation_reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow authenticated or service write on us_valuation_reports" ON public.us_valuation_reports;
CREATE POLICY "Allow authenticated or service write on us_valuation_reports"
  ON public.us_valuation_reports FOR ALL USING (true) WITH CHECK (true);
