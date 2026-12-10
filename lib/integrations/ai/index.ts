import { env } from '@/lib/env';
import type { AiProvider } from './types';
import { createClaudeAi } from './live';
import { mockAiProvider } from './mock';

export type { AiProvider, StoryRequest } from './types';

export function ai(): AiProvider {
  const e = env();
  if (e.modes.ai === 'live' && e.ANTHROPIC_API_KEY && e.AI_MODEL) return createClaudeAi(e.ANTHROPIC_API_KEY, e.AI_MODEL);
  return mockAiProvider;
}
