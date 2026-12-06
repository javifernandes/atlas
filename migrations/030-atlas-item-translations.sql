CREATE TABLE atlas_item_translations (
  id text PRIMARY KEY,
  item_id text NOT NULL REFERENCES atlas_items(id) ON DELETE CASCADE,
  locale text NOT NULL,
  source_revision text NOT NULL,
  markdown text NOT NULL,
  UNIQUE (item_id, locale)
);

CREATE TABLE resource_quotas (
  id text PRIMARY KEY,
  subject_id text NOT NULL,
  resource_id text NOT NULL,
  remaining integer NOT NULL CHECK (remaining >= 0),
  UNIQUE (subject_id, resource_id)
);
