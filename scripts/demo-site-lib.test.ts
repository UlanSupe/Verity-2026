import { describe, expect, it } from 'vitest';
import { buildDemo, renderDemo } from './demo-site-lib';

const NOW = new Date('2026-12-10T00:00:00Z');
const rovo = [{ question: 'What port does notifications use?', plain: '7120 and 7220', verity: '7220' }];

describe('static demo', () => {
  it('runs the real engine over the demo space', () => {
    const d = buildDemo(NOW);
    expect(d.conflicts).toContainEqual(expect.objectContaining({ subject: 'notifications', attribute: 'port' }));
    expect(d.conflicts).toContainEqual(expect.objectContaining({ subject: 'payments-api', attribute: 'port' }));
    const notif = d.pages.find((p) => p.title === 'Notifications Service')!;
    expect(notif).toMatchObject({ status: 'warn', verdict: 'CAUTION' });
    expect(d.pages.find((p) => p.title === 'Payments FAQ')!.verdict).toBe('DONT_USE');
  });

  it('renders one self-contained page, the same every time', () => {
    const html = renderDemo(buildDemo(NOW), rovo);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link[^>]+stylesheet/i);
    expect(html).toContain('Notifications Service');
    expect(html).toBe(renderDemo(buildDemo(NOW), rovo));
  });

  it('draws how pages, conflicts and Jira issues connect, without scripts', () => {
    const d = buildDemo(NOW);
    expect(d.links).toContainEqual({ page: 'Payments API Runbook', key: 'PAY-1', state: "Won't Do" });
    expect(d.links).toContainEqual({ page: 'Onboarding for Payments Engineers', key: 'PAY-9999', state: 'does not exist' });
    const html = renderDemo(d, rovo);
    // Readable on a phone: the graph scrolls sideways instead of shrinking.
    expect(html).toMatch(/<div class="graph"><svg[^>]*role="img"/);
    expect(html).toContain('.graph svg{min-width:760px}');
    expect(html).toMatch(/Payments API Runbook<\/text>[\s\S]*port<\/text>[\s\S]*8080 → 9090[\s\S]*Payments API Runbook v2<\/text>/);
    expect(html).toContain("PAY-1 · Won't Do");
    expect(html).not.toMatch(/<script/i);
  });

  it('the fix loop is scored by the engine: stale, fixed and verified, edited after the task closed', () => {
    const [stale, fixed, edited] = buildDemo(NOW).fixStory;
    expect(stale).toMatchObject({ score: 35, status: 'risk' });
    expect(fixed.status).toBe('trusted');
    expect(fixed.score).toBeGreaterThan(stale.score);
    expect(edited.score).toBeLessThan(fixed.score);
    expect(renderDemo(buildDemo(NOW), rovo)).toContain('Done in Jira');
  });

  it('one question side by side: the first one plain Rovo got wrong, at the top of the page', () => {
    const rows = [{ question: 'Q ok', plain: 'a (correct)', verity: 'a (correct)' }, { question: 'Q port', plain: '7120 (stale)', verity: '7220 (correct)' }];
    const html = renderDemo(buildDemo(NOW), rows);
    const top = html.slice(html.indexOf('<h2>One question, side by side</h2>'), html.indexOf('<h2>How it connects</h2>'));
    expect(top).toMatch(/^<h2>One question/);
    expect(top).toMatch(/Q port[\s\S]*7120 \(stale\)[\s\S]*7220 \(correct\)/);
  });

  it('the fix loop shows what an agent is told at each step: verdict and receipt', () => {
    const [stale, fixed, edited] = buildDemo(NOW).fixStory;
    expect(stale).toMatchObject({ verdict: 'DONT_USE', evidence: 'inferred' });
    expect(fixed).toMatchObject({ verdict: 'USE', evidence: 'verified' });
    // An edit after the close: the verification does not carry over, the receipt says so.
    expect(edited.evidence).toBe('inferred');
    expect(renderDemo(buildDemo(NOW), rovo)).toMatch(/receipt <code>verified<\/code>/);
  });

  it('escapes page text', () => {
    expect(renderDemo({ pages: [{ title: '<b>x</b>', score: 1, status: 'risk', verdict: 'DONT_USE', signals: [] }], conflicts: [], links: [], fixStory: [] }, []))
      .toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});
