import type { PostgresDataGraphMappingOverrides } from '@ontahi/postgres/data-graph';

export const atlasPostgresMappingOverrides = {
  AtlasItemTranslation: { table: 'atlas_item_translations' },
  ResourceQuota: { table: 'resource_quotas' },
  AtlasUser: { table: 'atlas_auth_users' },
  AtlasAuthAccount: { table: 'atlas_auth_accounts' },
  AtlasWorkspace: { table: 'atlas_workspaces' },
  AtlasWorkspaceMembership: { table: 'atlas_workspace_memberships' },
  AtlasWorkspaceInvitation: { table: 'atlas_workspace_invitations' },
  AtlasWorkspaceSource: { table: 'atlas_workspace_sources' },
  AtlasWorkspaceContributor: { table: 'atlas_workspace_contributors' },
  AtlasWorkspaceSourceImport: { table: 'atlas_workspace_source_imports' },
  AtlasWorkspaceProjectionRevision: { table: 'atlas_workspace_projection_revisions' },
  AtlasWorkspaceModelConnection: { table: 'atlas_workspace_model_connections' },
  AtlasItemChangeProposal: { table: 'atlas_item_change_proposals' },
  AtlasOutboundChange: { table: 'atlas_outbound_changes' },
  AtlasExecutionStream: { table: 'atlas_execution_streams' },
  AtlasExecutionStreamActivity: { table: 'atlas_execution_stream_activities' },
  AtlasExecutionStreamRoot: { table: 'atlas_execution_stream_roots' },
  AtlasTypeBinding: { table: 'atlas_type_bindings' },
  AtlasSourceChangeSet: { table: 'atlas_source_change_sets' },
  AtlasSourceChangeSetApplication: { table: 'atlas_source_change_set_applications' },
} satisfies PostgresDataGraphMappingOverrides;
