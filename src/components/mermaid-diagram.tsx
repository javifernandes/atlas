'use client';

import mermaid from 'mermaid';
import { ArrowDown, ArrowRight, CodeXml, Download, Maximize2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { Modal } from './ui/modal';
import { HighlightedSource } from './highlighted-source';
import { useTheme } from './theme-provider';

type MermaidDiagramVariant = 'atlas-state' | 'default';

const flowchartHeader =
  /^((?:\s*---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$))?(?:\s*%%[^\n]*\n)*\s*(?:graph|flowchart)[ \t]+)(TB|TD|BT|LR|RL)\b/;

const atlasStateTheme = (dark: boolean) => ({
  darkMode: dark,
  background: 'transparent',
  fontFamily: 'system-ui, sans-serif',
  lineColor: dark ? '#52615f' : '#82908e',
  primaryBorderColor: dark ? '#344744' : '#a6b8b4',
  primaryColor: dark ? '#111716' : '#f7faf9',
  primaryTextColor: dark ? '#e7eeec' : '#26312f',
  secondaryBorderColor: dark ? '#2d3d3a' : '#b6c5c2',
  secondaryColor: dark ? '#0d1211' : '#f0f5f3',
  tertiaryColor: 'transparent',
  transitionColor: dark ? '#60736f' : '#71827e',
});

const atlasStateThemeCss = `
  .statediagram-state rect.basic,
  .stateGroup rect,
  .node rect,
  .cluster rect {
    rx: 12px;
    ry: 12px;
    stroke-width: 1px;
  }
  .edgePath path,
  .transition {
    stroke-width: 1.15px;
  }
  .edgeLabel rect,
  .label-container {
    rx: 7px;
    ry: 7px;
    opacity: 0.92;
  }
  .edgeLabel,
  .stateLabel {
    font-size: 13px;
  }
  .state-start,
  .state-end {
    opacity: 0.72;
  }
`;

export const MermaidDiagram = ({
  code,
  variant = 'default',
}: {
  code: string;
  variant?: MermaidDiagramVariant;
}) => {
  const { theme } = useTheme();
  const id = `atlas-mermaid-${useId().replaceAll(':', '-')}`;
  const [svg, setSvg] = useState<string>();
  const [error, setError] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [direction, setDirection] = useState('');
  const authoredDirection = code.match(flowchartHeader)?.[2];
  const horizontal = /^(LR|RL)$/.test(direction || authoredDirection || '');
  const DirectionIcon = horizontal ? ArrowRight : ArrowDown;
  const directionLabel = horizontal ? 'Switch to vertical layout' : 'Switch to horizontal layout';
  const renderedCode = direction && authoredDirection
    ? code.replace(flowchartHeader, (_, header: string) => header + direction)
    : code;

  useEffect(() => {
    let active = true;

    const dark = theme === 'dark';

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeCSS: atlasStateThemeCss,
      themeVariables: atlasStateTheme(dark),
    });
    void mermaid
      .render(id, renderedCode)
      .then(result => {
        if (active) {
          setSvg(result.svg);
          setError(undefined);
        }
      })
      .catch(reason => {
        if (active) {
          setSvg(undefined);
          setError(reason instanceof Error ? reason.message : 'Could not render diagram');
        }
      });

    return () => {
      active = false;
    };
  }, [renderedCode, id, theme]);

  const renderActions = (inDialog: boolean) => (
        <div className='flex flex-wrap items-center justify-end gap-2 p-2'>
        <button
          aria-label='Show Mermaid source'
          aria-pressed={showSource}
          title={showSource ? 'Show diagram' : 'Show Mermaid source'}
          className='inline-grid size-8 place-items-center rounded-md border border-border/70 text-muted-foreground hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-foreground'
          type='button'
          onClick={() => setShowSource(value => !value)}
        >
          <CodeXml aria-hidden='true' className='size-4' />
        </button>
        {!showSource && svg ? <>
        {authoredDirection ? (
          <button
            aria-label={directionLabel}
            title={directionLabel}
            type='button'
            className='inline-grid size-8 place-items-center rounded-md border border-border/70 text-muted-foreground hover:text-foreground'
            onClick={() => setDirection(horizontal ? 'TB' : 'LR')}
          >
            <DirectionIcon aria-hidden='true' className='size-4' />
          </button>
        ) : null}
        <button
          aria-label='Download diagram as SVG'
          title='Download diagram as SVG'
          className='inline-grid size-8 place-items-center rounded-md border border-border/70 text-muted-foreground hover:text-foreground'
          type='button'
          onClick={() => {
            const image = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
            const background = image.ownerDocument.createElementNS(image.namespaceURI, 'rect');
            const bounds = image.getAttribute('viewBox')?.trim().split(/[\s,]+/);
            if (bounds?.length === 4) {
              const [x, y, width, height] = bounds;
              background.setAttribute('x', x);
              background.setAttribute('y', y);
              background.setAttribute('width', width);
              background.setAttribute('height', height);
              image.setAttribute('width', width);
              image.setAttribute('height', height);
            } else {
              background.setAttribute('width', '100%');
              background.setAttribute('height', '100%');
            }
            background.setAttribute('fill', theme === 'dark' ? '#101312' : '#ffffff');
            image.prepend(background);
            const source = new XMLSerializer().serializeToString(image);
            const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'atlas-diagram.svg';
            link.click();
            globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          <Download aria-hidden='true' className='size-4' />
        </button>
        {!inDialog ? <button
          aria-label='Expand diagram'
          className='inline-grid size-8 place-items-center rounded-md border border-border/70 text-muted-foreground hover:text-foreground'
          onClick={() => setExpanded(true)}
          title='Expand diagram'
          type='button'
        >
          <Maximize2 aria-hidden='true' className='size-4' />
        </button> : null}
        </> : null}
        </div>
  );

  return (
    <>
      <div className='group relative'>
        {renderActions(false)}
        {showSource ? (
          <HighlightedSource code={code} language='mermaid' />
        ) : error ? (
          <pre className='overflow-x-auto rounded border p-4 text-sm'>{error}</pre>
        ) : svg ? (
        <div
          className={
            variant === 'atlas-state'
              ? 'overflow-x-auto px-2 py-1 pr-12 [&_svg]:mx-auto [&_svg]:max-h-[28rem]'
              : 'overflow-x-auto p-4 pr-12 [&_svg]:mx-auto'
          }
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        ) : (
          <p className='p-4 text-sm text-muted-foreground'>Rendering diagram…</p>
        )}
      </div>
      <Modal
        contentClassName='h-[calc(100vh-2rem)] max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] grid-rows-[auto_auto_minmax(0,1fr)] gap-2'
        onClose={() => setExpanded(false)}
        open={expanded}
        title='Diagram preview'
      >
        {renderActions(true)}
        {showSource ? (
          <div className='min-h-0 overflow-auto'>
            <HighlightedSource code={code} language='mermaid' />
          </div>
        ) : error ? (
          <pre className='overflow-auto rounded border p-4 text-sm'>{error}</pre>
        ) : svg ? (
          <div
          className='flex min-h-0 min-w-0 overflow-auto rounded-lg bg-muted/20 p-6 [&>svg]:m-auto [&>svg]:h-auto [&>svg]:shrink-0 [&>svg]:max-h-none [&>svg]:max-w-none'
          dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <p className='p-4 text-sm text-muted-foreground'>Rendering diagram…</p>
        )}
      </Modal>
    </>
  );
};
