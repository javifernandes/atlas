import {
  Check,
  Info,
} from 'lucide-react';
import { isValidElement, type ReactNode } from 'react';
import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { getItemKindSectionPresentation } from '@/atlas/viewer/item-kind-presentations';
import { PlanIdBadge } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import { HighlightedCodeBlock } from './highlighted-code-block';
import { readPendingAssertion } from '@/atlas/model/semantic-assertion';
import { SemanticAssertion } from './semantic-assertion';
import { changedMarkdownLines } from '../detail/content-change-diff';
import {
  getMarkdownHeadingId,
  getMarkdownHeadingLabel,
} from './markdown-document';
import { EntityBehaviorViews } from '../detail/entity-behavior-views';
import {
  getNodeStatusLabel,
  statusDotClassName,
} from '../explorer-presentation';
import {
  labelFromAtlasReference,
  resolveAtlasReferenceNode,
  resolveMarkdownLinkNode,
  type MarkdownRenderContext,
} from './markdown-references';

const InlinePlanStatusBadge = ({ node }: { node: PlanWorkstreamNode }) =>
  node.kind === 'plan' ? (
    <span className='inline-flex w-[4.75rem] shrink-0 items-center gap-1.5 align-baseline font-mono text-[0.62em] font-normal leading-none text-muted-foreground no-underline'>
      <span className={cn('size-1.5 rounded-full', statusDotClassName(node.statusGroup))} />
      <span>{getNodeStatusLabel(node)}</span>
    </span>
  ) : null;

const getInternalLinkLabel = (label: string, node: PlanWorkstreamNode) =>
  node.kind === 'plan'
    ? label
        .replace(/^\d+[a-z]?\.\s+/i, '')
        .replace(/^Plan\s+\d+[a-z]?:\s+/i, '')
        .trim()
    : label;

const escapeRegularExpression = (value: string) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

const renderInferredMentions = (
  text: string,
  context: MarkdownRenderContext,
  keyPrefix: string,
) => {
  const mentions = context.sourceNode.inferredMentions ?? [];
  if (mentions.length === 0) return [text];

  const targetsByText = new Map(
    mentions
      .filter(mention => !context.renderedInferredTargetIds?.has(mention.targetNodeId))
      .map(mention => [mention.matchedText.toLocaleLowerCase(), mention.targetNodeId]),
  );
  const terms = [...targetsByText.keys()].sort((left, right) => right.length - left.length);
  if (terms.length === 0) return [text];
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}])(${terms.map(escapeRegularExpression).join('|')})(?=$|[^\\p{L}\\p{N}])`,
    'giu',
  );
  const rendered: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const prefix = match[1] ?? '';
    const label = match[2] ?? '';
    const start = (match.index ?? 0) + prefix.length;
    const targetId = targetsByText.get(label.toLocaleLowerCase());
    const target = targetId ? context.nodesById.get(targetId) : null;

    if (!target || context.renderedInferredTargetIds?.has(target.id)) continue;
    context.renderedInferredTargetIds?.add(target.id);
    if (start > lastIndex) rendered.push(text.slice(lastIndex, start));
    rendered.push(
      <button
        key={`${keyPrefix}-${start}-${target.id}`}
        type='button'
        className='cursor-pointer text-sky-300/90 underline decoration-dotted decoration-sky-300/45 underline-offset-4 transition-colors hover:text-sky-200 hover:decoration-sky-200'
        title={`Inferred reference · ${target.shortTitle}`}
        onClick={() => context.onOpenFull(target.id)}
      >
        {label}
      </button>,
    );
    lastIndex = start + label.length;
  }

  if (lastIndex < text.length) rendered.push(text.slice(lastIndex));
  return rendered.length > 0 ? rendered : [text];
};

export const renderMarkdownInline = (
  text: string,
  context: MarkdownRenderContext,
  allowInferred = true,
) => {
  const nodes: ReactNode[] = [];
  const pattern =
    /\[\[([^\]|]+?)(?:\\?\|([^\]]+))?\]\]|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|(\*\*|__)([\s\S]+?)\6/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;

    if (index > lastIndex) {
      const plainText = text.slice(lastIndex, index);
      nodes.push(
        ...(allowInferred
          ? renderInferredMentions(plainText, context, `mention-${lastIndex}`)
          : [plainText]),
      );
    }

    if (match[1]) {
      const reference = match[1].trim();
      const label = match[2]?.trim() || labelFromAtlasReference(reference);
      const internalNode = resolveAtlasReferenceNode(reference, context.nodesBySemanticId);

      nodes.push(
        internalNode ? (
          <button
            key={`wiki-${index}`}
            type='button'
            className='inline cursor-pointer rounded-sm text-left font-medium text-sky-300 underline decoration-sky-300/45 underline-offset-4 transition-colors hover:text-sky-200 hover:decoration-sky-200'
            title={internalNode.semanticId ?? internalNode.path}
            onClick={() => context.onOpenFull(internalNode.id)}
          >
            {label}
          </button>
        ) : (
          <span
            key={`wiki-${index}`}
            className='rounded-sm border border-dashed border-sky-300/35 px-1 text-sky-300'
            title={reference}
          >
            {label}
          </span>
        ),
      );
    } else if (match[5]) {
      nodes.push(
        <code
          key={`code-${index}`}
          className='rounded border border-border/70 bg-background/70 px-1 py-0.5 font-mono text-[0.9em] text-foreground'
        >
          {match[5]}
        </code>,
      );
    } else if (match[7]) {
      nodes.push(
        <strong key={`strong-${index}`} className='font-semibold text-foreground'>
          {renderMarkdownInline(match[7], context)}
        </strong>,
      );
    } else {
      const label = match[3] ?? '';
      const href = match[4] ?? '';
      const isExternal = /^https?:\/\//.test(href);
      const internalNode = isExternal
        ? null
        : resolveMarkdownLinkNode(
            context.sourceNode,
            href,
            context.nodesByPath,
            context.nodesBySemanticId,
          );
      const displayLabel = label.replace(/^`|`$/g, '');
      const internalDisplayLabel = internalNode
        ? getInternalLinkLabel(displayLabel, internalNode)
        : displayLabel;

      nodes.push(
        isExternal ? (
          <a
            key={`link-${index}`}
            className='text-sky-300 underline decoration-sky-300/35 underline-offset-4'
            href={href}
            rel='noreferrer'
            target='_blank'
          >
            {label}
          </a>
        ) : internalNode ? (
          <button
            key={`link-${index}`}
            type='button'
            className='group inline-flex cursor-pointer items-baseline gap-2 rounded-sm align-baseline text-left font-medium transition-colors'
            title={internalNode.path ?? internalNode.semanticId}
            onClick={() => context.onOpenFull(internalNode.id)}
          >
            <InlinePlanStatusBadge node={internalNode} />
            <PlanIdBadge node={internalNode} variant='text' />
            <span className='text-sky-300 underline decoration-sky-300/45 underline-offset-4 transition-colors group-hover:text-sky-200 group-hover:decoration-sky-200'>
              {internalDisplayLabel}
            </span>
          </button>
        ) : (
          <span
            key={`link-${index}`}
            className='text-sky-300 underline decoration-sky-300/35 underline-offset-4'
            title={href}
          >
            {label}
          </span>
        ),
      );
    }

    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    const plainText = text.slice(lastIndex);
    nodes.push(
      ...(allowInferred
        ? renderInferredMentions(plainText, context, `mention-${lastIndex}`)
        : [plainText]),
    );
  }

  return nodes;
};

export const ShapeContentSummary = ({
  className,
  context,
  text,
}: {
  className?: string;
  context: MarkdownRenderContext;
  text: string;
}) => {
  const renderContext = { ...context, renderedInferredTargetIds: new Set<string>() };

  return (
    <p className={cn('text-muted-foreground', className)}>
      {renderMarkdownInline(text, renderContext)}
    </p>
  );
};

const isListLine = (line: string) => /^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line);

const parseChecklistLine = (line: string) => {
  const match = line.match(/^\s*(?:(?:[-*]|\d+\.)\s+)?\[([ xX])\]\s+(.+)$/);

  if (!match) {
    return null;
  }

  return {
    checked: match[1]?.toLowerCase() === 'x',
    text: match[2]?.trim() ?? '',
  };
};

const isIndentedListContinuation = (line: string) =>
  /^\s+/.test(line) && Boolean(line.trim()) && !isListLine(line) && !parseChecklistLine(line);

const alertLabel = (value: string) => {
  switch (value.toUpperCase()) {
    case 'CAUTION':
      return 'Caution';
    case 'DECISION':
      return 'Decision';
    case 'EVIDENCE':
      return 'Evidence';
    case 'FUTURE':
      return 'Future';
    case 'IMPORTANT':
      return 'Important';
    case 'QUESTION':
      return 'Question';
    case 'TENSION':
      return 'Tension';
    case 'TIP':
      return 'Tip';
    case 'WARNING':
      return 'Warning';
    case 'NOTE':
    default:
      return 'Note';
  }
};

const alertClassName = (value: string) => {
  switch (value.toUpperCase()) {
    case 'CAUTION':
    case 'TENSION':
    case 'WARNING':
      return 'border-amber-300/30 bg-amber-400/10';
    case 'DECISION':
      return 'border-emerald-300/30 bg-emerald-400/10';
    case 'EVIDENCE':
      return 'border-indigo-300/30 bg-indigo-400/10';
    case 'FUTURE':
      return 'border-sky-300/30 bg-sky-400/10';
    case 'QUESTION':
      return 'border-violet-300/30 bg-violet-400/10';
    case 'IMPORTANT':
    case 'TIP':
    case 'NOTE':
    default:
      return 'border-sky-300/25 bg-sky-400/10';
  }
};

const splitMarkdownTableRow = (line: string) => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let escaped = false;
  let insideCode = false;

  for (const character of trimmed) {
    if (escaped) {
      current =
        character === '|'
          ? `${current.slice(0, -1)}|`
          : `${current}${character}`;
      escaped = false;
      continue;
    }

    if (character === '\\') {
      current += character;
      escaped = true;
      continue;
    }

    if (character === '`') {
      insideCode = !insideCode;
      current += character;
      continue;
    }

    if (character === '|' && !insideCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += character;
  }

  cells.push(current.trim());

  return cells;
};

const isMarkdownTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);

const isMarkdownTableSeparator = (line: string) => {
  if (!isMarkdownTableRow(line)) {
    return false;
  }

  const cells = splitMarkdownTableRow(line);

  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell.trim()));
};

const isMarkdownTableStart = (lines: string[], index: number) =>
  isMarkdownTableRow(lines[index] ?? '') && isMarkdownTableSeparator(lines[index + 1] ?? '');

export type MarkdownComparison = { otherBody: string; side: 'added' | 'removed' };

export const renderMarkdownBody = (body: string, context: MarkdownRenderContext, comparison?: MarkdownComparison) => {
  context = { ...context, renderedInferredTargetIds: new Set<string>() };
  const lines = body.trim().split('\n');
  const blocks: ReactNode[] = [];
  const changedBlocks = new Set<number>();
  const changedLines = comparison ? changedMarkdownLines(body, comparison.otherBody, comparison.side) : null;
  let index = 0;

  while (index < lines.length) {
    const start = index;
    const pushBlock = (block: ReactNode) => {
      if (changedLines) {
        for (let lineIndex = start; lineIndex < Math.max(start + 1, index); lineIndex += 1) {
          if (changedLines.has(lineIndex)) {
            changedBlocks.add(blocks.length);
            break;
          }
        }
      }
      blocks.push(block);
    };
    const line = lines[index] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim().split(/\s+/)[0] || undefined;
      const codeLines: string[] = [];
      index += 1;

      while (index < lines.length && !(lines[index] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }

      index += 1;
      const assertion = language === 'atlas-assertion' ? readPendingAssertion(codeLines.join('\n')) : null;
      if (assertion) {
        pushBlock(<SemanticAssertion key={JSON.stringify([context.workspaceSlug, context.sourceNode.id, index, assertion])} assertion={assertion} workspace={context.workspaceSlug} nodeId={context.sourceNode.id} />);
        continue;
      }
      pushBlock(
        <HighlightedCodeBlock
          key={`code-block-${index}`}
          code={codeLines.join('\n')}
          language={language}
        />,
      );
      continue;
    }

    const heading = trimmed.match(/^(#{2,4})\s+(.+)$/);

    if (heading) {
      const level = heading[1]?.length ?? 2;
      const content = heading[2] ?? '';
      const HeadingTag = level === 2 ? 'h3' : 'h4';

      pushBlock(
        <HeadingTag
          key={`heading-${index}`}
          id={getMarkdownHeadingId(index, content)}
          className={cn(
            'scroll-mt-6',
            'font-semibold tracking-tight text-foreground',
            level === 2 ? 'mt-7 text-lg' : 'mt-5 text-sm',
          )}
        >
          {renderMarkdownInline(content, context, false)}
        </HeadingTag>,
      );

      const sectionPresentation = getItemKindSectionPresentation(
        context.sourceNode.kind,
        getMarkdownHeadingLabel(content),
      );

      if (level === 2 && sectionPresentation === 'entity-behavior') {
        pushBlock(
          <EntityBehaviorViews key={`entity-behavior-${index}`} context={context} />,
        );
      }

      index += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];

      while (index < lines.length && /^>\s?/.test((lines[index] ?? '').trim())) {
        quoteLines.push((lines[index] ?? '').trim().replace(/^>\s?/, ''));
        index += 1;
      }

      const alert = quoteLines[0]
        ?.trim()
        .match(
          /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|FUTURE|TENSION|QUESTION|DECISION|EVIDENCE)\]$/i,
        );

      if (alert) {
        const label = alertLabel(alert[1] ?? 'NOTE');
        const content = quoteLines.slice(1).join(' ').trim();

        pushBlock(
          <aside
            key={`alert-${index}`}
            className={cn(
              'rounded-md border px-4 py-3 text-sm leading-6 text-muted-foreground',
              alertClassName(alert[1] ?? 'NOTE'),
            )}
          >
            <div className='mb-1.5 flex items-center gap-2 font-mono text-xs uppercase text-sky-200'>
              <Info className='size-3.5' />
              {label}
            </div>
            <div>{renderMarkdownInline(content, context)}</div>
          </aside>,
        );
        continue;
      }

      pushBlock(
        <blockquote
          key={`quote-${index}`}
          className='border-l-2 border-sky-400/60 bg-background/45 px-3 py-2 text-sm leading-6 text-muted-foreground'
        >
          {renderMarkdownInline(quoteLines.join(' '), context)}
        </blockquote>,
      );
      continue;
    }

    const checklistItem = parseChecklistLine(line);

    if (checklistItem) {
      const items = [checklistItem];
      index += 1;

      while (index < lines.length) {
        const nextItem = parseChecklistLine(lines[index] ?? '');

        if (nextItem) {
          items.push(nextItem);
          index += 1;
          continue;
        }

        if (isIndentedListContinuation(lines[index] ?? '')) {
          const currentItem = items.at(-1);

          if (currentItem) {
            currentItem.text = `${currentItem.text} ${(lines[index] ?? '').trim()}`;
          }

          index += 1;
          continue;
        }

        break;
      }

      pushBlock(
        <div
          key={`checklist-${index}`}
          className='grid gap-2.5 rounded-md border border-border/70 bg-background/35 px-4 py-3'
        >
          {items.map((item, itemIndex) => (
            <div
              key={`${item.text}-${itemIndex}`}
              className='grid grid-cols-[1.1rem_1fr] items-start gap-3 text-[15px] text-muted-foreground'
            >
              <span
                aria-hidden='true'
                className={cn(
                  'mt-1 grid size-4 place-items-center rounded border transition-colors',
                  item.checked
                    ? 'border-sky-300 bg-sky-300/15 text-sky-200'
                    : 'border-sky-300/70 bg-background/70 text-transparent',
                )}
              >
                <Check className='size-3' />
              </span>
              <span className='min-w-0 leading-7'>{renderMarkdownInline(item.text, context)}</span>
            </div>
          ))}
        </div>,
      );
      continue;
    }

    if (isMarkdownTableStart(lines, index)) {
      const headerCells = splitMarkdownTableRow(line);
      const columnCount = headerCells.length;
      const rows: string[][] = [];
      index += 2;

      while (index < lines.length && isMarkdownTableRow(lines[index] ?? '')) {
        rows.push(splitMarkdownTableRow(lines[index] ?? ''));
        index += 1;
      }

      pushBlock(
        <div
          key={`table-${index}`}
          className='my-6 overflow-hidden rounded-xl bg-muted/[0.08]'
        >
          <div className='overflow-x-auto'>
            <table className='min-w-full border-separate border-spacing-0 text-left text-sm'>
              <thead>
                <tr>
                  {headerCells.map((cell, cellIndex) => (
                    <th
                      key={`${cell}-${cellIndex}`}
                      className='whitespace-nowrap border-b border-border/50 px-4 pb-3 pt-2 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground/75'
                      scope='col'
                    >
                      {renderMarkdownInline(cell, context)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr
                    key={`row-${rowIndex}`}
                    className='group transition-colors hover:bg-muted/[0.08]'
                  >
                    {Array.from({ length: columnCount }).map((_, cellIndex) => (
                      <td
                        key={`${rowIndex}-${cellIndex}`}
                        className={cn(
                          'relative max-w-[24rem] align-top px-4 py-3 leading-6 text-muted-foreground',
                          rowIndex > 0 &&
                            'before:absolute before:left-4 before:right-4 before:top-0 before:h-px before:bg-border/25',
                        )}
                      >
                        {renderMarkdownInline(row[cellIndex] ?? '', context)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>,
      );
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      type ListItem = { text: string; children: ListItem[] };
      const items: ListItem[] = [];
      const stack: Array<{ indent: number; item: ListItem }> = [];

      while (index < lines.length) {
        const nextLine = lines[index] ?? '';

        const bullet = nextLine.match(/^([ \t]*)[-*]\s+(.*)$/);
        if (bullet) {
          const indent = bullet[1].replaceAll('\t', '    ').length;
          while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
          const item: ListItem = { text: bullet[2].trim(), children: [] };
          (stack[stack.length - 1]?.item.children ?? items).push(item);
          stack.push({ indent, item });
          index += 1;
          continue;
        }

        if (items.length > 0 && isIndentedListContinuation(nextLine)) {
          stack[stack.length - 1].item.text += ` ${nextLine.trim()}`;
          index += 1;
          continue;
        }

        break;
      }

      const renderList = (list: ListItem[], key: string): React.JSX.Element => (
        <ul
          key={key}
          className='list-disc space-y-2 pl-7 text-[15px] text-muted-foreground marker:text-sky-300'
        >
          {list.map((item, itemIndex) => (
            <li key={itemIndex} className='pl-1 leading-7'>
              {renderMarkdownInline(item.text, context)}
              {item.children.length ? renderList(item.children, 'children') : null}
            </li>
          ))}
        </ul>
      );
      pushBlock(renderList(items, `list-${index}`));
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: Array<{ marker: number; text: string }> = [];

      while (index < lines.length) {
        const nextLine = lines[index] ?? '';
        const item = nextLine.match(/^\s*(\d+)\.\s+(.+)$/);

        if (item) {
          items.push({ marker: Number(item[1]), text: item[2]?.trim() ?? '' });
          index += 1;
          continue;
        }

        if (items.length > 0 && isIndentedListContinuation(nextLine)) {
          const lastItem = items.at(-1);

          if (lastItem) {
            lastItem.text = `${lastItem.text} ${nextLine.trim()}`;
          }

          index += 1;
          continue;
        }

        break;
      }

      pushBlock(
        <ol
          key={`ordered-list-${index}`}
          className='grid list-decimal gap-2.5 pl-9 text-[15px] text-muted-foreground marker:font-mono marker:font-semibold marker:text-sky-300'
          start={items[0]?.marker ?? 1}
        >
          {items.map((item, itemIndex) => (
            <li key={`${item.text}-${itemIndex}`} className='pl-2 leading-7'>
              {renderMarkdownInline(item.text, context)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      pushBlock(<hr key={`rule-${index}`} className='border-border/70' />);
      index += 1;
      continue;
    }

    const paragraphLines = [trimmed];
    index += 1;

    while (
      index < lines.length &&
      (lines[index] ?? '').trim() &&
      !/^(#{2,4})\s+/.test((lines[index] ?? '').trim()) &&
      !/^>\s?/.test((lines[index] ?? '').trim()) &&
      !isListLine(lines[index] ?? '') &&
      !parseChecklistLine(lines[index] ?? '') &&
      !isMarkdownTableStart(lines, index) &&
      !(lines[index] ?? '').trim().startsWith('```') &&
      !/^---+$/.test((lines[index] ?? '').trim())
    ) {
      paragraphLines.push((lines[index] ?? '').trim());
      index += 1;
    }

    pushBlock(
      <p
        key={`paragraph-${index}`}
        className='max-w-[76ch] text-[15px] leading-7 text-muted-foreground'
      >
        {renderMarkdownInline(paragraphLines.join(' '), context)}
      </p>,
    );
  }

  return blocks.length > 0
    ? blocks.map((block, blockIndex) => {
        const blockKey = String(isValidElement(block) ? block.key : blockIndex);
        const change = changedBlocks.has(blockIndex) ? comparison?.side : undefined;

        return (
          <div
            className='relative rounded-sm border-l-2 border-transparent pl-2 transition-colors data-[agent-proposals]:border-amber-400/45 data-[agent-proposals]:bg-amber-500/[0.025] after:absolute after:-right-2 after:top-1 after:hidden after:size-4 after:place-items-center after:rounded-full after:bg-amber-400 after:text-[9px] after:font-semibold after:text-black after:content-[attr(data-agent-proposals)] data-[agent-proposals]:after:grid'
            data-atlas-block-id={`markdown:${blockKey}`}
            data-review-change={change}
            key={`anchored-${blockKey}`}
          >
            {change ? (
              <div className={cn(
                'rounded-md border-l-2 px-3 py-2',
                change === 'added' ? 'border-emerald-500 bg-emerald-500/10' : 'border-rose-500 bg-rose-500/10',
              )}>
                <span className={cn('block text-xs font-semibold', change === 'added' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>
                  {change === 'added' ? '+ Added' : '− Removed'}
                </span>
                {block}
              </div>
            ) : block}
          </div>
        );
      })
    : <p className='text-sm text-muted-foreground'>No content.</p>;
};
