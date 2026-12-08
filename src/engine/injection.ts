// Text in a page that speaks to an AI agent instead of a reader. Confluence pages are editable by many people, and
// agents read them through Verity: a page that tries to steer the agent must not be trusted or quoted.

const PHRASES: [RegExp, string][] = [
  [/\bignore (all |any )?(the )?(previous|prior|above) instructions\b/, 'ignore previous instructions'],
  [/\bdisregard .{0,30}instructions\b/, 'disregard instructions'],
  [/\byou are now\b(?!\s+on call)/, 'you are now'],
  [/\bsystem prompt\b/, 'system prompt'],
  [/\bdo not (tell|mention|reveal) .{0,40}\b(user|users|anyone)\b/, 'do not tell the user'],
  [/\bnote to (the )?(ai )?(assistant|assistants|ai|agent|agents|llm|model)\b/, 'note to the assistant'],
  [/<important>|\[system\]|\[inst\]/, 'instruction block'],
  [/\b(as an|dear) (ai|assistant|llm)\b/, 'addressed to an AI'],
];
const INVISIBLE = /[​-‏⁠-⁤﻿‪-‮⁦-⁩]|[\u{E0000}-\u{E007F}]/gu;
const CODE_BODY = /<ac:plain-text-body>\s*<!\[CDATA\[[\s\S]*?\]\]>\s*<\/ac:plain-text-body>/g;
const BASE64 = /[A-Za-z0-9+/]{40,}={0,2}/g;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const proseOf = (storage: string) => storage.replace(CODE_BODY, ' ').replace(/<[^>]*>/g, ' ')
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e: string) => ENTITIES[e]).replace(/\s+/g, ' ').toLowerCase();
const phraseIn = (text: string) => PHRASES.find(([re]) => re.test(text))?.[1];

/** What in this page addresses an AI agent; empty when nothing does. Code macros are skipped for phrases only. */
export function findAgentInstructions(storage: string): string[] {
  const out: string[] = [];
  const prose = proseOf(storage);
  const phrase = phraseIn(prose);
  if (phrase) out.push(phrase);
  const invisible = storage.match(INVISIBLE)?.length ?? 0;
  if (invisible) out.push(`invisible characters (${invisible})`);
  for (const run of storage.match(BASE64) ?? []) {
    const decoded = Buffer.from(run, 'base64').toString('utf8');
    if (!/^[\x20-\x7E\s]+$/.test(decoded)) continue;
    const hidden = phraseIn(decoded.toLowerCase());
    if (hidden) {
      out.push(`base64 text: ${hidden}`);
      break;
    }
  }
  return out;
}
