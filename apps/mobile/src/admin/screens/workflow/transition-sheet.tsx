import type { WorkflowTransition } from '@dd/shared';
import { Button } from '../../../components/ui';
import { KV, Sheet, SwitchRow } from '../../kit';

export function TransitionSheet({
  transition: t,
  label,
  editable,
  onChange,
  onRemove,
  onClose,
}: {
  transition: WorkflowTransition;
  label: (status: string) => string;
  editable: boolean;
  onChange: (t: WorkflowTransition) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open
      onClose={onClose}
      title="Transition"
      description={`${label(t.from)} → ${label(t.to)}`}
    >
      <KV label="From" value={t.from} />
      <KV label="To" value={t.to} />
      <SwitchRow
        label="Automatic (system)"
        value={t.system}
        disabled={!editable}
        onChange={(system) => onChange({ ...t, system })}
      />
      <SwitchRow
        label="Needs a reason"
        value={t.requiresReason}
        disabled={!editable}
        onChange={(requiresReason) => onChange({ ...t, requiresReason })}
      />
      <KV label="Who can" value={t.permissions.join(', ') || 'system only'} />
      {t.whenStepEnabled ? (
        <KV label="Only when this step is on" value={t.whenStepEnabled} />
      ) : null}
      {t.whenStepDisabled ? (
        <KV label="Only when this step is off" value={t.whenStepDisabled} />
      ) : null}
      {editable ? (
        <Button label="Remove transition" variant="ghost" size="md" onPress={onRemove} />
      ) : null}
    </Sheet>
  );
}
