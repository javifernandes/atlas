import type { Effect } from 'effect';

export type AtlasOutboundChangePublication = {
  branchName: string;
  commitSha: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
};

export type AtlasOutboundChangePublisher = {
  publish(input: {
    baseProviderRevision: string;
    baseRef: string;
    branchName: string;
    content: string;
    repository: string;
    sourcePath: string;
    title: string;
  }): Effect.Effect<AtlasOutboundChangePublication, Error>;
};
