'use client';

import { defineClientDomainOperation, defineClientEntity } from '@ontahi/core';

import {
  AtlasWorkspaceStartPlanAgentInputSchema,
  AtlasWorkspaceStartPlanAgentOutputSchema,
} from '../model/workspace-agent-run';

export const AtlasWorkspaceAgentClient = defineClientEntity('AtlasWorkspace', {
  domainOperations: {
    startPlanAgent: defineClientDomainOperation({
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
      input: AtlasWorkspaceStartPlanAgentInputSchema,
      output: AtlasWorkspaceStartPlanAgentOutputSchema,
      durable: {
        runtime: 'in-process',
        taskId: 'atlas.workspace.start-plan-agent',
        finalOutput: AtlasWorkspaceStartPlanAgentOutputSchema,
      },
    }),
  },
});
