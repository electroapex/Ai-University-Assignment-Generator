import { GoogleGenAI } from '@google/genai';
import { config } from './config.js';

export interface AIClient {
  name: string;
  /** Returns parsed JSON. `task` is only used by the mock provider. */
  json(opts: { system: string; prompt: string; task: string; maxTokens?: number }): Promise<any>;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function parseJsonLoose(text: string): any {
  let t = (text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const s = t.indexOf('{');
  const e = t.lastIndexOf('}');
  if (s >= 0 && e > s) {
    const slice = t.slice(s, e + 1);
    try { return JSON.parse(slice); } catch { /* fall through */ }
    // repair: trailing commas, stray control characters inside strings
    const repaired = slice.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
    try { return JSON.parse(repaired); } catch { /* fall through */ }
    // truncated output: close open structures
    const fixed = closeJson(repaired);
    if (fixed) { try { return JSON.parse(fixed); } catch { /* fall through */ } }
  }
  throw new Error('AI returned text that is not valid JSON');
}

function closeJson(s: string): string | null {
  const stack: string[] = [];
  let inStr = false, esc = false;
  for (const ch of s) {
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  if (!stack.length && !inStr) return null;
  let out = s;
  if (inStr) out += '"';
  out = out.replace(/,\s*$/, '');
  return out + stack.reverse().join('');
}

function retryDelayMs(err: any): number | null {
  const msg = String(err?.message ?? err);
  const m = /retry(?:Delay)?["\s:in]*?(\d+(?:\.\d+)?)\s*s/i.exec(msg) || /"retryDelay"\s*:\s*"(\d+)s"/.exec(msg);
  return m ? Math.ceil(parseFloat(m[1]) * 1000) + 500 : null;
}

class GeminiClient implements AIClient {
  name = 'gemini';
  private client: GoogleGenAI;
  private models: string[];
  private lastCall = 0;
  private active = 0;

  constructor() {
    if (!config.ai.apiKey) throw new Error('AI_API_KEY is missing in .env');
    this.client = new GoogleGenAI({ apiKey: config.ai.apiKey, ...(process.env.AI_BASE_URL ? { httpOptions: { baseUrl: process.env.AI_BASE_URL } } : {}) });
    this.models = [config.ai.model, ...config.ai.fallbackModels.filter(m => m !== config.ai.model)];
  }

  async json(opts: { system: string; prompt: string; task: string; maxTokens?: number }): Promise<any> {
    let lastErr: any;
    let netFails = 0;
    for (let mi = 0; mi < this.models.length; mi++) {
      let timeouts = 0;
      const model = this.models[mi];
      for (let attempt = 0; attempt <= config.ai.maxRetries; attempt++) {
        try {
          // pace calls (free tier keys are rate limited)
          const wait = this.lastCall + config.ai.minIntervalMs - Date.now();
          if (wait > 0) await sleep(wait);
          this.lastCall = Date.now();
          const call = this.client.models.generateContent({
            model,
            contents: opts.prompt,
            config: {
              systemInstruction: opts.system,
              responseMimeType: 'application/json',
              temperature: attempt > 1 ? 0.3 : 0.5,
              // 2.0-class models cap output at 8192 tokens; 2.5+ models can go higher (and spend some on thinking)
              maxOutputTokens: Math.min(opts.maxTokens ?? 16384, /gemini-(2\.0|1\.)/.test(model) ? 8192 : 16384),
            },
          });
          let timer: ReturnType<typeof setTimeout> | undefined;
          const res: any = await Promise.race([
            call,
            new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('AI request timed out')), config.ai.timeoutMs); }),
          ]).finally(() => clearTimeout(timer));
          const text: string = res?.text ?? '';
          if (!text.trim()) throw new Error('AI returned an empty response');
          return parseJsonLoose(text);
        } catch (err: any) {
          lastErr = err;
          const msg = String(err?.message ?? err);
          const notFound = /404|not found|not supported|is not found for API/i.test(msg) && /model/i.test(msg);
          const authErr = /API key|permission|401|403|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg) && !/quota/i.test(msg);
          if (authErr) throw new Error(`Gemini rejected the API key/permission: ${msg.slice(0, 200)}`);
          if (notFound) break; // try next model
          // no point retrying for ages when the network itself is down
          if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|network|socket/i.test(msg) && !/429|quota/i.test(msg)) {
            if (++netFails >= 3) throw new Error('Cannot reach the Gemini API. Check your internet connection (or proxy/VPN) and try again.');
          }
          if (/timed out/i.test(msg) && ++timeouts >= 2) break; // this model is not answering - try the next one
          if (attempt === config.ai.maxRetries) break;
          const rate = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
          const delay = retryDelayMs(err) ?? (rate ? 15000 * (attempt + 1) : Math.min(2000 * 2 ** attempt, 20000));
          await sleep(Math.min(delay, 90000));
        }
      }
      if (mi < this.models.length - 1) console.warn(`[ai] model ${model} failed (${String(lastErr?.message).slice(0, 120)}), trying ${this.models[mi + 1]}`);
    }
    throw new Error(`AI request failed: ${String(lastErr?.message ?? lastErr).slice(0, 300)}`);
  }
}

let singleton: AIClient | null = null;
export async function getAI(): Promise<AIClient> {
  if (singleton) return singleton;
  if (config.ai.provider === 'mock') {
    const { MockClient } = await import('./mock.js');
    singleton = new MockClient();
  } else {
    singleton = new GeminiClient();
  }
  return singleton;
}
