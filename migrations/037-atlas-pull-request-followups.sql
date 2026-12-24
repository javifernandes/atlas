ALTER TABLE atlas_item_change_proposals
  ADD COLUMN followup_of_change_id uuid REFERENCES atlas_outbound_changes(id) ON DELETE NO ACTION;
