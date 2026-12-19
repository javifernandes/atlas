import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InteractionEvidence, StorybookPreview } from './interaction-evidence';

const itemId = 'spec-workstream-atlas.access-identity.workspace.respond-to-invitation';
const previousStorybookUrl = process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (previousStorybookUrl === undefined) {
    delete process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL;
  } else {
    process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL = previousStorybookUrl;
  }
});

describe('InteractionEvidence', () => {
  it('shows the selected semantic state as a live Storybook realization', () => {
    process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL = 'https://storybook.example.test';
    render(<InteractionEvidence itemId={itemId} />);

    const initialPreview = screen.getByTitle('Checking invitation Storybook preview');
    expect(initialPreview).toHaveClass('invisible');
    fireEvent.load(initialPreview);
    expect(initialPreview).toHaveClass('invisible');
    fireEvent(
      window,
      new MessageEvent('message', {
        origin: 'https://storybook.example.test',
        source: (initialPreview as HTMLIFrameElement).contentWindow,
        data: JSON.stringify({
          key: 'storybook-channel',
          event: {
            type: 'storyRendered',
            args: ['interactions-respond-to-workspace-invitation--checking-invitation'],
          },
        }),
      }),
    );
    expect(initialPreview).not.toHaveClass('invisible');
    expect(initialPreview).toHaveAttribute(
      'src',
      expect.stringContaining(
        'https://storybook.example.test/iframe.html?id=interactions-respond-to-workspace-invitation--checking-invitation',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /Identity mismatch/i }));

    const nextPreview = screen.getByTitle('Identity mismatch Storybook preview');
    expect(nextPreview).toHaveClass('invisible');
    fireEvent.load(nextPreview);
    expect(nextPreview).toHaveClass('invisible');
    fireEvent(
      window,
      new MessageEvent('message', {
        origin: 'https://storybook.example.test',
        source: (nextPreview as HTMLIFrameElement).contentWindow,
        data: JSON.stringify({
          key: 'storybook-channel',
          event: {
            type: 'storyRendered',
            args: ['interactions-respond-to-workspace-invitation--identity-mismatch'],
          },
        }),
      }),
    );
    expect(nextPreview).not.toHaveClass('invisible');
    expect(nextPreview).toHaveAttribute(
      'src',
      expect.stringContaining('--identity-mismatch&viewMode=story'),
    );
    expect(screen.getByRole('link', { name: /Open in Storybook/i })).toHaveAttribute(
      'href',
      expect.stringContaining('--identity-mismatch'),
    );
  });

  it('explains when an Interaction has no registered UI evidence', () => {
    render(<InteractionEvidence itemId='unregistered-item' />);

    expect(screen.getByText('No inspectable UI evidence is registered yet.')).toBeVisible();
  });

  it('keeps the semantic binding visible without rendering broken Storybook surfaces', () => {
    delete process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL;
    render(<InteractionEvidence itemId={itemId} />);

    expect(screen.getAllByText('Checking invitation')).toHaveLength(2);
    expect(screen.getAllByText('resolve-context')).toHaveLength(2);
    expect(screen.getByText('Storybook preview is not configured.')).toBeVisible();
    expect(screen.queryByTitle(/Storybook preview/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open in Storybook/i })).not.toBeInTheDocument();
  });

  it('expands the selected Storybook state without leaving the Interaction', () => {
    process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL = 'https://storybook.example.test';
    render(<InteractionEvidence itemId={itemId} />);

    fireEvent.click(screen.getByRole('button', { name: 'Expand Storybook preview' }));

    const dialog = screen.getByRole('dialog', {
      name: 'Checking invitation Storybook preview expanded',
    });
    expect(dialog).toBeVisible();
    expect(
      screen.getByTitle('Checking invitation Storybook preview expanded frame'),
    ).toHaveAttribute('src', expect.stringContaining('--checking-invitation'));

    fireEvent.click(
      screen.getByRole('button', { name: 'Close expanded Storybook preview' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTitle('Checking invitation Storybook preview')).toBeInTheDocument();
  });
});

describe('Storybook preview loading', () => {
  const src = 'https://storybook.example.test/iframe.html?id=todo-list-creation';

  it('reveals a loaded iframe if its Storybook notification never arrives', () => {
    vi.useFakeTimers();
    render(<StorybookPreview src={src} title='Review proposal' />);
    const frame = screen.getByTitle('Review proposal');
    fireEvent.load(frame);
    expect(frame).toHaveClass('invisible');
    expect(screen.getByRole('status')).toHaveTextContent('Loading Storybook preview');

    act(() => vi.advanceTimersByTime(1_200));

    expect(frame).not.toHaveClass('invisible');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('resets only the iframe and loads the same story again', () => {
    vi.useFakeTimers();
    render(<StorybookPreview src={src} title='Review proposal' />);
    const first = screen.getByTitle('Review proposal');
    fireEvent.load(first);
    act(() => vi.advanceTimersByTime(1_200));
    expect(first).not.toHaveClass('invisible');

    fireEvent.click(screen.getByRole('button', { name: 'Reset Storybook preview' }));
    const reset = screen.getByTitle('Review proposal');
    expect(reset).not.toBe(first);
    expect(reset).toHaveAttribute('src', src);
    expect(reset).toHaveClass('invisible');

    fireEvent.load(reset);
    act(() => vi.advanceTimersByTime(1_200));
    expect(reset).not.toHaveClass('invisible');
  });

  it('lets the user retry when the iframe never loads', () => {
    vi.useFakeTimers();
    render(<StorybookPreview src={src} title='Review proposal' />);
    const first = screen.getByTitle('Review proposal');
    act(() => vi.advanceTimersByTime(15_000));
    expect(screen.getByRole('status')).toHaveTextContent('Storybook is unavailable');

    fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));
    const retried = screen.getByTitle('Review proposal');
    expect(retried).not.toBe(first);
    expect(retried).toHaveAttribute('src', src);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Storybook preview');
    fireEvent.load(retried);
    act(() => vi.advanceTimersByTime(1_200));
    expect(retried).not.toHaveClass('invisible');
  });

  it('replaces an unreachable local preview with a dark error surface', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Connection refused')));

    render(
      <StorybookPreview
        src='http://localhost:6006/iframe.html?id=todo-list-creation'
        title='Review proposal'
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Storybook is unavailable'),
    );
    expect(screen.getByText(/The UI evidence server did not respond/)).toBeVisible();
    expect(screen.queryByText(/semantic model remains available/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry preview' })).toBeVisible();
    expect(screen.getByTitle('Review proposal')).toHaveClass('invisible');
  });
});
