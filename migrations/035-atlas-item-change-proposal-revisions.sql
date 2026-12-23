CREATE TABLE atlas_item_change_proposal_revisions (
  id uuid PRIMARY KEY,
  proposal_id uuid NOT NULL REFERENCES atlas_item_change_proposals(id) ON DELETE CASCADE,
  summary text NOT NULL,
  proposed_content text NOT NULL,
  provider_run_id text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX atlas_item_change_proposal_revisions_proposal_idx
  ON atlas_item_change_proposal_revisions (proposal_id, created_at);

INSERT INTO atlas_item_change_proposal_revisions (
  id, proposal_id, summary, proposed_content, provider_run_id, created_at
)
SELECT id, id, summary, proposed_content, provider_run_id, created_at
FROM atlas_item_change_proposals;

ALTER TABLE atlas_item_change_proposals ADD COLUMN current_revision_id uuid;
UPDATE atlas_item_change_proposals SET current_revision_id = id;
ALTER TABLE atlas_item_change_proposals ALTER COLUMN current_revision_id SET NOT NULL;

ALTER TABLE atlas_outbound_changes ADD COLUMN proposal_revision_id uuid
  REFERENCES atlas_item_change_proposal_revisions(id) ON DELETE RESTRICT;
UPDATE atlas_outbound_changes SET proposal_revision_id = proposal_id;
ALTER TABLE atlas_outbound_changes ALTER COLUMN proposal_revision_id SET NOT NULL;
