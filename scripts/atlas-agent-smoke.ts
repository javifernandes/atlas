import { createOpenAIAgentsRuntime } from '../src/atlas/agents/openai-agents-runtime';

const model = process.env.ATLAS_AGENT_MODEL;
if (!model) throw new Error('Set ATLAS_AGENT_MODEL to run the opt-in Agents API smoke proof.');
if (!process.env.OPENAI_API_KEY)
  throw new Error('Set OPENAI_API_KEY to run the opt-in Agents API smoke proof.');

const requestedLimit = Number(process.env.ATLAS_AGENT_MAX_SPEND_CENTS ?? '25');
if (!Number.isInteger(requestedLimit) || requestedLimit <= 0)
  throw new Error('ATLAS_AGENT_MAX_SPEND_CENTS must be a positive integer.');

const runtime = createOpenAIAgentsRuntime({ model, maxSpendUsdCents: requestedLimit });
const run = await runtime.start({
  instructions:
    'Perform only the requested bounded proof. Do not use the network. Report actual command output concisely.',
  task: 'In the hosted workspace, create proof.txt containing exactly atlas-agent-runtime-poc, read it back, and report the observed content.',
  metadata: { source: 'atlas-agent-runtime-poc' },
});

process.stdout.write(
  `${JSON.stringify(
    {
      ref: run.ref,
      outcome: run.outcome,
      eventTypes: run.events.map(event => event.type),
    },
    null,
    2,
  )}\n`,
);
