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
