-- Tag implicit historical dollar records without changing amounts. New records
-- snapshot the configured currency in their handlers; SAR is the DB default.
ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';
ALTER TABLE set_menu_ads ALTER COLUMN currency SET DEFAULT 'SAR';
ALTER TABLE set_menu_ad_invoices ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';
ALTER TABLE set_menu_ad_invoices ALTER COLUMN currency SET DEFAULT 'SAR';
ALTER TABLE set_menu_agreements ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';
ALTER TABLE set_menu_agreements ALTER COLUMN currency SET DEFAULT 'SAR';
-- Null preserves legacy publication and billing semantics; never backfill charges.
ALTER TABLE set_menu_restaurants ADD COLUMN IF NOT EXISTS start_date date;
CREATE TABLE IF NOT EXISTS set_menu_branch_billing_preferences (
  branch_id integer PRIMARY KEY REFERENCES set_menu_restaurants(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'monthly_auto',
  custom_days integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mode IN ('monthly_auto', 'custom_days')),
  CHECK (custom_days IS NULL OR custom_days BETWEEN 1 AND 365)
);
CREATE TABLE IF NOT EXISTS set_menu_billing_sessions (
  id serial PRIMARY KEY,
  branch_id integer NOT NULL REFERENCES set_menu_restaurants(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('monthly_auto', 'custom_days')),
  starts_on date NOT NULL,
  planned_ends_on date,
  stopped_on date,
  daily_rate_usd integer NOT NULL CHECK (daily_rate_usd >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_billing_sessions_branch ON set_menu_billing_sessions(branch_id);
ALTER TABLE set_menu_billing_sessions ADD COLUMN IF NOT EXISTS pricing_kind text
  CHECK (pricing_kind IN ('standard', 'free'));
CREATE TABLE IF NOT EXISTS set_menu_monthly_billing_invoices (
  invoice_id integer PRIMARY KEY REFERENCES set_menu_subscription_invoices(id) ON DELETE CASCADE,
  branch_id integer NOT NULL REFERENCES set_menu_restaurants(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  issue_date date NOT NULL,
  usage_days integer NOT NULL CHECK (usage_days > 0),
  daily_rate_usd integer NOT NULL,
  CONSTRAINT uq_monthly_billing_branch_period UNIQUE(branch_id, period_start)
);
-- Legacy monetary values keep USD and their exact amount; defaults apply only after backfill.
ALTER TABLE set_menu_subscription_invoices ALTER COLUMN amount TYPE numeric(14,2);
ALTER TABLE set_menu_subscription_invoices ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE set_menu_subscription_invoices ADD COLUMN IF NOT EXISTS tax_inclusive boolean;
UPDATE set_menu_subscription_invoices SET currency = 'USD', tax_inclusive = false WHERE currency IS NULL;
ALTER TABLE set_menu_subscription_invoices ALTER COLUMN currency SET DEFAULT 'SAR';
ALTER TABLE set_menu_subscription_invoices ALTER COLUMN currency SET NOT NULL;
ALTER TABLE set_menu_subscription_invoices ALTER COLUMN tax_inclusive SET DEFAULT true;
ALTER TABLE set_menu_subscription_invoices ALTER COLUMN tax_inclusive SET NOT NULL;
ALTER TABLE set_menu_billing_sessions ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE set_menu_billing_sessions ADD COLUMN IF NOT EXISTS daily_rate numeric(14,2);
ALTER TABLE set_menu_billing_sessions ADD COLUMN IF NOT EXISTS tax_inclusive boolean;
UPDATE set_menu_billing_sessions SET currency = 'USD', daily_rate = daily_rate_usd, tax_inclusive = false WHERE currency IS NULL;
ALTER TABLE set_menu_billing_sessions ALTER COLUMN currency SET DEFAULT 'SAR';
ALTER TABLE set_menu_billing_sessions ALTER COLUMN currency SET NOT NULL;
ALTER TABLE set_menu_billing_sessions ALTER COLUMN tax_inclusive SET DEFAULT true;
ALTER TABLE set_menu_billing_sessions ALTER COLUMN tax_inclusive SET NOT NULL;
ALTER TABLE set_menu_monthly_billing_invoices ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE set_menu_monthly_billing_invoices ADD COLUMN IF NOT EXISTS daily_rate numeric(14,2);
UPDATE set_menu_monthly_billing_invoices SET currency = 'USD', daily_rate = daily_rate_usd WHERE currency IS NULL;
ALTER TABLE set_menu_monthly_billing_invoices ALTER COLUMN currency SET DEFAULT 'SAR';
ALTER TABLE set_menu_monthly_billing_invoices ALTER COLUMN currency SET NOT NULL;
ALTER TABLE set_menu_monthly_billing_invoices DROP CONSTRAINT IF EXISTS uq_monthly_billing_branch_period;
DROP INDEX IF EXISTS uq_monthly_billing_branch_period;
CREATE UNIQUE INDEX IF NOT EXISTS uq_monthly_billing_branch_period_currency
  ON set_menu_monthly_billing_invoices(branch_id, period_start, currency);
CREATE TABLE IF NOT EXISTS set_menu_subscription_plan (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  currency text NOT NULL DEFAULT 'SAR' CHECK (currency ~ '^[A-Z]{3}$'),
  daily_rate numeric(14,2) NOT NULL DEFAULT 37.50 CHECK (daily_rate >= 0),
  tax_inclusive boolean NOT NULL DEFAULT true
);
INSERT INTO set_menu_subscription_plan (id) VALUES (1) ON CONFLICT DO NOTHING;
