-- Market sellers choose how they support the market: a monthly gift of at
-- least $1, or 5% of each recorded sale. Fees are kept in a ledger so the
-- elders can confirm monthly gifts and royalty payments without pretending
-- an automatic charge exists.

ALTER TABLE public.market_sellers
  ADD COLUMN IF NOT EXISTS fee_plan TEXT NOT NULL DEFAULT 'royalty',
  ADD COLUMN IF NOT EXISTS monthly_amount_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS fee_paid_through TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fee_started_at TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.market_fees (
  id                BIGSERIAL PRIMARY KEY,
  seller_id         INTEGER NOT NULL REFERENCES public.market_sellers(id) ON DELETE CASCADE,
  kind              TEXT NOT NULL DEFAULT 'monthly',
  period            TEXT NOT NULL DEFAULT '',
  amount_cents      INTEGER NOT NULL,
  sale_amount_cents INTEGER NOT NULL DEFAULT 0,
  listing_id        INTEGER REFERENCES public.market_listings(id) ON DELETE SET NULL,
  status            TEXT NOT NULL DEFAULT 'due',
  note              TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL,
  paid_at           TEXT
);

CREATE INDEX IF NOT EXISTS idx_market_fees_seller
  ON public.market_fees(seller_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_market_fees_monthly
  ON public.market_fees(seller_id, period) WHERE kind = 'monthly';

ALTER TABLE public.market_fees ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'market_fees'
      AND policyname = 'bym_app_all'
  ) THEN
    CREATE POLICY bym_app_all ON public.market_fees
      FOR ALL TO bym_app USING (true) WITH CHECK (true);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.market_fees TO bym_app;
GRANT USAGE, SELECT ON SEQUENCE public.market_fees_id_seq TO bym_app;
