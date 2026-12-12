import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Link, Lozenge, ProgressBar, SectionMessage, Spinner, Stack, Strong, Text, User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { LOZENGE, agentLine, editedLabel } from './format';
import type { PublicConflict } from '../access/visibility';

type Health = {
  index: number | null;
  counts: { trusted: number; warn: number; risk: number };
  riskPages: { pageId: string; title: string; url: string; trustScore: number; status: 'warn' | 'risk'; topWarning: string;
    version: number | null; verifiedVersion: number | null; lastModified: string }[];
  conflicts: PublicConflict[];
  progress: { total: number; done: number };
};

function Stat({ label, value, appearance }: { label: string; value: number; appearance: 'success' | 'moved' | 'removed' }) {
  return (
    <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
      <Stack space="space.050"><Heading size="large">{String(value)}</Heading><Lozenge appearance={appearance}>{label}</Lozenge></Stack>
    </Box>
  );
}

function App() {
  const [h, setH] = useState<Health | null>(null);
  const [error, setError] = useState('');
  const load = () => invoke('getSpaceHealth').then((r) => setH(r as Health)).catch((e) => setError(String(e)));
  useEffect(() => { load(); }, []);

  const verdict = async (conflictId: number, v: 'confirmed' | 'dismissed') => {
    try {
      await invoke('recordVerdict', { conflictId, verdict: v });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!h) return <Spinner label="Loading space health" />;
  const scanning = h.progress.total > 0 && h.progress.done < h.progress.total;

  return (
    <Stack space="space.300">
      <Inline space="space.200" alignBlock="center">
        <Heading size="xlarge">Space trust {h.index ?? '—'}</Heading>
        <Text color="color.text.subtle">average of scanned pages you can see</Text>
      </Inline>
      {scanning ? (
        <Stack space="space.050">
          <Text>Scanned {h.progress.done} of {h.progress.total} pages</Text>
          <ProgressBar value={h.progress.done / h.progress.total} />
        </Stack>
      ) : null}
      <Inline space="space.200">
        <Stat label="Trusted" value={h.counts.trusted} appearance="success" />
        <Stat label="Warn" value={h.counts.warn} appearance="moved" />
        <Stat label="Risk" value={h.counts.risk} appearance="removed" />
      </Inline>

      <Heading size="medium">Pages to fix first</Heading>
      <DynamicTable
        head={{ cells: [{ key: 'page', content: 'Page' }, { key: 'score', content: 'Trust' }, { key: 'agents', content: 'Agents are told' }, { key: 'why', content: 'Main problem' }] }}
        rows={h.riskPages.map((p) => ({
          key: p.pageId,
          cells: [
            { key: 'page', content: <Link href={p.url}>{p.title}</Link> },
            { key: 'score', content: <Lozenge appearance={LOZENGE[p.status]}>{`${p.trustScore} · ${p.status}`}</Lozenge> },
            { key: 'agents', content: (({ verdict, evidence }) => `${verdict} · ${evidence}`)(agentLine(p)) },
            { key: 'why', content: p.topWarning },
          ],
        }))}
        emptyView={<Text>No pages at risk.</Text>}
      />

      <Heading size="medium">Open conflicts</Heading>
      {h.conflicts.length ? h.conflicts.map((c) => (
        <Box key={c.id} padding="space.150" backgroundColor="color.background.neutral.subtle">
          <Inline space="space.200" alignBlock="center" spread="space-between">
            <Stack space="space.050">
              <Text>
                <Strong>{c.attribute}</Strong> of {c.subject}: <Strong>{c.mine.value}</Strong> in {c.mine.title}
                {'hidden' in c.other ? ' vs a page you can\'t access' : <> vs <Strong>{c.other.value}</Strong> in {c.other.title}</>}
              </Text>
              <Text size="small" color="color.text.subtle">{c.mine.title} {editedLabel(c.mine)}{'hidden' in c.other ? '' : `; ${c.other.title} ${editedLabel(c.other)}`}</Text>
              {c.askAccountId ? <Inline space="space.050" alignBlock="center"><Text>Ask</Text><User accountId={c.askAccountId} /></Inline> : null}
            </Stack>
            <Inline space="space.100">
              <Button appearance="subtle" onClick={() => verdict(c.id, 'confirmed')}>Confirm</Button>
              <Button appearance="subtle" onClick={() => verdict(c.id, 'dismissed')}>Dismiss</Button>
            </Inline>
          </Inline>
        </Box>
      )) : <Text>No open conflicts.</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
