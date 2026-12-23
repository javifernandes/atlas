ALTER TABLE atlas_outbound_changes
  ADD COLUMN branch_name text,
  ADD COLUMN commit_sha text,
  ADD COLUMN pull_request_number integer,
  ADD COLUMN pull_request_url text,
  ADD COLUMN publication_error text;

CREATE INDEX atlas_outbound_changes_item_publication_idx
  ON atlas_outbound_changes (workspace_id, item_id, created_at DESC);
