'use client';

import { defineClientDomainOperation, defineClientEntity } from '@ontahi/core';

import {
  AtlasWorkspaceAcceptItemChangeProposalInputSchema,
  AtlasWorkspaceAcceptItemChangeProposalOutputSchema,
  AtlasWorkspaceProposeItemChangeInputSchema,
  AtlasWorkspaceProposeItemChangeOutputSchema,
  AtlasWorkspaceDiscardItemChangeProposalInputSchema,
  AtlasWorkspaceDiscardItemChangeProposalOutputSchema,
  AtlasWorkspacePublishOutboundChangeInputSchema,
  AtlasWorkspacePublishOutboundChangeOutputSchema,
  RequestProposalRevisionInput,
  RequestProposalRevisionOutput,
  requestProposalRevisionTaskId,
} from '../model/workspace-agent-run';

export const AtlasItemChangeProposalClient = defineClientEntity('AtlasItemChangeProposal', {
  domainOperations: {
    requestRevision: defineClientDomainOperation({
      authority: 'server',
      exposure: 'bridge',
      bridge: {},
      receiver: {
        kind: 'input',
        path: 'proposal',
        entityName: 'AtlasItemChangeProposal',
        participant: 'ref',
        requirement: 'portable',
        source: 'declaration',
      },
      input: RequestProposalRevisionInput,
      output: RequestProposalRevisionOutput,
      durable: {
        runtime: 'in-process',
        taskId: requestProposalRevisionTaskId,
        finalOutput: RequestProposalRevisionOutput,
      },
    }),
  },
});

export const AtlasWorkspaceAgentClient = defineClientEntity('AtlasWorkspace', {
  domainOperations: {
    acceptItemChangeProposal: defineClientDomainOperation({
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
      input: AtlasWorkspaceAcceptItemChangeProposalInputSchema,
      output: AtlasWorkspaceAcceptItemChangeProposalOutputSchema,
    }),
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
    publishOutboundChange: defineClientDomainOperation({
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
      input: AtlasWorkspacePublishOutboundChangeInputSchema,
      output: AtlasWorkspacePublishOutboundChangeOutputSchema,
    }),
  },
});
