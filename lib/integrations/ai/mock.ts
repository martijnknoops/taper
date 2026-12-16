import { templateStory } from '@/lib/story/template';
import type { AiProvider, StoryRequest } from './types';

export const mockAiProvider: AiProvider = {
  mode: 'mock',
  async writeStory(req: StoryRequest) {
    return templateStory(req.facts, req.tone, req.multi, req.sport);
  },
};
