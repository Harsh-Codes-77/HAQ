-- ============================================================
-- HOTFIX: Fix bid score trigger for DATE project timelines
-- Run in Supabase SQL Editor against existing databases
-- ============================================================

BEGIN;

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

COMMIT;
