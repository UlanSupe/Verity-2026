import { asApp, route } from '@forge/api';
import type { LinkedIssue } from '../types';

const MAX_KEYS = 50;

/**
 * Status of linked issues. One GET per key: JQL `key in (...)` fails outright when any key does not exist.
 * 404 → exists:false. Any auth or network failure → null, so callers skip issue signals instead of guessing.
 */
export async function getIssues(keys: string[]): Promise<LinkedIssue[] | null> {
  try {
    return await Promise.all(keys.slice(0, MAX_KEYS).map(async (key): Promise<LinkedIssue> => {
      const res = await asApp().requestJira(route`/rest/api/3/issue/${key}?fields=resolution,updated`);
      if (res.status === 404) return { key, exists: false, resolution: null, updated: null };
      if (!res.ok) throw new Error(`jira ${res.status}`);
      const body = await res.json();
      return {
        key, exists: true,
        resolution: body.fields?.resolution?.name ?? null,
        updated: body.fields?.updated ? new Date(body.fields.updated) : null,
      };
    }));
  } catch {
    return null;
  }
}

export async function isUserActive(accountId: string): Promise<boolean | null> {
  try {
    const res = await asApp().requestJira(route`/rest/api/3/user?accountId=${accountId}`);
    if (!res.ok) return null;
    return Boolean((await res.json()).active);
  } catch {
    return null;
  }
}

export async function isAssignable(projectKey: string, accountId: string): Promise<boolean> {
  try {
    const res = await asApp().requestJira(route`/rest/api/3/user/assignable/search?project=${projectKey}&accountId=${accountId}`);
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

export async function createIssue(input: {
  projectKey: string; summary: string; descriptionLines: string[]; assigneeId: string | null;
}): Promise<{ key: string; url: string }> {
  const description = {
    type: 'doc', version: 1,
    content: input.descriptionLines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
  };
  const res = await asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: input.projectKey }, issuetype: { name: 'Task' }, summary: input.summary.slice(0, 250), description,
        ...(input.assigneeId ? { assignee: { id: input.assigneeId } } : {}),
      },
    }),
  });
  if (!res.ok) throw new Error(`Could not create Jira issue (${res.status}): ${await res.text()}`);
  const body = await res.json();
  return { key: body.key, url: `${new URL(body.self).origin}/browse/${body.key}` };
}

/** True when the app can reach Jira on this site. */
export async function ping(): Promise<boolean> {
  try {
    return (await asApp().requestJira(route`/rest/api/3/myself`)).ok;
  } catch {
    return false;
  }
}
