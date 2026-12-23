import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react-native';
import { FilterPill, IconButton, Text, TextField, type TextFieldProps } from '../../components/ui';
import { color, HIT, radius, spacing } from '../../theme';
import { date, isoDay, parseDay } from '../format';
import { Sheet } from './sheet';

export interface Option<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
}

/** Pills in one scrolling line (tabs and filters). */
export function Pills<V extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pills}
      keyboardShouldPersistTaps="handled"
      style={styles.pillScroll}
    >
      {options.map((o) => (
        <FilterPill
          key={o.value}
          label={o.label}
          selected={o.value === value}
          onPress={() => onChange(o.value)}
        />
      ))}
    </ScrollView>
  );
}

export function SearchField(p: TextFieldProps) {
  return (
    <TextField
      leading={<Search size={18} color={color.inkMuted} />}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      clearButtonMode="while-editing"
      {...p}
    />
  );
}

function Picker({
  label,
  text,
  muted,
  icon,
  disabled,
  onPress,
}: {
  label?: string;
  text: string;
  muted?: boolean;
  icon: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="small" weight="600" color={color.inkMuted}>
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Choose'}: ${text}`}
        style={[styles.box, disabled && { opacity: 0.5 }]}
      >
        <Text variant="body" color={muted ? color.inkMuted : color.ink} style={styles.flex}>
          {text}
        </Text>
        {icon}
      </Pressable>
    </View>
  );
}

/** Choose one from a list (opens a sheet; long lists get a search box). */
export function SelectField<V extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose',
  disabled,
}: {
  label?: string;
  value: V | '';
  options: readonly Option<V>[];
  onChange: (v: V) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = options.find((o) => o.value === value);
  const shown = q
    ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    : options;
  return (
    <>
      <Picker
        label={label}
        text={current?.label ?? (value || placeholder)}
        muted={!current && !value}
        disabled={disabled}
        icon={<ChevronDown size={18} color={color.inkMuted} />}
        onPress={() => {
          setQ('');
          setOpen(true);
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={label ?? placeholder}>
        {options.length > 8 ? (
          <SearchField value={q} onChangeText={setQ} placeholder="Search" />
        ) : null}
        <View>
          {shown.map((o) => (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: o.value === value }}
              style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}
              onPress={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              <View style={styles.flex}>
                <Text variant="body" weight={o.value === value ? '700' : '400'}>
                  {o.label}
                </Text>
                {o.hint ? (
                  <Text variant="caption" color={color.inkMuted}>
                    {o.hint}
                  </Text>
                ) : null}
              </View>
              {o.value === value ? <Check size={18} color={color.accent} /> : null}
            </Pressable>
          ))}
          {!shown.length ? (
            <Text variant="small" color={color.inkMuted}>
              Nothing matches
            </Text>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

/** Tick several. */
export function MultiSelect<V extends string>({
  label,
  values,
  options,
  onChange,
}: {
  label?: string;
  values: readonly V[];
  options: readonly Option<V>[];
  onChange: (v: V[]) => void;
}) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="small" weight="600" color={color.inkMuted}>
          {label}
        </Text>
      ) : null}
      <View style={styles.multi}>
        {options.map((o) => {
          const on = values.includes(o.value);
          return (
            <FilterPill
              key={o.value}
              label={o.label}
              selected={on}
              onPress={() =>
                onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])
              }
            />
          );
        })}
      </View>
    </View>
  );
}

export function SwitchRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="body" weight="600">
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" color={color.inkMuted}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ true: color.accent, false: color.border }}
        thumbColor={color.surfaceRaised}
      />
    </View>
  );
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Calendar date, 'YYYY-MM-DD' ('' = not set). Plain JS, so it can ship over the air. */
export function DateField({
  label,
  value,
  onChange,
  clearable,
  placeholder = 'Any date',
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  clearable?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const picked = parseDay(value);
  const [month, setMonth] = useState(() => picked ?? new Date());
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: lead }, () => 0),
    ...Array.from({ length: count }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(0);
  const today = isoDay(new Date());
  const step = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  return (
    <>
      <Picker
        label={label}
        text={picked ? date(`${value}T12:00:00`) : placeholder}
        muted={!picked}
        icon={<CalendarDays size={18} color={color.inkMuted} />}
        onPress={() => {
          setMonth(picked ?? new Date());
          setOpen(true);
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={label ?? 'Choose a date'}>
        <View style={styles.calHead}>
          <IconButton
            onHeader={false}
            label="Previous month"
            icon={<ChevronLeft size={20} color={color.primary} />}
            onPress={() => step(-1)}
          />
          <Text variant="body" weight="700">
            {MONTHS[month.getMonth()]} {month.getFullYear()}
          </Text>
          <IconButton
            onHeader={false}
            label="Next month"
            icon={<ChevronRight size={20} color={color.primary} />}
            onPress={() => step(1)}
          />
        </View>
        <View style={styles.grid}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <View key={`h${i}`} style={styles.cell}>
              <Text variant="caption" color={color.inkMuted}>
                {d}
              </Text>
            </View>
          ))}
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={styles.cell} />;
            const v = isoDay(new Date(month.getFullYear(), month.getMonth(), d));
            const on = v === value;
            return (
              <Pressable
                key={i}
                style={styles.cell}
                onPress={() => choose(v)}
                accessibilityRole="button"
                accessibilityLabel={`${d} ${MONTHS[month.getMonth()]}`}
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.day, on && styles.dayOn]}>
                  <Text
                    variant="body"
                    weight={on || v === today ? '700' : '400'}
                    color={on ? color.onAccent : v === today ? color.link : color.ink}
                  >
                    {d}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.calFoot}>
          <FilterPill label="Today" selected={false} onPress={() => choose(today)} />
          {clearable && picked ? (
            <FilterPill label="Clear" selected={false} onPress={() => choose('')} />
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

/** From / To side by side. */
export function DateRange({
  from,
  to,
  onChange,
  clearable,
}: {
  from: string;
  to: string;
  onChange: (r: { from: string; to: string }) => void;
  clearable?: boolean;
}) {
  return (
    <View style={styles.two}>
      <View style={styles.flex}>
        <DateField
          label="From"
          value={from}
          clearable={clearable}
          onChange={(v) => onChange({ from: v, to })}
        />
      </View>
      <View style={styles.flex}>
        <DateField
          label="To"
          value={to}
          clearable={clearable}
          onChange={(v) => onChange({ from, to: v })}
        />
      </View>
    </View>
  );
}

/** Two fields side by side. */
export function Two({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <View style={styles.two}>
      <View style={styles.flex}>{children[0]}</View>
      <View style={styles.flex}>{children[1]}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: spacing[2] },
  pillScroll: { flexGrow: 0 },
  pills: { gap: spacing[2], paddingEnd: spacing[2] },
  box: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    paddingHorizontal: spacing[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HIT + 4,
    gap: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  multi: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: HIT },
  two: { flexDirection: 'row', gap: spacing[3] },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: color.accent },
  calFoot: { flexDirection: 'row', gap: spacing[2] },
});
