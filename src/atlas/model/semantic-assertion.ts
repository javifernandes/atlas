export type PendingAssertion = {
  statement: string;
  question: string;
  evidence: string;
};

export type SemanticDecision = {
  outcome: 'language-contract' | 'implementation-choice';
  rationale: string;
  decidedBy: string;
  decidedAt: string;
};

export const readPendingAssertion = (block: string): PendingAssertion | null => {
  try {
    const value: unknown = JSON.parse(block);
    if (!value || typeof value !== 'object' ||
        !('statement' in value) || typeof value.statement !== 'string' || !value.statement.trim() ||
        !('question' in value) || typeof value.question !== 'string' || !value.question.trim() ||
        !('evidence' in value) || typeof value.evidence !== 'string') return null;
    if (new URL(value.evidence).protocol !== 'https:') return null;
    return { statement: value.statement, question: value.question, evidence: value.evidence };
  } catch {
    return null;
  }
};

export const findPendingAssertion = (markdown: string, snapshot: string): PendingAssertion | undefined =>
  Array.from(markdown.matchAll(/^\s*```atlas-assertion[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*$/gm))
    .map(match => readPendingAssertion(match[1] ?? ''))
    .find((assertion): assertion is PendingAssertion => Boolean(assertion && JSON.stringify(assertion) === snapshot));
