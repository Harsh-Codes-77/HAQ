-- Track TDS deposits made to Income Tax Department
CREATE TABLE IF NOT EXISTS tds_deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_year TEXT NOT NULL,
  quarter INTEGER NOT NULL
    CHECK (quarter IN (1,2,3,4)),
  quarter_label TEXT NOT NULL,
  total_tds_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  deposit_date DATE,
  challan_number TEXT,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending', 'deposited')),
  marked_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(financial_year, quarter)
);

-- Compatibility guard: if table existed from an older migration,
-- add any missing columns required by the current app.
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS quarter_label TEXT;
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS total_tds_amount DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS deposit_date DATE;
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS challan_number TEXT;
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS marked_by UUID REFERENCES users(id);
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS tds_deposits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Legacy compatibility: older schemas may still have amount as NOT NULL.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'tds_deposits'
      AND column_name = 'amount'
  ) THEN
    EXECUTE 'ALTER TABLE tds_deposits ALTER COLUMN amount SET DEFAULT 0';
    EXECUTE 'UPDATE tds_deposits SET amount = COALESCE(amount, total_tds_amount, 0) WHERE amount IS NULL';
  END IF;
END $$;

UPDATE tds_deposits
SET quarter_label = CASE quarter
  WHEN 1 THEN 'Q1 (Apr-Jun)'
  WHEN 2 THEN 'Q2 (Jul-Sep)'
  WHEN 3 THEN 'Q3 (Oct-Dec)'
  WHEN 4 THEN 'Q4 (Jan-Mar)'
  ELSE COALESCE(quarter_label, 'Quarter')
END
WHERE quarter_label IS NULL OR quarter_label = '';

UPDATE tds_deposits
SET status = 'pending'
WHERE status IS NULL;

-- Store Form 16A records per contractor per FY
CREATE TABLE IF NOT EXISTS form_16a_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id UUID REFERENCES users(id) ON DELETE CASCADE,
  builder_id UUID REFERENCES users(id),
  financial_year TEXT NOT NULL,
  total_gross_paid DECIMAL(15,2) NOT NULL DEFAULT 0,
  total_tds_deducted DECIMAL(15,2) NOT NULL DEFAULT 0,
  tds_rate DECIMAL(5,2) NOT NULL,
  pan_number TEXT,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending','generated','sent')),
  generated_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(contractor_id, builder_id, financial_year)
);

-- Compatibility guard for pre-existing form_16a_records table.
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS total_gross_paid DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS total_tds_deducted DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS tds_rate DECIMAL(5,2);
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS pan_number TEXT;
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS generated_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS form_16a_records ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- Add PAN/KYC columns if missing
ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_verified BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS contractor_type TEXT DEFAULT 'individual'
  CHECK (contractor_type IN ('individual', 'huf', 'company', 'firm'));

-- Index for fast FY queries
CREATE INDEX IF NOT EXISTS idx_transactions_created_fy
  ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_form16a_contractor_fy
  ON form_16a_records(contractor_id, financial_year);
CREATE INDEX IF NOT EXISTS idx_tds_deposits_fy
  ON tds_deposits(financial_year, quarter);

-- Remove duplicates before adding unique indexes on legacy datasets.
DELETE FROM tds_deposits a
USING tds_deposits b
WHERE a.ctid < b.ctid
  AND a.financial_year = b.financial_year
  AND a.quarter = b.quarter;

DELETE FROM form_16a_records a
USING form_16a_records b
WHERE a.ctid < b.ctid
  AND a.contractor_id IS NOT DISTINCT FROM b.contractor_id
  AND a.builder_id IS NOT DISTINCT FROM b.builder_id
  AND a.financial_year = b.financial_year;

CREATE UNIQUE INDEX IF NOT EXISTS ux_tds_deposits_fy_quarter
  ON tds_deposits(financial_year, quarter);
CREATE UNIQUE INDEX IF NOT EXISTS ux_form16a_contractor_builder_fy
  ON form_16a_records(contractor_id, builder_id, financial_year);

-- Seed FY quarter rows (idempotent)
INSERT INTO tds_deposits (financial_year, quarter, quarter_label, total_tds_amount, status)
VALUES
  ('2025-26', 1, 'Q1 (Apr-Jun 2025)', 0, 'pending'),
  ('2025-26', 2, 'Q2 (Jul-Sep 2025)', 0, 'pending'),
  ('2025-26', 3, 'Q3 (Oct-Dec 2025)', 0, 'pending'),
  ('2025-26', 4, 'Q4 (Jan-Mar 2026)', 0, 'pending')
ON CONFLICT (financial_year, quarter) DO NOTHING;
