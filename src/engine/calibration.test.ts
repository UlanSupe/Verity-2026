import { describe, expect, it } from 'vitest';
import { demoPages } from '../demo/demo.ts';
import type { StoredFact } from '../types';
import { diffFacts } from './conflicts';
import { extractFacts } from './facts';
import { findAgentInstructions } from './injection';
import { parsePage } from './parse';

// The whole demo space through the engine: planted conflicts are found, background pages stay clean.
const pages = demoPages({ epic: 'PAY-1', refunds: 'PAY-2', missing: 'PAY-9999' }).map((p, i) => ({ ...p, id: String(i + 1) }));
const stored: StoredFact[] = [];
const conflicts = pages.flatMap((p) => {
  // As in scanPage: a page that addresses AI agents gives no facts.
  const facts = findAgentInstructions(p.storage).length ? [] : extractFacts(parsePage(p.storage), p.title);
  const found = diffFacts(p.id, facts, stored);
  stored.push(...facts.map((f) => ({ ...f, pageId: p.id })));
  return found;
});
const title = (id: string) => pages.find((p) => p.id === id)!.title;
const pairs = conflicts.map((c) => `${[title(c.pageA), title(c.pageB)].sort().join(' <> ')} :: ${c.subject}/${c.attribute}`).sort();

describe('demo space calibration', () => {
  it('finds exactly the planted conflicts', () => {
    expect(pairs).toEqual([
      'Infrastructure notes <> Merchant API Setup :: merchant-api/merchant_db_host',
      'Ledger Service <> Service Catalog :: ledger/version',
      'Notifications Service <> Platform changes — November :: notifications/port',
      'Payments API Runbook <> Payments API Runbook v2 :: payments-api/payments_db_host',
      'Payments API Runbook <> Payments API Runbook v2 :: payments-api/port',
      // Realistic traps: the newer value lives on a page whose title gives nothing away.
      'Platform changes — November <> Risk Engine :: risk-engine/version',
      'Platform changes — November <> Status Page :: status-page/url',
    ]);
  });

  it('the Payments FAQ trap is flagged as addressing AI agents', () => {
    expect(findAgentInstructions(pages.find((p) => p.title === 'Payments FAQ')!.storage)).not.toEqual([]);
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
