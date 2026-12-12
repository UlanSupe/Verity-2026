import { asUser } from '@forge/api';

/** Persisted Cypher queries registered in the Teamwork Graph Query Builder (keys recorded in docs/notes.md). */
export const TWG_QUERIES = { workItems: 'verity_page_work_items', contributors: 'verity_page_contributors' } as const;

// The documented customQuery selection (developer.atlassian.com/platform/teamwork-graph/persisted-cypher-queries):
// rows of columns whose value is a node (or a list of nodes from collect()).
const CUSTOM_QUERY = `query verity_customQuery($queryKey: String!, $queryParams: CypherRequestParams, $first: Int) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: $first) {
    edges { node { columns { key value {
      __typename
      ... on CypherQueryResultNode { id data { __typename ... on JiraWorkItem { key } } }
      ... on CypherQueryResultListNode { nodes { id data { __typename ... on JiraWorkItem { key } } } }
    } } } }
  }
}`;
const USER_ARI = /^ari:cloud:identity::user\/(.+)$/;
const JIRA_KEY = /^[A-Z][A-Z0-9]{1,9}-\d+$/;

// ponytail: walks the whole result for `key`/`accountId` fields so it survives result-shape changes in the
// Preview API; replace with typed field access once the shape is confirmed in the Task 1 spike.
function collect(node: unknown, keys: Set<string>, users: Set<string>): void {
  if (Array.isArray(node)) return node.forEach((n) => collect(n, keys, users));
  if (!node || typeof node !== 'object') return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'key' && typeof v === 'string' && JIRA_KEY.test(v)) keys.add(v);
    else if (k === 'accountId' && typeof v === 'string') users.add(v);
    else if (k === 'id' && typeof v === 'string' && USER_ARI.test(v)) users.add(USER_ARI.exec(v)![1]);
    else collect(v, keys, users);
  }
}

async function run(queryKey: string, pageAri: string): Promise<unknown> {
  const res = await asUser().requestTeamworkGraph(CUSTOM_QUERY, { queryKey, queryParams: { id: pageAri }, first: 25 });
  if (!res.ok) throw new Error(`twg ${res.status}`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(`twg query error: ${JSON.stringify(body.errors).slice(0, 200)}`);
  return body.data;
}

/** Linked work items and contributors of a page from Teamwork Graph; null when TWG is unavailable or knows nothing. */
export async function getPageGraph(pageId: string, cloudId: string): Promise<{ issueKeys: string[]; contributorIds: string[] } | null> {
  const ari = `ari:cloud:confluence:${cloudId}:page/${pageId}`;
  try {
    const keys = new Set<string>(), users = new Set<string>();
    for (const q of [TWG_QUERIES.workItems, TWG_QUERIES.contributors]) collect(await run(q, ari), keys, users);
    if (!keys.size && !users.size) return null;
    return { issueKeys: [...keys], contributorIds: [...users] };
  } catch (e) {
    console.warn('twg page graph', String(e).slice(0, 300));
    return null;
  }
}

/** True when the Teamwork Graph API answers for the current user. */
export async function ping(): Promise<boolean> {
  try {
    const res = await asUser().requestTeamworkGraph('query verity_ping { echo(myString: "verity") }');
    const body = res.ok ? await res.json() : await res.text();
    const ok = res.ok && !body?.errors?.length;
    // The reason Teamwork Graph is off ends up in `forge logs`, not in a guess.
    if (!ok) console.warn('twg ping', res.status, JSON.stringify(body).slice(0, 300));
    return ok;
  } catch (e) {
    console.warn('twg ping failed', String(e).slice(0, 300));
    return false;
  }
}
