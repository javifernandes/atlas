import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/classes';
import type { MarkdownSectionGroup } from './markdown-document';

const scrollToMarkdownSection = (sectionId: string) => {
  globalThis.document?.getElementById(sectionId)?.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });
};


export const MarkdownSectionIndex = ({ groups, children }: {
  groups: MarkdownSectionGroup[];
  children?: React.ReactNode;
}) => {
  const groupKey = groups.map(group => group.root.id).join('|');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setExpandedGroupIds(new Set());
  }, [groupKey]);

  if (groups.length === 0 && !children) {
    return null;
  }

  const toggleGroup = (groupId: string) => {
    setExpandedGroupIds(previous => {
      const next = new Set(previous);

      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }

      return next;
    });
  };

  return (
    <aside className={cn('relative min-w-0 self-stretch border-l border-border/65', !children && 'hidden xl:block')}>
      <div className='pb-4 pl-4 pr-2 pt-3 text-xs xl:sticky xl:top-0 xl:max-h-[calc(100dvh-11rem)] xl:overflow-y-auto'>
      {groups.length > 0 && <nav aria-label='Document sections' className='hidden xl:block'>
        <div className='font-mono text-[10px] uppercase tracking-wide text-muted-foreground/70'>
          Sections
        </div>
        <ol className='mt-3 grid gap-1.5'>
        {groups.map(group => {
          const expanded = expandedGroupIds.has(group.root.id);
          const hasChildren = group.children.length > 0;

          return (
            <li key={group.root.id} className='min-w-0'>
              <div className='flex min-w-0 items-center gap-1.5'>
                {hasChildren ? (
                  <button
                    type='button'
                    aria-expanded={expanded}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.root.label}`}
                    className='grid size-4 shrink-0 place-items-center rounded border border-border/60 text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground'
                    onClick={() => toggleGroup(group.root.id)}
                  >
                    {expanded ? <Minus className='size-2.5' /> : <Plus className='size-2.5' />}
                  </button>
                ) : (
                  <span className='size-4 shrink-0' />
                )}
                <button
                  type='button'
                  className='min-w-0 truncate text-left font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline'
                  title={group.root.label}
                  onClick={() => scrollToMarkdownSection(group.root.id)}
                >
                  {group.root.label}
                </button>
              </div>

              {expanded && hasChildren ? (
                <ol className='mt-1.5 grid gap-1.5 pl-5'>
                  {group.children.map(section => (
                    <li key={section.id} className={cn('min-w-0', section.level > 3 && 'pl-3')}>
                      <button
                        type='button'
                        className='block max-w-full truncate text-left text-muted-foreground/80 underline-offset-4 transition-colors hover:text-foreground hover:underline'
                        title={section.label}
                        onClick={() => scrollToMarkdownSection(section.id)}
                      >
                        {section.label}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          );
        })}
        </ol>
      </nav>}
      {children}
      </div>
    </aside>
  );
};
