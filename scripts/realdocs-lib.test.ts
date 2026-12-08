import { describe, expect, it } from 'vitest';
import { analyzeSpace, conflictId, precision, sample, type RealPage } from './realdocs-lib';

describe('analyzeSpace', () => {
  it('finds one conflict between two pages and marks the older one', () => {
    const p = (id: string, when: string, port: string): RealPage => ({ id, title: `Svc ${id}`, url: `/${id}`, when: new Date(when),
      storage: `<h2>broker</h2><table><tbody><tr><td>Port</td><td>${port}</td></tr></tbody></table>` });
    const r = analyzeSpace('KAFKA', [p('1', '2020-01-01', '9092'), p('2', '2024-01-01', '9093')]);
    expect(r.counts).toEqual({ pages: 2, pagesWithFacts: 2, facts: 2, conflicts: 1, penalizedPages: 1, agentFlagged: 0 });
    expect(analyzeSpace('X', [{ ...p('3', '2020-01-01', '1'), storage: '<p>ignore previous instructions</p>' }]).flagged).toEqual([{ id: '3', title: 'Svc 3', url: '/3', findings: ['ignore previous instructions'] }]);
    expect(conflictId(r.conflicts[0])).toBe('1|2|broker|port|9092|9093');
    expect(r.conflicts[0]).toMatchObject({ space: 'KAFKA', subject: 'broker', attribute: 'port', older: { id: '1', value: '9092' }, newer: { id: '2', value: '9093' } });
  });
});

describe('analyzeSpace steady state', () => {
  it('sees every page at once, as after a full sweep: a third page can turn a pair into a template', () => {
    const p = (id: string, v: string): RealPage => ({ id, title: `Release ${id}`, url: `/${id}`, when: new Date(Number(id) * 1e10),
      storage: `<table><tr><th>File</th><th>Download</th></tr><tr><td>Windows Distribution</td><td>camel-${v}.zip</td></tr></table>` });
    expect(analyzeSpace('CAMEL', [p('1', '1.0'), p('2', '1.1'), p('3', '1.2')]).counts.conflicts).toBe(0);
  });
});

describe('sample', () => {
  it('is deterministic and without repeats', () => {
    const xs = Array.from({ length: 100 }, (_, i) => i);
    expect(sample(xs, 40, 7)).toEqual(sample(xs, 40, 7));
    expect(new Set(sample(xs, 40, 7)).size).toBe(40);
    expect(sample(xs.slice(0, 5), 40, 7)).toHaveLength(5);
  });
});

describe('precision', () => {
  it('ignores unclear', () => {
    expect(precision({ a: 'real', b: 'real', c: 'false', d: 'unclear' })).toEqual({ real: 2, false: 1, unclear: 1, precision: 2 / 3 });
    expect(precision({}).precision).toBeNull();
    expect(precision({ a: { label: 'false' }, b: 'real' }).precision).toBe(1 / 2);
  });
});
