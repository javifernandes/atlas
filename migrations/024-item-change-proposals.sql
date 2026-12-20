CREATE TABLE atlas_item_change_proposals (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES atlas_workspaces(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  source_record_id text NOT NULL,
  provider_run_id text NOT NULL,
  instruction text NOT NULL,
  selection text,
  summary text NOT NULL,
  base_content text NOT NULL,
  proposed_content text NOT NULL,
  status text NOT NULL CHECK (status IN ('ready', 'discarded', 'accepted', 'superseded')),
  created_at timestamptz NOT NULL,
  resolved_at timestamptz
);

CREATE INDEX atlas_item_change_proposals_item_recent_idx
  ON atlas_item_change_proposals (workspace_id, item_id, created_at DESC);

CREATE UNIQUE INDEX atlas_item_change_proposals_one_ready_per_item_uidx
  ON atlas_item_change_proposals (workspace_id, item_id)
  WHERE status = 'ready';
