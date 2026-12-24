'use client';
/** "Report message": pick a reason, add an optional note, send it to the DentaCarve team. */
import { type ChatReportReason, CHAT_REPORT_REASONS, type ChatThread } from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { useT } from '@/lib/i18n/client';

export function ReportDialog({
  caseId,
  messageId,
  onClose,
}: {
  caseId: string;
  messageId: string;
  onClose: () => void;
}) {
  const t = useT('caseKit').chat;
  const qc = useQueryClient();
  const id = useId();
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label: Record<ChatReportReason, string> = {
    ABUSIVE: t.reportAbusive,
    SPAM: t.reportSpam,
    PRIVACY: t.reportPrivacy,
    OTHER: t.reportOther,
  };

  async function submit() {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      await api.chat.report(caseId, messageId, { reason, note: note.trim() || undefined });
      qc.setQueryData<ChatThread>(['chat', caseId], (x) =>
        x
          ? {
              ...x,
              messages: x.messages.map((m) => (m.id === messageId ? { ...m, reported: true } : m)),
            }
          : x,
      );
      void qc.invalidateQueries({ queryKey: ['chat', caseId] });
      toast.success(t.reportDone);
      onClose();
    } catch (e) {
      setBusy(false);
      setError(errorMessage(e));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
      title={t.reportTitle}
      description={t.reportBody}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t.reportCancel}
          </Button>
          <Button onClick={() => void submit()} loading={busy} disabled={!reason}>
            {t.reportSend}
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="sr-only">{t.reportTitle}</legend>
        {CHAT_REPORT_REASONS.map((r) => (
          <label
            key={r}
            className="flex cursor-pointer items-center gap-3 rounded-md border border-border bg-surface-raised px-3 py-2.5 text-small has-checked:border-primary has-checked:bg-mint-200"
          >
            <input
              type="radio"
              name={`${id}-reason`}
              checked={reason === r}
              onChange={() => setReason(r)}
              className="size-4 accent-teal-700"
            />
            {label[r]}
          </label>
        ))}
      </fieldset>
      <Field label={t.reportNote} htmlFor={`${id}-note`} className="mt-4">
        <Textarea
          id={`${id}-note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          disabled={busy}
        />
      </Field>
      {error ? (
        <p role="alert" className="mt-3 rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
