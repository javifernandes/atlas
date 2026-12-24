import type { Effect } from 'effect';

export type AtlasChangeDeliveryReceipt = {
  provider: 'github' | 'git' | 'filesystem';
  mode: 'patch' | 'filesystem-apply' | 'git-commit' | 'pull-request';
  providerRevision: string | null;
  externalRef: {
    kind: 'patch' | 'file' | 'commit' | 'pull-request';
    id: string | null;
    url: string | null;
  } | null;
  metadata: Record<string, string | number | boolean | null>;
};

export type AtlasChangeDeliveryPublisher = {
  readOpenPullRequest?(input: {
    repository: string;
    branchName: string;
    pullRequestNumber: number;
    sourcePath: string;
  }): Effect.Effect<{ head: string; content: string }, Error>;
  publish(input: {
    baseProviderRevision: string;
    baseRef: string;
    branchName: string;
    content: string;
    repository: string;
    sourcePath: string;
    title: string;
    existingPullRequestNumber?: number;
    changeId?: string;
  }): Effect.Effect<AtlasChangeDeliveryReceipt, Error>;
};
