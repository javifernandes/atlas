import type { AgentRuntime } from '../agents/agent-runtime';
import { createOpenAIAgentsRuntime } from '../agents/openai-agents-runtime';

export const createAtlasAgentRuntime = (
  environment: Record<string, string | undefined> = process.env,
): AgentRuntime | null => {
  const apiKey = environment.OPENAI_API_KEY?.trim();
  const model = (environment.ATLAS_AGENT_MODEL ?? environment.OPENAI_AGENT_MODEL)?.trim();
  if (!apiKey || !model) return null;

  const configuredLimit = Number.parseInt(
    environment.ATLAS_AGENT_MAX_SPEND_CENTS ??
      environment.OPENAI_AGENT_MAX_SPEND_CENTS ??
      '25',
    10,
  );
  const maxSpendUsdCents = Number.isFinite(configuredLimit) && configuredLimit > 0
    ? configuredLimit
    : 25;

  return createOpenAIAgentsRuntime({ apiKey, model, maxSpendUsdCents });
};
