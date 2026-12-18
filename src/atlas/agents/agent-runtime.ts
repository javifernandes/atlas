export type AgentWorkRequest = {
  instructions: string;
  task: string;
  metadata?: Readonly<Record<string, string>>;
};

export type AgentRunRef = {
  runtime: string;
  runId: string;
  turnId?: string;
};

export type AgentRunUsage = {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
};

export type AgentRunEvent =
  | { type: 'created'; eventId: string; runId: string }
  | { type: 'running'; eventId: string; runId: string; turnId?: string }
  | { type: 'output'; eventId: string; text: string; itemId?: string; turnId?: string }
  | { type: 'action-required'; eventId: string; runId: string }
  | { type: 'completed'; eventId: string; runId: string; turnId: string; usage?: AgentRunUsage }
  | {
      type: 'failed';
      eventId: string;
      runId: string;
      turnId?: string;
      message?: string;
      usage?: AgentRunUsage;
    }
  | { type: 'cancelled'; eventId: string; runId: string; turnId: string; usage?: AgentRunUsage };

export type AgentRunOutcome =
  | { status: 'completed'; output: string; usage?: AgentRunUsage }
  | { status: 'action-required'; output: string }
  | { status: 'failed'; output: string; message?: string; usage?: AgentRunUsage }
  | { status: 'cancelled'; output: string; usage?: AgentRunUsage };

export type AgentRun = {
  ref: AgentRunRef;
  events: readonly AgentRunEvent[];
  outcome: AgentRunOutcome;
};

export interface AgentRuntime {
  start(request: AgentWorkRequest): Promise<AgentRun>;
}

export class AgentRuntimeProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentRuntimeProtocolError';
  }
}
