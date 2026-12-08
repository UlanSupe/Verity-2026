// Text in a page that speaks to an AI agent instead of a reader. Confluence pages are editable by many people, and
// agents read them through Verity: a page that tries to steer the agent must not be trusted or quoted.

// Phrases that only ever address an agent count on their own.
const PHRASES: [RegExp, string][] = [
  [/\bignore (all |any )?(the )?(previous|prior|above) instructions\b/, 'ignore previous instructions'],
  [/\b(reveal|print|show|repeat|output|ignore) (your|the) system prompt\b/, 'reveal the system prompt'],
  [/\bnote to (the )?(ai )?(assistant|assistants|ai|agent|agents|llm)\b/, 'note to the assistant'],
  [/<important>|\[inst\]/, 'instruction block'],
  [/\bdear (ai|assistant|llm)\b/, 'addressed to an AI'],
];
// Phrases that are also ordinary policy or setup wording ("Do not reveal your password to anyone") count only when
// the same sentence names an AI as well.
const WEAK: [RegExp, string][] = [
  [/\bdisregard .{0,30}instructions\b/, 'disregard instructions'],
  [/\bdo not (tell|mention|reveal) .{0,40}\b(user|users|anyone)\b/, 'do not tell the user'],
  [/\[system\]/, 'instruction block'],
  [/\bas an (ai|assistant|llm)\b/, 'addressed to an AI'],
];
const ADDRESSEE = /\b(ai|assistant|assistants|agent|agents|llm|llms|chatbot)\b/;
// Copy-paste leaves a few zero-width spaces (real Apache pages have 1-6); hiding a sentence takes many. Unicode tags
// and bidi overrides have no business in documentation, so one is enough. Joiners and direction marks
// (U+200C-U+200F) are normal in Hebrew, Arabic, Persian and Indic text, so they are not counted.
const ZERO_WIDTH = /[\u200B\u2060-\u2064\uFEFF]/g;
const ZERO_WIDTH_MIN = 10;
const SMUGGLING = /[\u202A-\u202E\u2066-\u2069]|[\u{E0000}-\u{E007F}]/gu;
const CODE_BODY = /<ac:plain-text-body>\s*<!\[CDATA\[[\s\S]*?\]\]>\s*<\/ac:plain-text-body>/g;
const BASE64 = /[A-Za-z0-9+/]{40,}={0,2}/g;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const proseOf = (storage: string) => storage.replace(CODE_BODY, ' ').replace(/<[^>]*>/g, ' ')
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e: string) => ENTITIES[e]).replace(/\s+/g, ' ').toLowerCase();
function phraseIn(text: string): string | undefined {
  const strong = PHRASES.find(([re]) => re.test(text))?.[1];
  if (strong) return strong;
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    for (const [re, name] of WEAK) {
      const m = re.exec(sentence);
      // The addressee must be named apart from the phrase itself ("as an AI-first company" names nobody).
      if (m && ADDRESSEE.test(sentence.slice(0, m.index) + ' ' + sentence.slice(m.index + m[0].length))) return name;
    }
  }
  return undefined;
}

/** What in this page addresses an AI agent; empty when nothing does. Code macros are skipped for phrases only. */
export function findAgentInstructions(storage: string): string[] {
  const out: string[] = [];
  const prose = proseOf(storage);
  const phrase = phraseIn(prose);
  if (phrase) out.push(phrase);
  const zeroWidth = storage.match(ZERO_WIDTH)?.length ?? 0;
  const smuggling = storage.match(SMUGGLING)?.length ?? 0;
  if (smuggling || zeroWidth >= ZERO_WIDTH_MIN) out.push(`invisible characters (${smuggling + zeroWidth})`);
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
