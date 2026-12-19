import type { AgentSessionEvent } from 'openai/resources/beta/agents/agents';
import { describe, expect, it, vi } from 'vitest';

import { AgentRuntimeProtocolError } from './agent-runtime';
import { OpenAIAgentsRuntime, type OpenAIAgentsSessionClient } from './openai-agents-runtime';

const event = (value: unknown): AgentSessionEvent => value as AgentSessionEvent;

const stream = async function* (events: readonly AgentSessionEvent[]) {
  yield* events;
};

const runtimeFor = (events: readonly AgentSessionEvent[]) => {
  const create = vi.fn(async () => stream(events));
  const runtime = new OpenAIAgentsRuntime({ create } as OpenAIAgentsSessionClient, {
    model: 'gpt-test',
    maxSpendUsdCents: 25,
  });
  return { create, runtime };
};

const created = event({
  type: 'agent.session.created',
  event_id: 'event-created',
  session: { id: 'session-1' },
});

const rootTurn = { id: 'turn-1', subagent_id: null };

describe('OpenAI Agents runtime adapter', () => {
  it('keeps overlapping sessions independent when the second turn finishes first', async () => {
    const firstOutput = Promise.withResolvers<void>();
    const finishFirst = Promise.withResolvers<void>();
    async function* session(marker: string) {
      const sessionId = `session-${marker}`;
      const turnId = `turn-${marker}`;
      const root = {
        session_id: sessionId,
        turn_id: turnId,
        turn: { id: turnId, subagent_id: null },
      };
      yield event({
        type: 'agent.session.created',
        event_id: `created-${marker}`,
        session: { id: sessionId },
      });
      yield event({ type: 'agent.session.turn.created', event_id: `running-${marker}`, ...root });
      if (marker === 'second') await firstOutput.promise;
      yield event({
        type: 'agent.session.turn.output_text.done',
        event_id: `output-${marker}`,
        session_id: sessionId,
        turn_id: turnId,
        item_id: `item-${marker}`,
        text: marker,
      });
      if (marker === 'first') {
        firstOutput.resolve();
        await finishFirst.promise;
      }
      yield event({ type: 'agent.session.turn.completed', event_id: `done-${marker}`, ...root });
    }

    const create = vi.fn<OpenAIAgentsSessionClient['create']>(async request => session(request.input));
    const runtime = new OpenAIAgentsRuntime({ create }, { model: 'gpt-test' });
    const instructions = 'Return the supplied marker.';
    const first = runtime.start({ instructions, task: 'first' });
    const second = runtime.start({ instructions, task: 'second' });
    const secondRun = await second;
    finishFirst.resolve();
    const firstRun = await first;

    expect(create).toHaveBeenCalledTimes(2);
    const runs = { first: firstRun, second: secondRun };
    for (const [marker, run] of Object.entries(runs)) {
      expect(create).toHaveBeenCalledWith({
        agent: { model: 'gpt-test', instructions },
        environment: { type: 'openai_hosted' },
        input: marker,
        stream: true,
      });
      const runId = `session-${marker}`;
      const turnId = `turn-${marker}`;
      expect(run).toEqual({
        ref: { runtime: 'openai-agents', runId, turnId },
        events: [
          { type: 'created', eventId: `created-${marker}`, runId },
          { type: 'running', eventId: `running-${marker}`, runId, turnId },
          {
            type: 'output',
            eventId: `output-${marker}`,
            itemId: `item-${marker}`,
            turnId,
            text: marker,
          },
          { type: 'completed', eventId: `done-${marker}`, runId, turnId },
        ],
        outcome: { status: 'completed', output: marker },
      });
    }
  });

  it('normalizes one completed root turn and keeps provider identities opaque', async () => {
    const { create, runtime } = runtimeFor([
      created,
      event({
        type: 'agent.session.turn.created',
        event_id: 'event-turn',
        session_id: 'session-1',
        turn_id: 'turn-1',
        turn: rootTurn,
      }),
      event({
        type: 'agent.session.turn.output_text.done',
        event_id: 'event-output',
        session_id: 'session-1',
        turn_id: 'turn-1',
        item_id: 'message-1',
        output_index: 0,
        content_index: 0,
        text: 'POC complete.',
      }),
      event({
        type: 'agent.session.turn.completed',
        event_id: 'event-completed',
        session_id: 'session-1',
        turn_id: 'turn-1',
        turn: { ...rootTurn, status: 'completed' },
        usage: {
          input_tokens: 10,
          input_tokens_details: { cached_tokens: 4 },
          output_tokens: 6,
          output_tokens_details: { reasoning_tokens: 2 },
          total_tokens: 16,
        },
      }),
    ]);

    await expect(
      runtime.start({
        instructions: 'Perform one bounded task.',
        task: 'Return a short proof.',
        metadata: { atlasRunId: 'atlas-run-1' },
      }),
    ).resolves.toEqual({
      ref: { runtime: 'openai-agents', runId: 'session-1', turnId: 'turn-1' },
      events: [
        { type: 'created', eventId: 'event-created', runId: 'session-1' },
        { type: 'running', eventId: 'event-turn', runId: 'session-1', turnId: 'turn-1' },
        {
          type: 'output',
          eventId: 'event-output',
          itemId: 'message-1',
          text: 'POC complete.',
          turnId: 'turn-1',
        },
        {
          type: 'completed',
          eventId: 'event-completed',
          runId: 'session-1',
          turnId: 'turn-1',
          usage: {
            inputTokens: 10,
            cachedInputTokens: 4,
            outputTokens: 6,
            reasoningTokens: 2,
            totalTokens: 16,
          },
        },
      ],
      outcome: {
        status: 'completed',
        output: 'POC complete.',
        usage: {
          inputTokens: 10,
          cachedInputTokens: 4,
          outputTokens: 6,
          reasoningTokens: 2,
          totalTokens: 16,
        },
      },
    });
    expect(create).toHaveBeenCalledWith({
      agent: { model: 'gpt-test', instructions: 'Perform one bounded task.' },
      environment: { type: 'openai_hosted' },
      input: 'Return a short proof.',
      metadata: { atlasRunId: 'atlas-run-1' },
      spend_control: { limit: 25 },
      stream: true,
    });
  });

  it('does not treat idle or stream closure as successful completion', async () => {
    const { runtime } = runtimeFor([
      created,
      event({ type: 'agent.session.idle', event_id: 'event-idle', session: { id: 'session-1' } }),
    ]);

    await expect(runtime.start({ instructions: 'Test.', task: 'Test.' })).rejects.toEqual(
      new AgentRuntimeProtocolError(
        'The agent stream ended without a terminal root-turn outcome.',
      ),
    );
  });

  it('returns action-required without presenting it as failure or success', async () => {
    const { runtime } = runtimeFor([
      created,
      event({
        type: 'agent.session.requires_action',
        event_id: 'event-action',
        session: { id: 'session-1', required_actions: [{ type: 'computer_use_approval_request' }] },
      }),
    ]);

    await expect(runtime.start({ instructions: 'Test.', task: 'Test.' })).resolves.toMatchObject({
      ref: { runtime: 'openai-agents', runId: 'session-1' },
      outcome: { status: 'action-required' },
    });
  });

  it.each([
    ['failed', 'agent.session.turn.failed', 'Provider failed.'],
    ['cancelled', 'agent.session.turn.cancelled', undefined],
  ] as const)('normalizes a root turn that is %s', async (status, type, message) => {
    const { runtime } = runtimeFor([
      created,
      event({
        type,
        event_id: `event-${status}`,
        session_id: 'session-1',
        turn_id: 'turn-1',
        turn: {
          ...rootTurn,
          status,
          error: message ? { message } : null,
        },
        usage: null,
      }),
    ]);

    await expect(runtime.start({ instructions: 'Test.', task: 'Test.' })).resolves.toMatchObject({
      ref: { runtime: 'openai-agents', runId: 'session-1', turnId: 'turn-1' },
      outcome: { status, ...(message ? { message } : {}) },
    });
  });

  it('ignores subagent completion when deciding the root outcome', async () => {
    const { runtime } = runtimeFor([
      created,
      event({
        type: 'agent.session.turn.completed',
        event_id: 'event-subagent',
        session_id: 'session-1',
        turn_id: 'turn-child',
        turn: { id: 'turn-child', subagent_id: 'subagent-1', status: 'completed' },
        usage: null,
      }),
    ]);

    await expect(runtime.start({ instructions: 'Test.', task: 'Test.' })).rejects.toBeInstanceOf(
      AgentRuntimeProtocolError,
    );
  });
});
