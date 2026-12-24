-- Recover the delivery state for PR merges received before lifecycle tracking.
WITH observed_merges AS (
  SELECT DISTINCT ON (delivery.id)
    delivery.id,
    source_import.trigger_revision AS merge_revision,
    source_import.status = 'completed'
      AND source_import.observed_revision IS NOT DISTINCT FROM source_import.trigger_revision AS applied,
    COALESCE(source_import.completed_at, source_import.started_at) AS observed_at
  FROM atlas_change_deliveries AS delivery
  JOIN atlas_outbound_changes AS outbound ON outbound.id = delivery.outbound_change_id
  JOIN atlas_workspace_source_imports AS source_import
    ON source_import.workspace_id = outbound.workspace_id
    AND lower(source_import.repository) = lower(outbound.repository)
    AND source_import.pull_request_number = outbound.pull_request_number
  WHERE delivery.provider = 'github'
    AND delivery.mode = 'pull-request'
    AND delivery.status IN ('published', 'reviewing', 'merged')
    AND source_import.trigger = 'pull-request'
    AND source_import.trigger_revision IS NOT NULL
  ORDER BY delivery.id, applied DESC, source_import.started_at DESC
)
UPDATE atlas_change_deliveries AS delivery
SET status = CASE WHEN observed_merges.applied THEN 'applied' ELSE 'merged' END,
    provider_revision = observed_merges.merge_revision,
    updated_at = GREATEST(delivery.updated_at, observed_merges.observed_at),
    error = NULL
FROM observed_merges
WHERE delivery.id = observed_merges.id;

CREATE FUNCTION atlas_apply_imported_change_deliveries() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE atlas_change_deliveries AS delivery
  SET status = 'applied', updated_at = NEW.completed_at
  FROM atlas_outbound_changes AS outbound
  WHERE outbound.id = delivery.outbound_change_id
    AND outbound.workspace_id = NEW.workspace_id
    AND delivery.provider = 'github'
    AND delivery.mode = 'pull-request'
    AND delivery.status = 'merged'
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(NEW.source_revisions_json::jsonb) AS revision
      WHERE revision->>'sourceId' = outbound.source_id
        AND (revision->>'revision' = delivery.provider_revision
          OR (revision->'mergeAncestors') ? delivery.provider_revision)
    );
  RETURN NEW;
END;
$$;

CREATE TRIGGER atlas_workspace_import_applies_change_deliveries
AFTER INSERT OR UPDATE OF status ON atlas_workspace_source_imports
FOR EACH ROW WHEN (NEW.status = 'completed' AND NEW.completed_at IS NOT NULL)
EXECUTE FUNCTION atlas_apply_imported_change_deliveries();
