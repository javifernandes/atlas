// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAtlasRequestAccessMock = vi.hoisted(() => vi.fn());
const getAtlasServerApplicationMock = vi.hoisted(() => vi.fn());
const getAtlasReadableWorkspaceForUserMock = vi.hoisted(() => vi.fn());

vi.mock('@/auth/server', () => ({
  getAtlasRequestAccess: getAtlasRequestAccessMock,
}));
vi.mock('@/atlas/server/atlas-composition', () => ({
  getAtlasServerApplication: getAtlasServerApplicationMock,
}));
vi.mock('@/atlas/workspace/workspace-access', () => ({
  getAtlasReadableWorkspaceForUser: getAtlasReadableWorkspaceForUserMock,
}));

import { GET } from './route';

describe('Atlas node content route', () => {
  beforeEach(() => {
    getAtlasRequestAccessMock.mockReset().mockResolvedValue({
      authAvailable: false,
      canRead: true,
      configurationError: null,
      principal: null,
      viewer: null,
      visibility: 'public',
    });
    getAtlasReadableWorkspaceForUserMock.mockReset().mockResolvedValue({
      id: 'workspace-1',
      name: 'Workspace One',
      role: 'owner',
      slug: 'workspace-one',
      visibility: 'private',
    });
    getAtlasServerApplicationMock.mockReset().mockResolvedValue({
      getProjectionSnapshot: vi.fn().mockResolvedValue({
        nodes: [{ id: 'plan:one', markdown: '# Plan one' }],
        documents: [{ id: 'document:one', markdown: '# Document one' }],
      }),
    });
  });

  it('returns one Markdown body without exposing the full snapshot', async () => {
    const response = await GET(
      new Request('http://atlas.test/api/node-content?nodeId=document%3Aone'),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ markdown: '# Document one' });
  });

  it('uses a storage-bounded content projection when available', async () => {
    const getProjectionNodeContent = vi.fn().mockResolvedValue('# Projected node');
    const getProjectionSnapshot = vi.fn();
    getAtlasServerApplicationMock.mockResolvedValue({
      getProjectionNodeContent,
      getProjectionSnapshot,
    });

    const response = await GET(
      new Request('http://atlas.test/api/node-content?nodeId=plan%3Aone'),
    );

    await expect(response.json()).resolves.toEqual({ markdown: '# Projected node' });
    expect(getProjectionNodeContent).toHaveBeenCalledWith('plan:one', undefined);
    expect(getProjectionSnapshot).not.toHaveBeenCalled();
  });

  it('reads public Workspace content for a signed-in nonmember', async () => {
    getAtlasRequestAccessMock.mockResolvedValue({
      authAvailable: true,
      canRead: true,
      configurationError: null,
      principal: null,
      viewer: { id: 'user-1', name: 'User One' },
      visibility: 'private',
    });
    const getProjectionNodeContent = vi.fn().mockResolvedValue('# Workspace node');
    getAtlasReadableWorkspaceForUserMock.mockResolvedValue({
      id: 'workspace-1', role: null, visibility: 'public',
    });
    getAtlasServerApplicationMock.mockResolvedValue({ getProjectionNodeContent });

    const response = await GET(
      new Request(
        'http://atlas.test/api/node-content?nodeId=interaction%3Aone&workspace=workspace-one',
      ),
    );

    await expect(response.json()).resolves.toEqual({ markdown: '# Workspace node' });
    expect(getAtlasReadableWorkspaceForUserMock).toHaveBeenCalledWith('user-1', 'workspace-one');
    expect(getProjectionNodeContent).toHaveBeenCalledWith('interaction:one', 'workspace-1');
  });

  it('requires authentication for a scoped document even in public local mode', async () => {
    const response = await GET(
      new Request('http://atlas.test/api/node-content?nodeId=document%3Aone&workspace=public'),
    );

    expect(response.status).toBe(401);
    expect(getAtlasReadableWorkspaceForUserMock).not.toHaveBeenCalled();
    expect(getAtlasServerApplicationMock).not.toHaveBeenCalled();
  });

  it('does not read content from a Workspace the viewer cannot access', async () => {
    getAtlasRequestAccessMock.mockResolvedValue({
      authAvailable: true,
      canRead: true,
      configurationError: null,
      principal: null,
      viewer: { id: 'user-1', name: 'User One' },
      visibility: 'private',
    });
    getAtlasReadableWorkspaceForUserMock.mockResolvedValue(null);

    const response = await GET(
      new Request(
        'http://atlas.test/api/node-content?nodeId=interaction%3Aone&workspace=other',
      ),
    );

    expect(response.status).toBe(404);
    expect(getAtlasServerApplicationMock).not.toHaveBeenCalled();
  });

  it('returns published translations for the authorized Workspace without caching', async () => {
    getAtlasRequestAccessMock.mockResolvedValue({ canRead: true, viewer: { id: 'user-1' } });
    const translations = [{ locale: 'es', markdown: 'Traducción publicada.', stale: true }];
    const getProjectionNodeTranslations = vi.fn().mockResolvedValue(translations);
    getAtlasServerApplicationMock.mockResolvedValue({ getProjectionNodeTranslations });

    const response = await GET(new Request(
      'http://atlas.test/api/node-content?nodeId=atlas%3Aone&translations=published&workspace=workspace-one',
    ));

    expect(getProjectionNodeTranslations).toHaveBeenCalledWith('atlas:one', 'workspace-1');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    await expect(response.json()).resolves.toEqual({ translations });
  });

  it('rejects anonymous access to a private Atlas', async () => {
    getAtlasRequestAccessMock.mockResolvedValue({
      authAvailable: true,
      canRead: false,
      configurationError: null,
      principal: null,
      viewer: null,
      visibility: 'private',
    });

    const response = await GET(
      new Request('http://atlas.test/api/node-content?nodeId=plan%3Aone'),
    );

    expect(response.status).toBe(401);
    expect(getAtlasServerApplicationMock).not.toHaveBeenCalled();
  });

  it('returns not found for an unknown node', async () => {
    const response = await GET(
      new Request('http://atlas.test/api/node-content?nodeId=missing'),
    );

    expect(response.status).toBe(404);
  });
});
