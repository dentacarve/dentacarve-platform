'use client';
/**
 * Designer upload for one draft: drop the exocad ZIP (split into crown / die /
 * model base / HTML preview / constructionInfo) or the individual files. Each
 * part uploads as its own case file; the tooth numbers in the file names and
 * the constructionInfo are checked against the case.
 */
import type { DesignPart } from '@dd/shared';
import { AlertTriangle, Check, FileUp, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Meter } from '@/components/ui/card';
import { errorMessage } from '@/components/ui/states';
import { isStubId } from '@/lib/api/adapter';
import { cn } from '@/lib/cn';
import { bytes } from '@/lib/format';
import { fmt, useT } from '@/lib/i18n/client';
import { uploadCaseFile } from '@/lib/upload';
import {
  type BundleItem,
  bundleReadiness,
  bundleToothCheck,
  dedupeHtml,
  expandZip,
  itemFor,
  uploadName,
} from './bundle';

interface Row extends BundleItem {
  progress?: number;
  fileId?: string;
  error?: string;
}

export interface BundleState {
  fileIds: string[];
  ready: boolean;
  uploading: boolean;
  missing: string[];
}

const ACCEPT = '.zip,.stl,.ply,.obj,.3mf,.html,.htm,.constructionInfo,.xml';
const PART_ORDER: DesignPart[] = [
  'crown',
  'die',
  'base',
  'html',
  'construction',
  'project',
  'other',
];

export function BundleUploader({
  caseId,
  caseTeeth,
  onChange,
}: {
  caseId: string;
  caseTeeth: number[];
  /** Remount (key) to clear the list after the draft is sent. */
  onChange: (s: BundleState) => void;
}) {
  const dz = useT('designer');
  const t = dz.bundle;
  const [rows, setRows] = useState<Row[]>([]);
  const rowsRef = useRef<Row[]>([]);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const [xml, setXml] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const patch = (key: string, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  async function upload(row: Row) {
    if (!row.kind) return;
    if (isStubId(caseId)) return patch(row.key, { progress: 100, fileId: `stub-${row.key}` });
    patch(row.key, { progress: 0, error: undefined });
    try {
      const file = new File([row.file], uploadName(row.name, row.part), { type: row.file.type });
      const out = await uploadCaseFile({
        caseId,
        file,
        kind: row.kind,
        onProgress: (p) => patch(row.key, { progress: p }),
      });
      patch(row.key, { progress: 100, fileId: out.id });
    } catch (e) {
      patch(row.key, { error: errorMessage(e) });
    }
  }

  async function add(files: File[]) {
    setPickError(null);
    setBusy(true);
    try {
      const next: Row[] = [];
      const texts: string[] = [];
      for (const f of files) {
        if (/\.zip$/i.test(f.name)) {
          try {
            next.push(...expandZip(f, new Uint8Array(await f.arrayBuffer())));
          } catch {
            setPickError(fmt(t.notZip, { name: f.name }));
          }
        } else next.push(itemFor(f));
      }
      for (const r of next)
        if (r.part === 'construction') texts.push(await r.file.text().catch(() => ''));
      setXml((x) => [...x, ...texts]);
      // Compute the merged list from a ref, not inside the setRows updater:
      // React may run that updater later (during render), which left
      // `merged` empty here and silently skipped every upload.
      const keys = new Set(next.map((n) => n.key));
      const merged = dedupeHtml([...rowsRef.current.filter((r) => !keys.has(r.key)), ...next]);
      rowsRef.current = merged;
      setRows(merged);
      // Upload new rows one after another (big ZIPs first in the list).
      for (const r of next) if (r.kind && merged.some((m) => m.key === r.key)) await upload(r);
    } finally {
      setBusy(false);
    }
  }

  const check = useMemo(() => bundleToothCheck(caseTeeth, rows, xml), [caseTeeth, rows, xml]);
  const state = useMemo<BundleState>(() => {
    const r = bundleReadiness(rows.map((x) => ({ part: x.part, uploaded: !!x.fileId })));
    return {
      fileIds: rows.filter((x) => x.fileId).map((x) => x.fileId!),
      ready: r.ready,
      missing: r.missing,
      uploading: busy || rows.some((x) => x.progress !== undefined && x.progress < 100 && !x.error),
    };
  }, [rows, busy]);
  useEffect(() => onChange(state), [state, onChange]);

  const sorted = [...rows].sort((a, b) => PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part));
  const hasHtml = rows.some((r) => r.part === 'html' && r.fileId);

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-card border border-dashed border-ink-muted/50 px-4 py-5 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add([...e.dataTransfer.files]);
        }}
      >
        <FileUp className="mx-auto mb-1 size-5 text-forest-700" aria-hidden />
        <p className="text-small font-semibold">{t.dropTitle}</p>
        <p className="text-caption text-ink-muted">{t.dropHint}</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label={t.choose}
          onChange={(e) => {
            const fs = [...(e.target.files ?? [])];
            e.target.value = '';
            if (fs.length) void add(fs);
          }}
        />
        <Button
          size="sm"
          variant="secondary"
          className="mt-2"
          loading={busy}
          onClick={() => input.current?.click()}
        >
          {t.chooseButton}
        </Button>
      </div>
      {pickError ? <p className="text-caption text-danger">{pickError}</p> : null}

      {!check.ok ? (
        <div
          role="alert"
          className="flex gap-2 rounded-card bg-warning-bg px-3 py-2 text-small text-warning"
        >
          <AlertTriangle className="mt-0.5 size-4 flex-none" aria-hidden />
          <span>
            {fmt(t.teethMismatch, { teeth: caseTeeth.join(', ') })}
            {check.missing.length ? ` ${fmt(t.missing, { teeth: check.missing.join(', ') })}` : ''}
            {check.extra.length ? ` ${fmt(t.extra, { teeth: check.extra.join(', ') })}` : ''}{' '}
            {t.checkBefore}
          </span>
        </div>
      ) : check.found.length ? (
        <p className="text-caption text-forest-700">
          <Check className="me-1 inline size-3.5" aria-hidden />
          {fmt(t.teethMatch, { teeth: check.found.join(', ') })}
        </p>
      ) : null}

      {sorted.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {sorted.map((r) => {
            const uploading = r.progress !== undefined && r.progress < 100 && !r.error;
            return (
              <li key={r.key} className="py-2">
                <div className="flex items-center gap-2">
                  <Badge tone={r.kind ? 'lime' : 'outline'}>{dz.workbench.parts[r.part]}</Badge>
                  {r.teeth.length ? (
                    <span className="text-caption font-semibold">{r.teeth.join(', ')}</span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-caption text-ink-muted">
                    {r.name} · {bytes(r.file.size)}
                  </span>
                  {r.fileId ? (
                    <Check className="size-4 text-forest-700" aria-label={t.uploaded} />
                  ) : null}
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label={fmt(t.remove, { name: r.name })}
                    disabled={uploading}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {!r.kind ? <p className="text-caption text-ink-muted">{t.unknownType}</p> : null}
                {uploading ? (
                  <div className="mt-1">
                    <Meter
                      value={r.progress ?? 0}
                      max={100}
                      label={fmt(t.progress, { name: r.name })}
                    />
                  </div>
                ) : null}
                {r.error ? (
                  <p className="text-caption text-danger">
                    {r.error}{' '}
                    <button
                      type="button"
                      className="font-semibold text-link"
                      onClick={() => void upload(r)}
                    >
                      {t.retry}
                    </button>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {rows.length && !hasHtml ? (
        <p className={cn('text-caption text-ink-muted')}>{t.tipHtml}</p>
      ) : null}
    </div>
  );
}
