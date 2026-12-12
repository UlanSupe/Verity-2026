import { createHash } from 'node:crypto';
import { migrationRunner, sql } from '@forge/sql';
import type { ConflictCandidate, ConflictState, Fact, Settings, Signal, StoredFact, TrustStatus } from '../types';

export type PageRow = {
  pageId: string; spaceKey: string; title: string; url: string; lastModified: Date; ownerId: string | null;
  trustScore: number | null; status: TrustStatus | null; verifiedBy: string | null; verifiedAt: Date | null;
  supersededBy: string | null; scannedAt: Date | null;
  version: number | null; verifiedVersion: number | null; lastEditorId: string | null;
  /** The open Verity fix task for this page, if any. */
  fixTaskKey: string | null;
};
export type PageMeta = Pick<PageRow, 'pageId' | 'spaceKey' | 'title' | 'url' | 'lastModified' | 'ownerId' | 'version' | 'lastEditorId'>;
export type ConflictRow = {
  id: number; pageA: string; pageB: string; titleA: string; titleB: string; lastModifiedA: Date; lastModifiedB: Date;
  versionA?: number | null; versionB?: number | null;
  subject: string; attribute: string; valueA: string; valueB: string; state: ConflictState;
  /** Who last edited / owns each side: the person to ask about the newer value. */
  editorA: string | null; editorB: string | null; ownerA: string | null; ownerB: string | null;
};

export const DEFAULT_SETTINGS: Settings = { spaces: 'all', projectBySpace: {}, verificationDays: 90, driftDays: 14 };

// ---------- pure helpers ----------
export const placeholders = (n: number) => Array(n).fill('?').join(',');

const idLess = (a: string, b: string) =>
  /^\d+$/.test(a) && /^\d+$/.test(b) ? BigInt(a) < BigInt(b) : a < b;

/** Store each pair once: lower page id first, values swapped with it. */
export const orderConflict = (c: ConflictCandidate): ConflictCandidate =>
  idLess(c.pageA, c.pageB) ? c : { ...c, pageA: c.pageB, pageB: c.pageA, valueA: c.valueB, valueB: c.valueA };

export const pairHash = (c: ConflictCandidate) => {
  const o = orderConflict(c);
  return createHash('sha256').update(JSON.stringify([o.pageA, o.pageB, o.subject, o.attribute, o.valueA, o.valueB])).digest('hex');
};

const dt = (d: Date | null) => (d ? d.toISOString().slice(0, 23).replace('T', ' ') : null);
const toDate = (v: unknown) => (v == null ? null : new Date(typeof v === 'string' && !v.endsWith('Z') ? v.replace(' ', 'T') + 'Z' : (v as string)));
const cut = (s: string, n = 255) => s.slice(0, n);

// Every entry point (Rovo and MCP actions included) gets the current schema before its first query.
let migrated: Promise<void> | null = null;
const ensureSchema = () => (migrated ??= migrate().catch((e) => { migrated = null; throw e; }));

async function q<T = Record<string, unknown>>(query: string, ...params: unknown[]): Promise<T[]> {
  await ensureSchema();
  const res = await sql.prepare<T>(query).bindParams(...params).execute();
  return (Array.isArray(res.rows) ? res.rows : []) as T[];
}

// ---------- schema ----------
export async function migrate(): Promise<void> {
  await migrationRunner
    .enqueue('v001_pages', `CREATE TABLE IF NOT EXISTS pages (
      page_id VARCHAR(64) PRIMARY KEY, space_key VARCHAR(255) NOT NULL, title VARCHAR(512) NOT NULL, url VARCHAR(1024) NOT NULL,
      last_modified DATETIME(3) NOT NULL, owner_id VARCHAR(128) NULL, trust_score INT NULL, status VARCHAR(16) NULL,
      verified_by VARCHAR(128) NULL, verified_at DATETIME(3) NULL, superseded_by VARCHAR(64) NULL, scanned_at DATETIME(3) NULL,
      INDEX idx_pages_space_status (space_key, status))`)
    .enqueue('v002_signals', `CREATE TABLE IF NOT EXISTS signals (
      page_id VARCHAR(64) NOT NULL, kind VARCHAR(32) NOT NULL, weight INT NOT NULL, message TEXT NOT NULL,
      evidence_json TEXT NOT NULL, created_at DATETIME(3) NOT NULL, INDEX idx_signals_page (page_id))`)
    .enqueue('v003_facts', `CREATE TABLE IF NOT EXISTS facts (
      page_id VARCHAR(64) NOT NULL, subject VARCHAR(255) NOT NULL, attribute VARCHAR(255) NOT NULL, value VARCHAR(255) NOT NULL,
      norm_value VARCHAR(255) NOT NULL, excerpt VARCHAR(255) NOT NULL,
      INDEX idx_facts_key (subject, attribute), INDEX idx_facts_page (page_id))`)
    .enqueue('v004_conflicts', `CREATE TABLE IF NOT EXISTS conflicts (
      id BIGINT AUTO_INCREMENT PRIMARY KEY, pair_hash CHAR(64) NOT NULL UNIQUE, page_a VARCHAR(64) NOT NULL, page_b VARCHAR(64) NOT NULL,
      subject VARCHAR(255) NOT NULL, attribute VARCHAR(255) NOT NULL, value_a VARCHAR(255) NOT NULL, value_b VARCHAR(255) NOT NULL,
      state VARCHAR(16) NOT NULL DEFAULT 'open', decided_by VARCHAR(128) NULL, decided_at DATETIME(3) NULL, seen_at DATETIME(3) NOT NULL,
      INDEX idx_conflicts_a (page_a), INDEX idx_conflicts_b (page_b))`)
    .enqueue('v005_page_links', `CREATE TABLE IF NOT EXISTS page_links (
      page_id VARCHAR(64) NOT NULL, issue_key VARCHAR(32) NOT NULL, INDEX idx_links_issue (issue_key), INDEX idx_links_page (page_id))`)
    .enqueue('v006_kv', `CREATE TABLE IF NOT EXISTS kv (k VARCHAR(64) PRIMARY KEY, v TEXT NOT NULL)`)
    .enqueue('v007_twg_links', `CREATE TABLE IF NOT EXISTS twg_links (
      page_id VARCHAR(64) NOT NULL, issue_key VARCHAR(32) NOT NULL, INDEX idx_twg_page (page_id))`)
    .enqueue('v008_versions', `ALTER TABLE pages ADD COLUMN version INT NULL, ADD COLUMN verified_version INT NULL,
      ADD COLUMN last_editor_id VARCHAR(128) NULL`)
    .enqueue('v009_fix_task', `ALTER TABLE pages ADD COLUMN fix_task_key VARCHAR(32) NULL`)
    .run();
}

// ---------- pages ----------
const PAGE_COLS = `page_id AS pageId, space_key AS spaceKey, title, url, last_modified AS lastModified, owner_id AS ownerId,
  trust_score AS trustScore, status, verified_by AS verifiedBy, verified_at AS verifiedAt, superseded_by AS supersededBy, scanned_at AS scannedAt,
  version, verified_version AS verifiedVersion, last_editor_id AS lastEditorId, fix_task_key AS fixTaskKey`;
const toPage = (r: Record<string, unknown>): PageRow => ({
  ...(r as unknown as PageRow),
  pageId: String(r.pageId),
  trustScore: r.trustScore == null ? null : Number(r.trustScore),
  lastModified: toDate(r.lastModified)!, verifiedAt: toDate(r.verifiedAt), scannedAt: toDate(r.scannedAt),
  version: r.version == null ? null : Number(r.version), verifiedVersion: r.verifiedVersion == null ? null : Number(r.verifiedVersion),
  lastEditorId: (r.lastEditorId as string | null) ?? null,
});

// Each writer owns its columns, so a scan never overwrites a verification or a superseded mark made meanwhile.
export async function upsertPageMeta(p: PageMeta): Promise<void> {
  await q(`INSERT INTO pages (page_id, space_key, title, url, last_modified, owner_id, version, last_editor_id) VALUES (?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE space_key=VALUES(space_key), title=VALUES(title), url=VALUES(url),
    last_modified=VALUES(last_modified), owner_id=VALUES(owner_id), version=VALUES(version), last_editor_id=VALUES(last_editor_id)`,
  p.pageId, p.spaceKey, cut(p.title, 512), cut(p.url, 1024), dt(p.lastModified), p.ownerId, p.version, p.lastEditorId);
}
export async function setPageScore(pageId: string, score: number, status: TrustStatus, scannedAt: Date): Promise<void> {
  await q(`UPDATE pages SET trust_score = ?, status = ?, scanned_at = ? WHERE page_id = ?`, score, status, dt(scannedAt), pageId);
}
export async function setVerified(pageId: string, by: string, at: Date, version: number | null): Promise<void> {
  await q(`UPDATE pages SET verified_by = ?, verified_at = ?, verified_version = ? WHERE page_id = ?`, by, dt(at), version, pageId);
}
/** Verifications made before versions were stored count for the version Verity first sees (no mass invalidation). */
export async function adoptVerifiedVersion(pageId: string, version: number): Promise<void> {
  await q(`UPDATE pages SET verified_version = ? WHERE page_id = ? AND verified_version IS NULL AND verified_at IS NOT NULL`, version, pageId);
}
export async function setFixTask(pageId: string, key: string | null): Promise<void> {
  await q(`UPDATE pages SET fix_task_key = ? WHERE page_id = ?`, key, pageId);
}

export async function setSupersededBy(pageId: string, by: string | null): Promise<void> {
  await q(`UPDATE pages SET superseded_by = ? WHERE page_id = ?`, by, pageId);
}

/** Forget a deleted or trashed page. Returns the pages whose score depended on it (conflict sides, pages it replaced). */
export async function removePage(pageId: string): Promise<string[]> {
  const sides = (await conflictsForPage(pageId)).map((c) => (c.pageA === pageId ? c.pageB : c.pageA));
  const replaced = (await q<{ pageId: string }>(`SELECT page_id AS pageId FROM pages WHERE superseded_by = ?`, pageId)).map((r) => String(r.pageId));
  await q(`UPDATE pages SET superseded_by = NULL WHERE superseded_by = ?`, pageId);
  await q(`DELETE FROM conflicts WHERE page_a = ? OR page_b = ?`, pageId, pageId);
  for (const table of ['facts', 'signals', 'page_links', 'twg_links', 'pages']) await q(`DELETE FROM ${table} WHERE page_id = ?`, pageId);
  return [...new Set([...sides, ...replaced])];
}

export async function getPages(ids: string[]): Promise<PageRow[]> {
  if (!ids.length) return [];
  return (await q(`SELECT ${PAGE_COLS} FROM pages WHERE page_id IN (${placeholders(ids.length)})`, ...ids)).map(toPage);
}

export async function listPagesBySpace(spaceKey: string, status?: TrustStatus): Promise<PageRow[]> {
  const rows = status
    ? await q(`SELECT ${PAGE_COLS} FROM pages WHERE space_key = ? AND status = ? ORDER BY trust_score`, spaceKey, status)
    : await q(`SELECT ${PAGE_COLS} FROM pages WHERE space_key = ? ORDER BY trust_score`, spaceKey);
  return rows.map(toPage);
}

export async function allPageIds(): Promise<string[]> {
  return (await q<{ pageId: string }>(`SELECT page_id AS pageId FROM pages`)).map((r) => String(r.pageId));
}

// ---------- facts ----------
// ponytail: @forge/sql has no transactions: a failed insert leaves fewer facts until the page's next scan rebuilds them.
export async function replaceFacts(pageId: string, facts: Fact[]): Promise<void> {
  await q(`DELETE FROM facts WHERE page_id = ?`, pageId);
  for (let i = 0; i < facts.length; i += 100) {
    const batch = facts.slice(i, i + 100);
    await q(`INSERT INTO facts (page_id, subject, attribute, value, norm_value, excerpt) VALUES ${batch.map(() => '(?,?,?,?,?,?)').join(',')}`,
      ...batch.flatMap((f) => [pageId, cut(f.subject), cut(f.attribute), cut(f.value), cut(f.normValue), cut(f.excerpt)]));
  }
}

export async function factsMatching(keys: { subject: string; attribute: string }[]): Promise<StoredFact[]> {
  const out: StoredFact[] = [];
  for (let i = 0; i < keys.length; i += 200) {
    const batch = keys.slice(i, i + 200);
    const rows = await q<StoredFact>(`SELECT page_id AS pageId, subject, attribute, value, norm_value AS normValue, excerpt FROM facts
      WHERE (subject, attribute) IN (${batch.map(() => '(?,?)').join(',')})`, ...batch.flatMap((k) => [k.subject, k.attribute]));
    out.push(...rows.map((r) => ({ ...r, pageId: String(r.pageId) })));
  }
  return out;
}

// ---------- conflicts ----------
/** Upsert found pairs (keeping their verdicts) and drop this page's pairs that were not found again. */
export async function syncConflicts(pageId: string, found: ConflictCandidate[], now = new Date()): Promise<void> {
  for (const c of found) {
    const o = orderConflict(c);
    await q(`INSERT INTO conflicts (pair_hash, page_a, page_b, subject, attribute, value_a, value_b, seen_at) VALUES (?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE seen_at = VALUES(seen_at)`,
    pairHash(o), o.pageA, o.pageB, cut(o.subject), cut(o.attribute), cut(o.valueA), cut(o.valueB), dt(now));
  }
  await q(`DELETE FROM conflicts WHERE (page_a = ? OR page_b = ?) AND seen_at < ?`, pageId, pageId, dt(now));
}

const CONFLICT_SELECT = `SELECT c.id, c.page_a AS pageA, c.page_b AS pageB, a.title AS titleA, b.title AS titleB,
  a.last_modified AS lastModifiedA, b.last_modified AS lastModifiedB, a.version AS versionA, b.version AS versionB, c.subject, c.attribute, c.value_a AS valueA, c.value_b AS valueB, c.state,
  a.last_editor_id AS editorA, b.last_editor_id AS editorB, a.owner_id AS ownerA, b.owner_id AS ownerB
  FROM conflicts c JOIN pages a ON a.page_id = c.page_a JOIN pages b ON b.page_id = c.page_b`;
const toConflict = (r: Record<string, unknown>): ConflictRow => ({
  ...(r as unknown as ConflictRow), id: Number(r.id), pageA: String(r.pageA), pageB: String(r.pageB),
  lastModifiedA: toDate(r.lastModifiedA)!, lastModifiedB: toDate(r.lastModifiedB)!,
  versionA: r.versionA == null ? null : Number(r.versionA), versionB: r.versionB == null ? null : Number(r.versionB),
});

export async function conflictsForPage(pageId: string): Promise<ConflictRow[]> {
  return (await q(`${CONFLICT_SELECT} WHERE c.page_a = ? OR c.page_b = ?`, pageId, pageId)).map(toConflict);
}

export async function conflictsForSpace(spaceKey: string, state?: ConflictState): Promise<ConflictRow[]> {
  const where = `(a.space_key = ? OR b.space_key = ?)${state ? ' AND c.state = ?' : ''}`;
  return (await q(`${CONFLICT_SELECT} WHERE ${where}`, spaceKey, spaceKey, ...(state ? [state] : []))).map(toConflict);
}

export async function getConflict(id: number): Promise<ConflictRow | null> {
  const [r] = await q(`${CONFLICT_SELECT} WHERE c.id = ?`, id);
  return r ? toConflict(r) : null;
}

export async function setConflictState(id: number, state: ConflictState, by: string): Promise<void> {
  await q(`UPDATE conflicts SET state = ?, decided_by = ?, decided_at = ? WHERE id = ?`, state, by, dt(new Date()), id);
}

// ---------- signals ----------
export async function replaceSignals(pageId: string, signals: Signal[]): Promise<void> {
  await q(`DELETE FROM signals WHERE page_id = ?`, pageId);
  if (!signals.length) return;
  const now = dt(new Date());
  await q(`INSERT INTO signals (page_id, kind, weight, message, evidence_json, created_at) VALUES ${signals.map(() => '(?,?,?,?,?,?)').join(',')}`,
    ...signals.flatMap((s) => [pageId, s.kind, s.weight, s.message, JSON.stringify(s.evidence), now]));
}

export async function getSignals(pageId: string): Promise<Signal[]> {
  const rows = await q<{ kind: Signal['kind']; weight: number; message: string; evidence: string }>(
    `SELECT kind, weight, message, evidence_json AS evidence FROM signals WHERE page_id = ?`, pageId);
  return rows.map((r) => ({ kind: r.kind, weight: Number(r.weight), message: r.message, evidence: JSON.parse(r.evidence) }));
}

// ---------- links ----------
/** Replaces the page's issue links; returns the previous ones. */
export async function replaceLinks(pageId: string, keys: string[]): Promise<string[]> {
  const previous = (await q<{ k: string }>(`SELECT issue_key AS k FROM page_links WHERE page_id = ?`, pageId)).map((r) => r.k);
  await q(`DELETE FROM page_links WHERE page_id = ?`, pageId);
  if (keys.length) await q(`INSERT INTO page_links (page_id, issue_key) VALUES ${keys.map(() => '(?,?)').join(',')}`,
    ...keys.flatMap((k) => [pageId, k]));
  return previous;
}

/** Issue keys Teamwork Graph linked to the page, fetched as a viewer (the graph needs a user; the queue has none). */
export async function replaceTwgLinks(pageId: string, keys: string[]): Promise<void> {
  await q(`DELETE FROM twg_links WHERE page_id = ?`, pageId);
  if (keys.length) await q(`INSERT INTO twg_links (page_id, issue_key) VALUES ${keys.map(() => '(?,?)').join(',')}`,
    ...keys.flatMap((k) => [pageId, cut(k, 32)]));
}
export async function twgLinksFor(pageId: string): Promise<string[]> {
  return (await q<{ k: string }>(`SELECT issue_key AS k FROM twg_links WHERE page_id = ?`, pageId)).map((r) => r.k);
}

export async function projectCounts(spaceKey: string): Promise<Record<string, number>> {
  const rows = await q<{ project: string; n: number }>(`SELECT SUBSTRING_INDEX(l.issue_key, '-', 1) AS project, COUNT(*) AS n
    FROM page_links l JOIN pages p ON p.page_id = l.page_id WHERE p.space_key = ? GROUP BY project`, spaceKey);
  return Object.fromEntries(rows.map((r) => [r.project, Number(r.n)]));
}

// ---------- key-value (settings, progress) ----------
async function kvGet<T>(k: string): Promise<T | null> {
  const [r] = await q<{ v: string }>(`SELECT v FROM kv WHERE k = ?`, k);
  return r ? (JSON.parse(r.v) as T) : null;
}
async function kvSet(k: string, v: unknown): Promise<void> {
  await q(`INSERT INTO kv (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)`, k, JSON.stringify(v));
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await kvGet<Partial<Settings>>('settings')) };
}
export async function saveSettings(s: Settings): Promise<void> {
  await kvSet('settings', s);
}

// Counters are updated in SQL so parallel queue consumers don't overwrite each other.
export async function resetScanProgress(total: number): Promise<void> {
  await kvSet('scan_total', total);
  await kvSet('scan_done', 0);
}
export async function addScanDone(n: number): Promise<void> {
  await q(`UPDATE kv SET v = CAST(CAST(v AS SIGNED) + ? AS CHAR) WHERE k = 'scan_done'`, n);
}
export async function getScanProgress(): Promise<{ total: number; done: number }> {
  const total = (await kvGet<number>('scan_total')) ?? 0;
  return { total, done: Math.min(total, (await kvGet<number>('scan_done')) ?? 0) };
}
