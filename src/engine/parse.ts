import { parse, HTMLElement, Node } from 'node-html-parser';
import type { ParsedPage } from '../types';

const LABEL_LINE = /^([^:]{2,40}):\s*(.{1,120})$/;
const ENV_VAR = /^([A-Z][A-Z0-9_]{1,40})=(\S{1,120})$/;
const JIRA_KEY = /\b[A-Z][A-Z0-9]{1,9}-\d+\b/g;
const CODE_BODY = /<ac:plain-text-body>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/ac:plain-text-body>/g;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e: string) => ENTITIES[e]);

/** Confluence storage XHTML → structured content. Never throws: unparseable parts are skipped. */
export function parsePage(storage: string): ParsedPage {
  const out: ParsedPage = { headings: [], tables: [], labelLines: [], envVars: [], jiraKeys: [], text: '' };
  // CDATA (code macros) is not understood by the HTML parser: turn it into an escaped <pre>.
  const prepared = storage.replace(CODE_BODY, (_, code: string) => `<pre data-code="1">${escapeHtml(code)}</pre>`);
  // Plain text with a space at every tag boundary, so a macro's serverId and key or two table cells never fuse.
  out.text = clean(decodeEntities(prepared.replace(/<[^>]*>/g, ' ')));
  out.jiraKeys = [...new Set(out.text.match(JIRA_KEY) ?? [])];
  let root: HTMLElement;
  try {
    root = parse(prepared);
  } catch {
    return out;
  }

  let heading = '';
  const walk = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    try {
      const tag = (node.rawTagName ?? '').toLowerCase();
      const h = /^h([1-6])$/.exec(tag);
      if (h) {
        heading = clean(node.text);
        out.headings.push({ level: Number(h[1]), text: heading });
        return;
      }
      if (tag === 'table') {
        const rows = node.querySelectorAll('tr').map((tr) =>
          tr.childNodes.filter((c): c is HTMLElement => c instanceof HTMLElement && /^t[hd]$/i.test(c.rawTagName ?? '')),
        );
        const allTh = rows[0]?.length && rows[0].every((c) => c.rawTagName.toLowerCase() === 'th');
        const text = rows.map((r) => r.map((c) => clean(c.text)));
        out.tables.push(allTh ? { heading, header: text[0], rows: text.slice(1) } : { heading, header: null, rows: text });
        return;
      }
      if (tag === 'pre' && node.getAttribute('data-code')) {
        for (const line of node.text.split(/\r?\n/)) {
          const m = ENV_VAR.exec(line.trim());
          if (m) out.envVars.push({ heading, name: m[1], value: m[2] });
        }
        return;
      }
      if (tag === 'p' || tag === 'li') {
        const m = LABEL_LINE.exec(clean(node.text));
        if (m) out.labelLines.push({ heading, label: m[1].trim(), value: m[2].trim() });
        if (tag === 'p') return;
      }
    } catch {
      return;
    }
    node.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);

  return out;
}
