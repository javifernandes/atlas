import { field } from "@ontahi/core";
import { entity } from "@ontahi/core/runtime/server";

export const AtlasItemTranslation = entity({
  name: "AtlasItemTranslation",
  fields: {
    id: field.id(),
    itemId: field.id(),
    locale: field.nonEmptyString(),
    sourceRevision: field.string(),
    markdown: field.string(),
  },
});
