import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PlanWorkstreamExplorer } from './atlas-explorer';

import { ThemeProvider } from '@/components/theme-provider';
import type {
  PlanWorkstreamNode,
  PlanWorkstreamSnapshot,
} from '@/atlas/model/snapshot';

const createNode = (
  id: string,
  input: {
    kind?: PlanWorkstreamNode['kind'];
    markdown: string;
    semanticId: string;
    shortTitle: string;
    statusGroup?: PlanWorkstreamNode['statusGroup'];
    summary?: string;
    workClassification?: PlanWorkstreamNode['workClassification'];
  },
): PlanWorkstreamNode => ({
  id,
  kind: input.kind ?? 'system-primitive',
  title: input.shortTitle,
  shortTitle: input.shortTitle,
  statusGroup: input.statusGroup ?? 'current',
  status: input.statusGroup ?? 'current',
  territory: 'Test Territory',
  path: `atlas/items/${id}.md`,
  semanticId: input.semanticId,
  markdown: input.markdown,
  summary: input.summary,
  workClassification: input.workClassification,
  sections: [],
  relatedCount: 0,
  candidateCount: 0,
});

const snapshot: PlanWorkstreamSnapshot = {
  generatedAt: '2026-07-15T00:00:00.000Z',
  metrics: [],
  territories: [],
  nodes: [
    createNode('parent-item', {
      kind: 'territory',
      semanticId: 'parent-item',
      shortTitle: 'Parent Item',
      markdown: 'Parent Item overview text.',
      summary: 'Parent Item summary.',
    }),
    createNode('item-a', {
      semanticId: 'item-a',
      shortTitle: 'Item A',
      markdown: 'Item A overview text.',
      summary: 'Item A summary.',
    }),
    createNode('item-b', {
      kind: 'plan',
      semanticId: 'item-b',
      shortTitle: 'Item B',
      statusGroup: 'next',
      markdown: 'Item B overview text. [[atlas:item-a|Back to item A]]',
      summary: 'Item B summary.',
      workClassification: {
        nature: 'refactor',
        impactScopes: ['internal', 'public-surface'],
        compatibility: 'migration-required',
      },
    }),
    createNode('item-c', {
      semanticId: 'item-c',
      shortTitle: 'Item C',
      markdown: 'Item C overview text.',
      summary: 'Item C summary.',
    }),
    createNode('item-d', {
      semanticId: 'item-d',
      shortTitle: 'Item D',
      markdown: 'Item D overview text.',
      summary: 'Item D summary.',
    }),
    createNode('wrapped-list-item', {
      kind: 'plan',
      semanticId: 'wrapped-list-item',
      shortTitle: 'Wrapped List Item',
      markdown: `## Execution Slices

### Slice 0

- [x] Record the high-level entity, operation, relation, storage, and codegen
      inventory.
- [ ] Classify every graph API entry as an entity, relation, view, or
      compatibility alias.

1. Compare the semantic
   vocabulary.

- Preserve the reflected
  metadata.`,
    }),
  ],
  edges: [
    {
      id: 'parent-item-to-item-a',
      from: 'parent-item',
      to: 'item-a',
      kind: 'contains',
    },
    {
      id: 'item-a-to-item-b',
      from: 'item-a',
      to: 'item-b',
      kind: 'shaped-by',
    },
    {
      id: 'item-a-to-item-c',
      from: 'item-a',
      to: 'item-c',
      kind: 'supports',
    },
    {
      id: 'item-a-to-item-d',
      from: 'item-a',
      to: 'item-d',
      kind: 'related',
    },
    {
      id: 'item-a-type-of-item-d',
      from: 'item-a',
      to: 'item-d',
      kind: 'type-of',
    },
  ],
};

const renderExplorer = ({
  isAuthenticated = true,
  value = snapshot,
  workspaceSlug,
}: {
  isAuthenticated?: boolean;
  value?: PlanWorkstreamSnapshot;
  workspaceSlug?: string;
} = {}) =>
  render(
    <ThemeProvider forcedTheme='dark'>
      <PlanWorkstreamExplorer
        isAuthenticated={isAuthenticated}
        snapshot={value}
        workspaceSlug={workspaceSlug}
      />
    </ThemeProvider>,
  );

describe('PlanWorkstreamExplorer', () => {
  it('opens a new full-detail item on overview and restores the previous item tab when returning', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();

    renderExplorer();

    let dialog = screen.getByRole('dialog');
    const detailTitle = within(dialog).getByRole('heading', { name: 'Item A' });
    const contentViewport = dialog.querySelector('#full-detail-content-scroll');

    expect(contentViewport).not.toBeNull();
    if (!contentViewport) throw new Error('Expected the detail content viewport.');
    expect(
      within(dialog).queryByRole('scrollbar', { name: 'Detail reading position' }),
    ).not.toBeInTheDocument();
    expect(contentViewport).toHaveClass('[scrollbar-width:none]');
    Object.defineProperties(contentViewport, {
      clientHeight: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 800 },
    });
    fireEvent.scroll(contentViewport);
    expect(
      within(dialog).getByRole('scrollbar', { name: 'Detail reading position' }),
    ).toHaveAttribute('aria-valuenow', '0');
    expect(
      within(dialog).getByRole('navigation', { name: 'Detail sections' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Item A overview text.')).toBeInTheDocument();

    const evolutionLink = within(dialog).getByRole('link', { name: 'evolution' });
    expect(evolutionLink).toHaveAttribute(
      'href',
      '/internal/plans?full=item-a&section=evolution',
    );

    await user.click(evolutionLink);
    expect(globalThis.location.search).toBe('?full=item-a&section=evolution');
    expect(within(dialog).queryByText('Item A overview text.')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Item C' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Item D' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('link', { name: 'context' }));
    expect(globalThis.location.search).toBe('?full=item-a&section=context');
    expect(within(dialog).getAllByRole('button', { name: 'Parent Item' })).toHaveLength(1);
    expect(
      within(dialog).queryByRole('button', { name: /contained by\s*Parent Item/ }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /supports\s*Item C/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /related\s*Item D/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Type' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /type of\s*Item D/ })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('link', { name: 'evolution' }));

    expect(document.querySelector('#full-detail-content-scroll')).toHaveClass('overflow-y-auto');
    expect(document.querySelector('#full-detail-content-scroll')).not.toHaveClass(
      'lg:overflow-hidden',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Item B' }));

    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Item B overview text/)).toBeInTheDocument();
    const classification = within(dialog).getByLabelText('Work classification');
    expect(within(classification).getByText('refactor')).toBeInTheDocument();
    expect(within(classification).getByText('internal')).toBeInTheDocument();
    expect(within(classification).getByText('public-surface')).toBeInTheDocument();
    expect(within(classification).getByText('migration-required')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Back to item A' }));

    dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText('Item A overview text.')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Item B summary.')).toBeInTheDocument();
    expect(new URLSearchParams(globalThis.location.search).get('full')).toBe('item-a');
    expect(new URLSearchParams(globalThis.location.search).get('section')).toBe('evolution');
  });

  it('opens a directly linked full-detail section', () => {
    globalThis.history.replaceState(
      {},
      '',
      '/internal/plans?full=item-a&section=context',
    );

    renderExplorer();

    const dialog = screen.getByRole('dialog');
    const contextLink = within(dialog).getByRole('link', { name: 'context' });

    expect(contextLink).toHaveAttribute('aria-current', 'page');
    expect(within(dialog).queryByText('Item A overview text.')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /supports\s*Item C/ })).toBeInTheDocument();
  });

  it('copies a permalink to the open full-detail section', async () => {
    globalThis.history.replaceState(
      {},
      '',
      '/internal/plans?node=item-a&full=item-a&section=context',
    );
    const user = userEvent.setup();

    renderExplorer();
    await user.click(screen.getByRole('button', { name: 'Copy permalink' }));

    expect(await globalThis.navigator.clipboard.readText()).toBe(
      'http://localhost:3000/internal/plans?node=item-a&full=item-a&section=context',
    );
    expect(screen.getByRole('button', { name: 'Permalink copied' })).toBeInTheDocument();
  });

  it('copies the source file path from the Source section', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a&section=source');
    const user = userEvent.setup();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              sourcePath: 'atlas/items/spec-workstream-atlas/item-a.md',
              sourceRepository: 'javifernandes/atlas',
              sourceRevision: 'abc123',
              sourceRevisionKind: 'git',
            }
          : node,
      ),
    };

    renderExplorer({ value });
    await user.click(screen.getByRole('button', { name: 'Copy source file path' }));

    expect(await globalThis.navigator.clipboard.readText()).toBe(
      'atlas/items/spec-workstream-atlas/item-a.md',
    );
    expect(screen.getByRole('button', { name: 'Source file path copied' })).toBeInTheDocument();
  });

  it('renders resolved source relationships as human-readable navigation', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a&section=source');
    const user = userEvent.setup();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node => {
        if (node.id === 'item-a') {
          return {
            ...node,
            markdown: `---
Supports:
  - item-c
RelatedPlans:
  - ontahi://plans/118-selection-language-editor
---
Item A overview text.`,
          };
        }

        if (node.id === 'item-b') {
          return {
            ...node,
            path: 'ontahi://plans/118-selection-language-editor',
            sourceId: 'ontahi',
          };
        }

        return node;
      }),
    };

    renderExplorer({ value });
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByRole('button', { name: 'Item C' })).toHaveAttribute(
      'title',
      'item-c',
    );
    expect(within(dialog).getByRole('button', { name: /Item B/ })).toHaveTextContent('ONT-118');
    expect(
      within(dialog).queryByText('ontahi://plans/118-selection-language-editor'),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Item C' }));
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Item C' }),
    ).toBeInTheDocument();
  });

  it('syntax-highlights TypeScript code blocks with theme-aware tokens', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `\`\`\`ts
const selection: Selection = Selection.references(Book, refs);
\`\`\``,
            }
          : node,
      ),
    };

    const { container } = renderExplorer({ value });

    expect(screen.getByText('TS')).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelectorAll('.shiki span[style*="--shiki-dark"]')).not.toHaveLength(0);
    });
  });

  it('offers full detail for a source-backed node with an Atlas loading state', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-b');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-b' ? { ...node, markdown: undefined } : node,
      ),
    };

    renderExplorer({ value });

    const loading = screen.getByRole('status', { name: 'Loading Item B' });
    expect(within(loading).getByText('Loading source')).toBeInTheDocument();
    expect(within(loading).getByText('Item B')).toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it('requests source content from the active Workspace projection', async () => {
    globalThis.history.replaceState({}, '', '/w/atlas?full=item-b');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-b' ? { ...node, markdown: undefined } : node,
      ),
    };

    renderExplorer({ value, workspaceSlug: 'atlas' });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/node-content?nodeId=item-b&workspace=atlas',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      ),
    );
    fetchMock.mockRestore();
  });

  it('switches between published translations and the original Item', async () => {
    globalThis.history.replaceState({}, '', '/w/atlas?full=atlas%3Atranslation-proof');
    const user = userEvent.setup();
    const node = createNode('atlas:translation-proof', {
      markdown: '---\nlang: en\n---\nOriginal Item content.',
      semanticId: 'translation-proof',
      shortTitle: 'Translation proof',
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({
      translations: [
        { locale: 'es', markdown: 'Contenido publicado.', stale: true },
        { locale: 'fr', markdown: 'Contenu publié.', stale: false },
      ],
    }));

    try {
      renderExplorer({ value: { ...snapshot, nodes: [node] }, workspaceSlug: 'atlas' });
      const detail = screen.getByRole('dialog', { name: 'Translation proof detail' });
      const language = await within(detail).findByRole('group', { name: 'Content language' });
      const original = within(language).getByRole('button', { name: 'Original', pressed: true });
      expect(original).toHaveTextContent('EN');
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/node-content?nodeId=atlas%3Atranslation-proof&translations=published&workspace=atlas',
        expect.objectContaining({ cache: 'no-store' }),
      );

      await user.click(within(language).getByRole('button', { name: 'Spanish' }));
      expect(within(language).getByRole('button', { name: 'Spanish', pressed: true })).toHaveTextContent('ES');
      expect(within(detail).getByText('Contenido publicado.').closest('[lang]')).toHaveAttribute('lang', 'es');
      expect(within(detail).getByRole('status')).toHaveTextContent('This translation is out of date.');
      expect(within(detail).queryByText('Original Item content.')).not.toBeInTheDocument();

      await user.click(within(language).getByRole('button', { name: 'French' }));
      expect(within(detail).getByText('Contenu publié.')).toBeInTheDocument();
      expect(within(detail).queryByText(/translation is out of date/)).not.toBeInTheDocument();

      await user.click(original);
      expect(within(detail).getByText('Original Item content.')).toBeInTheDocument();
      expect(within(detail).queryByText('Contenu publié.')).not.toBeInTheDocument();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('reloads the original and translation freshness when the Workspace projection changes', async () => {
    globalThis.history.replaceState({}, '', '/w/atlas?full=atlas%3Atranslation-proof');
    const user = userEvent.setup();
    const node = {
      ...createNode('atlas:translation-proof', {
        markdown: '',
        semanticId: 'translation-proof',
        shortTitle: 'Translation proof',
      }),
      markdown: undefined,
    };
    let refreshed = false;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async input =>
      String(input).includes('translations=published')
        ? Response.json({
            translations: [{ locale: 'es', markdown: 'Contenido publicado.', stale: refreshed }],
          })
        : Response.json({ markdown: refreshed ? 'Edited original.' : 'First original.' }),
    );
    const renderProjection = (generatedAt: string) => (
      <ThemeProvider forcedTheme='dark'>
        <PlanWorkstreamExplorer
          snapshot={{ ...snapshot, generatedAt, nodes: [node] }}
          workspaceSlug='atlas'
        />
      </ThemeProvider>
    );

    try {
      const { rerender } = render(renderProjection(snapshot.generatedAt));
      await user.click(await screen.findByRole('button', { name: 'Spanish' }));
      expect(screen.queryByText(/translation is out of date/)).not.toBeInTheDocument();

      refreshed = true;
      rerender(renderProjection('2026-07-16T00:00:00.000Z'));
      expect(await screen.findByText(/translation is out of date/)).toBeInTheDocument();
      expect(screen.getByText('Contenido publicado.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Original' }));
      expect(screen.getByText('Edited original.')).toBeInTheDocument();
      expect(screen.queryByText('First original.')).not.toBeInTheDocument();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('shows package identity and source links in full detail', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=classroom-package');
    const packageNode = {
      ...createNode('classroom-package', {
        kind: 'package',
        markdown: 'A model-first example package.',
        semanticId: 'ontahi.examples.classroom',
        shortTitle: 'Classroom',
      }),
      itemModel: {
        kind: 'package' as const,
        name: '@ontahi/example-classroom',
        packageType: 'example',
        path: 'examples/classroom',
      },
      sourcePath: 'examples/classroom/atlas.package.md',
      sourceRepository: 'javifernandes/ontahi',
      sourceRevision: '0123456789abcdef',
      sourceRevisionKind: 'git' as const,
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, packageNode] } });

    const details = screen.getByRole('region', { name: 'Package details' });
    expect(within(details).getByText('@ontahi/example-classroom')).toBeInTheDocument();
    expect(within(details).getByText('examples/classroom')).toBeInTheDocument();
    expect(within(details).getByRole('link', { name: /browse code/i })).toHaveAttribute(
      'href',
      'https://github.com/javifernandes/ontahi/tree/0123456789abcdef/examples/classroom',
    );
    expect(within(details).getByRole('link', { name: /view manifest/i })).toHaveAttribute(
      'href',
      'https://github.com/javifernandes/ontahi/blob/0123456789abcdef/examples/classroom/atlas.package.md',
    );
  });

  it('shows typed realization targets for an Operation', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=invite-operation');
    const operationNode = {
      ...createNode('invite-operation', {
        kind: 'operation',
        markdown: '## Contract\n\nInvite a person to the Workspace.',
        semanticId: 'atlas.workspace.invitation.invite',
        shortTitle: 'Invite',
      }),
      itemModel: {
        kind: 'operation' as const,
        realizationRefs: [
          {
            kind: 'operation',
            namespace: 'ontahi',
            status: 'planned',
            target: 'AtlasWorkspace.invite',
          },
        ],
      },
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, operationNode] } });

    const pseudocode = screen.getByLabelText('Semantic pseudocode');
    expect(pseudocode).toHaveClass('max-w-full', 'whitespace-pre-wrap');
    expect(pseudocode).not.toHaveClass('overflow-x-auto');
    expect(within(pseudocode).getByText('operation')).toHaveClass('text-primary');
    expect(within(pseudocode).getByText('Invite')).toHaveClass('font-semibold');
    const details = screen.getByRole('region', { name: 'Operation realizations' });
    expect(within(details).getByText('ontahi · operation')).toBeInTheDocument();
    expect(within(details).getByText('AtlasWorkspace.invite')).toBeInTheDocument();
    expect(within(details).getByText('planned')).toBeInTheDocument();
  });

  it('navigates from a preserved invariant to its owning Entity', async () => {
    const user = userEvent.setup();
    globalThis.history.replaceState({}, '', '/internal/plans?full=invite-operation');
    const entityNode = {
      ...createNode('workspace-invitation', {
        kind: 'entity',
        markdown: `## Invariants

| Rule | Constraint |
| --- | --- |
| \`address-is-not-proof\` | Selecting an address never grants access. |`,
        semanticId: 'atlas.workspace.invitation',
        shortTitle: 'Workspace Invitation',
      }),
      itemModel: {
        kind: 'entity' as const,
        entity: {
          fields: [],
          invariants: [{
            constraint: 'Selecting an address never grants access.',
            rule: 'address-is-not-proof',
          }],
          operations: [],
          relations: [],
          states: [],
        },
      },
    };
    const operationNode = {
      ...createNode('invite-operation', {
        kind: 'operation',
        markdown: '## Invariants Preserved\n\n- `address-is-not-proof`',
        semanticId: 'atlas.workspace.invitation.invite',
        shortTitle: 'Invite',
      }),
      itemModel: {
        invariantsPreserved: [{
          ownerReference: 'atlas.workspace.invitation',
          reference: 'atlas.workspace.invitation#invariant:address-is-not-proof',
          resolution: 'resolved' as const,
          rule: 'address-is-not-proof',
          targetNodeId: 'workspace-invitation',
        }],
        kind: 'operation' as const,
        realizationRefs: [],
      },
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, entityNode, operationNode] } });

    const invariant = screen.getByRole('button', { name: 'address-is-not-proof' });
    expect(invariant).toHaveAttribute(
      'title',
      'Workspace Invitation: Selecting an address never grants access.',
    );
    await user.click(invariant);
    expect(screen.getByRole('heading', { name: 'Workspace Invitation' })).toBeInTheDocument();
  });

  it('renders Interaction anatomy without duplicating the raw Markdown tables', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=review-contributors');
    const interactionNode = {
      ...createNode('review-contributors', {
        kind: 'interaction',
        markdown: '## Goal\n\nRaw goal that should be represented by the model.',
        semanticId: 'atlas.workspace.review-contributors',
        shortTitle: 'Review Contributors',
      }),
      itemModel: {
        kind: 'interaction' as const,
        scope: { entity: 'AtlasWorkspace', binding: 'workspace' },
        goal: 'Decide which observed contributors should receive access.',
        actors: [{ actor: 'Workspace Owner', participation: 'Reviews collaborators' }],
        context: ['Contributor evidence has been reconciled'],
        presents: [{ information: 'Evidence summary', source: 'Merged pull requests' }],
        affordances: [
          {
            label: 'Invite contributor',
            affordanceKind: 'opens',
            reference: 'missing.interaction',
            resolution: 'unresolved' as const,
            target: 'Invite Person To Workspace',
          },
        ],
        steps: [],
        outcomes: [{ outcome: 'Review completed', meaning: 'Workspace remains unchanged' }],
      },
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, interactionNode] } });

    const details = screen.getByRole('region', { name: 'Interaction details' });
    expect(details).toHaveClass('min-h-full');
    expect(details).toHaveClass('overflow-visible');
    expect(within(details).getByText('Decide which observed contributors should receive access.')).toBeInTheDocument();
    expect(within(details).getByText('Workspace Owner')).toBeInTheDocument();
    expect(within(details).getByText('not defined')).toBeInTheDocument();
    expect(within(details).getByText('opens')).toBeInTheDocument();
    expect(within(details).getByText('Invite contributor')).toBeInTheDocument();
    expect(within(details).getByTitle('Not defined yet: missing.interaction')).toHaveTextContent(
      'Invite Person To Workspace',
    );
    expect(screen.queryByText('Raw goal that should be represented by the model.')).not.toBeInTheDocument();
  });

  it('renders a resolved semantic Activity Graph and inspects its local nodes', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=respond-invitation');
    const user = userEvent.setup();
    const interactionNode = {
      ...createNode('respond-invitation', {
        kind: 'interaction',
        markdown: 'Semantic activity source.',
        semanticId: 'atlas.workspace.respond-invitation',
        shortTitle: 'Respond To Invitation',
      }),
      itemModel: {
        kind: 'interaction' as const,
        scope: { entity: 'WorkspaceInvitation', binding: 'invitation' },
        goal: 'Respond deliberately.',
        actors: [],
        context: [],
        presents: [],
        affordances: [],
        steps: [],
        outcomes: [],
        activity: {
          actors: [],
          entry: 'open',
          nodes: [
            {
              id: 'open',
              kind: 'stimulus' as const,
              label: 'Open invitation URL',
              responsibility: 'external' as const,
              reads: [],
              presents: [],
            },
            {
              id: 'claim',
              kind: 'operation' as const,
              label: 'Claim invitation',
              responsibility: 'system' as const,
              reads: [],
              presents: [],
              reference: {
                label: 'Claim Invitation Operation',
                reference: 'item-a',
                resolution: 'resolved' as const,
                targetNodeId: 'item-a',
              },
            },
            {
              id: 'accepted',
              kind: 'outcome' as const,
              label: 'Invitation accepted',
              reads: [],
              presents: [],
            },
          ],
          transitions: [
            { id: 'continue', affordance: 'Continue', from: 'open', to: 'claim' },
            {
              id: 'membership-active',
              from: 'claim',
              result: 'Membership is active',
              to: 'accepted',
            },
          ],
        },
      },
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, interactionNode] } });

    const details = screen.getByRole('region', { name: 'Interaction details' });
    const detailSurface = screen.getByRole('dialog', { name: 'Respond To Invitation detail' });
    expect(await within(details).findAllByText('Open invitation URL')).not.toHaveLength(0);
    expect(within(details).getAllByText(/Continue/)).not.toHaveLength(0);
    expect(within(details).getAllByText('Invitation accepted')).not.toHaveLength(0);
    const entryNode = await within(details).findByRole('button', {
      name: /Open invitation URL/,
    });
    expect(within(entryNode).queryByText('Claim invitation')).not.toBeInTheDocument();
    const operationNode = within(details).getByRole('button', {
      name: 'operation: Claim invitation',
    });
    expect(within(operationNode).queryByText('Invitation accepted')).not.toBeInTheDocument();
    expect(within(details).getByRole('button', { name: 'Zoom in activity graph' })).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: 'Fit activity graph' })).toBeInTheDocument();
    const layoutToggle = within(details).getByRole('button', {
      name: 'Activity graph layout: vertical. Switch to horizontal',
    });
    await user.click(layoutToggle);
    expect(layoutToggle).toHaveAccessibleName(
      'Activity graph layout: horizontal. Switch to vertical',
    );
    const activityGraph = within(details).getByRole('region', { name: 'Activity graph' });
    await waitFor(() => expect(activityGraph).toHaveAttribute('aria-busy', 'false'));
    expect(details).toHaveClass('overflow-hidden');
    expect(activityGraph).not.toHaveClass('rounded-2xl', 'border');
    expect(activityGraph).toHaveClass('h-full', 'focus:outline-none');
    expect(activityGraph).toHaveAttribute('tabindex', '0');
    expect(activityGraph).toHaveAttribute(
      'aria-keyshortcuts',
      'ArrowUp ArrowDown ArrowLeft ArrowRight',
    );
    expect(activityGraph).toHaveAttribute('aria-activedescendant', 'activity-node-open');
    expect(fireEvent.wheel(activityGraph, { ctrlKey: true, deltaY: -120 })).toBe(false);
    expect(document.getElementById('full-detail-content-scroll')).not.toHaveClass('px-6');
    expect(detailSurface).toHaveClass('inset-0', 'z-[120]', 'bg-background');
    expect(detailSurface).not.toHaveAttribute('aria-modal');
    expect(detailSurface.firstElementChild).toHaveClass('h-full', 'w-full');
    expect(detailSurface.firstElementChild).not.toHaveClass('rounded-lg', 'border', 'shadow-2xl');
    expect(screen.queryByRole('complementary', { name: 'Activity node details panel' })).not.toBeInTheDocument();

    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });
    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    const searchInput = within(searchDialog).getByRole('combobox', { name: 'Search atlas' });
    expect(searchDialog.parentElement).toHaveClass('z-[200]');
    expect(searchInput).toHaveFocus();
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Search Atlas' })).not.toBeInTheDocument();

    fireEvent.keyDown(activityGraph, { key: 'ArrowRight' });
    expect(activityGraph).toHaveAttribute('aria-activedescendant', 'activity-node-claim');

    const inspectorPanel = screen.getByRole('complementary', { name: 'Activity node details panel' });
    expect(within(inspectorPanel).queryByText('Node detail')).not.toBeInTheDocument();
    const inspector = screen.getByRole('region', { name: 'Activity node details' });
    expect(within(inspector).queryByText(/activity node/i)).not.toBeInTheDocument();
    expect(within(inspector).getByText('Semantic target')).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: /Claim Invitation Operation/ })).toBeInTheDocument();
    expect(within(inspector).queryByText('Arrives through')).not.toBeInTheDocument();
    expect(within(inspector).queryByText('Continues through')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Activity node details panel' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Respond To Invitation detail' })).toBeInTheDocument();

    await user.click(within(details).getByRole('button', { name: 'operation: Claim invitation' }));

    await user.click(within(
      screen.getByRole('complementary', { name: 'Activity node details panel' }),
    ).getByRole('button', { name: 'Close activity node details' }));
    expect(screen.queryByRole('complementary', { name: 'Activity node details panel' })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Respond To Invitation detail' })).toBeInTheDocument();

    await user.click(within(details).getByRole('button', { name: 'operation: Claim invitation' }));
    expect(screen.getByRole('complementary', { name: 'Activity node details panel' })).toBeInTheDocument();
  });

  it('renders a one-column Markdown table as a table', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=single-column-table');
    const node = createNode('single-column-table', {
      kind: 'capability',
      markdown: `## Context

| Requirement |
| ----------- |
| A Source is connected |
| Evidence is reconciled |`,
      semanticId: 'test.single-column-table',
      shortTitle: 'Single-column table',
    });

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, node] } });

    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Requirement' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'A Source is connected' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Evidence is reconciled' })).toBeInTheDocument();
  });

  it('derives navigable operation availability from an Entity model', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=invitation-entity');
    const user = userEvent.setup();
    const invitationMarkdown = `## States

| State | Kind | Meaning |
| --- | --- | --- |
| Pending | initial | Awaiting a response |
| Accepted | terminal | The invitation was accepted |

## Operations

| Operation | Actor | Applies when | Transition | Effects |
| --- | --- | --- | --- | --- |
| [Accept](./accept-operation.md) | Recipient | status is Pending | Pending -> Accepted | create Enrollment |`;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ markdown: invitationMarkdown }),
    );
    const invitationNode = {
      ...createNode('invitation-entity', {
        kind: 'entity',
        markdown: invitationMarkdown,
        semanticId: 'test.invitation',
        shortTitle: 'Invitation',
      }),
      markdown: undefined,
      path: 'atlas/items/invitation-entity.md',
    };
    const acceptNode = {
      ...createNode('accept-operation', {
        kind: 'operation',
        markdown: 'Accepts the invitation.',
        semanticId: 'test.invitation.accept',
        shortTitle: 'Accept',
      }),
      path: 'atlas/items/accept-operation.md',
    };

    renderExplorer({
      value: {
        ...snapshot,
        nodes: [...snapshot.nodes, invitationNode, acceptNode],
        edges: [
          ...snapshot.edges,
          {
            id: 'invitation-contains-accept',
            from: invitationNode.id,
            to: acceptNode.id,
            kind: 'contains',
          },
        ],
      },
    });

    const behavior = await within(screen.getByRole('dialog')).findByRole('region', {
      name: 'Entity behavior',
    });
    expect(within(behavior).getByRole('tab', { name: 'Flow' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const stateGraph = await within(behavior).findByRole('region', {
      name: 'Entity state graph',
    });
    expect(stateGraph).toHaveClass('overflow-hidden');
    expect(within(stateGraph).getByRole('button', {
      name: 'Zoom out entity state graph',
    })).toBeInTheDocument();
    expect(within(stateGraph).getByRole('button', {
      name: 'Fit entity state graph',
    })).toBeInTheDocument();
    expect(within(stateGraph).getByRole('button', {
      name: 'Zoom in entity state graph',
    })).toBeInTheDocument();

    const graphSvg = stateGraph.querySelector('svg');
    const initialTransform = graphSvg?.style.transform;
    const gestureStart = new Event('gesturestart', { bubbles: true, cancelable: true });
    Object.assign(gestureStart, { clientX: 120, clientY: 120, scale: 1 });
    expect(stateGraph.dispatchEvent(gestureStart)).toBe(false);
    const gestureChange = new Event('gesturechange', { bubbles: true, cancelable: true });
    Object.assign(gestureChange, { clientX: 120, clientY: 120, scale: 1.5 });
    expect(stateGraph.dispatchEvent(gestureChange)).toBe(false);
    await waitFor(() => expect(graphSvg?.style.transform).not.toBe(initialTransform));
    const gestureEnd = new Event('gestureend', { bubbles: true, cancelable: true });
    Object.assign(gestureEnd, { clientX: 120, clientY: 120, scale: 1.5 });
    expect(stateGraph.dispatchEvent(gestureEnd)).toBe(false);

    await user.click(await within(behavior).findByRole('button', { name: 'Accept' }));

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Accept' }),
    ).toBeInTheDocument();

    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to Invitation' }),
    );

    const restoredBehavior = screen.getByRole('region', { name: 'Entity behavior' });
    await user.click(within(restoredBehavior).getByRole('tab', { name: 'Availability' }));

    const availability = within(restoredBehavior).getByRole('tabpanel', {
      name: 'Operation availability',
    });
    expect(within(availability).getAllByText('Pending').length).toBeGreaterThan(0);
    expect(within(availability).getByText('Recipient')).toBeInTheDocument();
    expect(within(availability).getByText('None')).toBeInTheDocument();

    await user.click(within(availability).getByRole('button', { name: /Accept/ }));

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Accept' }),
    ).toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it('aggregates descendant Plans without placing structural Package children in Evolution', () => {
    globalThis.history.replaceState(
      {},
      '',
      '/internal/plans?full=classroom-package&section=evolution',
    );
    const packageNode = createNode('classroom-package', {
      kind: 'package',
      markdown: 'A model-first example package.',
      semanticId: 'ontahi.examples.classroom',
      shortTitle: 'Classroom',
    });
    const entityNode = createNode('enrollment-invitation', {
      kind: 'entity',
      markdown: 'A durable invitation.',
      semanticId: 'ontahi.examples.classroom.enrollment-invitation',
      shortTitle: 'Enrollment Invitation',
    });
    const planNode = createNode('classroom-behavior-plan', {
      kind: 'plan',
      markdown: 'Shape classroom behavior.',
      semanticId: 'ontahi://plans/classroom-behavior',
      shortTitle: 'Classroom Behavior',
      statusGroup: 'next',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, packageNode, entityNode, planNode],
      edges: [
        ...snapshot.edges,
        {
          id: 'classroom-contains-invitation',
          from: packageNode.id,
          to: entityNode.id,
          kind: 'contains',
        },
        {
          id: 'classroom-shaped-by-plan',
          from: entityNode.id,
          to: planNode.id,
          kind: 'shaped-by',
        },
      ],
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');
    const nextColumn = within(dialog).getByRole('heading', { name: 'Next' }).closest('section');

    expect(nextColumn).not.toBeNull();
    expect(within(nextColumn as HTMLElement).getByText('Classroom Behavior')).toBeInTheDocument();
    expect(within(dialog).queryByText('sub-shape')).not.toBeInTheDocument();
  });

  it('keeps structural Items out of Evolution for every Item kind', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a&section=evolution');
    const structuralChild = createNode('structural-child', {
      kind: 'entity',
      markdown: 'A durable structural child.',
      semanticId: 'test.structural-child',
      shortTitle: 'Structural Child',
    });
    const temporalPlan = createNode('temporal-plan', {
      kind: 'plan',
      markdown: 'A temporal intervention.',
      semanticId: 'test.temporal-plan',
      shortTitle: 'Temporal Plan',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, structuralChild, temporalPlan],
      edges: [
        ...snapshot.edges,
        {
          id: 'item-a-contains-structural-child',
          from: 'item-a',
          to: structuralChild.id,
          kind: 'contains',
        },
        {
          id: 'item-a-contains-temporal-plan',
          from: 'item-a',
          to: temporalPlan.id,
          kind: 'contains',
        },
      ],
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).queryByRole('button', { name: 'Structural Child' }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Temporal Plan' })).toBeInTheDocument();
  });

  it('shows source-load failures as a calm centered detail state', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-b');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 500 }));
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-b' ? { ...node, markdown: undefined } : node,
      ),
    };

    renderExplorer({ value });

    const errorState = await screen.findByRole('alert', { name: 'Could not load Item B' });
    expect(within(errorState).getByText('Source content is unavailable')).toBeInTheDocument();
    expect(within(errorState).getByText('Item B')).toBeInTheDocument();
    expect(within(errorState).queryByText(/could not be loaded/i)).not.toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it('offers to sign in again when the source request returns 401', async () => {
    globalThis.history.replaceState({}, '', '/w/atlas?view=board&full=item-b');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 401 }));
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-b' ? { ...node, markdown: undefined } : node,
      ),
    };

    renderExplorer({ value, workspaceSlug: 'atlas' });

    const alert = await screen.findByRole('alert', { name: 'Could not load Item B' });
    expect(within(alert).getByText('Your session has expired')).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it('renders federated Plan IDs as badges inside Markdown links', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const relatedPlan = {
      ...createNode('related-plan', {
        kind: 'plan',
        markdown: '# Resource Governance',
        semanticId: 'bookops://plans/125a-resource-governance',
        shortTitle: 'Resource Governance',
        statusGroup: 'backlog',
      }),
      path: 'bookops://plans/125a-resource-governance',
      planKey: '125a',
      sourceId: 'bookops',
    };
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [
        ...snapshot.nodes.map(node =>
          node.id === 'item-a'
            ? {
                ...node,
                markdown:
                  '[125a. Resource Governance](bookops://plans/125a-resource-governance)',
              }
            : node,
        ),
        relatedPlan,
      ],
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');
    const planId = within(dialog).getByLabelText('Plan BOK-125A');
    expect(planId).toBeInTheDocument();
    expect(planId).not.toHaveClass('border', 'bg-sky-400/10', 'rounded-md');
    expect(within(dialog).getByText('Resource Governance')).toBeInTheDocument();
    expect(within(dialog).queryByText('125a. Resource Governance')).not.toBeInTheDocument();
  });

  it('renders snapshot-inferred item mentions as navigable wiki links', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              inferredMentions: [
                {
                  confidence: 1,
                  inference: 'exact-title' as const,
                  matchedText: 'Item C',
                  targetNodeId: 'item-c',
                },
              ],
              markdown: 'Item C provides the runtime boundary. Item C remains referenced later.',
            }
          : node,
      ),
    };

    renderExplorer({ value });

    const inferredLink = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Item C',
    });
    expect(inferredLink).toHaveAttribute('title', 'Inferred reference · Item C');
    expect(
      within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Item C' }),
    ).toHaveLength(1);

    await user.click(inferredLink);

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Item C' }),
    ).toBeInTheDocument();
  });

  it('resolves wiki links with escaped separators inside Markdown tables', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `| Variant | Meaning |
| --- | --- |
| [[item-c\\|Item C]] | A linked variant |`,
            }
          : node,
      ),
    };

    renderExplorer({ value });

    const variantLink = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Item C',
    });
    expect(variantLink).toHaveAttribute('title', 'item-c');

    await user.click(variantLink);

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Item C' }),
    ).toBeInTheDocument();
  });

  it('renders escaped union separators as pipes inside Markdown table code', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `| Field | Type |
| --- | --- |
| \`recipientAddress\` | \`UserId \\| ProviderIdentityRef \\| EmailAddress\` |`,
            }
          : node,
      ),
    };

    renderExplorer({ value });

    const unionCell = within(screen.getByRole('dialog')).getByRole('cell', {
      name: 'UserId | ProviderIdentityRef | EmailAddress',
    });
    expect(within(unionCell).getByText('UserId | ProviderIdentityRef | EmailAddress')).toBeInTheDocument();
    expect(unionCell).not.toHaveTextContent('\\|');
  });

  it('shows every project membership in full detail when Atlas has multiple projects', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-b');
    const ontahiProject = createNode('ontahi-project', {
      kind: 'project',
      semanticId: 'ontahi',
      shortTitle: 'Ontahi',
      markdown: 'Ontahi project.',
    });
    const bookOpsProject = createNode('bookops-project', {
      kind: 'project',
      semanticId: 'bookops',
      shortTitle: 'BookOps',
      markdown: 'BookOps project.',
    });
    const bookOpsArea = createNode('bookops-area', {
      semanticId: 'bookops.area',
      shortTitle: 'BookOps Area',
      markdown: 'BookOps area.',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, ontahiProject, bookOpsProject, bookOpsArea],
      edges: [
        ...snapshot.edges,
        {
          id: 'ontahi-project-to-parent-item',
          from: ontahiProject.id,
          to: 'parent-item',
          kind: 'contains',
        },
        {
          id: 'bookops-project-to-area',
          from: bookOpsProject.id,
          to: bookOpsArea.id,
          kind: 'contains',
        },
        {
          id: 'bookops-area-to-item-b',
          from: bookOpsArea.id,
          to: 'item-b',
          kind: 'shaped-by',
        },
      ],
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByLabelText('Project: Ontahi')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Project: BookOps')).toBeInTheDocument();
  });

  it('omits redundant project badges when Atlas has only one project', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const ontahiProject = createNode('ontahi-project', {
      kind: 'project',
      semanticId: 'ontahi',
      shortTitle: 'Ontahi',
      markdown: 'Ontahi project.',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, ontahiProject],
      edges: [
        ...snapshot.edges,
        {
          id: 'ontahi-project-to-parent-item',
          from: ontahiProject.id,
          to: 'parent-item',
          kind: 'contains',
        },
      ],
    };

    renderExplorer({ value });

    expect(
      within(screen.getByRole('dialog')).queryByLabelText('Project: Ontahi'),
    ).not.toBeInTheDocument();
  });

  it('keeps prose overviews compact instead of stretching paragraphs across the viewport', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `First readable paragraph.

Second readable paragraph.`,
            }
          : node,
      ),
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');
    const firstParagraph = within(dialog).getByText('First readable paragraph.').closest('p');
    const proposalAnchor = firstParagraph?.closest('[data-atlas-block-id]');
    const article = firstParagraph?.closest('article');

    expect(firstParagraph).toHaveClass('max-w-[76ch]');
    expect(proposalAnchor).toHaveClass('after:hidden', 'data-[agent-proposals]:after:grid');
    expect(proposalAnchor).not.toHaveAttribute('data-agent-proposals');
    expect(article).toHaveClass('content-start');
  });

  it('navigates to the parent and direct children inside the same focus surface', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `Item A overview text.

## Child Items

- [[item-c|Item C]]`,
            }
          : node,
      ),
      edges: [
        ...snapshot.edges,
        {
          id: 'item-a-contains-item-c',
          from: 'item-a',
          to: 'item-c',
          kind: 'contains',
        },
      ],
    };

    renderExplorer({ value });

    const dialog = screen.getByRole('dialog');
    const parentLink = within(dialog).getByRole('link', {
      name: 'Parent node: Parent Item',
    });
    const childNavigation = within(dialog).getByRole('navigation', { name: 'Child nodes' });
    const childLink = within(childNavigation).getByRole('link', {
      name: 'Child node: Item C',
    });

    expect(within(dialog).queryByRole('heading', { name: 'Child Items' })).not.toBeInTheDocument();
    expect(
      new URL(parentLink.getAttribute('href') ?? '', 'http://atlas.local').searchParams.get('full'),
    ).toBe('parent-item');
    expect(
      new URL(childLink.getAttribute('href') ?? '', 'http://atlas.local').searchParams.get('full'),
    ).toBe('item-c');
    expect(childLink).toHaveClass('rounded-full');
    expect(within(childLink).getByText('system-primitive')).toBeInTheDocument();

    await user.click(childLink);

    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByRole('heading', { name: 'Item C' })).toBeInTheDocument();
    const backToItem = within(dialog).getByRole('button', { name: 'Back to Item A' });

    await user.click(backToItem);

    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByRole('heading', { name: 'Item A' })).toBeInTheDocument();
  });

  it('keeps indented markdown continuations inside their checklist and list items', () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=wrapped-list-item');

    renderExplorer();

    const dialog = screen.getByRole('dialog');

    expect(
      within(dialog).getByText(
        'Record the high-level entity, operation, relation, storage, and codegen inventory.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Classify every graph API entry as an entity, relation, view, or compatibility alias.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Compare the semantic vocabulary.')).toBeInTheDocument();
    expect(within(dialog).getByText('Preserve the reflected metadata.')).toBeInTheDocument();
    expect(within(dialog).queryByText('inventory.')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('compatibility alias.')).not.toBeInTheDocument();
  });

  it('keeps completed history out of the board until it is requested', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const value = {
      ...snapshot,
      nodes: [
        ...snapshot.nodes,
        createNode('completed-plan', {
          kind: 'plan',
          semanticId: 'completed-plan',
          shortTitle: 'Completed historical plan',
          statusGroup: 'done',
          markdown: 'Completed historical plan details.',
        }),
      ],
    };

    renderExplorer({ value });
    await user.click(screen.getByRole('button', { name: 'Board' }));

    expect(screen.queryByRole('button', { name: 'Completed historical plan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show history' }));

    expect(screen.getByRole('button', { name: 'Completed historical plan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide history' })).toBeInTheDocument();
  });

  it('presents plans as divided rows inside a shared board-column surface', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();

    renderExplorer();
    await user.click(screen.getByRole('button', { name: 'Board' }));

    const itemB = screen.getByRole('button', { name: 'Item B' });
    const list = itemB.closest('[data-board-node-list]');
    const row = itemB.closest('[data-board-node-id]');
    const boardColumns = itemB.closest('[data-board-columns]');

    expect(list).toHaveClass('divide-y');
    expect(list).not.toHaveClass('border', 'rounded-md', 'bg-background/40');
    expect(row).not.toHaveClass('border', 'rounded-md', 'shadow-sm');
    expect(boardColumns).not.toHaveClass('border', 'rounded-lg', 'shadow-lg');
  });

  it('keeps Sessions discoverable but unavailable without GitHub authentication', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?view=sessions');
    const user = userEvent.setup();

    renderExplorer({ isAuthenticated: false });

    const sessions = screen.getByRole('button', { name: 'Sessions' });
    expect(sessions).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Sign in with GitHub to view your Sessions',
    );

    await user.click(sessions);

    expect(sessions).not.toHaveClass('bg-primary/12');
    expect(screen.getByRole('button', { name: 'Map' })).toHaveClass('bg-primary/12');
  });

  it('keeps the board plan-only while filtering plans to one project', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const ontahiProject = createNode('ontahi-project', {
      kind: 'project',
      semanticId: 'ontahi',
      shortTitle: 'Ontahi',
      markdown: 'Ontahi project.',
    });
    const ontahiWork = createNode('ontahi-work', {
      semanticId: 'ontahi.work',
      shortTitle: 'Continue Ontahi',
      markdown: 'Ontahi work.',
    });
    const ontahiPlan = createNode('ontahi-plan', {
      kind: 'plan',
      semanticId: 'ontahi-plan',
      shortTitle: 'Ontahi next plan',
      statusGroup: 'next',
      markdown: 'Ontahi plan.',
    });
    const bookOpsProject = createNode('bookops-project', {
      kind: 'project',
      semanticId: 'bookops',
      shortTitle: 'BookOps',
      markdown: 'BookOps project.',
    });
    const bookOpsWork = createNode('bookops-work', {
      semanticId: 'bookops.work',
      shortTitle: 'Continue BookOps',
      markdown: 'BookOps work.',
    });
    const bookOpsPlan = createNode('bookops-plan', {
      kind: 'plan',
      semanticId: 'bookops-plan',
      shortTitle: 'BookOps next plan',
      statusGroup: 'next',
      markdown: 'BookOps plan.',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [
        ...snapshot.nodes,
        ontahiProject,
        ontahiWork,
        ontahiPlan,
        bookOpsProject,
        bookOpsWork,
        bookOpsPlan,
      ],
      edges: [
        ...snapshot.edges,
        {
          id: 'ontahi-project-to-work',
          from: ontahiProject.id,
          to: ontahiWork.id,
          kind: 'contains',
        },
        {
          id: 'ontahi-work-to-plan',
          from: ontahiWork.id,
          to: ontahiPlan.id,
          kind: 'shaped-by',
        },
        {
          id: 'bookops-project-to-work',
          from: bookOpsProject.id,
          to: bookOpsWork.id,
          kind: 'contains',
        },
        {
          id: 'bookops-work-to-plan',
          from: bookOpsWork.id,
          to: bookOpsPlan.id,
          kind: 'shaped-by',
        },
      ],
    };

    renderExplorer({ value });
    await user.click(screen.getByRole('button', { name: 'Board' }));

    expect(screen.getByRole('button', { name: 'Ontahi next plan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BookOps next plan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue Ontahi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue BookOps' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filter board by project' }));
    await user.click(screen.getByRole('option', { name: ontahiProject.shortTitle }));

    expect(screen.getByRole('button', { name: 'Ontahi next plan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'BookOps next plan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Item A' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filter board by project' }));
    await user.click(screen.getByRole('option', { name: 'All projects' }));

    expect(screen.getByRole('button', { name: 'BookOps next plan' })).toBeInTheDocument();
  });

  it('opens a Board search result directly in full detail without changing workspace', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();

    renderExplorer();
    await user.click(screen.getByRole('button', { name: 'Board' }));

    expect(screen.queryByRole('button', { name: 'Item A' })).not.toBeInTheDocument();

    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });
    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });

    await user.type(within(searchDialog).getByRole('combobox', { name: 'Search atlas' }), 'Item A');
    await user.click(within(searchDialog).getByRole('option', { name: /Item A/ }));

    expect(screen.getByRole('button', { name: 'Board' })).toHaveClass('bg-primary/12');
    expect(new URLSearchParams(globalThis.location.search).get('view')).toBe('board');
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Item A' }),
    ).toBeInTheDocument();
  });

  it('shows an unlinked imported Plan in Board and search', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const plan = createNode('map-plan', {
      kind: 'plan',
      statusGroup: 'research',
      semanticId: 'map-plan',
      shortTitle: 'Map Plan',
      markdown: 'Map plan details.',
    });
    const root = createNode('root:planning', {
      kind: 'root',
      semanticId: 'root',
      shortTitle: 'Atlas',
      markdown: 'Atlas root.',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [root],
      documents: [plan],
      edges: [],
    };

    renderExplorer({ value });

    expect(screen.queryByRole('button', { name: 'Map Plan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByRole('button', { name: 'Map Plan' })).toBeInTheDocument();

    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });
    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    await user.type(within(searchDialog).getByRole('combobox', { name: 'Search atlas' }), 'Map Plan');
    await user.click(within(searchDialog).getByRole('option', { name: /Map Plan/ }));
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Map Plan' })).toBeInTheDocument();
  });

  it('returns directly from nested detail navigation to the durable ontology Map', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?view=board&full=item-a');
    const user = userEvent.setup();

    renderExplorer({
      value: {
        ...snapshot,
        edges: [
          ...snapshot.edges,
          {
            id: 'item-a-contains-item-c',
            from: 'item-a',
            to: 'item-c',
            kind: 'contains',
          },
        ],
      },
    });

    let dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('link', { name: 'Child node: Item C' }),
    );
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Item C' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Back to Item A' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Return to ontology map' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Map' })).toHaveClass('bg-primary/12');
    expect(new URLSearchParams(globalThis.location.search).get('view')).toBeNull();
    expect(new URLSearchParams(globalThis.location.search).get('node')).toBe('item-c');
  });

  it('opens full detail when a Map tree node is double-clicked', () => {
    globalThis.history.replaceState({}, '', '/internal/plans');

    renderExplorer();
    fireEvent.doubleClick(screen.getByRole('button', { name: 'Item A' }));

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: 'Item A' }),
    ).toBeInTheDocument();
  });

  it('keeps the complete item document and section navigation beside the Map', () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const value = {
      ...snapshot,
      nodes: snapshot.nodes.map(node =>
        node.id === 'item-a'
          ? {
              ...node,
              markdown: `## Definition

Item A semantic definition. See [[atlas:item-c|Item C]].

## Behaviors

Item A behavior details.`,
            }
          : node,
      ),
    };

    renderExplorer({ value });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Item A' }), { key: 'Enter' });

    let inspector = screen.getByRole('complementary', { name: 'Item A inspector' });
    const viewNavigation = within(inspector).getByRole('navigation', {
      name: 'Inspector views',
    });
    const sectionNavigation = within(inspector).getByRole('navigation', {
      name: 'Description sections',
    });

    expect(within(viewNavigation).getByRole('button', { name: 'description' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(inspector).getByText(/Item A semantic definition/)).toBeInTheDocument();
    expect(within(inspector).getByText('Item A behavior details.')).toBeInTheDocument();
    expect(within(sectionNavigation).getByRole('button', { name: 'Definition' })).toBeInTheDocument();
    expect(within(sectionNavigation).getByRole('button', { name: 'Behaviors' })).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: 'Open full detail' })).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: 'Back in inspector' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(within(inspector).getByRole('button', { name: 'Item C' }));
    inspector = screen.getByRole('complementary', { name: 'Item C inspector' });
    expect(within(inspector).getByText('Item C overview text.')).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: 'Back in inspector' })).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(within(inspector).getByRole('button', { name: 'Back in inspector' }));
    inspector = screen.getByRole('complementary', { name: 'Item A inspector' });
    expect(within(inspector).getByText(/Item A semantic definition/)).toBeInTheDocument();

    fireEvent.keyDown(within(inspector).getByRole('separator', { name: 'Resize inspector' }), {
      key: 'ArrowLeft',
    });
    expect(inspector).toHaveStyle({ width: `${Math.min(820, globalThis.innerWidth * 0.72)}px` });

    fireEvent.click(within(viewNavigation).getByRole('button', { name: 'context' }));

    expect(within(inspector).queryByText('Item A semantic definition.')).not.toBeInTheDocument();
    expect(within(inspector).getByRole('heading', { name: 'Structure' })).toBeInTheDocument();
    expect(within(viewNavigation).getByRole('button', { name: 'context' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      within(inspector).queryByRole('navigation', { name: 'Description sections' }),
    ).not.toBeInTheDocument();
  });

  it('records Map selections in the inspector navigation history', () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    renderExplorer();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Item A' }), { key: 'Enter' });
    let inspector = screen.getByRole('complementary', { name: 'Item A inspector' });
    expect(within(inspector).getByRole('button', { name: 'Back in inspector' })).toBeDisabled();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Item C' }), { key: 'Enter' });
    inspector = screen.getByRole('complementary', { name: 'Item C inspector' });
    expect(within(inspector).getByRole('button', { name: 'Back in inspector' })).toBeEnabled();

    fireEvent.click(within(inspector).getByRole('button', { name: 'Back in inspector' }));
    expect(screen.getByRole('complementary', { name: 'Item A inspector' })).toBeInTheDocument();
  });

  it('shows direct and total descendant counts on collapsed branches', () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      edges: [
        {
          id: 'parent-item-to-item-a',
          from: 'parent-item',
          to: 'item-a',
          kind: 'contains',
        },
        {
          id: 'item-a-to-item-b',
          from: 'item-a',
          to: 'item-b',
          kind: 'contains',
        },
        {
          id: 'item-a-to-item-c',
          from: 'item-a',
          to: 'item-c',
          kind: 'contains',
        },
        {
          id: 'item-b-to-item-d',
          from: 'item-b',
          to: 'item-d',
          kind: 'contains',
        },
      ],
    };

    renderExplorer({ value });

    const toggle = screen.getByRole('button', {
      name: 'Expand branch: 1 direct child, 1 total descendant',
    });

    expect(toggle).toHaveTextContent('1 / 1');
    expect(toggle).toHaveAttribute('title', '1 direct child / 1 total descendant');
  });

  it('navigates the visible map tree with the arrow keys', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      edges: [
        {
          id: 'parent-item-to-item-a',
          from: 'parent-item',
          to: 'item-a',
          kind: 'contains',
        },
        {
          id: 'parent-item-to-item-c',
          from: 'parent-item',
          to: 'item-c',
          kind: 'contains',
        },
      ],
    };

    renderExplorer({ value });

    const parent = screen.getByRole('button', { name: 'Parent Item' });
    const firstChild = screen.getByRole('button', { name: 'Item A' });
    const secondChild = screen.getByRole('button', { name: 'Item C' });

    expect(parent).toHaveAttribute('tabindex', '0');
    expect(firstChild).toHaveAttribute('tabindex', '-1');

    parent.focus();
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    await waitFor(() => expect(firstChild).toHaveFocus());

    fireEvent.keyDown(firstChild, { key: 'ArrowDown' });
    await waitFor(() => expect(secondChild).toHaveFocus());

    fireEvent.keyDown(secondChild, { key: 'ArrowLeft' });
    await waitFor(() => expect(parent).toHaveFocus());
  });

  it('opens the search palette with Command-K and renders URI schemes as source badges', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const federatedPlan = {
      ...createNode('federated-plan', {
        kind: 'plan',
        semanticId: 'bookops://plans/68-unified-application-architecture-surface',
        shortTitle: 'Unified Application Architecture Surface',
        markdown: 'Federated plan details.',
      }),
      path: undefined,
    };

    renderExplorer({ value: { ...snapshot, nodes: [...snapshot.nodes, federatedPlan] } });
    expect(screen.queryByRole('combobox', { name: 'Search atlas' })).not.toBeInTheDocument();

    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });

    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    const searchInput = within(searchDialog).getByRole('combobox', { name: 'Search atlas' });
    expect(screen.getByRole('dialog', { name: 'Item A detail' })).toHaveClass('z-[120]');
    expect(searchDialog.parentElement).toHaveClass('fixed', 'z-[200]');
    expect(searchInput).toHaveFocus();

    await user.type(searchInput, '68');

    const result = screen.getByTitle(
      'bookops://plans/68-unified-application-architecture-surface',
    );
    expect(within(result).getByText('BOK-68')).toBeInTheDocument();
    expect(within(result).getByText('bookops')).toBeInTheDocument();
    expect(within(result).queryByText('bookops://')).not.toBeInTheDocument();
    expect(
      within(result).getByText('plans/68-unified-application-architecture-surface'),
    ).toBeInTheDocument();
    expect(result).toHaveAttribute(
      'title',
      'bookops://plans/68-unified-application-architecture-surface',
    );
    expect(result.lastElementChild).toHaveTextContent('plan');

    await user.click(result);
    expect(screen.queryByRole('dialog', { name: 'Search Atlas' })).not.toBeInTheDocument();
    const detailDialog = screen.getByRole('dialog');
    expect(within(detailDialog).getByLabelText('Plan BOK-68')).toBeInTheDocument();
    expect(within(detailDialog).getByText('Federated plan details.')).toBeInTheDocument();
  });

  it('moves through search results with arrow keys and selects the active Map result', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();

    renderExplorer();
    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });

    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    const searchInput = within(searchDialog).getByRole('combobox', { name: 'Search atlas' });
    await user.type(searchInput, 'Item');

    const results = within(searchDialog).getAllByRole('option');
    expect(results.length).toBeGreaterThan(1);
    expect(results[0]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowUp}');
    expect(results[0]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowDown}');
    expect(results[1]).toHaveAttribute('aria-selected', 'true');
    expect(results[0]).not.toHaveClass('bg-muted/70');
    expect(results[0]).not.toHaveClass('hover:bg-muted/70');
    expect(searchInput).toHaveAttribute('aria-activedescendant', results[1]?.id);

    await user.keyboard('{ArrowUp}');
    expect(results[0]).toHaveAttribute('aria-selected', 'true');

    const selectedResultId = results[0]?.getAttribute('data-node-id');
    const selectedResult = snapshot.nodes.find(node => node.id === selectedResultId);

    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog', { name: 'Search Atlas' })).not.toBeInTheDocument();
    expect(new URLSearchParams(globalThis.location.search).get('full')).toBeNull();
    expect(new URLSearchParams(globalThis.location.search).get('node')).toBe(selectedResultId);
    expect(
      screen.getByRole('complementary', { name: `${selectedResult?.shortTitle} inspector` }),
    ).toBeInTheDocument();
  });

  it('ranks an exact item title ahead of incidental source-path matches', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const ontahiModel = createNode('ontahi-model', {
      kind: 'model',
      markdown: '# Ontahi Model',
      semanticId: 'ontahi://atlas/model',
      shortTitle: 'Ontahi Model',
    });
    const incidentalMatch = createNode('incidental-model-match', {
      kind: 'concept',
      markdown: '# Implementation Surface',
      semanticId: 'atlas://atlas/ontahi-model/implementation-surface',
      shortTitle: 'Implementation Surface',
    });

    renderExplorer({
      value: { ...snapshot, nodes: [...snapshot.nodes, incidentalMatch, ontahiModel] },
    });
    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });

    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    await user.type(
      within(searchDialog).getByRole('combobox', { name: 'Search atlas' }),
      'ontahi model',
    );

    const results = within(searchDialog).getAllByRole('option');
    expect(results[0]).toHaveAttribute('data-node-id', ontahiModel.id);
    expect(results[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('finds an Item by a meaningful title acronym', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const sourceCodeOrganization = createNode('source-code-organization', {
      kind: 'system-primitive',
      markdown: '# Ontahi Source Code Organization',
      semanticId: 'ontahi.source-code-organization',
      shortTitle: 'Ontahi Source Code Organization',
    });

    renderExplorer({
      value: { ...snapshot, nodes: [...snapshot.nodes, sourceCodeOrganization] },
    });
    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });

    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    await user.type(
      within(searchDialog).getByRole('combobox', { name: 'Search atlas' }),
      'sco',
    );

    const results = within(searchDialog).getAllByRole('option');
    expect(results[0]).toHaveAttribute('data-node-id', sourceCodeOrganization.id);
    expect(results[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('matches title acronyms without returning incidental short-query matches', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans');
    const user = userEvent.setup();
    const workspaceInvitation = createNode('workspace-invitation', {
      kind: 'entity',
      markdown: '# Workspace Invitation',
      semanticId: 'atlas://atlas/access-and-identity/workspace-invitation',
      shortTitle: 'Workspace Invitation',
    });
    const incidentalTitleMatch = createNode('wire-protocol', {
      kind: 'plan',
      markdown: '# Relationship Command Wire Protocol',
      semanticId: 'ontahi://plans/128c-relationship-command-wire-protocol',
      shortTitle: 'Relationship Command Wire Protocol',
    });
    const incidentalMetadataMatch = createNode('goal-with-incidental-match', {
      kind: 'concept',
      markdown: '# Goal',
      semanticId: 'atlas://atlas/items/with-incidental-match',
      shortTitle: 'Goal',
      summary: 'A wide implementation surface.',
    });

    renderExplorer({
      value: {
        ...snapshot,
        nodes: [
          ...snapshot.nodes,
          incidentalTitleMatch,
          incidentalMetadataMatch,
          workspaceInvitation,
        ],
      },
    });
    fireEvent.keyDown(globalThis.window, { key: 'k', metaKey: true });

    const searchDialog = screen.getByRole('dialog', { name: 'Search Atlas' });
    await user.type(
      within(searchDialog).getByRole('combobox', { name: 'Search atlas' }),
      'WI',
    );

    const results = within(searchDialog).getAllByRole('option');
    expect(results).toHaveLength(1);
    expect(results[0]).toHaveAttribute('data-node-id', workspaceInvitation.id);
  });

  it('renders explicit merged PR evidence as an attachment outside evolution stages', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const mergedAt = new Date(Date.now() - 3 * 60 * 60 * 1_000).toISOString();
    const groupedAt = new Date(Date.now() - 27 * 60 * 60 * 1_000).toISOString();
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      evidence: [
        {
          id: 'github:acme/product#42->item-a:shapes',
          kind: 'shapes',
          provenance: 'explicit',
          targetNodeId: 'item-a',
          pullRequest: {
            authorAvatarUrl: 'https://avatars.example/javi',
            authorLogin: 'javi',
            mergeCommitSha: 'abc123',
            mergedByAvatarUrl: 'https://avatars.example/maintainer',
            mergedByLogin: 'maintainer',
            mergedAt: groupedAt,
            number: 42,
            repositoryFullName: 'acme/product',
            title: 'Connect implementation evidence',
            url: 'https://github.com/acme/product/pull/42',
          },
        },
        {
          id: 'github:acme/product#43->item-a:shapes',
          kind: 'shapes',
          provenance: 'explicit',
          targetNodeId: 'item-a',
          pullRequest: {
            authorAvatarUrl: 'https://avatars.example/javi',
            authorLogin: 'javi',
            mergeCommitSha: 'def456',
            mergedByAvatarUrl: 'https://avatars.example/maintainer',
            mergedByLogin: 'maintainer',
            mergedAt: groupedAt,
            number: 43,
            repositoryFullName: 'acme/product',
            title: 'Complete implementation evidence',
            url: 'https://github.com/acme/product/pull/43',
          },
        },
        {
          id: 'github:acme/product#44->item-a:shapes',
          kind: 'shapes',
          provenance: 'explicit',
          targetNodeId: 'item-a',
          pullRequest: {
            authorAvatarUrl: 'https://avatars.example/javi',
            authorLogin: 'javi',
            mergeCommitSha: 'ghi789',
            mergedByAvatarUrl: 'https://avatars.example/maintainer',
            mergedByLogin: 'maintainer',
            mergedAt,
            number: 44,
            repositoryFullName: 'acme/product',
            title: 'Verify implementation evidence',
            url: 'https://github.com/acme/product/pull/44',
          },
        },
      ],
    };

    renderExplorer({ value });
    const dialog = screen.getByRole('dialog');

    await user.click(within(dialog).getByRole('link', { name: 'evolution' }));

    const implementationEvidence = within(dialog).getByRole('region', {
      name: 'Observed delivery timeline',
    });
    const pullRequest = within(implementationEvidence).getByRole('link', {
      name: /Connect implementation evidence/,
    });
    const pastColumn = within(dialog).getByRole('heading', { name: 'Past' }).closest('section');

    expect(within(implementationEvidence).getByText('3 PRs')).toBeInTheDocument();
    const groupedDay = within(implementationEvidence).getByRole('button', {
      name: /2 pull requests on/,
    });
    const latestDay = within(implementationEvidence).getByRole('button', {
      name: /1 pull request on/,
    });
    expect(groupedDay).toHaveStyle({ height: '14px', width: '14px' });
    const groupedTooltip = groupedDay.closest('li')?.querySelector('[role="tooltip"]');
    const latestTooltip = latestDay.closest('li')?.querySelector('[role="tooltip"]');
    groupedDay.focus();
    await user.keyboard('{ArrowRight}');
    expect(latestDay).toHaveFocus();
    expect(groupedTooltip).toHaveClass('opacity-0');
    expect(groupedTooltip).not.toHaveClass('group-hover:opacity-100');
    expect(latestTooltip).toHaveClass('opacity-100');
    await user.keyboard('{ArrowLeft}');
    expect(groupedDay).toHaveFocus();
    await user.keyboard('{End}');
    expect(latestDay).toHaveFocus();
    await user.keyboard('{Home}');
    expect(groupedDay).toHaveFocus();
    expect(within(implementationEvidence).queryByText(/repository/)).not.toBeInTheDocument();
    expect(within(implementationEvidence).getByText('Now')).toBeInTheDocument();
    expect(implementationEvidence.querySelector('time')).toHaveClass('opacity-100');
    expect(pastColumn).not.toBeNull();
    expect(
      within(pastColumn as HTMLElement).queryByRole('link', {
        name: /Connect implementation evidence/,
      }),
    ).not.toBeInTheDocument();
    expect(pullRequest).toHaveAttribute('href', 'https://github.com/acme/product/pull/42');
    const tooltip = pullRequest.closest('li')?.querySelector('[role="tooltip"]');
    expect(tooltip).toHaveTextContent('#42');
    expect(tooltip).toHaveTextContent('#43');
    expect(tooltip?.querySelector('time')).not.toBeInTheDocument();
    expect(within(tooltip as HTMLElement).getAllByRole('img', { name: '@javi avatar' })).toHaveLength(
      2,
    );
    expect(within(tooltip as HTMLElement).getByText('#42')).toHaveClass('text-sky-300');
  });

  it('projects Plan evidence into an Item timeline with explicit attribution', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const interactionPlan = {
      ...createNode('interaction-plan', {
        kind: 'plan',
        semanticId: 'atlas://plans/149-interaction-model-v0',
        shortTitle: 'Interaction Model v0',
        markdown: 'Interaction model plan.',
      }),
      path: 'atlas://plans/149-interaction-model-v0',
    };
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, interactionPlan],
      edges: [
        ...snapshot.edges,
        {
          id: 'item-a-shaped-by-interaction-plan',
          from: 'item-a',
          to: interactionPlan.id,
          kind: 'shaped-by',
        },
      ],
      evidence: [
        {
          id: 'github:acme/product#149->interaction-plan:implements',
          kind: 'implements',
          provenance: 'explicit',
          targetNodeId: interactionPlan.id,
          pullRequest: {
            authorAvatarUrl: null,
            authorLogin: 'javi',
            mergeCommitSha: 'abc149',
            mergedByAvatarUrl: null,
            mergedByLogin: 'javi',
            mergedAt: '2026-11-23T03:52:21Z',
            number: 149,
            repositoryFullName: 'acme/product',
            title: 'Shape interaction behavior',
            url: 'https://github.com/acme/product/pull/149',
          },
        },
      ],
    };

    renderExplorer({ value });
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('link', { name: 'evolution' }));

    const timeline = within(dialog).getByRole('region', {
      name: 'Observed delivery timeline',
    });
    const pullRequest = within(timeline).getByRole('link', {
      name: /Shape interaction behavior/,
    });

    expect(pullRequest).toHaveTextContent('via ATL-149');
  });

  it('projects a published Component Version through the Plan that shaped an Item', async () => {
    globalThis.history.replaceState({}, '', '/internal/plans?full=item-a');
    const user = userEvent.setup();
    const releasePlan = createNode('release-plan', {
      kind: 'plan',
      semanticId: 'ontahi://plans/171-core-boundaries',
      shortTitle: 'Core Boundaries',
      statusGroup: 'done',
      markdown: 'Core boundary plan.',
    });
    const value: PlanWorkstreamSnapshot = {
      ...snapshot,
      nodes: [...snapshot.nodes, releasePlan],
      edges: [
        ...snapshot.edges,
        {
          id: 'item-a-shaped-by-release-plan',
          from: 'item-a',
          to: releasePlan.id,
          kind: 'shaped-by',
        },
      ],
      releases: [
        {
          id: 'github-release:acme/product#21',
          name: 'Product 1.0.0-alpha.21',
          prerelease: true,
          publishedAt: '2026-11-21T01:34:37Z',
          repositoryFullName: 'acme/product',
          tagName: 'v1.0.0-alpha.21',
          url: 'https://github.com/acme/product/releases/tag/v1.0.0-alpha.21',
          componentVersions: [
            {
              id: 'github-release:acme/product#21:@acme/core@1.0.0-alpha.21',
              packageName: '@acme/core',
              version: '1.0.0-alpha.21',
              notes:
                '### Patch Changes\n\n- Extract the portable model boundary.\n\nImplements `ontahi://plans/171-core-boundaries`.',
              bindings: [
                {
                  kind: 'implements',
                  provenance: 'explicit-release-note',
                  targetNodeId: releasePlan.id,
                },
              ],
            },
          ],
        },
      ],
    };

    renderExplorer({ value });
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('link', { name: 'evolution' }));

    const timeline = within(dialog).getByRole('region', {
      name: 'Observed delivery timeline',
    });
    const releaseMarker = within(timeline).getByRole('link', {
      name: 'Published release v1.0.0-alpha.21',
    });
    expect(releaseMarker).toHaveTextContent('alpha.21');
    expect(releaseMarker).toHaveAttribute(
      'href',
      'https://github.com/acme/product/releases/tag/v1.0.0-alpha.21',
    );
    expect(within(dialog).queryByText('Available in')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('link', { name: 'source' }));
    const versions = within(dialog).getByRole('region', {
      name: 'Published component versions',
    });
    const releaseLink = within(versions).getByRole('link', {
      name: /Product 1.0.0-alpha.21/,
    });

    expect(within(versions).getByText('Published versions')).toBeInTheDocument();
    expect(within(versions).getByText('@acme/core')).toBeInTheDocument();
    expect(within(versions).getByText('1.0.0-alpha.21')).toBeInTheDocument();
    expect(
      within(versions).getByRole('link', {
        name: 'View @acme/core@1.0.0-alpha.21 on npm',
      }),
    ).toHaveAttribute(
      'href',
      'https://www.npmjs.com/package/@acme/core/v/1.0.0-alpha.21',
    );
    expect(releaseLink).toHaveAttribute(
      'href',
      'https://github.com/acme/product/releases/tag/v1.0.0-alpha.21',
    );
    expect(within(versions).getByText('Extract the portable model boundary.')).toBeInTheDocument();
  });

});
