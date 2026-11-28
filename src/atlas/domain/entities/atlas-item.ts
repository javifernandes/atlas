import { field, graphSchema } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

import { AtlasItemRef, atlasItemFields } from './atlas-item-ref';
import { AtlasPlan } from './atlas-plan';
import type { AtlasCapabilities } from './contracts';
import { AtlasShapingBinding, AtlasSupportBinding, AtlasTypeBinding } from './planning-entities';
import { AtlasSourceRecord, AtlasSourceRevision } from './source-entities';

const AtlasPlanLinkProposalSchema = graphSchema.value('AtlasPlanLinkProposal', {
  itemSemanticId: field.nonEmptyString({ trim: true }),
  patch: field.string(),
  planPath: field.nonEmptyString({ trim: true }),
  planReference: field.nonEmptyString({ trim: true }),
  sourceId: field.nonEmptyString({ trim: true }),
  sourcePath: field.nonEmptyString({ trim: true }),
  status: field.enum(['already-linked', 'proposed']),
});

export const AtlasItem = entity({
  name: 'AtlasItem',
  fields: atlasItemFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'bridge',
    layer: 'atlas',
  },
  uses: {
    capabilities: {} as AtlasCapabilities,
    entities: { AtlasPlan },
  },
  relations: {
    parent: relation.belongsTo(AtlasItemRef, { via: 'parentId' }),
    children: relation.hasMany(AtlasItemRef, { via: 'parentId' }),
    shapingBindings: relation.hasMany(AtlasShapingBinding, { via: 'itemId' }),
    outgoingSupportBindings: relation.hasMany(AtlasSupportBinding, { via: 'sourceItemId' }),
    incomingSupportBindings: relation.hasMany(AtlasSupportBinding, { via: 'targetItemId' }),
    outgoingTypeBindings: relation.hasMany(AtlasTypeBinding, { via: 'sourceItemId' }),
    incomingTypeBindings: relation.hasMany(AtlasTypeBinding, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
  operations: ({ self, entities, operation, app }) => ({
    proposePlanLink: operation({
      input: graphSchema.object({
        item: graphSchema.existingRef(self),
        plan: graphSchema.existingRef(entities.AtlasPlan),
      }),
      output: AtlasPlanLinkProposalSchema,
      *run({ item, plan }) {
        const { after: _after, before: _before, ...proposal } = yield*
          app.runtime.proposals.linkPlanToItem({
            itemSemanticId: item.semanticId,
            planPath: plan.path,
          });

        return proposal;
      },
    }),
  }),
});
