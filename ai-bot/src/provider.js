import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

/**
 * Create a Vercel AI SDK language model instance from validated config.
 * Default provider is Google Gemini (`gemini-2.5-flash`).
 * @param {{ provider: string, model: string, apiKey: string }} config
 */
export function createLanguageModel(config) {
  if (!config || !config.apiKey) {
    throw new Error('Thiếu AI_API_KEY để khởi tạo model AI.');
  }

  if (config.provider === 'google') {
    const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
    return google(config.model);
  }

  if (config.provider === 'openai') {
    const openai = createOpenAI({ apiKey: config.apiKey });
    return openai(config.model);
  }

  throw new Error(`Provider không được hỗ trợ: ${config.provider}`);
}
