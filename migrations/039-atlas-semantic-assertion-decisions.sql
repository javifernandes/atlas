CREATE TABLE atlas_semantic_assertion_decisions (
  workspace_id uuid NOT NULL REFERENCES atlas_workspaces(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  assertion_digest text NOT NULL,
  assertion jsonb NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('language-contract', 'implementation-choice')),
  rationale text NOT NULL CHECK (length(trim(rationale)) BETWEEN 1 AND 4000),
  decided_by_user_id uuid NOT NULL REFERENCES atlas_auth_users(id) ON DELETE RESTRICT,
  decided_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, item_id, assertion_digest)
);
