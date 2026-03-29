-- Users table (synced from Clerk webhooks)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('builder', 'contractor', 'admin')),
  phone TEXT,
  city TEXT,
  aadhaar_verified BOOLEAN DEFAULT false,
  gst_number TEXT,
  profile_photo_url TEXT,
  rating DECIMAL(3,2) DEFAULT 0.00,
  total_reviews INTEGER DEFAULT 0,
  security_deposit_paid BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  unsubscribed_from_alerts BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Projects table
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  builder_id UUID REFERENCES users(id) NOT NULL,
  contractor_id UUID REFERENCES users(id),
  city TEXT NOT NULL,
  project_type TEXT NOT NULL CHECK (project_type IN ('residential', 'commercial', 'industrial', 'renovation')),
  total_amount DECIMAL(15,2) NOT NULL,
  escrow_amount DECIMAL(15,2) DEFAULT 0,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'funded', 'in_progress', 'completed', 'disputed', 'cancelled')),
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Milestones table
CREATE TABLE milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  amount DECIMAL(15,2) NOT NULL,
  sequence_order INTEGER NOT NULL,
  deadline DATE,
  proof_url TEXT,
  proof_description TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'approved', 'rejected', 'paid')),
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  razorpay_transfer_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Transactions table
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) NOT NULL,
  milestone_id UUID REFERENCES milestones(id),
  from_user_id UUID REFERENCES users(id),
  to_user_id UUID REFERENCES users(id),
  amount DECIMAL(15,2) NOT NULL,
  platform_fee DECIMAL(15,2) DEFAULT 0,
  net_amount DECIMAL(15,2) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('escrow_deposit', 'milestone_release', 'refund', 'platform_fee')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  razorpay_id TEXT,
  tds_amount DECIMAL(15,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Disputes table
CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) NOT NULL,
  milestone_id UUID REFERENCES milestones(id),
  raised_by UUID REFERENCES users(id) NOT NULL,
  description TEXT NOT NULL,
  evidence_urls TEXT[],
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved_builder', 'resolved_contractor', 'escalated')),
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Reviews table
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) NOT NULL,
  reviewer_id UUID REFERENCES users(id) NOT NULL,
  reviewee_id UUID REFERENCES users(id) NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Notifications table
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('payment', 'milestone', 'dispute', 'system', 'review')),
  is_read BOOLEAN DEFAULT false,
  action_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Admin users table (separate from regular users)
CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT CHECK (role IN ('super_admin','kyc_reviewer','finance','dispute_admin')),
  is_active BOOLEAN DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Audit log (append-only — no updates, no deletes)
CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES admin_users(id),
  action_type TEXT NOT NULL,
  target_type TEXT, -- 'user' | 'project' | 'dispute' | 'transaction' | 'settings' | 'kyc'
  target_id UUID,
  old_value JSONB,
  new_value JSONB,
  ip_address TEXT,
  user_agent TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- KYC submissions
CREATE TABLE kyc_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  aadhaar_doc_url TEXT,
  gst_doc_url TEXT,
  pan_doc_url TEXT,
  bank_doc_url TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_by UUID REFERENCES admin_users(id),
  rejection_reasons TEXT[],
  submitted_at TIMESTAMPTZ DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);

-- Platform settings (editable by super admin)
CREATE TABLE platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES admin_users(id),
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO platform_settings (key, value, description, updated_by, updated_at) VALUES
  ('platform_fee_percentage', '2.5', 'Commission on each milestone release', NULL, now()),
  ('tds_rate_individual', '1', 'TDS % for individual contractors', NULL, now()),
  ('tds_rate_company', '2', 'TDS % for company contractors', NULL, now()),
  ('dispute_sla_hours', '72', 'Hours before dispute auto-escalates', NULL, now()),
  ('max_escrow_per_project', '50000000', 'Max escrow in paise', NULL, now()),
  ('min_project_value', '100000', 'Min project value in paise', NULL, now());

-- ---------------------------------------------------------------------------
-- Incremental migration for New Project 4-step flow
-- Run in Supabase SQL Editor (safe with IF NOT EXISTS)
-- ---------------------------------------------------------------------------

ALTER TABLE projects ADD COLUMN IF NOT EXISTS requirements JSONB DEFAULT '{}';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS visibility TEXT DEFAULT 'public'
  CHECK (visibility IN ('public', 'private'));
ALTER TABLE projects ADD COLUMN IF NOT EXISTS note_to_contractors TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS special_requirements TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS site_address TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS pincode TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS state TEXT;

ALTER TABLE milestones ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS sequence_order INTEGER DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_projects_builder_status
  ON projects(builder_id, status);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'projects'
      AND policyname = 'builders_own_projects'
  ) THEN
    CREATE POLICY "builders_own_projects" ON projects
      FOR ALL USING (
        builder_id = (
          SELECT id FROM users WHERE clerk_id = auth.jwt()->>'sub'
        )
      );
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Incremental migration for Project Detail milestone
-- ---------------------------------------------------------------------------

ALTER TABLE milestones ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS proof_url TEXT;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS proof_description TEXT;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

ALTER TABLE projects ADD COLUMN IF NOT EXISTS builder_notes TEXT;

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  milestone_id UUID REFERENCES milestones(id),
  from_user_id UUID REFERENCES users(id),
  to_user_id UUID REFERENCES users(id),
  amount DECIMAL(15,2) NOT NULL,
  platform_fee DECIMAL(15,2) DEFAULT 0,
  net_amount DECIMAL(15,2) NOT NULL,
  tds_amount DECIMAL(15,2) DEFAULT 0,
  type TEXT NOT NULL CHECK (type IN ('escrow_deposit','milestone_release','refund','platform_fee')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  razorpay_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_project_id ON transactions(project_id);

-- ---------------------------------------------------------------------------
-- Incremental migration for Contractor profile columns
-- Run in Supabase SQL Editor (safe with IF NOT EXISTS / IF EXISTS guards)
-- ---------------------------------------------------------------------------

ALTER TABLE users ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS specializations TEXT[] DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS insurance_verified BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bocw_verified BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS available_for_work BOOLEAN DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS response_rate INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name TEXT;

-- ---------------------------------------------------------------------------
-- Contractor invitations table (used by POST /api/contractors/:id/invite)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS contractor_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  contractor_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  builder_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (project_id, contractor_id, builder_id)
);

-- ---------------------------------------------------------------------------
-- Payments & Escrow Center migration
-- ---------------------------------------------------------------------------

-- Escrow funding requests (builder submits UTR + screenshot for admin to verify)
CREATE TABLE IF NOT EXISTS escrow_funding_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  builder_id UUID REFERENCES users(id),
  amount DECIMAL(15,2) NOT NULL,
  utr_number TEXT NOT NULL,
  screenshot_url TEXT NOT NULL,
  status TEXT DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'verified', 'rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_funding_requests_utr
  ON escrow_funding_requests(utr_number);
CREATE INDEX IF NOT EXISTS idx_funding_requests_project
  ON escrow_funding_requests(project_id);
CREATE INDEX IF NOT EXISTS idx_funding_requests_builder
  ON escrow_funding_requests(builder_id);
CREATE INDEX IF NOT EXISTS idx_funding_requests_status
  ON escrow_funding_requests(status);

-- Add UTR tracking to transactions
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS utr_number TEXT;

-- ---------------------------------------------------------------------------
-- Builder Disputes, Notifications, and Settings milestone migration
-- ---------------------------------------------------------------------------

-- Dispute responses timeline entries
CREATE TABLE IF NOT EXISTS dispute_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID REFERENCES disputes(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id),
  author_role TEXT NOT NULL CHECK (author_role IN ('builder', 'contractor', 'admin')),
  message TEXT NOT NULL,
  evidence_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dispute_responses_dispute
  ON dispute_responses(dispute_id);

-- Notification preferences per user
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) UNIQUE,
  preferences JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Soft delete support for notifications
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- User settings and KYC metadata
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_holder TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_masked TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_type TEXT DEFAULT 'savings';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_verified BOOLEAN DEFAULT false;

-- Ensure evidence_urls exists and defaults to empty array
ALTER TABLE disputes
  ADD COLUMN IF NOT EXISTS evidence_urls TEXT[] DEFAULT '{}';

-- Expand disputes status check to include withdrawn
DO $$
BEGIN
  ALTER TABLE disputes DROP CONSTRAINT IF EXISTS disputes_status_check;
  ALTER TABLE disputes
    ADD CONSTRAINT disputes_status_check
    CHECK (status IN ('open', 'under_review', 'resolved_builder', 'resolved_contractor', 'escalated', 'withdrawn'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications(user_id, is_read)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_disputes_project_id
  ON disputes(project_id);

CREATE INDEX IF NOT EXISTS idx_dispute_responses_dispute_id
  ON dispute_responses(dispute_id);

