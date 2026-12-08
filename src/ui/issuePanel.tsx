import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { LOZENGE } from './format';

type Doc = { pageId: string; title: string; url: string; trustScore: number | null; status: 'trusted' | 'warn' | 'risk' | null };
type Stale = { pageId: string; title: string; url: string; attribute: string; subject: string };

function StaleList({ stale }: { stale: Stale[] }) {
  if (!stale.length) return null;
  return (
    <Stack space="space.050">
      <Heading size="xsmall">Pages this issue makes stale</Heading>
      {stale.map((s) => (
        <Text key={s.pageId}><Link href={s.url}>{s.title}</Link> still gives the old {s.attribute} of {s.subject}</Text>
      ))}
    </Stack>
  );
}

function App() {
  const [data, setData] = useState<{ docs: Doc[]; stale: Stale[] } | null>(null);
  useEffect(() => { invoke('getIssueDocs').then((r) => setData(r as { docs: Doc[]; stale: Stale[] })); }, []);

  if (!data) return <Spinner label="Loading linked documentation" />;
  const { docs, stale } = data;
  if (!docs.length) return <Stack space="space.100"><StaleList stale={stale} /><Text color="color.text.subtle">No Confluence pages linked to this issue yet.</Text></Stack>;
  const risky = docs.filter((d) => d.status === 'risk').length;

  return (
    <Stack space="space.100">
      <StaleList stale={stale} />
      {risky ? <SectionMessage appearance="warning"><Text>{risky} linked page{risky > 1 ? 's are' : ' is'} at risk of being out of date.</Text></SectionMessage> : null}
      {docs.map((d) => (
        <Inline key={d.pageId} space="space.100" alignBlock="center">
          <Lozenge appearance={LOZENGE[d.status ?? 'unscanned']}>{d.trustScore == null ? 'scanning' : `${d.trustScore} · ${d.status}`}</Lozenge>
          <Link href={d.url}>{d.title}</Link>
        </Inline>
      ))}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
