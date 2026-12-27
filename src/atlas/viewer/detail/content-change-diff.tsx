import { cn } from '@/lib/classes';

type ContentDiffLine =
  | { kind: 'same' | 'added' | 'removed'; text: string }
  | { kind: 'collapsed'; count: number };

const compareContentLines = (before: string, after: string) => {
  const left = before.split('\n');
  const right = after.split('\n');
  const width = right.length + 1;
  const table = new Uint32Array((left.length + 1) * width);

  for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex -= 1) {
    for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex -= 1) {
      table[leftIndex * width + rightIndex] = left[leftIndex] === right[rightIndex]
        ? table[(leftIndex + 1) * width + rightIndex + 1]! + 1
        : Math.max(
            table[(leftIndex + 1) * width + rightIndex]!,
            table[leftIndex * width + rightIndex + 1]!,
          );
    }
  }

  const lines: Array<Exclude<ContentDiffLine, { kind: 'collapsed' }>> = [];
  let leftIndex = 0;
  let rightIndex = 0;
  while (leftIndex < left.length || rightIndex < right.length) {
    if (leftIndex < left.length && rightIndex < right.length && left[leftIndex] === right[rightIndex]) {
      lines.push({ kind: 'same', text: left[leftIndex]! });
      leftIndex += 1;
      rightIndex += 1;
    } else if (
      rightIndex < right.length &&
      (leftIndex >= left.length ||
        table[leftIndex * width + rightIndex + 1]! >= table[(leftIndex + 1) * width + rightIndex]!)
    ) {
      lines.push({ kind: 'added', text: right[rightIndex]! });
      rightIndex += 1;
    } else {
      lines.push({ kind: 'removed', text: left[leftIndex]! });
      leftIndex += 1;
    }
  }

  return lines;
};

export const changedMarkdownLines = (body: string, other: string, side: 'added' | 'removed') => {
  const current = body.trim();
  const comparison = other.trim();
  const changed = new Set<number>();
  if (current === comparison) return changed;
  // Bound the allocation for very large documents in rich review.
  if ((current.split('\n').length + 1) * (comparison.split('\n').length + 1) > 4_000_000) return changed;
  let lineNumber = 0;
  const lines = side === 'added' ? compareContentLines(comparison, current) : compareContentLines(current, comparison);
  for (const line of lines) {
    if (line.kind !== 'same' && line.kind !== side) continue;
    if (line.kind === side && line.text.trim()) changed.add(lineNumber);
    lineNumber += 1;
  }
  return changed;
};

export const buildContentDiff = (before: string, after: string): ContentDiffLine[] => {
  const lines = compareContentLines(before, after);
  const compact: ContentDiffLine[] = [];
  for (let index = 0; index < lines.length;) {
    if (lines[index]?.kind !== 'same') {
      compact.push(lines[index]!);
      index += 1;
      continue;
    }
    let end = index;
    while (end < lines.length && lines[end]?.kind === 'same') end += 1;
    const run = lines.slice(index, end);
    if (run.length > 8) {
      compact.push(...run.slice(0, 3), { kind: 'collapsed', count: run.length - 6 }, ...run.slice(-3));
    } else {
      compact.push(...run);
    }
    index = end;
  }
  return compact;
};

export const ContentChangeDiff = ({ before, after }: { before: string; after: string }) => (
  <div className='overflow-hidden rounded-lg border border-border bg-background font-mono text-xs leading-5'>
    {buildContentDiff(before, after).map((line, index) => {
      if (line.kind === 'collapsed') {
        return (
          <div className='border-y border-border/50 bg-muted/20 px-3 py-1 text-center text-muted-foreground' key={`collapsed-${index}`}>
            {line.count} unchanged lines
          </div>
        );
      }
      const marker = line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' ';
      return (
        <div
          className={cn(
            'grid grid-cols-[1.75rem_minmax(0,1fr)] border-l-2 border-transparent px-2 py-0.5',
            line.kind === 'added' && 'border-l-emerald-500 bg-emerald-500/10 text-emerald-200',
            line.kind === 'removed' && 'border-l-rose-500 bg-rose-500/10 text-rose-200 line-through decoration-rose-400/70',
            line.kind === 'same' && 'text-muted-foreground',
          )}
          key={`${line.kind}-${index}`}
        >
          <span aria-hidden='true' className='select-none opacity-60'>{marker}</span>
          <span className='whitespace-pre-wrap break-words'>{line.text || ' '}</span>
        </div>
      );
    })}
  </div>
);
