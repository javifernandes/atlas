DROP INDEX atlas_item_change_proposals_one_ready_per_item_uidx;

ALTER TABLE atlas_item_change_proposals
  ADD COLUMN anchor_type text NOT NULL DEFAULT 'item'
    CHECK (anchor_type IN ('item', 'block', 'text_range')),
  ADD COLUMN anchor_key text,
  ADD COLUMN anchor_metadata_json text NOT NULL DEFAULT '{}';

CREATE INDEX atlas_item_change_proposals_anchor_recent_idx
  ON atlas_item_change_proposals (workspace_id, item_id, anchor_type, anchor_key, created_at DESC)
  WHERE status = 'ready';
