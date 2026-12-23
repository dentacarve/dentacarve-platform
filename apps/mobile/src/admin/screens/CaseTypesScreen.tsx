import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import type { AdminCaseTypeDto } from '@dd/shared';
import { IconButton } from '../../components/ui';
import { color } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { credits, date, titleCase } from '../format';
import {
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  RowCard,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { CASE_TYPES_KEY, CaseTypeSheet } from './casetypes/case-type-sheet';
import { withDetails } from './config/shared';

export function CaseTypesScreen() {
  const canEdit = useCan('price.edit');
  const q = useQuery({ queryKey: CASE_TYPES_KEY, queryFn: () => adminApi().admin.caseTypes() });
  const { run } = useAction();
  const [editing, setEditing] = useState<{ source: AdminCaseTypeDto | null } | null>(null);
  const [toggle, setToggle] = useState<AdminCaseTypeDto | null>(null);
  return (
    <AdminPage
      title="Case types"
      onRefresh={() => q.refetch()}
      right={
        canEdit ? (
          <IconButton
            label="New case type"
            icon={<Plus size={22} color={color.primary} />}
            onPress={() => setEditing({ source: null })}
          />
        ) : undefined
      }
    >
      <Note>
        What customers can order: required files, allowed tiers, credit weight and the Rx form.
      </Note>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((c) => {
              const required = c.inputs.filter((i) => i.required).length;
              return (
                <RowCard
                  key={c.code}
                  title={c.name}
                  subtitle={c.code}
                  chip={{ label: titleCase(c.category) }}
                  onPress={() => setEditing({ source: c })}
                >
                  <KV label="Basis" value={titleCase(c.basis)} />
                  <KV label="Credits" value={credits(c.creditWeightCenti)} />
                  <KV label="Tiers" value={c.eligibleTierCodes.map(titleCase).join(', ') || '—'} />
                  <KV
                    label="Inputs"
                    value={`${required} required · ${c.inputs.length - required} optional`}
                  />
                  <KV
                    label="Rx form"
                    value={c.rxForm ? `v${c.rxForm.version} · ${date(c.rxForm.publishedAt)}` : '—'}
                  />
                  <SwitchRow
                    label="On"
                    value={c.enabled}
                    disabled={!canEdit}
                    onChange={() => setToggle(c)}
                  />
                </RowCard>
              );
            })
          ) : (
            <Empty title="No case types yet" />
          )
        }
      </Loaded>

      {editing ? (
        <CaseTypeSheet
          key={editing.source?.code ?? 'new'}
          source={editing.source}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ConfirmSheet
        open={!!toggle}
        onClose={() => setToggle(null)}
        danger={toggle?.enabled}
        title={toggle ? `${toggle.enabled ? 'Disable' : 'Enable'} ${toggle.name}` : ''}
        description={
          toggle?.enabled
            ? 'Customers can no longer order it. Open cases are not affected.'
            : 'Customers can order it again.'
        }
        confirmLabel={toggle?.enabled ? 'Disable' : 'Enable'}
        onConfirm={async (reason) => {
          if (!toggle) return;
          await run(
            'toggle',
            () =>
              withDetails(() =>
                adminApi().admin.toggleCaseType(toggle.code, { enabled: !toggle.enabled, reason }),
              ),
            { success: 'Saved', invalidate: [CASE_TYPES_KEY], rethrow: true },
          );
        }}
      />
    </AdminPage>
  );
}
