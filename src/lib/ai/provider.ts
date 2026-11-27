import 'server-only';
import { serverEnv } from '../env';

export interface CompletionRequest {
  system: string;
  user: string;
  maxTokens: number;
}

export interface CompletionResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
}

export interface AiProvider {
  readonly name: 'anthropic' | 'openai';
  readonly model: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export class AiUnavailableError extends Error {}

const TIMEOUT_MS = 45_000;

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: controller.signal });
    if (!res.ok) {
      // Never echo the response body: it can contain request details.
      throw new AiUnavailableError(`AI provider returned HTTP ${res.status}`);
    }
    return await res.json();
  } catch (e) {
    if (e instanceof AiUnavailableError) throw e;
    throw new AiUnavailableError((e as Error).name === 'AbortError' ? 'AI provider timed out' : 'AI provider could not be reached');
  } finally {
    clearTimeout(timer);
  }
}

class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic' as const;
  constructor(private key: string, readonly model: string) {}
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const data = (await post('https://api.anthropic.com/v1/messages',
      { 'x-api-key': this.key, 'anthropic-version': '2023-06-01' },
      { model: this.model, max_tokens: req.maxTokens, system: req.system, messages: [{ role: 'user', content: req.user }] },
    )) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
    return { text, tokensIn: data.usage?.input_tokens ?? 0, tokensOut: data.usage?.output_tokens ?? 0 };
  }
}

class OpenAiProvider implements AiProvider {
  readonly name = 'openai' as const;
  constructor(private key: string, readonly model: string) {}
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const data = (await post('https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${this.key}` },
      {
        model: this.model, max_completion_tokens: req.maxTokens, response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }],
      },
    )) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    return { text: data.choices?.[0]?.message?.content ?? '', tokensIn: data.usage?.prompt_tokens ?? 0, tokensOut: data.usage?.completion_tokens ?? 0 };
  }
}

/** Returns the configured provider, or null when no server key is set. */
export function getProvider(preferred?: 'anthropic' | 'openai' | null): AiProvider | null {
  const e = serverEnv();
  const order = [preferred ?? e.aiProvider, preferred ? e.aiProvider : null].filter(Boolean) as ('anthropic' | 'openai')[];
  for (const name of [...order, 'anthropic', 'openai'] as const) {
    if (name === 'anthropic' && e.anthropicKey) return new AnthropicProvider(e.anthropicKey, e.anthropicModel);
    if (name === 'openai' && e.openaiKey) return new OpenAiProvider(e.openaiKey, e.openaiModel);
  }
  return null;
}
