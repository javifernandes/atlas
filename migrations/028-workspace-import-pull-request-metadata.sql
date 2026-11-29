ALTER TABLE atlas_workspace_source_imports
  ADD COLUMN pull_request_title text,
  ADD COLUMN pull_request_author_avatar_url text;

UPDATE atlas_workspace_source_imports AS import
SET
  pull_request_title = pr.title,
  pull_request_author_avatar_url = pr.author_avatar_url
FROM pull_requests AS pr
WHERE import.trigger = 'pull-request'
  AND pr.id = 'github:' || lower(import.repository) || '#' || import.pull_request_number::text;
