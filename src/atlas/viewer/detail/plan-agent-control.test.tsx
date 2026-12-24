import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ItemChangeProposalControl } from './plan-agent-control';

const useDurableOperation = vi.hoisted(() => vi.fn());
const executeOperation = vi.hoisted(() => vi.fn(
  async (): Promise<{ message?: string; ok: boolean }> => ({ ok: true }),
));
const useOperation = vi.hoisted(() => vi.fn(() => ({ executeAsync: executeOperation })));
const refetchProposals = vi.hoisted(() => vi.fn(async () => ({ data: [] })));
const useGraphQuery = vi.hoisted(() => vi.fn(() => ({ data: [], refetch: refetchProposals })));

vi.mock('@ontahi/react/graph', () => ({ useDurableOperation, useGraphQuery, useOperation }));

const idleRun = () => ({
  executeAsync: vi.fn(async () => ({
    ok: true,
    kind: 'success',
    value: { taskId: 'atlas.workspace.propose-item-change', runId: 'run-1' },
  })),
  finalValue: undefined,
  isCancelled: false,
  isCompleted: false,
  isFailed: false,
  isPending: false,
  isQueued: false,
  isRunning: false,
  isWaiting: false,
  runError: undefined,
});

describe('ItemChangeProposalControl', () => {
  beforeEach(() => {
    useDurableOperation.mockReset();
    refetchProposals.mockClear();
    executeOperation.mockClear();
    useGraphQuery.mockReturnValue({ data: [], refetch: refetchProposals });
  });

  it('starts a durable change proposal with an optional selection', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const user = userEvent.setup();
    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await user.click(screen.getByRole('button', { name: 'Propose change' }));
    const instruction = screen.getByRole('textbox', { name: 'Change instruction' });
    await user.clear(instruction);
    await user.type(instruction, 'Explain the durability boundary.');
    await user.click(screen.getByRole('button', { name: 'Suggest' }));

    expect(run.executeAsync).toHaveBeenCalledWith({
      workspace: expect.objectContaining({ locator: { id: 'workspace-1' } }),
      itemId: 'atlas-model/agent-run',
      instruction: 'Explain the durability boundary.',
      selection: null,
      anchorType: 'item',
      anchorKey: null,
      anchorMetadataJson: '{}',
    });
  });

  it('offers the default instruction as a ghost suggestion accepted with Tab', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const user = userEvent.setup();
    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await user.click(screen.getByRole('button', { name: 'Propose change' }));
    const instruction = screen.getByRole('textbox', { name: 'Change instruction' });
    expect(instruction).toHaveValue('');
    expect(instruction).toHaveAttribute(
      'placeholder',
      'Improve this Item while preserving its intent and structure.',
    );

    await user.type(instruction, '{Tab}');
    expect(instruction).toHaveValue('Improve this Item while preserving its intent and structure.');
  });

  it('opens a contextual suggestion from selected Item text', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const ContextualControl = () => {
      const rootRef = useRef<HTMLDivElement>(null);

      return (
        <div>
          <div ref={rootRef}>Current wording</div>
          <ItemChangeProposalControl
            itemId='atlas-model/agent-run'
            selectionRootRef={rootRef}
            workspaceId='workspace-1'
          />
        </div>
      );
    };
    render(<ContextualControl />);
    const text = screen.getByText('Current wording').firstChild;
    const range = document.createRange();
    range.selectNodeContents(text!);
    Object.defineProperty(range, 'getBoundingClientRect', {
      value: () => ({ left: 100, top: 100, width: 120 }),
    });
    const selection = globalThis.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.mouseUp(document);

    const contextualTrigger = screen.getByRole('button', { name: 'Suggest a change to selected text' });
    expect(contextualTrigger.parentElement).toBe(document.body);
    await userEvent.click(contextualTrigger);
    expect(screen.getByText('“Current wording”')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Propose Item change' }).parentElement).toBe(document.body);
    await userEvent.type(screen.getByRole('textbox', { name: 'Change instruction' }), '{Tab}');
    await userEvent.click(screen.getByRole('button', { name: 'Suggest' }));

    expect(run.executeAsync).toHaveBeenCalledWith(expect.objectContaining({
      anchorType: 'text_range',
      anchorMetadataJson: '{"exact":"Current wording"}',
      selection: 'Current wording',
    }));
  });

  it('starts a block-anchored suggestion from the inline agent affordance', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const BlockControl = () => {
      const rootRef = useRef<HTMLDivElement>(null);

      return (
        <div>
          <div ref={rootRef}>
            <p data-atlas-block-id='markdown:paragraph-2'>A complete paragraph</p>
          </div>
          <ItemChangeProposalControl
            itemId='atlas-model/agent-run'
            selectionRootRef={rootRef}
            workspaceId='workspace-1'
          />
        </div>
      );
    };
    render(<BlockControl />);
    const paragraph = screen.getByText('A complete paragraph');
    fireEvent.mouseMove(paragraph);
    const contextualTrigger = screen.getByRole('button', { name: 'Suggest a change to this block' });
    fireEvent.mouseOut(paragraph, { relatedTarget: contextualTrigger });
    expect(contextualTrigger).toBeInTheDocument();
    await userEvent.click(contextualTrigger);
    const instruction = screen.getByRole('textbox', { name: 'Change instruction' });
    await userEvent.type(instruction, '{Tab}');
    await userEvent.click(screen.getByRole('button', { name: 'Suggest' }));

    expect(run.executeAsync).toHaveBeenCalledWith(expect.objectContaining({
      anchorKey: 'markdown:paragraph-2',
      anchorMetadataJson: '{}',
      anchorType: 'block',
      selection: null,
    }));
  });

  it('shows the number of unresolved proposals on the Item affordance', () => {
    useDurableOperation.mockReturnValue(idleRun());
    useGraphQuery.mockReturnValue({
      data: [
        { id: 'proposal-1', anchorKey: null },
        { id: 'proposal-2', anchorKey: 'markdown:paragraph-2' },
      ] as never,
      refetch: refetchProposals,
    });

    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    expect(screen.getByRole('button', { name: 'Review proposal' })).toHaveTextContent('2');
  });

  it('isolates proposal cache entries by Workspace and Item', () => {
    useDurableOperation.mockReturnValue(idleRun());
    const { rerender } = render(
      <ItemChangeProposalControl itemId='workspace-invitation' workspaceId='workspace-1' />,
    );

    expect(useGraphQuery).toHaveBeenCalledWith(expect.anything(), {
      queryKey: [
        'AtlasItemChangeProposal',
        'item-change-proposals',
        'workspace-1',
        'workspace-invitation',
      ],
    });

    rerender(<ItemChangeProposalControl itemId='membership' workspaceId='workspace-1' />);
    expect(useGraphQuery).toHaveBeenCalledWith(expect.anything(), {
      queryKey: [
        'AtlasItemChangeProposal',
        'item-change-proposals',
        'workspace-1',
        'membership',
      ],
    });
  });

  it('removes proposal anchor decorations when leaving an Item', () => {
    useDurableOperation.mockReturnValue(idleRun());
    useGraphQuery.mockReturnValue({
      data: [{ id: 'proposal-1', anchorKey: 'markdown:paragraph-2' }] as never,
      refetch: refetchProposals,
    });
    const root = document.createElement('div');
    root.innerHTML = '<p data-atlas-block-id="markdown:paragraph-2">Paragraph</p>';
    const selectionRootRef = { current: root };
    const { unmount } = render(
      <ItemChangeProposalControl
        itemId='workspace-invitation'
        selectionRootRef={selectionRootRef}
        workspaceId='workspace-1'
      />,
    );

    expect(root.firstElementChild).toHaveAttribute('data-agent-proposals', '1');
    unmount();
    expect(root.firstElementChild).not.toHaveAttribute('data-agent-proposals');
  });

  it('opens a compact inbox and reviews a proposal without leaving the Item', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    useGraphQuery.mockReturnValue({
      data: [{
        id: 'proposal-1',
        currentRevisionId: 'revision-1',
        anchorKey: 'markdown:paragraph-2',
        anchorMetadataJson: '{}',
        anchorType: 'block',
        baseContent: 'Current content',
        baseRevision: 'revision-1',
        createdAt: '2026-12-20T00:00:00.000Z',
        instruction: 'Clarify this block.',
        itemId: 'atlas-model/agent-run',
        proposedContent: 'Proposed content',
        providerRunId: 'run-1',
        resolvedAt: null,
        selection: null,
        status: 'ready',
        summary: 'Clarified the block.',
        workspaceId: 'workspace-1',
      }] as never,
      refetch: refetchProposals,
    });
    render(
      <ItemChangeProposalControl
        itemId='atlas-model/agent-run'
        renderProposalContent={content => <p>{content}</p>}
        workspaceId='workspace-1'
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Review proposal' }));
    expect(screen.getByText('Agent proposals')).toBeInTheDocument();
    expect(screen.getByText('Clarified the block.')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Clarified the block.'));

    expect(screen.getByRole('dialog', { name: 'Review agent proposal' })).toBeInTheDocument();
    expect(screen.getByText('Current content')).toBeInTheDocument();
    expect(screen.getByText('Proposed content')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Revision feedback' }), 'Keep the example.');
    await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    expect(run.executeAsync).toHaveBeenCalledWith({
      proposal: expect.objectContaining({ locator: { id: 'proposal-1' } }),
      expectedRevisionId: 'revision-1',
      feedback: 'Keep the example.',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(executeOperation).toHaveBeenCalledWith({
      workspace: expect.objectContaining({ locator: { id: 'workspace-1' } }),
      proposalId: 'proposal-1',
      expectedRevisionId: 'revision-1',
    });
    expect(refetchProposals).toHaveBeenCalled();
  });

  it('keeps a completed proposal reachable through the review control', async () => {
    useDurableOperation.mockReturnValue({
      ...idleRun(),
      finalValue: {
        baseContent: 'Before',
        proposalId: 'proposal-1',
        summary: 'Clarified wording.',
        proposedContent: 'After',
      },
      isCompleted: true,
    });

    const onReviewProposal = vi.fn();
    render(
      <ItemChangeProposalControl
        itemId='atlas-model/agent-run'
        onReviewProposal={onReviewProposal}
        workspaceId='workspace-1'
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Review proposal' }));
    expect(refetchProposals).toHaveBeenCalled();
    expect(onReviewProposal).toHaveBeenCalled();
    expect(screen.queryByText('Clarified wording.')).not.toBeInTheDocument();
  });

  it('keeps proposal resolution failures visible in the review dialog', async () => {
    useDurableOperation.mockReturnValue(idleRun());
    executeOperation.mockResolvedValueOnce({ ok: false, message: 'The Source changed.' });
    useGraphQuery.mockReturnValue({
      data: [{
        id: 'proposal-1',
        anchorKey: null,
        anchorMetadataJson: '{}',
        anchorType: 'item',
        baseContent: 'Current content',
        baseRevision: 'revision-1',
        createdAt: '2026-12-20T00:00:00.000Z',
        instruction: 'Clarify this Item.',
        itemId: 'atlas-model/agent-run',
        proposedContent: 'Proposed content',
        providerRunId: 'run-1',
        resolvedAt: null,
        selection: null,
        status: 'ready',
        summary: 'Clarified the Item.',
        workspaceId: 'workspace-1',
      }] as never,
      refetch: refetchProposals,
    });
    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await userEvent.click(screen.getByRole('button', { name: 'Review proposal' }));
    await userEvent.click(screen.getByText('Clarified the Item.'));
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The Source changed.');
    expect(screen.getByRole('dialog', { name: 'Review agent proposal' })).toBeInTheDocument();
  });

  it('keeps accepted changes visible and publishes them from the Item control', async () => {
    useDurableOperation.mockReturnValue(idleRun());
    const proposalResult = { data: [], refetch: refetchProposals };
    const outboundResult = {
        data: [{
          id: 'outbound-1',
          itemId: 'atlas-model/agent-run',
          repository: 'acme/atlas',
          sourcePath: 'atlas/items/agent-run.md',
          status: 'pending-publication',
          pullRequestUrl: null,
          publicationError: null,
          createdAt: '2026-12-22T00:00:00.000Z',
          updatedAt: '2026-12-22T00:00:00.000Z',
        }] as never,
        refetch: refetchProposals,
      };
    const deliveryResult = {
      data: [{
        id: 'delivery-1',
        outboundChangeId: 'outbound-1',
        provider: 'github',
        mode: 'pull-request',
        status: 'published',
        externalId: '42',
        externalUrl: 'https://github.com/acme/atlas/pull/42',
        error: null,
      }] as never,
      refetch: refetchProposals,
    };
    useGraphQuery.mockImplementation((...args: unknown[]) => {
      const options = args[1] as { queryKey?: string[] } | undefined;
      return options?.queryKey?.[0] === 'AtlasOutboundChange'
        ? outboundResult
        : options?.queryKey?.[0] === 'AtlasChangeDelivery'
          ? deliveryResult
          : proposalResult;
    });
    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await userEvent.click(screen.getByRole('button', { name: '1 accepted change' }));
    expect(screen.getByText('Git publication history for this Item')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Publish PR' }));

    expect(executeOperation).toHaveBeenLastCalledWith({
      workspace: expect.objectContaining({ locator: { id: 'workspace-1' } }),
      outboundChangeId: 'outbound-1',
    });
  });

  it('renders a published delivery as provider-neutral history with its external reference', async () => {
    useDurableOperation.mockReturnValue(idleRun());
    useGraphQuery.mockImplementation((...args: unknown[]) => {
      const options = args[1] as { queryKey?: string[] } | undefined;
      if (options?.queryKey?.[0] === 'AtlasOutboundChange') {
        return {
          data: [{
            id: 'outbound-1',
            itemId: 'atlas-model/agent-run',
            repository: 'acme/atlas',
            sourcePath: 'atlas/items/agent-run.md',
            status: 'published',
            pullRequestUrl: null,
            publicationError: null,
            createdAt: '2026-12-22T00:00:00.000Z',
            updatedAt: '2026-12-22T00:00:00.000Z',
          }] as never,
          refetch: refetchProposals,
        };
      }
      if (options?.queryKey?.[0] === 'AtlasChangeDelivery') {
        return {
          data: [{
            id: 'delivery-1',
            outboundChangeId: 'outbound-1',
            provider: 'github',
            mode: 'pull-request',
            status: 'published',
            externalId: '42',
            externalUrl: 'https://github.com/acme/atlas/pull/42',
            error: null,
          }] as never,
          refetch: refetchProposals,
        };
      }
      return { data: [], refetch: refetchProposals };
    });

    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await userEvent.click(screen.getByRole('button', { name: '1 accepted change' }));
    expect(screen.getByText('github pull request · published')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open PR #42' })).toHaveAttribute('href', 'https://github.com/acme/atlas/pull/42');
  });

  it('keeps progress reachable after the task editor closes', async () => {
    useDurableOperation.mockReturnValue({
      ...idleRun(),
      isRunning: true,
    });

    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    const trigger = screen.getByRole('button', { name: 'Agent working' });
    await userEvent.click(trigger);
    expect(screen.getByRole('status')).toHaveTextContent('Working');
    await userEvent.click(screen.getByRole('button', { name: 'Close agent task' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(trigger).toBeInTheDocument();
  });
});
