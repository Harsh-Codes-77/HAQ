-- ============================================================
-- Contractor Dashboard Migration
-- Run in Supabase SQL Editor
-- ============================================================

-- Contractor applications table
CREATE TABLE IF NOT EXISTS contractor_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id UUID REFERENCES users(id),
  cover_message TEXT NOT NULL,
  can_meet_deadline BOOLEAN DEFAULT true,
  accepts_rates BOOLEAN DEFAULT true,
  proposed_end_date DATE,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','rejected','withdrawn')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, contractor_id)
);

-- KYC documents table
CREATE TABLE IF NOT EXISTS kyc_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL
    CHECK (document_type IN ('aadhaar','pan','gst','bocw','insurance')),
  file_url TEXT NOT NULL,
  expiry_date DATE,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending','verified','rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Milestone proof files (multiple proofs per milestone)
CREATE TABLE IF NOT EXISTS milestone_proof_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID REFERENCES milestones(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'image',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Add experience and profile fields to users
ALTER TABLE users ADD COLUMN IF NOT EXISTS experience_level TEXT
  CHECK (experience_level IN ('junior','mid','senior','expert'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS years_experience INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completion INTEGER DEFAULT 0;

-- Add updated_at to contractor_invitations if missing
ALTER TABLE contractor_invitations
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Add submitted_at tracking
ALTER TABLE milestones ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_applications_project
  ON contractor_applications(project_id);
CREATE INDEX IF NOT EXISTS idx_applications_contractor
  ON contractor_applications(contractor_id);
CREATE INDEX IF NOT EXISTS idx_kyc_docs_user
  ON kyc_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_proof_files_milestone
  ON milestone_proof_files(milestone_id);
CREATE INDEX IF NOT EXISTS idx_projects_open_public
  ON projects(status, visibility)
  WHERE status = 'open';
