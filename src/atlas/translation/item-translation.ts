import { field, graphSchema } from "@ontahi/core";
import {
  createOperationFailure,
  defineDerivedEntityVariant,
  defineDomainOperation,
  defineDomainOperationsForEntity,
  ServiceResourceQuotaExhaustedError,
  type DerivedEntityVariantStorage,
  type ModelProvider,
  withServiceResourceAttempt,
} from "@ontahi/core/runtime/server";
import { Effect } from "effect";

import { AtlasItem } from "../domain/entities/atlas-item";

export const ATLAS_ITEM_TRANSLATION_RESOURCE = "atlas.item.translation";
export type AtlasItemTranslationKey = { id: string; locale: string };
export type AtlasItemTranslationStorage = DerivedEntityVariantStorage<
  AtlasItemTranslationKey,
  string,
  { markdown: string }
>;

export const createAtlasItemTranslation = (
  provider: ModelProvider,
  storage: AtlasItemTranslationStorage,
) => {
  const { translateItem } = defineDomainOperationsForEntity(
    AtlasItem,
    {
      translateItem: defineDomainOperation({
        input: graphSchema.object({ markdown: field.string(), locale: field.string() }),
        run: ({ markdown, locale }) =>
          Effect.tryPromise({
            try: (signal) =>
              withServiceResourceAttempt(
                { resourceId: ATLAS_ITEM_TRANSLATION_RESOURCE, action: "translate" },
                async () => {
                  const result = await provider.generate({
                    instructions:
                      "Translate the supplied Markdown into the requested language. Preserve Markdown formatting.",
                    context: "{}",
                    prompt: JSON.stringify({ locale, markdown }),
                    outputSchema: {
                      type: "object",
                      properties: { markdown: { type: "string" } },
                      required: ["markdown"],
                      additionalProperties: false,
                    },
                    signal,
                  });
                  if (
                    typeof result !== "object" ||
                    result === null ||
                    !("markdown" in result) ||
                    typeof result.markdown !== "string" ||
                    !result.markdown.trim()
                  ) {
                    throw new Error("Ollama did not return translated Markdown.");
                  }
                  return { markdown: result.markdown };
                },
              ),
            catch: (error) =>
              error instanceof ServiceResourceQuotaExhaustedError
                ? createOperationFailure(error.code, error.message)
                : createOperationFailure(
                    "translation_failed",
                    "The translation could not be generated.",
                  ),
          }),
      }),
    },
    { exposure: "server-only", layer: "atlas.translation" },
  );

  return defineDerivedEntityVariant(AtlasItem, {
    derive: translateItem,
    input: (markdown, { locale }) => ({ markdown, locale }),
    storage,
  });
};
