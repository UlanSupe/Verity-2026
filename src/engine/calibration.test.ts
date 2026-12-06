import { describe, expect, it } from 'vitest';
import { demoPages } from '../../scripts/demoPages.ts';
import type { StoredFact } from '../types';
import { diffFacts } from './conflicts';
import { extractFacts } from './facts';
import { parsePage } from './parse';

// The whole demo space through the engine: planted conflicts are found, background pages stay clean.
const pages = demoPages({ epic: 'PAY-1', refunds: 'PAY-2', missing: 'PAY-9999' }).map((p, i) => ({ ...p, id: String(i + 1) }));
const stored: StoredFact[] = [];
const conflicts = pages.flatMap((p) => {
  const facts = extractFacts(parsePage(p.storage), p.title);
  const found = diffFacts(p.id, facts, stored);
  stored.push(...facts.map((f) => ({ ...f, pageId: p.id })));
  return found;
});
const title = (id: string) => pages.find((p) => p.id === id)!.title;
const pairs = conflicts.map((c) => `${[title(c.pageA), title(c.pageB)].sort().join(' <> ')} :: ${c.subject}/${c.attribute}`).sort();

describe('demo space calibration', () => {
  it('finds exactly the planted conflicts', () => {
    expect(pairs).toEqual([
      'Ledger Service <> Service Catalog :: ledger/version',
      'Payments API Runbook <> Payments API Runbook v2 :: payments-api/port',
      'Payments API Runbook <> Payments API Runbook v2 :: rollback/payments_db_host', // env var sits under the Rollback heading
    ]);
  });

  it('background pages are never part of a conflict', () => {
    const background = new Set(pages.filter((p) => p.background).map((p) => p.id));
    expect(conflicts.filter((c) => background.has(c.pageA) || background.has(c.pageB))).toEqual([]);
  });

  it('jira keys are found where planted', () => {
    expect(parsePage(pages[0].storage).jiraKeys).toEqual(['PAY-1']);
    expect(parsePage(pages[5].storage).jiraKeys).toEqual(['PAY-9999']);
  });
});
