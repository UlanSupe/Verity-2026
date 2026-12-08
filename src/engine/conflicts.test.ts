import { describe, expect, it } from 'vitest';
import { diffFacts } from './conflicts';
import { normalizeValue } from './facts';

const fact = (pageId: string, value: string, attribute = 'port') => ({
  pageId, subject: 'payments-api', attribute, value, normValue: normalizeValue(value), excerpt: '',
});

describe('diffFacts', () => {
  it('same subject+attribute, different normalized value → conflict', () => {
    expect(diffFacts('1', [fact('1', '8080')], [fact('2', '9090')])).toEqual([
      { pageA: '1', pageB: '2', subject: 'payments-api', attribute: 'port', valueA: '8080', valueB: '9090' },
    ]);
  });

  it('equivalent values, same page, or different attribute → no conflict', () => {
    expect(diffFacts('1', [fact('1', '8080')], [fact('2', '"8080"'), fact('1', '9090'), fact('3', '9090', 'region')])).toEqual([]);
  });

  it('does not report the same pair twice', () => {
    expect(diffFacts('1', [fact('1', '8080'), fact('1', '8080')], [fact('2', '9090')])).toHaveLength(1);
  });
});

describe('template keys', () => {
  it('a key stated on 3+ pages with 3+ different values is a template row, not a shared fact', () => {
    // e.g. "Windows Distribution | apache-camel-1.6.0.zip" on every release page
    expect(diffFacts('1', [fact('1', '1.6.0')], [fact('2', '1.5.0'), fact('3', '1.4.0')])).toEqual([]);
  });
  it('three pages but two values is still a conflict', () => {
    expect(diffFacts('1', [fact('1', '8080')], [fact('2', '9090'), fact('3', '9090')])).toHaveLength(2);
  });
});
