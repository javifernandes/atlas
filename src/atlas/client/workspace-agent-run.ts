'use client';

import { defineClientDomainOperation, defineClientEntity } from '@ontahi/core';

import {
  AtlasWorkspaceProposeItemChangeInputSchema,
  AtlasWorkspaceProposeItemChangeOutputSchema,
} from '../model/workspace-agent-run';

export const AtlasWorkspaceAgentClient = defineClientEntity('AtlasWorkspace', {
  domainOperations: {
    proposeItemChange: defineClientDomainOperation({
      authority: 'server',
      exposure: 'bridge',
      bridge: {},
      receiver: {
        kind: 'input',
        path: 'workspace',
        entityName: 'AtlasWorkspace',
        participant: 'ref',
        requirement: 'portable',
        source: 'declaration',
      },
      input: AtlasWorkspaceProposeItemChangeInputSchema,
      output: AtlasWorkspaceProposeItemChangeOutputSchema,
      durable: {
        runtime: 'in-process',
        taskId: 'atlas.workspace.propose-item-change',
        finalOutput: AtlasWorkspaceProposeItemChangeOutputSchema,
      },
    }),
  },
});
