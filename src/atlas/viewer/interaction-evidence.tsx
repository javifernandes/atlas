'use client';

import { ExternalLink, LoaderCircle, Maximize2, PanelsTopLeft, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  getStorybookDeepLink,
  getStorybookEvidenceForItem,
  getStorybookPreviewUrl,
} from '@/atlas/evidence/storybook-evidence';
import { cn } from '@/lib/classes';

export const StorybookPreview = ({
  src,
  title,
  frameClassName,
  expandable = true,
}: {
  src: string;
  title: string;
  frameClassName?: string;
  expandable?: boolean;
}) => {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previewSrc, setPreviewSrc] = useState<string>();
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const resetPreview = () => {
    setStatus('loading');
    setFrameLoaded(false);
    setPreviewSrc(undefined);
    setAttempt(value => value + 1);
  };

  useEffect(() => {
    const preview = new URL(src, window.location.href);
    const previewHostIsLocal = preview.hostname === 'localhost' || preview.hostname === '127.0.0.1';
    const availabilityController = new AbortController();
    const onMessage = (message: MessageEvent) => {
      if (message.origin !== preview.origin || message.source !== iframe.current?.contentWindow) {
        return;
      }

      try {
        const payload = typeof message.data === 'string' ? JSON.parse(message.data) : message.data;
        if (payload?.key !== 'storybook-channel') return;
        const event = payload.event;
        if (event?.type === 'storyRendered' && event.args?.[0] === preview.searchParams.get('id')) {
          setStatus('ready');
        }
        if (event?.type === 'storyMissing' || event?.type === 'storyThrewException') {
          setStatus('error');
        }
      } catch {
        // Other messages from the preview need not contain JSON.
      }
    };

    window.addEventListener('message', onMessage);
    setPreviewSrc(src);

    if (previewHostIsLocal) {
      void fetch(preview.origin, {
        mode: 'no-cors',
        signal: availabilityController.signal,
      }).catch(() => {
        if (!availabilityController.signal.aborted) {
          setStatus(current => current === 'loading' ? 'error' : current);
        }
      });
    }

    return () => {
      availabilityController.abort();
      window.removeEventListener('message', onMessage);
    };
  }, [attempt, src]);

  useEffect(() => {
    if (status !== 'loading') return;
    // Some embedded previews load without forwarding Storybook's render event.
    const timer = window.setTimeout(
      () => setStatus(current =>
        current === 'loading' ? (frameLoaded ? 'ready' : 'error') : current,
      ),
      frameLoaded ? 1_200 : 15_000,
    );
    return () => window.clearTimeout(timer);
  }, [attempt, frameLoaded, status]);

  useEffect(() => {
    if (!expanded) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  return (
    <>
      <div className='relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border/55 bg-[#0a0a0a]'>
      <iframe
        className={cn(
          'block w-full [color-scheme:dark]',
          frameClassName ?? 'h-full min-h-[30rem]',
          status !== 'ready' && 'invisible',
        )}
        key={attempt}
        onLoad={() => previewSrc && setFrameLoaded(true)}
        ref={iframe}
        src={previewSrc}
        title={title}
      />
      {status !== 'error' ? (
        <div className='absolute right-2 top-2 z-10 flex items-center gap-1'>
          {expandable ? (
            <button
              aria-label='Expand Storybook preview'
              className='grid size-8 place-items-center rounded-md border border-white/20 bg-[#11171e]/95 text-white/75 shadow-sm hover:border-white/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
              onClick={() => setExpanded(true)}
              title='Expand Storybook preview'
              type='button'
            >
              <Maximize2 aria-hidden='true' className='size-4' />
            </button>
          ) : null}
          <button
            aria-label='Reset Storybook preview'
            className='grid size-8 place-items-center rounded-md border border-white/20 bg-[#11171e]/95 text-white/75 shadow-sm hover:border-white/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
            onClick={resetPreview}
            title='Reset Storybook preview'
            type='button'
          >
            <RotateCcw aria-hidden='true' className='size-4' />
          </button>
        </div>
      ) : null}
      {status === 'loading' ? (
        <div
          role='status'
          className='absolute inset-0 grid place-content-center justify-items-center gap-3 px-4 text-center'
        >
          <span className='relative grid size-12 place-items-center text-primary' aria-hidden='true'>
            <LoaderCircle
              className='absolute inset-0 size-full opacity-50 motion-safe:animate-spin'
              strokeWidth={1.25}
            />
            <PanelsTopLeft className='size-5' strokeWidth={1.5} />
          </span>
          <span className='text-sm font-medium text-muted-foreground'>Loading Storybook preview…</span>
        </div>
      ) : null}
      {status === 'error' ? (
        <div className='absolute inset-0 grid place-content-center justify-items-center gap-4 bg-[radial-gradient(circle_at_center,rgba(255,71,133,0.08),transparent_58%)] px-6 text-center'>
          <span
            aria-hidden='true'
            className='relative grid size-14 place-items-center rounded-2xl border border-[#ff4785]/25 bg-[#ff4785]/10 text-[#ff4785] shadow-[0_12px_40px_rgba(255,71,133,0.08)]'
          >
            <PanelsTopLeft className='size-6' strokeWidth={1.6} />
            <span className='absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full border-2 border-[#0a0a0a] bg-[#27272a] text-zinc-300'>
              <X className='size-3' strokeWidth={2} />
            </span>
          </span>
          <div className='grid gap-1.5'>
            <p role='status' className='text-sm font-medium text-foreground'>Storybook is unavailable</p>
            <p className='max-w-xs text-xs leading-5 text-muted-foreground'>
              The UI evidence server did not respond.
            </p>
          </div>
          <button
            className='inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/45 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-[#ff4785]/40 hover:bg-[#ff4785]/5'
            onClick={resetPreview}
            type='button'
          >
            <RotateCcw className='size-3.5' />
            Retry preview
          </button>
        </div>
      ) : null}
      </div>
      {expanded
        ? createPortal(
            <div
              aria-label={`${title} expanded`}
              aria-modal='true'
              className='fixed inset-0 z-[260] flex flex-col bg-background/90 p-4 backdrop-blur-xl sm:p-7'
              role='dialog'
            >
              <div className='mx-auto flex h-full w-full max-w-[96rem] flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-2xl'>
                <header className='flex shrink-0 items-center gap-4 px-5 py-3'>
                  <div className='min-w-0 flex-1'>
                    <p className='font-mono text-[10px] uppercase tracking-[0.14em] text-primary'>
                      Storybook preview
                    </p>
                    <h3 className='truncate text-base font-semibold'>{title.replace(/ Storybook preview$/, '')}</h3>
                  </div>
                  <button
                    aria-label='Close expanded Storybook preview'
                    className='grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted/50 focus-visible:text-foreground focus-visible:outline-none'
                    onClick={() => setExpanded(false)}
                    type='button'
                  >
                    <X aria-hidden='true' className='size-5' strokeWidth={1.75} />
                  </button>
                </header>
                <div className='flex min-h-0 flex-1 px-3 pb-3'>
                  <StorybookPreview
                    expandable={false}
                    frameClassName='h-full min-h-0'
                    src={src}
                    title={`${title} expanded frame`}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
};

export const InteractionEvidence = ({ itemId }: { itemId: string }) => {
  const evidence = useMemo(() => getStorybookEvidenceForItem(itemId), [itemId]);
  const [selectedId, setSelectedId] = useState(evidence[0]?.id ?? '');
  const selected = evidence.find(item => item.id === selectedId) ?? evidence[0];
  const deepLink = selected ? getStorybookDeepLink(selected) : null;
  const previewUrl = selected ? getStorybookPreviewUrl(selected) : null;

  useEffect(() => {
    setSelectedId(evidence[0]?.id ?? '');
  }, [evidence]);

  if (!selected) {
    return (
      <div className='flex h-full items-center justify-center text-sm text-muted-foreground'>
        No inspectable UI evidence is registered yet.
      </div>
    );
  }

  return (
    <div className='grid h-full min-h-0 grid-cols-[minmax(13rem,18rem)_minmax(0,1fr)]'>
      <nav
        aria-label='Storybook evidence'
        className='min-h-0 overflow-y-auto border-r border-border/45 px-3 py-16'
      >
        <p className='px-3 pb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground'>
          Inspectable states
        </p>
        <div className='space-y-1'>
          {evidence.map(item => (
            <button
              className={cn(
                'w-full rounded-lg px-3 py-2.5 text-left transition-colors',
                selected.id === item.id
                  ? 'bg-primary/10 text-foreground'
                  : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground',
              )}
              key={item.id}
              onClick={() => setSelectedId(item.id)}
              type='button'
            >
              <span className='block text-sm font-medium'>{item.title}</span>
              <span className='mt-1 block font-mono text-[9px] uppercase tracking-[0.1em] text-primary/80'>
                {item.activity}
              </span>
            </button>
          ))}
        </div>
      </nav>
      <div className='flex min-h-0 min-w-0 flex-col px-5 pb-5 pt-14'>
        <header className='flex items-start justify-between gap-5 pb-4'>
          <div>
            <h3 className='text-lg font-semibold'>{selected.title}</h3>
            <p className='mt-1 text-sm text-muted-foreground'>{selected.description}</p>
          </div>
          {deepLink ? (
            <a
              className='inline-flex shrink-0 items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary'
              href={deepLink}
              rel='noreferrer'
              target='_blank'
            >
              Open in Storybook <ExternalLink className='size-3.5' />
            </a>
          ) : null}
        </header>
        {previewUrl ? (
          <StorybookPreview
            key={previewUrl}
            src={previewUrl}
            title={`${selected.title} Storybook preview`}
          />
        ) : (
          <div className='flex min-h-0 flex-1 items-center justify-center rounded-xl border border-dashed border-border/55 bg-muted/10 px-8 text-center'>
            <div className='max-w-md'>
              <p className='text-sm font-medium'>Storybook preview is not configured.</p>
              <p className='mt-2 text-sm text-muted-foreground'>
                This semantic binding remains available without making Storybook a runtime
                dependency. Configure NEXT_PUBLIC_ATLAS_STORYBOOK_URL to inspect its UI realization.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
