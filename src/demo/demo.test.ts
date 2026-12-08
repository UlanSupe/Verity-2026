import { describe, expect, it } from 'vitest';
import { DEMO_ISSUES, loadDemo, type Call } from './demo.ts';
import { demoPages } from './demo.ts';

/** In-memory Jira + Confluence behind the same REST paths the loader uses. */
function fakeSite(opts: { resolutionOnTransition?: boolean; spaces?: Record<string, string>; doneName?: string } = {}) {
  const issues: { key: string; summary: string; status: string; resolution: string | null; description?: unknown }[] = [];
  const pages: { spaceId: string; title: string; body: string }[] = [];
  const spaces = opts.spaces ?? { PAYDEMO: '42' };
  const log: string[] = [];
  const call: Call = async (method, path, body: any) => {
    log.push(`${method} ${path}`);
    let m: RegExpMatchArray | null;
    if (method === 'GET' && (m = path.match(/^\/wiki\/api\/v2\/spaces\?keys=(\w+)$/)))
      return { results: spaces[m[1]] ? [{ id: spaces[m[1]] }] : [] };
    if (method === 'GET' && (m = path.match(/^\/rest\/api\/3\/project\/(\w+)$/))) {
      if (m[1] !== 'PAY') throw Object.assign(new Error('404'), { status: 404 });
      return { key: 'PAY' };
    }
    if (method === 'POST' && path === '/rest/api/3/search/jql') {
      const want = body.jql.match(/"\\"(.+)\\""/)[1];
      return { issues: issues.filter((i) => i.summary === want).map((i) => ({ key: i.key, fields: { summary: i.summary } })) };
    }
    if (method === 'POST' && path === '/rest/api/3/issue') {
      const key = `PAY-${issues.length + 1}`;
      issues.push({ key, summary: body.fields.summary, status: 'To Do', resolution: null, description: body.fields.description });
      return { key };
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/(PAY-\d+)(.*)$/))) {
      const issue = issues.find((i) => i.key === m![1])!;
      if (method === 'GET' && m[2] === '?fields=resolution') return { fields: { resolution: issue.resolution ? { name: issue.resolution } : null } };
      if (method === 'GET' && m[2] === '/transitions') return { transitions: [{ id: '31', to: { statusCategory: { key: 'done' } } }] };
      if (method === 'POST' && m[2] === '/transitions') {
        if (body.fields && !opts.resolutionOnTransition) throw new Error('400 resolution is not on the screen');
        issue.status = 'Done';
        issue.resolution = body.fields?.resolution?.name ?? opts.doneName ?? 'Done';
        return null;
      }
      if (method === 'PUT' && m[2] === '') { issue.resolution = body.fields.resolution.name; return null; }
    }
    if (method === 'GET' && (m = path.match(/^\/wiki\/api\/v2\/spaces\/(\d+)\/pages\?title=(.+)$/)))
      return { results: pages.filter((p) => p.spaceId === m![1] && p.title === decodeURIComponent(m![2])) };
    if (method === 'POST' && path === '/wiki/api/v2/pages') {
      pages.push({ spaceId: body.spaceId, title: body.title, body: body.body.value });
      return { id: String(pages.length) };
    }
    throw new Error(`unexpected ${method} ${path}`);
  };
  return { call, issues, pages, log };
}

const ALL = demoPages({ epic: 'x', refunds: 'x', missing: 'x' }).length;

describe('demoPages', () => {
  it('has 33 pages, including the Payments FAQ trap', () => {
    const titles = demoPages({ epic: 'x', refunds: 'x', missing: 'x' }).map((p) => p.title);
    expect(titles).toHaveLength(33);
    expect(titles).toContain('Payments FAQ');
  });
});

describe('loadDemo', () => {
  it('creates the issues and pages, and closes the epic as Won\'t Do', async () => {
    const site = fakeSite();
    const r = await loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'PAYDEMO' });
    expect(site.issues.map((i) => i.summary)).toEqual(Object.values(DEMO_ISSUES));
    expect(site.issues[0]).toMatchObject({ status: 'Done', resolution: "Won't Do" });
    expect(site.pages).toHaveLength(ALL);
    // The runbook links the real epic key, so the scan can find the abandoned work.
    expect(site.pages.find((p) => p.title === 'Payments API Runbook')!.body).toContain('PAY-1');
    expect(r).toEqual({ issues: ['PAY-1', 'PAY-2', 'PAY-3', 'PAY-4'], pagesCreated: ALL, pagesExisting: 0, wontDo: true, fxDone: true });
    // The fx-rates issue is finished after the pages exist, so the fx-rates page is the older side.
    expect(site.issues[3]).toMatchObject({ status: 'Done', resolution: 'Done' });
    expect(JSON.stringify(site.issues[3].description)).toContain('7204');
    const closedFx = site.log.findIndex((l) => l === 'POST /rest/api/3/issue/PAY-4/transitions');
    expect(closedFx).toBeGreaterThan(site.log.lastIndexOf('POST /wiki/api/v2/pages'));
  });

  it('is idempotent: a second run reuses issues and pages', async () => {
    const site = fakeSite();
    await loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'PAYDEMO' });
    const r = await loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'PAYDEMO' });
    expect(site.issues).toHaveLength(4);
    expect(site.pages).toHaveLength(ALL);
    expect(r).toMatchObject({ pagesCreated: 0, pagesExisting: ALL, wontDo: true });
  });

  it('sets the resolution after the transition when the workflow has no resolution screen', async () => {
    const site = fakeSite({ resolutionOnTransition: false });
    await loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'PAYDEMO' });
    expect(site.issues[0].resolution).toBe("Won't Do");
    expect(site.log).toContain('PUT /rest/api/3/issue/PAY-1');
  });

  it('a site in another language (resolution "Готово") still counts the fx-rates issue as done', async () => {
    const site = fakeSite({ doneName: 'Готово' });
    const r = await loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'PAYDEMO' });
    expect(r.fxDone).toBe(true);
    expect(site.issues[3].resolution).toBe('Готово');
  });

  it('rejects unknown or malformed keys before writing anything', async () => {
    const site = fakeSite();
    await expect(loadDemo(site.call, { projectKey: 'PAY', spaceKey: 'NOPE' })).rejects.toThrow('Space NOPE not found');
    await expect(loadDemo(site.call, { projectKey: 'NOPE', spaceKey: 'PAYDEMO' })).rejects.toThrow('Jira project NOPE not found');
    await expect(loadDemo(site.call, { projectKey: 'pay"; drop', spaceKey: 'PAYDEMO' })).rejects.toThrow('project key');
    expect(site.log.filter((l) => !l.startsWith('GET'))).toEqual([]);
  });
});
