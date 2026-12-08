import { fullMarkdownModalTabs, type FullMarkdownModalTab } from '../detail/detail-tabs';

export const defaultFullMarkdownModalTab: FullMarkdownModalTab = 'overview';

const isFullMarkdownModalTab = (value: string | null): value is FullMarkdownModalTab =>
  fullMarkdownModalTabs.some(tab => tab === value);

export type AtlasView = 'board' | 'map' | 'sessions';

type AtlasRouteState = {
  fullNodeId: string | null;
  fullNodeTab: FullMarkdownModalTab;
  selectedNodeId: string | null;
};

const emptyRouteState: AtlasRouteState = {
  fullNodeId: null,
  fullNodeTab: defaultFullMarkdownModalTab,
  selectedNodeId: null,
};

export const readAtlasRouteState = (): AtlasRouteState => {
  if (typeof globalThis.window === 'undefined') {
    return emptyRouteState;
  }

  const searchParams = new URL(globalThis.location.href).searchParams;
  const fullNodeId = searchParams.get('full');
  const requestedFullNodeTab = searchParams.get('section');

  return {
    fullNodeId,
    fullNodeTab:
      fullNodeId && isFullMarkdownModalTab(requestedFullNodeTab)
        ? requestedFullNodeTab
        : defaultFullMarkdownModalTab,
    selectedNodeId: searchParams.get('node'),
  };
};

export const readAtlasView = (): AtlasView => {
  if (typeof globalThis.window === 'undefined') return 'map';

  const requestedView = new URL(globalThis.location.href).searchParams.get('view');
  return requestedView === 'board' || requestedView === 'sessions' ? requestedView : 'map';
};

export const getAtlasRouteUrl = (state: AtlasRouteState) => {
  const nextUrl = new URL(
    typeof globalThis.window === 'undefined' ? 'http://atlas.local/' : globalThis.location.href,
  );

  if (state.selectedNodeId) {
    nextUrl.searchParams.set('node', state.selectedNodeId);
  } else {
    nextUrl.searchParams.delete('node');
  }

  if (state.fullNodeId) {
    nextUrl.searchParams.set('full', state.fullNodeId);
  } else {
    nextUrl.searchParams.delete('full');
  }

  if (state.fullNodeId && state.fullNodeTab !== defaultFullMarkdownModalTab) {
    nextUrl.searchParams.set('section', state.fullNodeTab);
  } else {
    nextUrl.searchParams.delete('section');
  }

  return nextUrl;
};

export const getAtlasRouteHref = (state: AtlasRouteState) => {
  const nextUrl = getAtlasRouteUrl(state);

  return `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
};

export const writeAtlasRouteState = (state: AtlasRouteState, mode: 'push' | 'replace' = 'push') => {
  if (typeof globalThis.window === 'undefined') {
    return;
  }

  const nextUrl = getAtlasRouteUrl(state);

  const currentPath = `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`;
  const nextPath = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;

  if (currentPath === nextPath) {
    return;
  }

  const historyMethod = mode === 'replace' ? 'replaceState' : 'pushState';
  globalThis.history[historyMethod]({ atlas: true }, '', nextUrl);
};
