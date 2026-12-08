// Jira issue descriptions (Atlassian Document Format) as Confluence-style storage, so the same fact extractor reads
// issues and pages. Only structure the extractor uses is kept; anything else contributes its text.

type Node = { type?: string; text?: string; attrs?: { level?: number }; content?: Node[] };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textOf = (n: Node): string => (n.text ?? '') + (n.content ?? []).map(textOf).join('');

const TAGS: Record<string, string> = {
  paragraph: 'p', table: 'table', tableRow: 'tr', tableHeader: 'th', tableCell: 'td',
  bulletList: 'ul', orderedList: 'ol', listItem: 'li',
};

function render(n: Node): string {
  if (n.type === 'text') return esc(n.text ?? '');
  if (n.type === 'codeBlock')
    return `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${textOf(n).replace(/]]>/g, ']]]]><![CDATA[>')}]]></ac:plain-text-body></ac:structured-macro>`;
  const inner = (n.content ?? []).map(render).join('');
  if (n.type === 'heading') {
    const level = Math.min(6, Math.max(1, Number(n.attrs?.level) || 2));
    return `<h${level}>${inner}</h${level}>`;
  }
  if (n.type === 'table') return `<table><tbody>${inner}</tbody></table>`;
  const tag = TAGS[n.type ?? ''];
  return tag ? `<${tag}>${inner}</${tag}>` : inner;
}

export function adfToStorage(doc: unknown): string {
  return doc && typeof doc === 'object' ? render(doc as Node) : '';
}
