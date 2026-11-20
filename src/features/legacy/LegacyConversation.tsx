import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Field, Pill, Text } from '@/components';
import { legacyApi, type LegacyRequest, type LegacyStatus } from '@/services/api/legacy';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { REQUEST_STATUS } from './labels';

/** Read when the pill draws, so a theme switch reaches it. */
const toneColor = (tone: 'wait' | 'you' | 'done' | 'no') => ({ wait: colors.warn, you: colors.accent, done: colors.ok, no: colors.danger })[tone];

/** A request's status and its conversation with the ALLI team, with a reply box while it is open. */
export function LegacyConversation({ request, onChange }: { request: LegacyRequest; onChange: (status: LegacyStatus) => void }) {
  useTheme();
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = request.status === 'open' || request.status === 'needs_info';
  const s = REQUEST_STATUS[request.status];

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await legacyApi.reply(request.id, reply.trim()));
      setReply('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.stack}>
      <View style={styles.head}>
        <Text variant="bodyStrong">Your request</Text>
        <Pill label={s.label} color={toneColor(s.tone)} kind="status" />
      </View>
      {request.oldEmail || request.oldWallet ? (
        <Text variant="caption" color={colors.textDim}>
          {[request.oldEmail, request.oldWallet].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
      <View style={styles.thread}>
        {request.messages.map((m) => (
          <Card key={m.id} tone={m.author === 'member' ? 'muted' : m.author === 'staff' ? 'accent' : 'default'} style={[styles.bubble, m.author === 'member' ? styles.mine : styles.theirs]}>
            <Text variant="label" color={colors.textDim}>
              {m.author === 'member' ? 'You' : m.author === 'staff' ? 'ALLI team' : 'ALLI Run'} · {m.createdAt.slice(0, 16).replace('T', ' ')}
            </Text>
            <Text variant="body">{m.body}</Text>
          </Card>
        ))}
      </View>
      {open ? (
        <View style={styles.reply}>
          <Field
            label={request.status === 'needs_info' ? 'Your answer' : 'Add a message'}
            icon="message"
            value={reply}
            onChangeText={setReply}
            multiline
            placeholder="Write to the ALLI team"
            style={styles.multi}
            error={error}
          />
          <Button label="Send" variant="secondary" loading={busy} disabled={!reply.trim()} onPress={() => void send()} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  thread: { gap: spacing.sm },
  bubble: { gap: 2, borderRadius: radius.lg, maxWidth: '92%' },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  reply: { gap: spacing.md },
  multi: { minHeight: 64, textAlignVertical: 'top' },
}));
