'use client';
/**
 * Review loop: the draft's HTML 3D file (exocad "webview" export, or one the
 * server generates from the protected preview). Download it, or view it here
 * in a sandboxed iframe (scripts only — no same-origin access, no forms, no
 * top navigation), so a designer-supplied page can't touch the portal.
 */
import { Box, Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/components/ui/states';
import { api, browserUrl } from '@/lib/api/client';
import { downloadUrl } from '@/lib/customer/api';
import { fmt, useT } from '@/lib/i18n/client';

/**
 * exocad's viewer reads localStorage, which throws in a sandboxed frame
 * without allow-same-origin. Give it an in-memory stand-in (only when the
 * real one is unavailable) instead of loosening the sandbox.
 */
export const STORAGE_SHIM =
  '<script>(function(){function mk(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].getItem("x")}catch(e){try{Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(_){}}})})();</script>';

export function withStorageShim(html: string): string {
  const m = /<head[^>]*>/i.exec(html);
  return m
    ? html.slice(0, m.index + m[0].length) + STORAGE_SHIM + html.slice(m.index + m[0].length)
    : STORAGE_SHIM + html;
}

export async function downloadDesignHtml(caseId: string, versionId: string) {
  try {
    const link = await api.cases.designHtml(caseId, versionId);
    downloadUrl(link.url, link.fileName);
  } catch (e) {
    toast.error(errorMessage(e));
  }
}

export function DesignHtmlButtons({
  caseId,
  versionId,
  title,
  size = 'sm',
}: {
  caseId: string;
  versionId: string;
  title: string;
  size?: 'sm' | 'md';
}) {
  const t = useT('caseKit').html;
  const [busy, setBusy] = useState<'view' | 'download' | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  return (
    <>
      <Button
        size={size === 'sm' ? 'sm' : undefined}
        loading={busy === 'view'}
        onClick={async () => {
          setBusy('view');
          try {
            const link = await api.cases.designHtml(caseId, versionId);
            const res = await fetch(browserUrl(link.url));
            if (!res.ok) throw new Error(fmt(t.loadFailed, { status: res.status }));
            setHtml(withStorageShim(await res.text()));
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setBusy(null);
          }
        }}
      >
        <Box className="size-4" aria-hidden /> {t.view}
      </Button>
      <Button
        size={size === 'sm' ? 'sm' : undefined}
        variant="secondary"
        loading={busy === 'download'}
        onClick={async () => {
          setBusy('download');
          await downloadDesignHtml(caseId, versionId);
          setBusy(null);
        }}
      >
        <Download className="size-4" aria-hidden /> {t.download}
      </Button>
      {html !== null ? <HtmlFrame html={html} title={title} onClose={() => setHtml(null)} /> : null}
    </>
  );
}

function HtmlFrame({ html, title, onClose }: { html: string; title: string; onClose: () => void }) {
  const t = useT('caseKit').html;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-forest-950/90 p-4"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="mb-3 flex items-center gap-3 text-on-dark">
        <h2 className="min-w-0 flex-1 truncate font-heading text-h-3 font-semibold">{title}</h2>
        <Button variant="onDark" size="sm" onClick={onClose} autoFocus>
          {t.close}
        </Button>
      </div>
      <iframe
        title={title}
        srcDoc={html}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        className="min-h-0 w-full flex-1 rounded-card-lg border-0 bg-forest-900"
      />
    </div>
  );
}
