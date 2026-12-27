export const atlasAgentWorkChangedEvent = 'atlas:agent-work-changed';
export const atlasProposalReviewEvent = 'atlas:proposal-review';
export const atlasLocalAgentRunEvent = 'atlas:local-agent-run';

export type AtlasLocalAgentRun = {
  id: string;
  workspaceId: string;
  itemId: string;
  label: string;
};

export const reportAtlasLocalAgentRun = (run: AtlasLocalAgentRun, active: boolean) => {
  globalThis.dispatchEvent(new CustomEvent(atlasLocalAgentRunEvent, { detail: { run, active } }));
};

export const openAtlasProposalReview = (detail: { workspaceId: string; itemId: string; proposalId: string }) => {
  globalThis.dispatchEvent(new CustomEvent(atlasProposalReviewEvent, { detail }));
};

export const notifyAtlasAgentWorkChanged = () => {
  globalThis.dispatchEvent(new Event(atlasAgentWorkChangedEvent));
};
