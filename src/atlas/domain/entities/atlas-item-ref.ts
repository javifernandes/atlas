import { field } from '@ontahi/core';
import { entity } from '@ontahi/core/runtime/server';

export const atlasItemFields = {
  id: field.id(),
  semanticId: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  kind: field.nonEmptyString({ trim: true }),
  status: field.nonEmptyString({ trim: true }),
  parentId: field.nullable(field.id()),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

export const AtlasItemRef = entity.ref('AtlasItem', { fields: atlasItemFields });
