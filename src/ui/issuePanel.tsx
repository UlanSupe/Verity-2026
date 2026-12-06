import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { LOZENGE } from './format';

type Doc = { pageId: string; title: string; url: string; trustScore: number | null; status: 'trusted' | 'warn' | 'risk' | null };

function App() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  useEffect(() => { invoke('getIssueDocs').then((r) => setDocs(r as Doc[])); }, []);

  if (!docs) return <Spinner label="Loading linked documentation" />;
  if (!docs.length) return <Text color="color.text.subtle">No Confluence pages linked to this issue yet.</Text>;
  const risky = docs.filter((d) => d.status === 'risk').length;

  return (
    <Stack space="space.100">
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
