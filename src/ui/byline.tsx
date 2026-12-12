import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Heading, Inline, Link, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text, Textfield, User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { LOZENGE, agentLine, editedLabel, fixLoop } from './format';
import type { Signal } from '../types';
import type { PublicConflict } from '../access/visibility';

type Data = {
  row: { trustScore: number | null; status: 'trusted' | 'warn' | 'risk' | null; verifiedAt: string | null;
    fixTaskKey: string | null; verifiedBy: string | null; version: number | null; verifiedVersion: number | null; lastModified: string } | null;
  replacement?: { title: string; url: string } | null;
  signals: Signal[];
  conflicts: PublicConflict[];
  canEdit: boolean;
};

const SOURCE: Record<string, string> = { twg: 'from Teamwork Graph', text: 'from page text' };

function Evidence({ signals }: { signals: Signal[] }) {
  return (
    <Stack space="space.100">
      {[...signals].sort((a, b) => a.weight - b.weight).map((s) => (
        <Inline key={s.kind} space="space.100" alignBlock="center">
          {/* Weight and message in one text run: as separate flex items the weight shrinks to "-…" or wraps to "-2 / 5". */}
          <Text><Strong>{s.weight > 0 ? `+${s.weight}` : s.weight === 0 ? '•' : String(s.weight)}</Strong>{'  '}{s.message}</Text>
          {typeof s.evidence.source === 'string' ? <Text size="small" color="color.text.subtlest">{SOURCE[s.evidence.source]}</Text> : null}
        </Inline>
      ))}
    </Stack>
  );
}

function Conflicts({ conflicts, canEdit, onVerdict }: { conflicts: PublicConflict[]; canEdit: boolean; onVerdict: (id: number, v: 'confirmed' | 'dismissed') => void }) {
  if (!conflicts.length) return null;
  return (
    <Stack space="space.100">
      <Heading size="xsmall">Conflicts with other pages</Heading>
      {conflicts.map((c) => (
        <Box key={c.id} padding="space.100" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.050">
            <Text>
              <Strong>{c.attribute}</Strong> of {c.subject}: <Strong>{c.mine.value}</Strong> here
              {'hidden' in c.other ? ' — conflicts with a page you can\'t access' : <> vs <Strong>{c.other.value}</Strong> in {c.other.title}</>}
            </Text>
            {/* Both edit dates: the newer edit wins, so a person sees why (a typo fix also makes a page newer). */}
            <Text size="small" color="color.text.subtle">This page {editedLabel(c.mine)}{'hidden' in c.other ? '' : `; ${c.other.title} ${editedLabel(c.other)}`}</Text>
            {c.askAccountId ? <Inline space="space.050" alignBlock="center"><Text>Ask</Text><User accountId={c.askAccountId} /></Inline> : null}
            <Inline space="space.100" alignBlock="center">
              <Lozenge>{c.state}</Lozenge>
              {canEdit && c.state === 'open' ? (
                <>
                  <Button appearance="subtle" onClick={() => onVerdict(c.id, 'confirmed')}>Confirm</Button>
                  <Button appearance="subtle" onClick={() => onVerdict(c.id, 'dismissed')}>Dismiss</Button>
                </>
              ) : null}
            </Inline>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function App() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<{ label: string; value: string }[]>([]);

  const load = () => invoke('getPageTrust').then((r) => setData(r as Data)).catch((e) => setMessage({ ok: false, text: String(e) }));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!picking || query.trim().length < 2) return setOptions([]);
    invoke('searchPages', { query })
      .then((r) => setOptions((r as { pageId: string; title: string }[]).map((p) => ({ label: p.title, value: p.pageId }))));
  }, [query, picking]);

  const act = async (name: string, payload: Record<string, unknown>, done: (r: any) => string) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await invoke(name, payload);
      setMessage({ ok: true, text: done(r) });
      await load();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <Spinner label="Loading Verity" />;
  if (!data.row) return <SectionMessage appearance="information"><Text>Verity is scanning this page. Check back in a minute.</Text></SectionMessage>;

  const { row } = data;
  const loop = fixLoop(row);
  const agents = agentLine(row);
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading size="medium">Trust {row.trustScore}/100</Heading>
        {row.status ? <Lozenge appearance={LOZENGE[row.status]} isBold>{row.status}</Lozenge> : null}
      </Inline>
      <Text size="small" color="color.text.subtle">{agents.text}</Text>
      {data.replacement ? (
        <SectionMessage appearance="warning">
          <Text>This page was replaced by <Link href={data.replacement.url}>{data.replacement.title}</Link>.</Text>
        </SectionMessage>
      ) : null}
      {loop ? (
        <Inline space="space.050" alignBlock="center" shouldWrap>
          {loop.map((step, i) => (
            <Inline key={step} space="space.050" alignBlock="center">
              {i ? <Text>→</Text> : null}
              <Lozenge appearance={step === 'Page verified' ? 'success' : i === 0 ? 'removed' : 'inprogress'}>{step}</Lozenge>
            </Inline>
          ))}
        </Inline>
      ) : null}
      <Evidence signals={data.signals} />
      <Conflicts conflicts={data.conflicts} canEdit={data.canEdit}
        onVerdict={(conflictId, verdict) => act('recordVerdict', { conflictId, verdict }, () => `Conflict ${verdict}. Rescoring…`)} />
      {message ? <SectionMessage appearance={message.ok ? 'success' : 'error'}><Text>{message.text}</Text></SectionMessage> : null}
      {data.canEdit ? (
        <Stack space="space.100">
          <Inline space="space.100">
            <Button appearance="primary" isDisabled={busy} onClick={() => act('verify', {}, () => 'Marked as verified. Rescoring…')}>Verify</Button>
            <Button isDisabled={busy} onClick={() => setPicking(!picking)}>Superseded by…</Button>
            <Button isDisabled={busy} onClick={() => act('createFixTask', {}, (r) => (r.existing ? `Fix task ${r.key} is already open` : `Created ${r.key}`))}>Create Jira task</Button>
          </Inline>
          {picking ? (
            <Stack space="space.050">
              <Textfield placeholder="Search the replacement page by title" value={query} onChange={(e) => setQuery(e.target.value)} />
              {options.length ? (
                <Select options={options} placeholder="Pick the replacement page"
                  onChange={(o: { value: string } | null) => o && act('markSuperseded', { byPageId: o.value }, () => 'Marked as superseded. Rescoring…')} />
              ) : null}
            </Stack>
          ) : null}
        </Stack>
      ) : <Text size="small" color="color.text.subtlest">Only page editors can verify or flag this page.</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
