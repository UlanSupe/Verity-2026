import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Code, Heading, Inline, Label, Lozenge, SectionMessage, Select, Spinner, Stack, Text, Textfield, Toggle,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { Settings } from '../types';

function App() {
  const [s, setS] = useState<Settings | null>(null);
  const [spaces, setSpaces] = useState<string[]>([]);
  const [conn, setConn] = useState<{ jira: boolean; twg: boolean } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    invoke('getSettings').then((r) => {
      const { settings, spaces } = r as { settings: Settings; spaces: string[] };
      setS(settings);
      setSpaces(spaces);
    });
    invoke('getConnections').then((r) => setConn(r as { jira: boolean; twg: boolean }));
  }, []);

  if (!s) return <Spinner label="Loading settings" />;
  const all = s.spaces === 'all';
  const chosen = all ? spaces : (s.spaces as string[]);

  const save = async () => {
    try {
      await invoke('saveSettings', { settings: s });
      setMsg({ ok: true, text: 'Saved. The next daily sweep uses the new settings.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <Stack space="space.300">
      <Heading size="large">Verity settings</Heading>

      <Stack space="space.100">
        <Heading size="small">Spaces to scan</Heading>
        <Inline space="space.100" alignBlock="center">
          <Toggle id="all" isChecked={all} onChange={() => setS({ ...s, spaces: all ? [] : 'all' })} />
          <Label labelFor="all">All spaces (up to 2,000 pages)</Label>
        </Inline>
        {!all ? (
          <Select isMulti options={spaces.map((k) => ({ label: k, value: k }))}
            value={chosen.map((k) => ({ label: k, value: k }))}
            onChange={(v: { value: string }[] | null) => setS({ ...s, spaces: (v ?? []).map((o) => o.value) })} />
        ) : null}
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Jira project for fix tasks</Heading>
        <Text color="color.text.subtle">Empty: Verity uses the project your pages link to most.</Text>
        {chosen.slice(0, 50).map((key) => (
          <Inline key={key} space="space.100" alignBlock="center">
            <Box xcss={{ width: '120px' }}><Text>{key}</Text></Box>
            <Textfield placeholder="Project key" value={s.projectBySpace[key] ?? ''}
              onChange={(e) => setS({ ...s, projectBySpace: { ...s.projectBySpace, [key]: e.target.value } })} />
          </Inline>
        ))}
      </Stack>

      <Inline space="space.300">
        <Stack space="space.050">
          <Label labelFor="verification">Verification expires after (days)</Label>
          <Textfield id="verification" type="number" value={String(s.verificationDays)}
            onChange={(e) => setS({ ...s, verificationDays: Number(e.target.value) })} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="drift">Drift after linked work changes (days)</Label>
          <Textfield id="drift" type="number" value={String(s.driftDays)}
            onChange={(e) => setS({ ...s, driftDays: Number(e.target.value) })} />
        </Stack>
      </Inline>

      <Button appearance="primary" onClick={save}>Save</Button>
      {msg ? <SectionMessage appearance={msg.ok ? 'success' : 'error'}><Text>{msg.text}</Text></SectionMessage> : null}

      <Stack space="space.100">
        <Heading size="small">Connections</Heading>
        <Inline space="space.100"><Text>Jira</Text>{conn ? <Lozenge appearance={conn.jira ? 'success' : 'removed'}>{conn.jira ? 'connected' : 'not available'}</Lozenge> : <Spinner size="small" />}</Inline>
        <Inline space="space.100"><Text>Teamwork Graph</Text>{conn ? <Lozenge appearance={conn.twg ? 'success' : 'moved'}>{conn.twg ? 'connected' : 'off — using page text'}</Lozenge> : <Spinner size="small" />}</Inline>
        <Text>
          MCP for external agents (Claude, Cursor): an org admin enables it in Atlassian Administration → Apps → Sites → Connected apps. Endpoint: <Code>https://mcp.atlassian.com/forge/&lt;appId&gt;</Code>
        </Text>
      </Stack>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
