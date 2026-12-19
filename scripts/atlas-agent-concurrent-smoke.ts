import { randomUUID } from 'node:crypto';

import { createOpenAIAgentsRuntime } from '../src/atlas/agents/openai-agents-runtime';
import { smokeError } from './atlas-agent-smoke-error';

const model = process.env.OPENAI_AGENT_MODEL?.trim();
if (!model || !process.env.OPENAI_API_KEY?.trim()) {
  console.error('Set OPENAI_API_KEY and OPENAI_AGENT_MODEL in the task environment.');
  process.exit(1);
}

process.env.OPENAI_LOG = 'off';
const runtime = createOpenAIAgentsRuntime({ model, maxSpendUsdCents: 25 });
const markers = [randomUUID(), randomUUID()] as const;
const opaqueId = (value?: string) =>
  value && /^[a-zA-Z0-9_.:-]{1,200}$/.test(value) ? value : null;

const probe = async (index: 0 | 1) => {
  const expected = markers[index];
  const peer = 1 - index;
  const started = performance.now();
  try {
    const { ref, outcome } = await runtime.start({
      instructions: 'Use only the hosted filesystem and shell. No network. Return only the command output.',
      task: `Run this command in the workspace root:
printf '%s' '${expected}' > proof-${index}.txt && sleep 2 && if test -e proof-${peer}.txt; then echo shared; else cat proof-${index}.txt; fi`,
    });
    // Only allow generated markers into the report, never free-form agent text.
    const observed = markers.find(marker => marker === outcome.output) ?? null;
    return {
      sessionId: opaqueId(ref.runId),
      turnId: opaqueId(ref.turnId),
      status: outcome.status,
      ...(outcome.status === 'failed' ? { errorCategory: 'unknown' } : {}),
      expected,
      observed,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (error) {
    return smokeError(error, expected, Math.round(performance.now() - started));
  }
};

const results = await Promise.all([probe(0), probe(1)]);
console.log(JSON.stringify(results, null, 2));
if (
  results.some(
    result =>
      result.status !== 'completed' ||
      !result.sessionId ||
      !result.turnId ||
      result.observed !== result.expected,
  ) ||
  results[0].sessionId === results[1].sessionId ||
  results[0].turnId === results[1].turnId
) process.exitCode = 1;
