'use client';

import { useEffect, useState, type FormEvent } from 'react';

import type { PendingAssertion, SemanticDecision } from '@/atlas/model/semantic-assertion';
import { Select, type SelectOption } from '@/components/ui/select';
import { AssertionDocumentationProposal } from './assertion-documentation-proposal';

type Review = { decision: SemanticDecision | null; canDecide: boolean; workspaceId: string };
const outcomes = {
  'language-contract': 'Part of the language contract',
  'implementation-choice': 'Left to each implementation',
} as const;
type DecisionOption = '' | SemanticDecision['outcome'];
const options: SelectOption<DecisionOption>[] = [
  { value: '', label: 'Choose an outcome' },
  { value: 'language-contract', label: outcomes['language-contract'], description: 'Wollok guarantees this order.' },
  { value: 'implementation-choice', label: outcomes['implementation-choice'], description: 'Each implementation may choose its order.' },
];

export const SemanticAssertion = ({ assertion, workspace, nodeId }: {
  assertion: PendingAssertion;
  workspace?: string;
  nodeId: string;
}) => {
  const snapshot = JSON.stringify(assertion);
  const [review, setReview] = useState<Review | null>(null);
  const [outcome, setOutcome] = useState<DecisionOption>('');
  const [rationale, setRationale] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const endpoint = '/api/semantic-assertion-decision';

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ workspace, nodeId, snapshot });
    void fetch(`${endpoint}?${params}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Could not load the decision for this assertion.');
        setReview(await response.json());
      })
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load the decision.');
      });
    return () => controller.abort();
  }, [workspace, nodeId, snapshot]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !outcome || !rationale.trim()) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace, nodeId, snapshot, outcome, rationale }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'Could not save the decision.');
      setReview(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the decision.');
    } finally {
      setSaving(false);
    }
  };

  const decision = review?.decision;
  return (
    <aside aria-label='Semantic assertion review' className='my-4 space-y-3 rounded-lg border border-amber-400/40 bg-amber-400/5 p-4'>
      <p className='text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-300'>{decision ? 'Semantic decision' : 'Pending semantic review'}</p>
      <p className='text-sm text-foreground'>{assertion.statement}</p>
      <p className='text-sm font-medium text-foreground'>{assertion.question}</p>
      <a className='text-sm underline' href={assertion.evidence} target='_blank' rel='noreferrer'>View implementation evidence</a>
      {decision ? (
        <div className='space-y-1 border-t border-border pt-3 text-sm'>
          <p className='font-medium'>{outcomes[decision.outcome]}</p>
          <p className='whitespace-pre-wrap'>{decision.rationale}</p>
          <p className='text-xs text-muted-foreground'>{decision.decidedBy} · <time dateTime={decision.decidedAt}>{new Date(decision.decidedAt).toLocaleDateString()}</time></p>
          {review?.canDecide ? (
            <AssertionDocumentationProposal assertion={assertion} decision={decision} itemId={nodeId} workspaceId={review.workspaceId} />
          ) : null}
        </div>
      ) : review?.canDecide ? (
        <form className='grid gap-2 border-t border-border pt-3 text-sm' onSubmit={submit}>
          <Select label='Decision' options={options} value={outcome} onChange={setOutcome} disabled={saving} />
          <label className='grid gap-1'>
            Rationale
            <textarea className='rounded border border-border bg-background p-2' required maxLength={4000} value={rationale} onChange={event => setRationale(event.target.value)} disabled={saving} />
          </label>
          <button type='submit' className='justify-self-start rounded bg-foreground px-3 py-2 text-background disabled:opacity-50' disabled={saving || !outcome || !rationale.trim()}>
            {saving ? 'Saving…' : 'Save decision'}
          </button>
        </form>
      ) : null}
      {error ? <p role='alert' className='text-sm text-destructive'>{error}</p> : null}
    </aside>
  );
};
