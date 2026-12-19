import OpenAI from 'openai';
import type { AgentSessionEvent, TokenUsage } from 'openai/resources/beta/agents/agents';

import {
  AgentRuntimeProtocolError,
  type AgentRun,
  type AgentRunEvent,
  type AgentRunOutcome,
  type AgentRunUsage,
  type AgentRuntime,
  type AgentWorkRequest,
} from './agent-runtime';

type OpenAIAgentSessionStream = AsyncIterable<AgentSessionEvent>;

export type OpenAIAgentsSessionClient = {
  create(input: {
    agent: { model: string; instructions: string };
    environment: { type: 'openai_hosted' };
    input: string;
    metadata?: Record<string, string>;
    spend_control?: { limit: number };
    stream: true;
  }): Promise<OpenAIAgentSessionStream>;
};

export type OpenAIAgentsRuntimeOptions = {
  model: string;
  maxSpendUsdCents?: number;
};

const usageFrom = (usage: TokenUsage | null): AgentRunUsage | undefined =>
  usage
    ? {
        inputTokens: usage.input_tokens,
        cachedInputTokens: usage.input_tokens_details.cached_tokens,
        outputTokens: usage.output_tokens,
        reasoningTokens: usage.output_tokens_details.reasoning_tokens,
        totalTokens: usage.total_tokens,
      }
    : undefined;

const outputText = (parts: readonly string[]) => parts.join('\n').trim();

export class OpenAIAgentsRuntime implements AgentRuntime {
  readonly #sessions: OpenAIAgentsSessionClient;
  readonly #options: OpenAIAgentsRuntimeOptions;

  constructor(sessions: OpenAIAgentsSessionClient, options: OpenAIAgentsRuntimeOptions) {
    this.#sessions = sessions;
    this.#options = options;
  }

  async start(request: AgentWorkRequest): Promise<AgentRun> {
    const stream = await this.#sessions.create({
      agent: { model: this.#options.model, instructions: request.instructions },
      environment: { type: 'openai_hosted' },
      input: request.task,
      ...(request.metadata ? { metadata: { ...request.metadata } } : {}),
      ...(this.#options.maxSpendUsdCents === undefined
        ? {}
        : { spend_control: { limit: this.#options.maxSpendUsdCents } }),
      stream: true,
    });

    const events: AgentRunEvent[] = [];
    const outputs: string[] = [];
    let runId: string | undefined;
    let turnId: string | undefined;
    let outcome: AgentRunOutcome | undefined;

    for await (const event of stream) {
      switch (event.type) {
        case 'agent.session.created':
          runId = event.session.id;
          events.push({ type: 'created', eventId: event.event_id, runId });
          break;
        case 'agent.session.in_progress':
          runId = event.session.id;
          events.push({ type: 'running', eventId: event.event_id, runId, turnId });
          break;
        case 'agent.session.turn.created':
        case 'agent.session.turn.in_progress':
          if (event.turn.subagent_id !== null) break;
          runId = event.session_id;
          turnId = event.turn_id;
          events.push({ type: 'running', eventId: event.event_id, runId, turnId });
          break;
        case 'agent.session.turn.output_text.done':
          if (event.turn_id !== null && turnId !== undefined && event.turn_id !== turnId) break;
          outputs.push(event.text);
          events.push({
            type: 'output',
            eventId: event.event_id,
            text: event.text,
            itemId: event.item_id,
            ...(event.turn_id ? { turnId: event.turn_id } : {}),
          });
          break;
        case 'agent.session.requires_action': {
          runId = event.session.id;
          events.push({ type: 'action-required', eventId: event.event_id, runId });
          outcome = { status: 'action-required', output: outputText(outputs) };
          break;
        }
        case 'agent.session.turn.completed': {
          if (event.turn.subagent_id !== null) break;
          runId = event.session_id;
          turnId = event.turn_id;
          const usage = usageFrom(event.usage);
          events.push({
            type: 'completed',
            eventId: event.event_id,
            runId,
            turnId,
            ...(usage ? { usage } : {}),
          });
          outcome = { status: 'completed', output: outputText(outputs), ...(usage ? { usage } : {}) };
          break;
        }
        case 'agent.session.turn.failed': {
          if (event.turn.subagent_id !== null) break;
          runId = event.session_id;
          turnId = event.turn_id;
          const usage = usageFrom(event.usage);
          const message = event.turn.error?.message;
          events.push({
            type: 'failed',
            eventId: event.event_id,
            runId,
            turnId,
            ...(message ? { message } : {}),
            ...(usage ? { usage } : {}),
          });
          outcome = {
            status: 'failed',
            output: outputText(outputs),
            ...(message ? { message } : {}),
            ...(usage ? { usage } : {}),
          };
          break;
        }
        case 'agent.session.turn.cancelled': {
          if (event.turn.subagent_id !== null) break;
          runId = event.session_id;
          turnId = event.turn_id;
          const usage = usageFrom(event.usage);
          events.push({
            type: 'cancelled',
            eventId: event.event_id,
            runId,
            turnId,
            ...(usage ? { usage } : {}),
          });
          outcome = {
            status: 'cancelled',
            output: outputText(outputs),
            ...(usage ? { usage } : {}),
          };
          break;
        }
        case 'agent.session.failed': {
          runId = event.session.id;
          const message = event.session.error ?? undefined;
          events.push({
            type: 'failed',
            eventId: event.event_id,
            runId,
            ...(message ? { message } : {}),
          });
          outcome = { status: 'failed', output: outputText(outputs), ...(message ? { message } : {}) };
          break;
        }
        case 'agent.session.environment.failed': {
          runId = event.session_id;
          turnId = event.turn_id ?? turnId;
          const message = event.environment.error?.message;
          events.push({
            type: 'failed',
            eventId: event.event_id,
            runId,
            ...(turnId ? { turnId } : {}),
            ...(message ? { message } : {}),
          });
          outcome = { status: 'failed', output: outputText(outputs), ...(message ? { message } : {}) };
          break;
        }
      }

      if (outcome) break;
    }

    if (!runId) throw new AgentRuntimeProtocolError('The agent stream ended before creating a run.');
    if (!outcome)
      throw new AgentRuntimeProtocolError('The agent stream ended without a terminal root-turn outcome.');

    return {
      ref: { runtime: 'openai-agents', runId, ...(turnId ? { turnId } : {}) },
      events,
      outcome,
    };
  }
}

export const createOpenAIAgentsRuntime = (
  options: OpenAIAgentsRuntimeOptions & { apiKey?: string },
): OpenAIAgentsRuntime => {
  const client = new OpenAI({ apiKey: options.apiKey, maxRetries: 0 });
  return new OpenAIAgentsRuntime(
    { create: input => client.beta.agents.sessions.create(input) },
    options,
  );
};
