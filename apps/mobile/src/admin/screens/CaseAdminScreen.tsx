import { View } from 'react-native';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import type { CaseDetail } from '@dd/shared';
import { Button, Chip } from '../../components/ui';
import { useCan } from '../AdminAuthProvider';
import { bytes, credits, dateTime, money, titleCase } from '../format';
import { AdminPage, Loaded, Note, Row, Section } from '../kit';
import { adminApi } from '../session';
import type { AdminStackParamList } from '../types';
import { useAdminNav } from '../useAdminNav';
import { CaseActions } from './case-admin/CaseActions';
import { RxSummary } from './case-admin/RxSummary';
import { TeethView } from './case-admin/TeethView';
import { ChipRow } from './cases/ChipRow';
import { categoryTone, tierChip } from './cases/labels';

export function CaseAdminScreen() {
  const { caseId } = useRoute<RouteProp<AdminStackParamList, 'CaseAdmin'>>().params;
  const q = useQuery({
    queryKey: ['admin', 'case', caseId],
    queryFn: () => adminApi().cases.get(caseId),
  });
  const c = q.data;
  return (
    <AdminPage
      title={c?.reference ?? 'Case'}
      subtitle={c ? `${c.caseTypeName} · ${c.tierName}` : undefined}
      onRefresh={() => q.refetch()}
    >
      <Loaded query={q}>{(d) => <Details c={d} />}</Loaded>
    </AdminPage>
  );
}

function Details({ c }: { c: CaseDetail }) {
  const nav = useAdminNav();
  const canPay = useCan(['payment.verify', 'payment.view', 'refund.issue']);
  const tier = tierChip(c.tierCode, c.tierName);
  const pay = c.openPayment;
  return (
    <>
      <ChipRow>
        <Chip label={c.statusLabel} tone={categoryTone(c.statusCategory)} />
        <Chip label={tier.label} tone={tier.tone} />
        <Chip label={`${credits(c.creditsCenti)} credits`} />
        {c.amountMinor != null ? <Chip label={money(c.amountMinor, c.currency)} /> : null}
        {c.coveredByCredits ? <Chip label="Covered by plan credits" tone="success" /> : null}
        {c.intakeChannel === 'WHATSAPP' ? (
          <Chip label="Came in via WhatsApp" tone="review" />
        ) : null}
      </ChipRow>
      <Note>{`SLA due ${dateTime(c.slaDueAt)}`}</Note>
      <CaseActions c={c} />

      {pay ? (
        <Section
          title="Unfinished payment"
          description={`${money(pay.amountMinor, pay.currency)} via ${titleCase(pay.provider)} · ${titleCase(pay.status)}`}
        >
          {canPay ? (
            <Button
              label="Open payments"
              size="md"
              variant="ghost"
              onPress={() => nav.navigate('Payments')}
            />
          ) : null}
        </Section>
      ) : null}
      <Section title="Rx">
        <RxSummary rx={c.rx} caseTypeCode={c.caseTypeCode} />
      </Section>
      <Section title="Teeth">
        <TeethView selected={c.teeth} />
      </Section>
      <Section title="Design versions">
        {c.designVersions.length ? (
          <View>
            {c.designVersions.map((v) => (
              <Row
                key={v.id}
                title={`v${v.number}`}
                subtitle={dateTime(v.submittedAt)}
                chip={{ label: titleCase(v.status) }}
              />
            ))}
          </View>
        ) : (
          <Note>No versions yet.</Note>
        )}
      </Section>
      <Section title="Files">
        {c.files.length ? (
          <View>
            {c.files.map((f) => (
              <Row
                key={f.id}
                title={f.displayName}
                subtitle={`${titleCase(f.kind)} · ${bytes(f.sizeBytes)}`}
                chip={{ label: titleCase(f.processingStatus ?? f.uploadStatus) }}
              />
            ))}
          </View>
        ) : (
          <Note>No files yet.</Note>
        )}
      </Section>
      <Section title="Activity" description="Status history (audit).">
        {c.timeline.length ? (
          <View>
            {c.timeline.map((t, i) => (
              <Row key={i} title={t.label} subtitle={t.note} meta={dateTime(t.at)} />
            ))}
          </View>
        ) : (
          <Note>No history yet.</Note>
        )}
      </Section>
    </>
  );
}
