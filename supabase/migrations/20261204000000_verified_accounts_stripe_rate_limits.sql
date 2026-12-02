-- Verified community accounts, durable rate limits and Stripe references.

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS email_verified INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email_verification_token TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email_verification_sent_at TEXT NOT NULL DEFAULT '';

ALTER TABLE public.pledges
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS provider_session_id TEXT NOT NULL DEFAULT '';

ALTER TABLE public.market_sellers
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT NOT NULL DEFAULT '';

ALTER TABLE public.market_fees
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS provider_ref TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  hits         INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window
  ON public.rate_limits(window_start);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'rate_limits'
      AND policyname = 'bym_app_all'
  ) THEN
    CREATE POLICY bym_app_all ON public.rate_limits
      FOR ALL TO bym_app USING (true) WITH CHECK (true);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limits TO bym_app;

-- The monthly market gift is now $3 to $5. Move any $1-era records into range.
UPDATE public.market_sellers
  SET monthly_amount_cents = 300
  WHERE fee_plan = 'monthly' AND monthly_amount_cents < 300;

UPDATE public.market_fees
  SET amount_cents = 300
  WHERE kind = 'monthly' AND status = 'due' AND amount_cents < 300;

UPDATE public.campaigns
  SET body = replace(
    body,
    'monthly gift of $1 or more',
    'monthly gift of $3 to $5'
  )
  WHERE slug = 'community-market-upkeep';
