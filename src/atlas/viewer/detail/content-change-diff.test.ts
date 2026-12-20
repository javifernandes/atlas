import { describe, expect, it } from 'vitest';

import { buildContentDiff } from './content-change-diff';

describe('buildContentDiff', () => {
  it('keeps context while identifying removed and added lines', () => {
    expect(buildContentDiff('one\nold\nthree', 'one\nnew\nthree')).toEqual([
      { kind: 'same', text: 'one' },
      { kind: 'added', text: 'new' },
      { kind: 'removed', text: 'old' },
      { kind: 'same', text: 'three' },
    ]);
  });

  it('collapses long unchanged regions', () => {
    const unchanged = Array.from({ length: 12 }, (_, index) => `line ${index}`);
    const diff = buildContentDiff([...unchanged, 'old'].join('\n'), [...unchanged, 'new'].join('\n'));
    expect(diff).toContainEqual({ kind: 'collapsed', count: 6 });
    expect(diff.at(-2)).toEqual({ kind: 'added', text: 'new' });
    expect(diff.at(-1)).toEqual({ kind: 'removed', text: 'old' });
  });
});
