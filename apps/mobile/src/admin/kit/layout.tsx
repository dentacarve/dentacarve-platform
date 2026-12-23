import { type ReactElement, type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { InfiniteData, UseInfiniteQueryResult, UseQueryResult } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Button, Card, Chip, GradientHeader, IconButton, Text } from '../../components/ui';
import { color, HIT, spacing, type Tone } from '../../theme';
import { errorMessage } from './actions';

function Header({
  title,
  subtitle,
  right,
  below,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  below?: ReactNode;
}) {
  const nav = useNavigation();
  return (
    <GradientHeader bottomPad={spacing[4]} style={styles.head}>
      <View style={styles.headRow}>
        <IconButton
          icon={<ChevronLeft size={22} color={color.onHero} />}
          onPress={() => nav.goBack()}
          label="Back"
        />
        <View style={styles.flex}>
          <Text
            variant="h2"
            weight="700"
            color={color.onHero}
            style={styles.title}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" color={color.onHeroMuted} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {below}
    </GradientHeader>
  );
}

interface FrameProps {
  title: string;
  subtitle?: string;
  /** Small control on the right of the header (an <IconButton>). */
  right?: ReactNode;
  /** Filters / search that stay under the title. */
  below?: ReactNode;
}

/** A scrolling admin page: header, pull to refresh, keyboard-safe. */
export function AdminPage({
  children,
  onRefresh,
  footer,
  ...head
}: FrameProps & {
  children: ReactNode;
  onRefresh?: () => Promise<unknown> | unknown;
  /** Stays above the keyboard / home bar (save buttons). */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [pulling, setPulling] = useState(false);
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Header {...head} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: (footer ? 0 : insets.bottom) + spacing[8] },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={pulling}
              tintColor={color.accent}
              colors={[color.accent]}
              onRefresh={() => {
                setPulling(true);
                void Promise.resolve(onRefresh())
                  .catch(() => undefined)
                  .finally(() => setPulling(false));
              }}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[3] }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** A long list that loads more as you scroll. `query` = useInfiniteQuery over { items, nextCursor }. */
export function AdminListPage<T>({
  query,
  renderItem,
  keyOf,
  empty,
  emptyBody,
  top,
  ...head
}: FrameProps & {
  query: UseInfiniteQueryResult<InfiniteData<{ items: T[] }>, Error>;
  renderItem: (item: T) => ReactElement | null;
  keyOf: (item: T) => string;
  empty: string;
  emptyBody?: string;
  /** Scrolls away with the list. */
  top?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  // Only a pull shows the spinner: background refreshes must not make the list jump.
  const [pulling, setPulling] = useState(false);
  return (
    <View style={styles.root}>
      <Header {...head} />
      <FlatList
        data={rows}
        keyExtractor={keyOf}
        renderItem={({ item }) => renderItem(item)}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing[8] }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={top ? <View style={styles.listTop}>{top}</View> : null}
        ListEmptyComponent={
          query.isPending ? (
            <Loading />
          ) : query.isError ? (
            <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <Empty title={empty} body={emptyBody} />
          )
        }
        ListFooterComponent={query.isFetchingNextPage ? <Loading /> : null}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true);
              void query.refetch().finally(() => setPulling(false));
            }}
            tintColor={color.accent}
            colors={[color.accent]}
          />
        }
      />
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center} accessibilityLabel="Loading">
      <ActivityIndicator color={color.accent} />
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.center}>
      <Text variant="body" weight="600" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="small" color={color.inkMuted} align="center">
          {body}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text variant="body" weight="600" color={color.danger} align="center">
        Could not load this
      </Text>
      <Text variant="small" color={color.inkMuted} align="center">
        {errorMessage(error)}
      </Text>
      {onRetry ? <Button label="Try again" size="md" variant="ghost" onPress={onRetry} /> : null}
    </View>
  );
}

/** Loading / error / data for one query. */
export function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  return <Loading />;
}

export function Section({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card style={styles.section}>
      {title ? (
        <View style={styles.sectionHead}>
          <View style={styles.flex}>
            <Text variant="h3" weight="600" accessibilityRole="header">
              {title}
            </Text>
            {description ? (
              <Text variant="small" color={color.inkMuted}>
                {description}
              </Text>
            ) : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

/** A list line: title, details below, chip and value on the right. */
export function Row({
  title,
  subtitle,
  meta,
  value,
  chip,
  icon,
  right,
  onPress,
}: {
  title: string;
  subtitle?: string | null;
  /** Third, smaller line. */
  meta?: string | null;
  value?: string;
  chip?: { label: string; tone?: Tone };
  icon?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <>
      {icon}
      <View style={styles.flex}>
        <Text variant="body" weight="600" numberOfLines={4}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" color={color.inkMuted}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" color={color.inkMuted}>
            {meta}
          </Text>
        ) : null}
      </View>
      {value || chip ? (
        <View style={styles.rowEnd}>
          {value ? (
            <Text variant="body" weight="600" tabular>
              {value}
            </Text>
          ) : null}
          {chip ? <Chip label={chip.label} tone={chip.tone} style={styles.chipEnd} /> : null}
        </View>
      ) : null}
      {right}
      {onPress ? <ChevronRight size={18} color={color.inkMuted} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      {body}
    </Pressable>
  );
}

/** A row that is its own card (list pages). */
export function RowCard(p: Parameters<typeof Row>[0] & { children?: ReactNode }) {
  const { children, ...row } = p;
  return (
    <Card style={styles.rowCard}>
      <Row {...row} />
      {children}
    </Card>
  );
}

/** Label on the left, value on the right. */
export function KV({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.kv}>
      <Text variant="small" color={color.inkMuted} style={styles.kvLabel}>
        {label}
      </Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text variant="small" weight="600" align="right" tabular selectable style={styles.flex}>
          {value}
        </Text>
      ) : (
        <View style={styles.kvValue}>{value}</View>
      )}
    </View>
  );
}

/** Two-column number tiles. */
export function Stats({
  items,
}: {
  items: {
    label: string;
    value: string;
    note?: string;
    warn?: boolean;
    danger?: boolean;
    onPress?: () => void;
  }[];
}) {
  return (
    <View style={styles.stats}>
      {items.map((s) => (
        <View key={s.label} style={styles.stat}>
          <Card onPress={s.onPress} style={styles.statCard}>
            <Text variant="caption" color={color.inkMuted}>
              {s.label}
            </Text>
            <Text
              variant="h2"
              weight="700"
              tabular
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              color={s.danger ? color.danger : s.warn ? color.warning : color.ink}
            >
              {s.value}
            </Text>
            {s.note ? (
              <Text variant="caption" color={color.inkMuted}>
                {s.note}
              </Text>
            ) : null}
          </Card>
        </View>
      ))}
    </View>
  );
}

/** Buttons side by side, wrapping when they do not fit. */
export function Actions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

export function Note({
  children,
  tone = 'muted',
}: {
  children: string;
  tone?: 'muted' | 'danger' | 'warning';
}) {
  return (
    <Text
      variant="small"
      color={tone === 'danger' ? color.danger : tone === 'warning' ? color.warning : color.inkMuted}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  flex: { flex: 1 },
  head: { paddingStart: spacing[2], paddingEnd: spacing[4], marginBottom: 0, gap: spacing[3] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { fontSize: 23, lineHeight: 32 },
  content: { padding: spacing[4], gap: spacing[3] },
  listTop: { gap: spacing[3] },
  footer: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: color.bg,
    gap: spacing[2],
  },
  center: { alignItems: 'center', gap: spacing[2], paddingVertical: spacing[8] },
  section: { gap: spacing[3] },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: HIT,
    paddingVertical: spacing[1],
  },
  rowEnd: { alignItems: 'flex-end', gap: spacing[1], maxWidth: '48%' },
  chipEnd: { alignSelf: 'flex-end' },
  rowCard: { gap: spacing[3], paddingVertical: spacing[3] },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] },
  kvLabel: { maxWidth: '50%' },
  kvValue: { flex: 1, alignItems: 'flex-end' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  stat: { flexBasis: '46%', flexGrow: 1 },
  statCard: { gap: 2, minHeight: 92, flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
