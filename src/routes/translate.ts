import { Hono } from 'hono';
import { z } from 'zod';
import { translateText } from '@/services/ai';
import type { Env } from '@/types';

const translate = new Hono<{ Bindings: Env }>();

const translateSchema = z.object({
  text: z.string().min(1).max(4000),
  source_lang: z.string().default('en'),
  target_lang: z.string().default('zh'),
});

// POST /api/translate - Translate text
translate.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const validated = translateSchema.safeParse(body);

    if (!validated.success) {
      return c.json({ error: 'Invalid request', details: validated.error.issues }, 400);
    }

    const { text, source_lang, target_lang } = validated.data;
    const translated = await translateText(c.env.AI, text, source_lang, target_lang);

    return c.json({
      original: text,
      translated,
      source_lang,
      target_lang,
    });
  } catch (error) {
    console.error('Translation failed:', error);
    return c.json({ error: 'Translation failed' }, 500);
  }
});

export { translate };
