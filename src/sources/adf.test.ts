import { describe, expect, it } from 'vitest';
import { adfToStorage } from './adf';
import { extractFacts } from '../engine/facts';
import { parsePage } from '../engine/parse';

const text = (t: string) => ({ type: 'text', text: t });
const cell = (type: string, t: string) => ({ type, content: [{ type: 'paragraph', content: [text(t)] }] });
const doc = {
  type: 'doc', version: 1,
  content: [
    { type: 'paragraph', content: [text('Moved behind the mesh gateway.')] },
    { type: 'heading', attrs: { level: 2 }, content: [text('fx-rates')] },
    { type: 'table', content: [{ type: 'tableRow', content: [cell('tableCell', 'Port'), cell('tableCell', '7204')] }] },
    { type: 'codeBlock', content: [text('FX_HOST=fx.internal')] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('Owner: Team Heron')] }] }] },
  ],
};

describe('adfToStorage', () => {
  it('an issue description yields the same facts a page would', () => {
    const facts = extractFacts(parsePage(adfToStorage(doc)), 'Move fx-rates to a new port');
    expect(facts).toContainEqual(expect.objectContaining({ subject: 'fx-rates', attribute: 'port', value: '7204' }));
    expect(facts).toContainEqual(expect.objectContaining({ subject: 'fx-rates', attribute: 'fx_host', value: 'fx.internal' }));
    expect(facts).toContainEqual(expect.objectContaining({ subject: 'fx-rates', attribute: 'owner', value: 'Team Heron' }));
  });
  it('non-documents give nothing, and text is escaped', () => {
    expect(adfToStorage(null)).toBe('');
    expect(adfToStorage('x')).toBe('');
    expect(adfToStorage({ type: 'doc', content: [{ type: 'paragraph', content: [text('<script>x</script>')] }] })).toBe('<p>&lt;script&gt;x&lt;/script&gt;</p>');
  });
  it('unknown nodes render their children', () => {
    expect(adfToStorage({ type: 'doc', content: [{ type: 'panel', content: [{ type: 'paragraph', content: [text('a')] }] }] })).toBe('<p>a</p>');
  });
});

describe('line breaks', () => {
  it('each line of a paragraph split by hard breaks is its own label line', () => {
    const d = { type: 'doc', content: [{ type: 'paragraph', content: [text('Port: 7204'), { type: 'hardBreak' }, text('Host: fx.internal')] }] };
    const lines = parsePage(adfToStorage(d)).labelLines;
    expect(lines).toContainEqual(expect.objectContaining({ label: 'Port', value: '7204' }));
    expect(lines).toContainEqual(expect.objectContaining({ label: 'Host', value: 'fx.internal' }));
  });
});
