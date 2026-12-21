CREATE TABLE atlas_outbound_changes (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES atlas_workspaces(id) ON DELETE CASCADE,
  proposal_id uuid NOT NULL REFERENCES atlas_item_change_proposals(id) ON DELETE RESTRICT,
  item_id text NOT NULL,
  source_id text NOT NULL,
  source_path text NOT NULL,
  repository text NOT NULL,
  base_source_revision_id text NOT NULL,
  base_provider_revision text NOT NULL,
  base_content_hash text NOT NULL,
  proposed_content text NOT NULL,
  status text NOT NULL CHECK (
    status IN ('pending-publication', 'publishing', 'published', 'failed', 'superseded')
  ),
  accepted_by_user_id uuid NOT NULL REFERENCES atlas_auth_users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX atlas_outbound_changes_proposal_uidx
  ON atlas_outbound_changes (proposal_id);

CREATE INDEX atlas_outbound_changes_item_pending_idx
  ON atlas_outbound_changes (workspace_id, item_id, created_at DESC)
  WHERE status = 'pending-publication';
