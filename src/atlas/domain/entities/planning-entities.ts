import { field } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

import { AtlasItemRef } from './atlas-item-ref';
import { AtlasPlan } from './atlas-plan';
import { AtlasSourceRecord, AtlasSourceRevision } from './source-entities';

const shapingBindingFields = {
  id: field.id(),
  itemId: field.id(),
  planId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const supportBindingFields = {
  id: field.id(),
  sourceItemId: field.id(),
  targetItemId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const typeBindingFields = {
  id: field.id(),
  sourceItemId: field.id(),
  targetItemId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const planRelationBindingFields = {
  id: field.id(),
  sourcePlanId: field.id(),
  targetPlanId: field.id(),
  kind: field.enum(['follow-up', 'related']),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

export const AtlasShapingBinding = entity({
  name: 'AtlasShapingBinding',
  fields: shapingBindingFields,
  relations: {
    item: relation.belongsTo(AtlasItemRef, { via: 'itemId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasSupportBinding = entity({
  name: 'AtlasSupportBinding',
  fields: supportBindingFields,
  relations: {
    source: relation.belongsTo(AtlasItemRef, { via: 'sourceItemId' }),
    target: relation.belongsTo(AtlasItemRef, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasTypeBinding = entity({
  name: 'AtlasTypeBinding',
  fields: typeBindingFields,
  relations: {
    source: relation.belongsTo(AtlasItemRef, { via: 'sourceItemId' }),
    target: relation.belongsTo(AtlasItemRef, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasPlanRelationBinding = entity({
  name: 'AtlasPlanRelationBinding',
  fields: planRelationBindingFields,
  relations: {
    source: relation.belongsTo(AtlasPlan, { via: 'sourcePlanId' }),
    target: relation.belongsTo(AtlasPlan, { via: 'targetPlanId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});
