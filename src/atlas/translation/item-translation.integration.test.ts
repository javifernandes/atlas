// @vitest-environment node

import { createOllamaModelProvider } from "@ontahi/core/runtime/server";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";

import { runAtlasMigrations } from "../persistence/migrations";
import { createAtlasPostgresApplication } from "../persistence/postgres-application";
import { normalizeAtlasSourceRecord } from "../sources/normalized-source";
import { DEFAULT_ATLAS_WORKSPACE_ID } from "../workspace/workspace-access";
import { ATLAS_ITEM_TRANSLATION_RESOURCE } from "./item-translation";

const describePostgres = process.env.ATLAS_POSTGRES_TEST_ENABLED === "1" ? describe : describe.skip;

describePostgres("Atlas Item translation persistence", () => {
  it("isolates published locales across restart, source edits, and a late refresh", async () => {
    const postgres = await new PostgreSqlContainer("postgres:17-alpine").start();
    const newPool = () => new Pool({ connectionString: postgres.getConnectionUri() });
    let pool = newPool();

    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    let releaseReply!: () => void;
    const replyGate = new Promise<void>((resolve) => {
      releaseReply = resolve;
    });
    const model = process.env.ATLAS_TRANSLATION_TEST_OLLAMA_MODEL;
    const reply =
      (fixture: string): typeof fetch =>
      (url, init) =>
        model
          ? fetch(url, init)
          : Promise.resolve(
              Response.json({
                done: true,
                message: { content: JSON.stringify({ markdown: fixture }) },
              }),
            );
    const fetchRequest = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(reply("# Initial translation"))
      .mockImplementationOnce(reply("# Traduction initiale"))
      .mockImplementationOnce(async (url, init) => {
        const response = Promise.all([reply("# Stale translation")(url, init), replyGate]);
        notifyStarted();
        return (await response)[0];
      })
      .mockImplementationOnce(reply("# Current translation"));
    const provider = createOllamaModelProvider({
      model: model ?? "fixture",
      baseUrl: process.env.ATLAS_TRANSLATION_TEST_OLLAMA_URL,
      fetchRequest,
    });

    const subjectId = "translation-test-workspace";
    const versions = [
      "Publicamos el texto.",
      "Validamos el texto antes de publicarlo.",
      "Publicamos solo después de validar y registrar el texto.",
    ];
    let revision = 0;
    const createApplication = () =>
      createAtlasPostgresApplication({
        pool,
        loadProjection: async () => {
          const observedAt = new Date(Date.UTC(2026, 11, 5, 0, revision)).toISOString();
          return {
            observedAt,
            records: [
              normalizeAtlasSourceRecord({
                path: "atlas/items/translation-proof.md",
                source: "atlas",
                sourceRepository: "javifernandes/atlas",
                content: [
                  "---",
                  "id: atlas.translation-proof",
                  "kind: capability",
                  "title: Publicación del contenido",
                  "status: shaping",
                  "---",
                  "",
                  versions[revision],
                ].join("\n"),
              }),
            ],
            sourceRevisions: [
              {
                id: "atlas:markdown:translation-" + revision,
                authority: "markdown",
                revision: "translation-" + revision,
                revisionKind: "git",
                sourceId: "atlas",
                repository: "javifernandes/atlas",
                observedAt,
              },
            ],
            evidenceFailures: [],
            evidenceSourceIds: [],
            observedPullRequests: [],
          };
        },
      });

    try {
      await runAtlasMigrations({ pool });
      await pool.query(
        "INSERT INTO resource_quotas (id, subject_id, resource_id, remaining) VALUES ($1, $2, $3, 4)",
        ["translation-quota", subjectId, ATLAS_ITEM_TRANSLATION_RESOURCE],
      );

      const initial = createApplication();
      await initial.reconcile({ trigger: "bootstrap" });
      const item = await pool.query<{ id: string }>("SELECT id FROM atlas_items");
      expect(item.rows).toHaveLength(1);
      const key = { id: item.rows[0]!.id, locale: "en" };
      const initialTranslation = initial.itemTranslation({ provider, subjectId });
      await expect(initialTranslation.refresh(key)).resolves.toMatchObject({ status: "published" });
      const frenchKey = { ...key, locale: "fr" };
      await expect(initialTranslation.refresh(frenchKey)).resolves.toMatchObject({ status: "published" });
      const french = await initialTranslation.read(frenchKey);
      const readFrenchRow = async () =>
        (await pool.query(
          "SELECT *, xmin::text AS row_version FROM atlas_item_translations WHERE item_id = $1 AND locale = $2",
          [frenchKey.id, frenchKey.locale],
        )).rows;
      const frenchRow = await readFrenchRow();
      expect(frenchRow).toHaveLength(1);

      const first = await initialTranslation.read(key);
      expect(first).toMatchObject({
        freshness: "current",
        published: { value: { markdown: expect.any(String) } },
      });

      await expect(initial.getProjectionNodeTranslations(key.id)).resolves.toEqual([
        { locale: "en", markdown: first.published?.value.markdown, stale: false },
        { locale: "fr", markdown: french.published?.value.markdown, stale: false },
      ]);

      const snapshot = await initial.getProjectionSnapshot();
      const originalNode = snapshot?.nodes.find(node => node.id === key.id);
      expect(originalNode?.markdown).toBeTruthy();
      await pool.query(
        `
        WITH imported AS (
          INSERT INTO atlas_workspace_source_imports (workspace_id, trigger, status, started_at)
          VALUES ($1, 'manual', 'completed', now())
          RETURNING id
        )
        INSERT INTO atlas_workspace_projection_revisions
          (workspace_id, import_id, source_revision_set_hash, snapshot_json, started_at, created_at)
        SELECT $1, id, 'translation-proof', $2, now(), now() FROM imported
        `,
        [
          DEFAULT_ATLAS_WORKSPACE_ID,
          JSON.stringify({
            nodes: [{ ...originalNode, markdown: `${originalNode?.markdown}\nEdición local.` }],
          }),
        ],
      );
      await expect(
        initial.getProjectionNodeTranslations(key.id, DEFAULT_ATLAS_WORKSPACE_ID),
      ).resolves.toEqual([
        { locale: "en", markdown: first.published?.value.markdown, stale: true },
        { locale: "fr", markdown: french.published?.value.markdown, stale: true },
      ]);
      await pool.query(
        "UPDATE atlas_workspace_projection_revisions SET snapshot_json = $2 WHERE workspace_id = $1",
        [
          DEFAULT_ATLAS_WORKSPACE_ID,
          JSON.stringify({ nodes: [{ ...originalNode, sourceRepository: "another/atlas" }] }),
        ],
      );
      await expect(
        initial.getProjectionNodeTranslations(key.id, DEFAULT_ATLAS_WORKSPACE_ID),
      ).resolves.toEqual([]);

      await pool.end();
      pool = newPool();
      const restarted = createApplication();
      const translation = restarted.itemTranslation({ provider, subjectId });
      expect(await translation.read(key)).toEqual(first);

      revision = 1;
      await restarted.reconcile({ trigger: "manual" });
      expect(await translation.read(key)).toEqual({ ...first, freshness: "stale" });
      await expect(restarted.getProjectionNodeTranslations(key.id)).resolves.toEqual([
        { locale: "en", markdown: first.published?.value.markdown, stale: true },
        { locale: "fr", markdown: french.published?.value.markdown, stale: true },
      ]);
      const pending = translation.refresh(key);
      let newer: Awaited<ReturnType<typeof translation.read>>;
      try {
        await Promise.race([started, pending]);
        revision = 2;
        await restarted.reconcile({ trigger: "manual" });
        expect(await translation.read(key)).toEqual({ ...first, freshness: "stale" });
        await expect(translation.refresh(key)).resolves.toMatchObject({ status: "published" });
        newer = await translation.read(key);
        expect(newer.freshness).toBe("current");
        expect(newer.published?.sourceRevision).not.toBe(first.published?.sourceRevision);
      } finally {
        releaseReply();
        await Promise.allSettled([pending]);
      }

      await expect(pending).resolves.toEqual({ status: "stale-source" });
      expect(await translation.read(key)).toEqual(newer);
      await expect(translation.refresh(key)).resolves.toEqual({
        status: "failed",
        reason: "service_resource_quota_exhausted",
      });
      expect(fetchRequest).toHaveBeenCalledTimes(4);
      expect(await translation.read(frenchKey)).toEqual({ ...french, freshness: "stale" });
      expect(await readFrenchRow()).toEqual(frenchRow);
      expect(await translation.read(key)).toEqual(newer);
      await expect(pool.query("SELECT remaining FROM resource_quotas")).resolves.toMatchObject({
        rows: [{ remaining: 0 }],
      });
    } finally {
      try {
        await pool.end();
      } finally {
        await postgres.stop();
      }
    }
  }, 120_000);
});
