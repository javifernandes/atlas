import { createInMemoryDataGraphStorage } from "@ontahi/core";
import {
  createOllamaModelProvider,
  ResourceQuota,
  withServiceResourceQuota,
} from "@ontahi/core/runtime/server";
import { describe, expect, it, vi } from "vitest";

import {
  ATLAS_ITEM_TRANSLATION_RESOURCE,
  createAtlasItemTranslation,
} from "../../translation/item-translation";

describe("declared Atlas Item translation variant", () => {
  it("keeps the published translation across edits, stale replies and quota exhaustion", async () => {
    const model = process.env.ATLAS_TRANSLATION_TEST_OLLAMA_MODEL;
    const fetchRequest = vi.fn<typeof fetch>();
    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    let releaseReply!: () => void;
    const replyGate = new Promise<void>((resolve) => {
      releaseReply = resolve;
    });
    const requestOllama: typeof fetch = (url, init) =>
      model
        ? fetch(url, init)
        : Promise.resolve(
            Response.json({
              done: true,
              message: { content: JSON.stringify({ markdown: "# Published Atlas Item" }) },
            }),
          );

    fetchRequest
      .mockImplementationOnce(requestOllama)
      .mockImplementationOnce(async (url, init) => {
        const response = Promise.all([requestOllama(url, init), replyGate]);
        notifyStarted();
        return (await response)[0];
      })
      .mockImplementation(requestOllama);

    const provider = createOllamaModelProvider({
      model: model ?? "fixture",
      baseUrl: process.env.ATLAS_TRANSLATION_TEST_OLLAMA_URL,
      fetchRequest,
    });
    const resourceId = ATLAS_ITEM_TRANSLATION_RESOURCE;
    const subjectId = "test-workspace";

    const key = { id: "atlas:translation-proof", locale: "en" };
    let original = { revision: "r1", value: "# Ciclo de publicación\n\nPublicamos al final." };
    let published: { sourceRevision: string; value: { markdown: string } } | null = null;
    const variant = createAtlasItemTranslation(provider, {
      load: async (target) =>
        target.id === key.id && target.locale === key.locale
          ? { source: original, published }
          : { source: null, published: null },
      publishIfCurrent: async (target, candidate) => {
        if (
          target.id !== key.id ||
          target.locale !== key.locale ||
          original.revision !== candidate.sourceRevision
        )
          return false;
        published = candidate;
        return true;
      },
    });
    const quotaStorage = createInMemoryDataGraphStorage({
      entities: [ResourceQuota],
      dataset: { ResourceQuota: [{ id: "quota", resourceId, subjectId, remaining: 3 }] },
    });
    const refresh = () =>
      withServiceResourceQuota({ resourceId, subjectId, storage: quotaStorage }, () =>
        variant.refresh(key),
      );

    expect(await variant.read(key)).toEqual({ freshness: "missing", published: null });
    await expect(refresh()).resolves.toMatchObject({ status: "published" });
    const first = (await variant.read(key)).published;
    expect(first).toMatchObject({ sourceRevision: "r1", value: { markdown: expect.any(String) } });

    const pending = refresh();
    try {
      await Promise.race([started, pending]);
      original = {
        revision: "r2",
        value: "# Ciclo de publicación\n\nValidamos los cambios antes de publicar.",
      };
      expect(await variant.read(key)).toEqual({ freshness: "stale", published: first });
    } finally {
      releaseReply();
    }
    await expect(pending).resolves.toEqual({ status: "stale-source" });
    expect(await variant.read(key)).toEqual({ freshness: "stale", published: first });

    await expect(refresh()).resolves.toMatchObject({ status: "published" });
    const second = (await variant.read(key)).published;
    expect(second).toMatchObject({ sourceRevision: "r2" });
    original = {
      revision: "r3",
      value: "# Ciclo de publicación\n\nTambién registramos el resultado.",
    };

    await expect(refresh()).resolves.toEqual({
      status: "failed",
      reason: "service_resource_quota_exhausted",
    });
    expect(fetchRequest).toHaveBeenCalledTimes(3);
    expect(await variant.read(key)).toEqual({ freshness: "stale", published: second });
  }, 120_000);
});
