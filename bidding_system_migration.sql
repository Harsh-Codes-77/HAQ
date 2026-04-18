-- ============================================================
-- Bidding System Migration (DROITS)
-- Run this file in Supabase SQL Editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure scoring source field exists on users.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS profile_completion INTEGER DEFAULT 0;

-- ============================================================
-- TABLE 1: project_bids
-- One row per contractor bid per project
-- ============================================================
CREATE TABLE IF NOT EXISTS project_bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  project_id UUID REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  contractor_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,

  bid_amount DECIMAL(15,2) NOT NULL,
  original_budget DECIMAL(15,2) NOT NULL,
  discount_percentage DECIMAL(5,2),

  cover_message TEXT NOT NULL,
  approach TEXT,

  proposed_duration_days INTEGER NOT NULL,
  proposed_start_date DATE,
  proposed_end_date DATE,

  proposed_milestones JSONB DEFAULT '[]',

  status TEXT DEFAULT 'active'
    CHECK (status IN ('active', 'accepted', 'rejected', 'withdrawn', 'expired')),

  score INTEGER,

  selected_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,

  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  UNIQUE (project_id, contractor_id)
);

-- ============================================================
-- TABLE 2: bid_notifications
-- Track notification delivery/open/submission per contractor-project
-- ============================================================
CREATE TABLE IF NOT EXISTS bid_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id UUID REFERENCES users(id) ON DELETE CASCADE,
  notification_id UUID REFERENCES notifications(id),
  is_opened BOOLEAN DEFAULT false,
  opened_at TIMESTAMPTZ,
  bid_submitted BOOLEAN DEFAULT false,
  bid_id UUID REFERENCES project_bids(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (project_id, contractor_id)
);

-- ============================================================
-- TABLE 3: bid_messages
-- Bid-specific negotiation chat between builder and contractor
-- ============================================================
CREATE TABLE IF NOT EXISTS bid_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bid_id UUID REFERENCES project_bids(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id),
  sender_id UUID REFERENCES users(id),
  receiver_id UUID REFERENCES users(id),
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- EXTEND projects for bidding lifecycle
-- ============================================================
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS bidding_enabled BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS bid_deadline TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bidding_closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS minimum_bid_amount DECIMAL(15,2),
  ADD COLUMN IF NOT EXISTS total_bids INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lowest_bid DECIMAL(15,2),
  ADD COLUMN IF NOT EXISTS highest_bid DECIMAL(15,2),
  ADD COLUMN IF NOT EXISTS winning_bid_id UUID REFERENCES project_bids(id);

-- Separate guard to support environments where projects table already has
-- bidding columns but not minimum bid.
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS minimum_bid_amount DECIMAL(15,2);

-- ============================================================
-- TRIGGER FUNCTION: Update project bid stats
-- ============================================================
CREATE OR REPLACE FUNCTION update_project_bid_stats()
RETURNS TRIGGER AS $$
DECLARE
  target_project_id UUID;
BEGIN
  target_project_id := COALESCE(NEW.project_id, OLD.project_id);

  UPDATE projects
  SET
    total_bids = (
      SELECT COUNT(*)
      FROM project_bids
      WHERE project_id = target_project_id
        AND status = 'active'
    ),
    lowest_bid = (
      SELECT MIN(bid_amount)
      FROM project_bids
      WHERE project_id = target_project_id
        AND status IN ('active', 'accepted')
    ),
    highest_bid = (
      SELECT MAX(bid_amount)
      FROM project_bids
      WHERE project_id = target_project_id
        AND status IN ('active', 'accepted')
    )
  WHERE id = target_project_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_bid_stats ON project_bids;
CREATE TRIGGER trigger_update_bid_stats
AFTER INSERT OR UPDATE OR DELETE ON project_bids
FOR EACH ROW
EXECUTE FUNCTION update_project_bid_stats();

-- ============================================================
-- TRIGGER FUNCTION: Calculate bid score and discount
-- ============================================================
CREATE OR REPLACE FUNCTION calculate_bid_score()
RETURNS TRIGGER AS $$
DECLARE
  contractor_rating DECIMAL;
  contractor_profile_completion INTEGER;
  price_score INTEGER;
  rating_score INTEGER;
  speed_score INTEGER;
  profile_score INTEGER;
  project_duration INTEGER;
BEGIN
  SELECT rating, profile_completion
  INTO contractor_rating, contractor_profile_completion
  FROM users
  WHERE id = NEW.contractor_id;

  SELECT CASE
    WHEN start_date IS NULL OR end_date IS NULL THEN NULL
    ELSE (end_date::date - start_date::date)::INTEGER
  END
  INTO project_duration
  FROM projects
  WHERE id = NEW.project_id;

  IF NEW.original_budget > 0 THEN
    price_score := GREATEST(
      0,
      LEAST(
        40,
        ROUND(20 + ((NEW.original_budget - NEW.bid_amount) / NEW.original_budget * 100))
      )
    );
  ELSE
    price_score := 20;
  END IF;

  rating_score := ROUND(COALESCE(contractor_rating, 0) / 5.0 * 30);

  IF COALESCE(project_duration, 0) > 0 THEN
    speed_score := GREATEST(
      0,
      LEAST(
        20,
        ROUND(10 + ((project_duration - NEW.proposed_duration_days)::DECIMAL / project_duration * 20))
      )
    );
  ELSE
    speed_score := 10;
  END IF;

  profile_score := ROUND(COALESCE(contractor_profile_completion, 0) / 100.0 * 10);

  NEW.score := price_score + rating_score + speed_score + profile_score;

  IF NEW.original_budget > 0 THEN
    NEW.discount_percentage := ROUND(
      ((NEW.original_budget - NEW.bid_amount) / NEW.original_budget * 100)::NUMERIC,
      2
    );
  ELSE
    NEW.discount_percentage := 0;
  END IF;

  NEW.updated_at := now();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_calculate_bid_score ON project_bids;
CREATE TRIGGER trigger_calculate_bid_score
BEFORE INSERT OR UPDATE ON project_bids
FOR EACH ROW
EXECUTE FUNCTION calculate_bid_score();

-- ============================================================
-- PERFORMANCE INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_bids_project_id
  ON project_bids(project_id);

CREATE INDEX IF NOT EXISTS idx_bids_contractor_id
  ON project_bids(contractor_id);

CREATE INDEX IF NOT EXISTS idx_bids_status
  ON project_bids(project_id, status);

CREATE INDEX IF NOT EXISTS idx_bids_score
  ON project_bids(project_id, score DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_bid_messages_bid_id
  ON bid_messages(bid_id);

CREATE INDEX IF NOT EXISTS idx_bid_notifications_contractor
  ON bid_notifications(contractor_id, project_id);

-- ============================================================
-- ANALYTICS VIEW: bid_analytics
-- ============================================================
CREATE OR REPLACE VIEW bid_analytics AS
SELECT
  p.id as project_id,
  p.title as project_title,
  p.total_amount as budget,
  p.total_bids,
  p.lowest_bid,
  p.highest_bid,
  p.bid_deadline,
  p.bidding_closed_at,
  p.status as project_status,
  COUNT(pb.id) FILTER (WHERE pb.status = 'active') as active_bids,
  COUNT(pb.id) FILTER (WHERE pb.status = 'accepted') as accepted_bids,
  COUNT(pb.id) FILTER (WHERE pb.status = 'rejected') as rejected_bids,
  COUNT(pb.id) FILTER (WHERE pb.status = 'withdrawn') as withdrawn_bids,
  AVG(pb.bid_amount) FILTER (WHERE pb.status IN ('active', 'accepted')) as avg_bid,
  MIN(pb.bid_amount) FILTER (WHERE pb.status IN ('active', 'accepted')) as min_bid,
  MAX(pb.score) FILTER (WHERE pb.status = 'active') as highest_score
FROM projects p
LEFT JOIN project_bids pb ON pb.project_id = p.id
WHERE p.bidding_enabled = true
GROUP BY p.id;

-- ============================================================
-- VERIFY CREATED TABLES
-- ============================================================
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('project_bids', 'bid_notifications', 'bid_messages')
ORDER BY table_name;
