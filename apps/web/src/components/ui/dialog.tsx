'use client';
import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Field, Textarea } from './field';
import { errorMessage } from './states';
import { useT } from '@/lib/i18n/client';

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-teal-950/55 backdrop-blur-[2px]" />
        <D.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-border bg-surface p-6 shadow-card focus:outline-none',
            wide ? 'max-w-3xl' : 'max-w-lg',
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <D.Title className="font-heading text-h-3 font-semibold text-primary">
                {title}
              </D.Title>
              {description ? (
                <D.Description className="mt-1 text-small text-ink-muted">
                  {description}
                </D.Description>
              ) : (
                <D.Description className="sr-only">Dialog</D.Description>
              )}
            </div>
            <D.Close asChild>
              <Button variant="ghost" size="iconSm" aria-label="Close">
                <X className="size-4" />
              </Button>
            </D.Close>
          </div>
          {children}
          {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/**
 * Every destructive / configuration change goes through this: a summary of
 * what will change, a required reason (sent to the API → audit log) and a
 * double-submit-safe confirm button. Errors stay in the dialog.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  danger,
  requireReason = true,
  reasonLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  onConfirm: (reason: string) => Promise<unknown> | unknown;
}) {
  const id = useId();
  const tx = useT('common').dialog;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooShort = requireReason && reason.trim().length < 5;
  // An optional reason box shows when the caller names it (e.g. "Why are you cancelling?").
  const showReason = requireReason || reasonLabel !== undefined;

  const close = (v: boolean) => {
    if (busy) return;
    if (!v) {
      setReason('');
      setError(null);
    }
    onOpenChange(v);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)} disabled={busy}>
            {tx.cancel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            disabled={tooShort}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm(reason.trim());
                setBusy(false);
                setReason('');
                onOpenChange(false);
              } catch (e) {
                setBusy(false);
                setError(errorMessage(e));
              }
            }}
          >
            {confirmLabel ?? tx.confirm}
          </Button>
        </>
      }
    >
      {children}
      {showReason ? (
        <Field
          label={reasonLabel ?? tx.reasonLabel}
          htmlFor={id}
          hint={requireReason ? tx.reasonHint : undefined}
          className="mt-4"
        >
          <Textarea
            id={id}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder={requireReason ? tx.reasonPlaceholder : undefined}
            autoFocus
          />
        </Field>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
