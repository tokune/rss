import type { Env } from '@/types';

const MAX_CONTENT_LENGTH = 4000;

export async function generateSummary(
  ai: Env['AI'],
  content: string,
  language: 'zh' | 'en' = 'zh'
): Promise<string> {
  const truncatedContent = content.slice(0, MAX_CONTENT_LENGTH);
  
  const systemPrompt = language === 'zh'
    ? '你是一个科技新闻助手。请用中文简要总结以下文章的核心观点，不超过3点。使用简洁的要点形式。'
    : 'You are a tech news assistant. Summarize the following article in 3 bullet points or less. Be concise.';

  try {
    const response = await ai.run('@cf/meta/llama-3-8b-instruct', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: truncatedContent },
      ],
      max_tokens: 500,
    });

    if ('response' in response && typeof response.response === 'string') {
      return response.response;
    }

    throw new Error('Unexpected AI response format');
  } catch (error) {
    console.error('AI summarization failed:', error);
    throw error;
  }
}

export async function translateText(
  ai: Env['AI'],
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string> {
  const truncatedText = text.slice(0, MAX_CONTENT_LENGTH);

  try {
    const response = await ai.run('@cf/meta/m2m100-1.2b', {
      text: truncatedText,
      source_lang: sourceLang,
      target_lang: targetLang,
    });

    if ('translated_text' in response && typeof response.translated_text === 'string') {
      return response.translated_text;
    }

    throw new Error('Unexpected translation response format');
  } catch (error) {
    console.error('Translation failed:', error);
    throw error;
  }
}
