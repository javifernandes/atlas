import { entity, relation } from '@ontahi/core/runtime/server';

import { AtlasExecutionStream } from './atlas-execution-stream';
import { AtlasPlan } from './atlas-plan';
import { atlasExecutionStreamActivityFields, atlasExecutionStreamRootFields } from './execution-entity-refs';

const PullRequestRef = entity.ref('PullRequest');

export const AtlasExecutionStreamRoot = entity({
  name: 'AtlasExecutionStreamRoot',
  fields: atlasExecutionStreamRootFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    stream: relation.belongsTo(AtlasExecutionStream, { via: 'streamId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
  },
});

export const AtlasExecutionStreamActivity = entity({
  name: 'AtlasExecutionStreamActivity',
  fields: atlasExecutionStreamActivityFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    stream: relation.belongsTo(AtlasExecutionStream, { via: 'streamId' }),
    pullRequest: relation.belongsTo(PullRequestRef, { via: 'pullRequestId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
  },
});
