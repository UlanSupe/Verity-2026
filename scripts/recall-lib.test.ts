import { describe, expect, it } from 'vitest';
import { extractFacts } from '../src/engine/facts';
import { parsePage } from '../src/engine/parse';
import { mulberry32, plantConflict } from './recall-lib';

const page = { id: '1', title: 'payments-api', url: '/p/1', when: new Date(0), storage: '<h2>payments-api</h2><p>Port: 8080</p>' };
const facts = (p: typeof page) => extractFacts(parsePage(p.storage), p.title);

describe('plantConflict', () => {
  it('changes the value of a fact the engine extracts, keeping its subject and attribute', () => {
    const r = plantConflict(page, mulberry32(1))!;
    const before = facts(page).find((f) => f.attribute === r.planted.attribute && f.subject === r.planted.subject)!;
    const after = facts(r.page).find((f) => f.attribute === r.planted.attribute && f.subject === r.planted.subject)!;
    expect(after.value).toBe(r.planted.value);
    expect(after.value).not.toBe(before.value);
  });

  it('the same seed plants the same conflict', () => {
    expect(plantConflict(page, mulberry32(7))).toEqual(plantConflict(page, mulberry32(7)));
  });

  it('a page with no extractable fact gives null', () => {
    expect(plantConflict({ ...page, storage: '<p>Nothing to see here.</p>' }, mulberry32(1))).toBeNull();
  });
});
