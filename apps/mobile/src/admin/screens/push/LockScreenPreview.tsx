import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/ui';
import { color, radius, spacing } from '../../../theme';
import { Note, Section } from '../../kit';

export function LockScreenPreview({
  title,
  body,
  imageUrl,
}: {
  title: string;
  body: string;
  imageUrl: string;
}) {
  return (
    <Section title="Lock-screen preview">
      <View style={styles.box}>
        <Text variant="caption" color={color.inkMuted}>
          DentaCarve · now
        </Text>
        <Text variant="small" weight="700">
          {title || 'Notification title'}
        </Text>
        <Text variant="small" numberOfLines={4}>
          {body || 'Your message appears here.'}
        </Text>
        {/^https:\/\/\S+\.\S/.test(imageUrl.trim()) ? (
          <Image
            source={{ uri: imageUrl.trim() }}
            style={styles.image}
            resizeMode="cover"
            accessibilityLabel="Image in the notification"
          />
        ) : null}
      </View>
      <Note>iOS cuts the title at around 50 characters and the message after about 4 lines.</Note>
    </Section>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing[1],
    padding: spacing[3],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
  },
  image: { width: '100%', aspectRatio: 2, borderRadius: radius.md, marginTop: spacing[2] },
});
