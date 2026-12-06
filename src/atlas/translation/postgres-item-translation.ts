import { createPostgresDataGraphRuntime, postgresMapping } from "@ontahi/postgres/data-graph";
import { Effect } from "effect";
import type { Pool } from "pg";

import { AtlasItemTranslation } from "./item-translation-entity";
import type { AtlasItemTranslationStorage } from "./item-translation";

const mapping = postgresMapping({
  entity: AtlasItemTranslation,
  table: "atlas_item_translations",
  columns: {
    id: "id",
    itemId: "item_id",
    locale: "locale",
    sourceRevision: "source_revision",
    markdown: "markdown",
  },
});

export const createPostgresAtlasItemTranslationStorage = (
  pool: Pick<Pool, "connect" | "query">,
): AtlasItemTranslationStorage => ({
  async load({ id, locale }) {
    const result = await pool.query<{
      content: string;
      content_hash: string;
      source_revision: string | null;
      markdown: string | null;
    }>(
      `
      SELECT record.content, record.content_hash, translation.source_revision, translation.markdown
      FROM atlas_items AS item
      JOIN atlas_source_records AS record ON record.id = item.source_record_id
      LEFT JOIN atlas_item_translations AS translation
        ON translation.item_id = item.id AND translation.locale = $2
      WHERE item.id = $1
    `,
      [id, locale],
    );
    const row = result.rows[0];
    return {
      source: row ? { revision: row.content_hash, value: row.content } : null,
      published:
        row?.source_revision != null && row.markdown != null
          ? { sourceRevision: row.source_revision, value: { markdown: row.markdown } }
          : null,
    };
  },

  async publishIfCurrent({ id, locale }, candidate) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Match reconciliation's lock order: source record first, then its Item.
      const source = await client.query<{ id: string; content_hash: string }>(
        `
        SELECT record.id, record.content_hash
        FROM atlas_items AS item
        JOIN atlas_source_records AS record ON record.id = item.source_record_id
        WHERE item.id = $1
        FOR UPDATE OF record
      `,
        [id],
      );
      const record = source.rows[0];
      const boundItem =
        record?.content_hash === candidate.sourceRevision
          ? await client.query(
              "SELECT id FROM atlas_items WHERE id = $1 AND source_record_id = $2 FOR UPDATE",
              [id, record.id],
            )
          : null;
      if (!boundItem?.rowCount) {
        await client.query("ROLLBACK");
        return false;
      }

      const runtime = createPostgresDataGraphRuntime({ pool: client, mappings: [mapping] });
      await Effect.runPromise(
        runtime.runCommand({
          kind: "command",
          operation: "upsert",
          root: AtlasItemTranslation,
          selection: { kind: "none" },
          upsert: { conflictOn: ["itemId", "locale"], strategy: "merge" },
          payload: {
            id: JSON.stringify([id, locale]),
            itemId: id,
            locale,
            sourceRevision: candidate.sourceRevision,
            markdown: candidate.value.markdown,
          },
        }),
      );
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
});

export const listPublishedAtlasItemTranslations = async (
  pool: Pick<Pool, "query">,
  itemId: string,
  source: { path: string; repository: string | null; revision: string },
) => {
  // A semantic Item ID can occur in multiple Workspaces. Only share variants
  // for the same source file. Freshness follows the Workspace's visible original.
  const result = await pool.query<{ locale: string; markdown: string; stale: boolean }>(
    `
    SELECT translation.locale, translation.markdown,
      translation.source_revision <> $3 AS stale
    FROM atlas_item_translations AS translation
    JOIN atlas_items AS item ON item.id = translation.item_id
    JOIN atlas_source_records AS record ON record.id = item.source_record_id
    JOIN atlas_source_revisions AS revision ON revision.id = record.source_revision_id
    WHERE item.id = $1 AND record.source_path = $2
      AND lower(revision.repository) IS NOT DISTINCT FROM lower($4::text)
    ORDER BY translation.locale
    `,
    [itemId, source.path, source.revision, source.repository],
  );
  return result.rows;
};
