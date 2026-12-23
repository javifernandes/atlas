CREATE TABLE atlas_change_deliveries (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES atlas_workspaces(id) ON DELETE CASCADE,
  outbound_change_id uuid NOT NULL REFERENCES atlas_outbound_changes(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('github', 'git', 'filesystem')),
  mode text NOT NULL CHECK (mode IN ('patch', 'filesystem-apply', 'git-commit', 'pull-request')),
  status text NOT NULL CHECK (
    status IN (
      'requested', 'publishing', 'published', 'failed', 'reviewing',
      'merged', 'closed', 'applied', 'confirmed'
    )
  ),
  external_kind text CHECK (external_kind IN ('patch', 'file', 'commit', 'pull-request')),
  external_id text,
  external_url text,
  provider_revision text,
  metadata_json text NOT NULL DEFAULT '{}',
  error text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX atlas_change_deliveries_outbound_mode_uidx
  ON atlas_change_deliveries (outbound_change_id, provider, mode);

CREATE INDEX atlas_change_deliveries_item_idx
  ON atlas_change_deliveries (workspace_id, item_id, created_at DESC);

CREATE TABLE atlas_change_delivery_events (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES atlas_workspaces(id) ON DELETE CASCADE,
  delivery_id uuid NOT NULL REFERENCES atlas_change_deliveries(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (
    type IN (
      'requested', 'publishing', 'published', 'failed', 'reviewing',
      'merged', 'closed', 'applied', 'confirmed'
    )
  ),
  data_json text NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL
);

CREATE INDEX atlas_change_delivery_events_delivery_idx
  ON atlas_change_delivery_events (delivery_id, occurred_at ASC);

INSERT INTO atlas_change_deliveries (
  id,
  workspace_id,
  outbound_change_id,
  item_id,
  provider,
  mode,
  status,
  external_kind,
  external_id,
  external_url,
  provider_revision,
  metadata_json,
  error,
  created_at,
  updated_at
)
SELECT
  gen_random_uuid(),
  workspace_id,
  id,
  item_id,
  'github',
  'pull-request',
  CASE status
    WHEN 'publishing' THEN 'publishing'
    WHEN 'published' THEN 'published'
    WHEN 'failed' THEN 'failed'
    ELSE 'requested'
  END,
  CASE WHEN pull_request_number IS NOT NULL THEN 'pull-request' END,
  pull_request_number::text,
  pull_request_url,
  commit_sha,
  json_build_object(
    'branchName', branch_name,
    'readyForReview', false,
    'migratedFromOutboundChange', true
  )::text,
  publication_error,
  created_at,
  updated_at
FROM atlas_outbound_changes
WHERE status IN ('publishing', 'published', 'failed');

INSERT INTO atlas_change_delivery_events (
  id,
  workspace_id,
  delivery_id,
  type,
  data_json,
  occurred_at
)
SELECT
  gen_random_uuid(),
  workspace_id,
  id,
  status,
  json_build_object(
    'externalKind', external_kind,
    'externalId', external_id,
    'externalUrl', external_url,
    'migrated', true
  )::text,
  updated_at
FROM atlas_change_deliveries;
