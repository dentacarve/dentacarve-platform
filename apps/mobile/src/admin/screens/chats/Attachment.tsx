import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ChatAttachment } from '@dd/shared';
import { VoiceNotePlayer } from '../../../components/VoiceNote';
import { reachableUrl } from '../../../lib/api';
import { color, radius } from '../../../theme';
import { errorMessage, Note } from '../../kit';
import { adminApi } from '../../session';

const LINK_MS = 4 * 60_000;

/** A picture or voice note in a chat. Links last 5 minutes, so they are not kept longer than that. */
export function Attachment({ a }: { a: ChatAttachment }) {
  const [broken, setBroken] = useState(false);
  const q = useQuery({
    queryKey: ['admin', 'chat-attachment', a.fileId],
    queryFn: () => adminApi().chat.attachmentLink(a.fileId),
    staleTime: LINK_MS,
    gcTime: LINK_MS,
  });
  const what = a.kind === 'VOICE' ? 'voice note' : 'picture';
  if (!q.data)
    return q.isError ? (
      <Note tone="danger">{`Could not open this ${what}. ${errorMessage(q.error)}`}</Note>
    ) : (
      <View style={[styles.box, a.kind === 'VOICE' && styles.voice]} />
    );
  const url = reachableUrl(q.data.url);
  if (a.kind === 'VOICE')
    return <VoiceNotePlayer uri={url} durationMs={a.durationMs ?? undefined} />;
  if (broken) return <Note tone="danger">Could not show this picture.</Note>;
  return (
    <Image
      source={{ uri: url }}
      style={styles.box}
      resizeMode="contain"
      accessibilityLabel="Attached picture"
      onError={() => setBroken(true)}
    />
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    height: 240,
    borderRadius: radius.md,
    backgroundColor: color.surfaceRaised,
  },
  voice: { height: 40 },
});
