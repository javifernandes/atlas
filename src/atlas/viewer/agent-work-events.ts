export const atlasAgentWorkChangedEvent = 'atlas:agent-work-changed';

export const notifyAtlasAgentWorkChanged = () => {
  globalThis.dispatchEvent(new Event(atlasAgentWorkChangedEvent));
};
