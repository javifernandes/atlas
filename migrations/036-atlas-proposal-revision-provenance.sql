ALTER TABLE atlas_item_change_proposal_revisions
  ADD COLUMN predecessor_id uuid REFERENCES atlas_item_change_proposal_revisions(id),
  ADD COLUMN feedback text,
  ADD COLUMN requested_by_user_id text;
