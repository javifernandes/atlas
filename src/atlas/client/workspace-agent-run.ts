'use client';

import { defineClientDomainOperation, defineClientEntity } from '@ontahi/core';

import {
  AtlasWorkspaceProposeItemChangeInputSchema,
  AtlasWorkspaceProposeItemChangeOutputSchema,
  AtlasWorkspaceDiscardItemChangeProposalInputSchema,
  AtlasWorkspaceDiscardItemChangeProposalOutputSchema,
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
    discardItemChangeProposal: defineClientDomainOperation({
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
      input: AtlasWorkspaceDiscardItemChangeProposalInputSchema,
      output: AtlasWorkspaceDiscardItemChangeProposalOutputSchema,
    }),
  },
});
