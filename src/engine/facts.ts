import type { Fact, ParsedPage } from '../types';

/** Different words people use for the same attribute → canonical attribute name. */
const ATTRIBUTE_SYNONYMS: Record<string, string[]> = {
  port: ['порт', 'port number'],
  version: ['версия', 'ver'],
  url: ['endpoint', 'host', 'address', 'адрес', 'link'],
  owner: ['владелец', 'owned by', 'maintainer'],
  region: ['регион'],
  timeout: ['таймаут'],
};
const SYNONYM_INDEX = new Map(Object.entries(ATTRIBUTE_SYNONYMS).flatMap(([canon, alts]) => [canon, ...alts].map((a) => [a, canon] as const)));

/** Headings too generic to identify what a fact is about: the page title is used instead. */
const GENERIC_HEADINGS = new Set([
  'overview', 'summary', 'introduction', 'notes', 'details', 'background', 'description', 'context',
  // Section names every templated runbook repeats, and environment names used as table rows.
  'rollback', 'deployment', 'deploy', 'setup', 'installation', 'configuration', 'config', 'monitoring', 'alerts', 'alerting',
  'troubleshooting', 'contacts', 'contact', 'ownership', 'owners', 'owner', 'faq', 'prerequisites', 'steps', 'links',
  'resources', 'architecture', 'dependencies', 'access', 'support', 'escalation', 'on-call', 'oncall', 'history',
  'changelog', 'status', 'team', 'usage', 'getting started', 'how to', 'environment', 'environments',
  'production', 'prod', 'staging', 'stage', 'dev', 'development', 'test', 'testing', 'qa', 'uat', 'sandbox', 'preview', 'local',
  'обзор', 'описание', 'введение', 'откат', 'деплой', 'настройка', 'мониторинг', 'контакты', 'окружение',
]);
const KNOWN_ATTRIBUTES = new Set(Object.keys(ATTRIBUTE_SYNONYMS));
/** Values that look like settings (numbers, versions, URLs, hosts): free-text labels with these are worth comparing. */
const TYPED_VALUE = /^(v?\d+(\.\d+)*|https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?)$/i;

const MAX_VALUE = 120;
const EDGE_PUNCT = /^[\s"'`*:.,;()[\]]+|[\s"'`*:.,;()[\]]+$/g;

const normKey = (s: string) => s.toLowerCase().replace(EDGE_PUNCT, '').replace(/\s+/g, ' ');
const normAttribute = (s: string) => {
  const k = normKey(s);
  return SYNONYM_INDEX.get(k) ?? k;
};

export function normalizeValue(v: string): string {
  let s = v.trim();
  while (/^(["'`]).*\1$/s.test(s) && s.length >= 2) s = s.slice(1, -1).trim();
  s = s.replace(/[.,;:!]+$/, '').toLowerCase().replace(/\s+/g, ' ').replace(/^v(?=\d)/, '');
  if (s.length > 1) s = s.replace(/\/+$/, '');
  return s;
}

export function extractFacts(parsed: ParsedPage, title: string): Fact[] {
  const titleSubject = normKey(title);
  const subjectOf = (heading: string) => {
    const s = normKey(heading);
    return s.length < 3 || GENERIC_HEADINGS.has(s) ? titleSubject : s;
  };
  const facts: Fact[] = [];
  const add = (subject: string, attribute: string, value: string, excerpt: string) => {
    const v = value.trim();
    const a = normAttribute(attribute);
    if (!v || v.length > MAX_VALUE || !a || !subject) return;
    facts.push({ subject, attribute: a, value: v, normValue: normalizeValue(v), excerpt: excerpt.slice(0, 200) });
  };

  for (const t of parsed.tables) {
    if (t.header && t.header.length >= 2) {
      // Entity table: first column names the thing, other columns are its attributes.
      for (const row of t.rows) {
        if (!row[0]) continue;
        const subject = subjectOf(row[0]);
        for (let i = 1; i < t.header.length; i++) add(subject, t.header[i], row[i] ?? '', row.join(' | '));
      }
    } else if (!t.header) {
      for (const row of t.rows) if (row.length === 2) add(subjectOf(t.heading), row[0], row[1], row.join(': '));
    }
  }
  // Prose "Label: value" lines are noisy ("Note: …", "Status: Draft"): keep known attributes and setting-like values.
  for (const l of parsed.labelLines) {
    if (KNOWN_ATTRIBUTES.has(normAttribute(l.label)) || TYPED_VALUE.test(l.value.trim()))
      add(subjectOf(l.heading), l.label, l.value, `${l.label}: ${l.value}`);
  }
  for (const e of parsed.envVars) add(subjectOf(e.heading), e.name, e.value, `${e.name}=${e.value}`);
  return facts;
}
