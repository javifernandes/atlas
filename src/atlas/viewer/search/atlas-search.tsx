import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { ScrollableOverflow } from '@/components/scrollable-overflow';
import { cn } from '@/lib/classes';
import { statusDotClassName } from '../explorer-presentation';
import { PlanTitle } from '../plan-title';
import { atlasSearchRequestedEvent } from '../recent-nodes';
import { getSearchMatches, getSearchSourceParts } from './search-model';

export const AtlasSearch = ({ nodes, onOpenNode }: {
  nodes: PlanWorkstreamNode[];
  onOpenNode: (nodeId: string) => void;
}) => {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [searchNavigationMode, setSearchNavigationMode] = useState<'keyboard' | 'pointer'>('pointer');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchResultsViewportRef = useRef<HTMLDivElement>(null);
  const searchResultRefs = useRef(new Map<number, HTMLButtonElement>());
  const searchMatches = useMemo(() => getSearchMatches(nodes, query), [nodes, query]);

  useEffect(() => {
    if (!searchOpen) {
      return;
    }

    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen || searchMatches.length === 0) {
      setActiveSearchIndex(0);
      return;
    }

    setActiveSearchIndex(current => Math.min(current, searchMatches.length - 1));
  }, [searchMatches.length, searchOpen]);

  useEffect(() => {
    if (searchNavigationMode !== 'keyboard') return;

    const viewport = searchResultsViewportRef.current;
    const result = searchResultRefs.current.get(activeSearchIndex);
    if (!viewport || !result) return;

    const viewportRect = viewport.getBoundingClientRect();
    const resultRect = result.getBoundingClientRect();
    const edgePadding = 6;
    const topDelta = resultRect.top - viewportRect.top - edgePadding;
    const bottomDelta = resultRect.bottom - viewportRect.bottom + edgePadding;
    const delta = topDelta < 0 ? topDelta : bottomDelta > 0 ? bottomDelta : 0;

    if (delta !== 0) {
      viewport.scrollBy?.({ behavior: 'smooth', top: delta });
    }
  }, [activeSearchIndex, searchNavigationMode]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || (!event.metaKey && !event.ctrlKey) || event.altKey) {
        return;
      }

      event.preventDefault();
      setActiveSearchIndex(0);
      setSearchNavigationMode('pointer');
      setSearchOpen(true);
    };
    const handleSearchRequest = () => {
      setActiveSearchIndex(0);
      setSearchNavigationMode('pointer');
      setSearchOpen(true);
    };

    globalThis.window.addEventListener('keydown', handleKeyDown);
    globalThis.addEventListener(atlasSearchRequestedEvent, handleSearchRequest);

    return () => {
      globalThis.window.removeEventListener('keydown', handleKeyDown);
      globalThis.removeEventListener(atlasSearchRequestedEvent, handleSearchRequest);
    };
  }, []);

  const selectSearchMatch = (node: PlanWorkstreamNode) => {
    setQuery('');
    setSearchOpen(false);
    onOpenNode(node.id);
  };

  return searchOpen ? (
    <div
      className='pointer-events-auto fixed inset-0 z-[200] flex items-start justify-center bg-background/80 px-4 pt-[min(14vh,120px)] backdrop-blur-md'
      onMouseDown={event => {
        if (event.target !== event.currentTarget) {
          return;
        }

        setQuery('');
        setSearchOpen(false);
      }}
    >
      <section
        role='dialog'
        aria-label='Search Atlas'
        aria-modal='true'
        className='w-[min(680px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border/80 bg-background p-2 shadow-2xl'
      >
        <div className='relative'>
          <Search className='pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
          <input
            ref={searchInputRef}
            aria-label='Search atlas'
            aria-activedescendant={
              query.trim() && searchMatches[activeSearchIndex]
                ? `atlas-search-result-${activeSearchIndex}`
                : undefined
            }
            aria-controls='atlas-search-results'
            aria-expanded={Boolean(query.trim())}
            role='combobox'
            className='h-11 w-full rounded-lg border border-border/70 bg-background/75 pl-10 pr-16 text-sm outline-none ring-offset-background transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-ring'
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setActiveSearchIndex(0);
              setSearchNavigationMode('pointer');
            }}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setQuery('');
                setSearchOpen(false);
                return;
              }

              if (event.key === 'ArrowDown' && searchMatches.length > 0) {
                event.preventDefault();
                setSearchNavigationMode('keyboard');
                setActiveSearchIndex(current => Math.min(current + 1, searchMatches.length - 1));
                return;
              }

              if (event.key === 'ArrowUp' && searchMatches.length > 0) {
                event.preventDefault();
                setSearchNavigationMode('keyboard');
                setActiveSearchIndex(current => Math.max(current - 1, 0));
                return;
              }

              if (event.key === 'Enter' && searchMatches[activeSearchIndex]) {
                event.preventDefault();
                selectSearchMatch(searchMatches[activeSearchIndex]);
              }
            }}
            placeholder='Search Atlas'
          />
          <kbd className='pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border/80 bg-muted/75 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground'>
            ⌘K
          </kbd>
        </div>

        {query.trim() ? (
          <ScrollableOverflow
            axis='vertical'
            className='mt-2'
            viewportClassName='max-h-[min(60vh,560px)] overflow-y-auto rounded-lg p-1'
            viewportRef={searchResultsViewportRef}
            viewportProps={{
              id: 'atlas-search-results',
              role: 'listbox',
              'aria-label': 'Atlas search results',
            }}
          >
            {searchMatches.length > 0 ? (
              searchMatches.map((node, resultIndex) => {
                const sourceParts = getSearchSourceParts(node);
                const active = resultIndex === activeSearchIndex;

                return (
                  <button
                    key={node.id}
                    ref={element => {
                      if (element) searchResultRefs.current.set(resultIndex, element);
                      else searchResultRefs.current.delete(resultIndex);
                    }}
                    id={`atlas-search-result-${resultIndex}`}
                    role='option'
                    aria-selected={active}
                    data-node-id={node.id}
                    type='button'
                    className={cn(
                      'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors focus:outline-none',
                      searchNavigationMode === 'pointer' && 'hover:bg-muted/70',
                      active && 'bg-muted/70',
                    )}
                    title={sourceParts?.source}
                    onClick={() => selectSearchMatch(node)}
                    onMouseMove={() => {
                      setSearchNavigationMode('pointer');
                      setActiveSearchIndex(resultIndex);
                    }}
                  >
                    <span
                      className={cn(
                        'mt-1.5 size-2 rounded-full',
                        statusDotClassName(node.statusGroup),
                      )}
                    />
                    <span className='min-w-0'>
                      <span className='flex min-w-0 items-start gap-2'>
                        <PlanTitle
                          className='text-sm font-medium leading-snug'
                          keyClassName='text-xs'
                          node={node}
                          titleClassName='line-clamp-2'
                        />
                      </span>
                      <span className='mt-1.5 flex min-w-0 items-center gap-2 text-[10px] text-muted-foreground'>
                        {sourceParts?.scheme ? (
                          <span className='shrink-0 rounded border border-border/80 bg-muted/80 px-1.5 py-0.5 font-mono text-[9px] leading-none text-foreground/80'>
                            {sourceParts.scheme}
                          </span>
                        ) : null}
                        {sourceParts ? (
                          <span className='truncate font-mono'>{sourceParts.location}</span>
                        ) : null}
                      </span>
                    </span>
                    <span className='pt-0.5 font-mono text-[10px] uppercase text-muted-foreground'>
                      {node.kind}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className='px-3 py-3 text-sm text-muted-foreground'>No matches</div>
            )}
          </ScrollableOverflow>
        ) : (
          <div className='px-3 py-5 text-center text-xs text-muted-foreground'>
            Search by title, type, status, or source URI
          </div>
        )}
      </section>
    </div>
  ) : null;
};
