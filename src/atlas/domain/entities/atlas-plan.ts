import { field } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

import { AtlasSourceRecord, AtlasSourceRevision } from './source-entities';

const atlasPlanFields = {
  id: field.id(),
  path: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  status: field.nonEmptyString({ trim: true }),
  parentPlanId: field.nullable(field.id()),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const AtlasPlanRef = entity.ref('AtlasPlan');

export const AtlasPlan = entity({
  name: 'AtlasPlan',
  fields: atlasPlanFields,
  relations: {
    parent: relation.belongsTo(AtlasPlanRef, { via: 'parentPlanId' }),
    children: relation.hasMany(AtlasPlanRef, { via: 'parentPlanId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});
