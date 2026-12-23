'use client';
/** Phase 4 (integrations-ai): admin — AI first-draft provider, per-case-type toggles and scan-quality thresholds. */
import type { AdminAiOverview } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';

const KEY = ['admin', 'ai'] as const;

export function AiSettings() {
  const qc = useQueryClient();
  const o = useQuery({ queryKey: KEY, queryFn: () => api.admin.ai() });
  const [busy, setBusy] = useState(false);

  async function save(body: Parameters<typeof api.admin.updateAi>[0]) {
    setBusy(true);
    try {
      qc.setQueryData(KEY, await api.admin.updateAi(body));
      toast.success('Saved (audited)');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (o.isPending) return <LoadingBlock />;
  if (o.isError) return <ErrorState error={o.error} onRetry={() => o.refetch()} />;
  const d = o.data;
  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="AI & scan checks"
        description="Automatic scan pre-check after upload, the submit gate, and the AI prep package designers start from."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Scans checked (7 d)" value={d.stats.analysesLast7d} />
        <StatCard label="Average score" value={d.stats.averageScore ?? '—'} />
        <StatCard
          label="Warned"
          value={d.stats.warned}
          tone={d.stats.warned ? 'warning' : 'default'}
        />
        <StatCard
          label="Too low"
          value={d.stats.blocked}
          tone={d.stats.blocked ? 'danger' : 'default'}
        />
        <StatCard label="Prep packages ready" value={d.stats.draftsReady} />
      </div>
      {!d.workerConfigured ? (
        <p className="mb-6 rounded-card bg-warning-bg p-3 text-small text-warning" role="status">
          The geometry worker isn&apos;t configured: scans are checked with the basic built-in STL
          check and prep packages carry notes only.
        </p>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-2">
        <QualityCard
          key={JSON.stringify(d.quality)}
          q={d.quality}
          busy={busy}
          onSave={(quality) => void save({ quality })}
        />
        <Card>
          <CardHeader
            title="AI first draft"
            description="What runs after a case is submitted. Designers see the result in their AI pre-check panel."
          />
          <div className="mb-4 flex flex-col gap-3">
            <label className="flex items-center justify-between gap-4 text-small">
              <span className="font-semibold">AI prep package on</span>
              <Switch
                label="AI prep package on"
                checked={d.draft.enabled}
                disabled={busy}
                onCheckedChange={(v) => void save({ draft: { ...d.draft, enabled: v } })}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-small">
              <span>
                <span className="font-semibold">Start automatically on submit</span>
                <span className="block text-caption text-ink-muted">
                  Otherwise designers start it from the workbench.
                </span>
              </span>
              <Switch
                label="Auto on submit"
                checked={d.draft.autoOnSubmit}
                disabled={busy}
                onCheckedChange={(v) => void save({ draft: { ...d.draft, autoOnSubmit: v } })}
              />
            </label>
          </div>
          <p className="mb-2 text-small font-semibold">Per case type</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {d.caseTypes.map((ct) => (
              <li
                key={ct.code}
                className="flex items-center justify-between gap-2 rounded-card border border-border bg-surface-raised px-3 py-2 text-small"
              >
                <span>{ct.name}</span>
                <Switch
                  label={`AI for ${ct.name}`}
                  checked={!!d.draft.caseTypes[ct.code]}
                  disabled={busy || !d.draft.enabled}
                  onCheckedChange={(v) =>
                    void save({
                      draft: { ...d.draft, caseTypes: { ...d.draft.caseTypes, [ct.code]: v } },
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader
          title="Providers"
          description="Selected on the API with AI_DRAFT_PROVIDER. External AI crown design needs a contract and keys."
        />
        <ul className="divide-y divide-border">
          {d.providers.map((p) => (
            <li key={p.code} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.name}</p>
                <p className="text-caption text-ink-muted">{p.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {p.active ? <Badge tone="dark">Active</Badge> : null}
                <Badge
                  tone={
                    p.availability === 'AVAILABLE'
                      ? 'success'
                      : p.availability === 'PARTNER_REQUIRED'
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  {p.availability === 'PARTNER_REQUIRED'
                    ? 'Contract needed'
                    : p.availability === 'AVAILABLE'
                      ? 'Built in'
                      : 'Dev only'}
                </Badge>
                {p.docsUrl ? (
                  <a
                    href={p.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-caption"
                  >
                    Docs <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function QualityCard({
  q,
  busy,
  onSave,
}: {
  q: AdminAiOverview['quality'];
  busy: boolean;
  onSave: (q: AdminAiOverview['quality']) => void;
}) {
  const [v, setV] = useState(q);
  const bad = v.blockBelowScore > v.warnBelowScore;
  const dirty = JSON.stringify(v) !== JSON.stringify(q);
  return (
    <Card>
      <CardHeader
        title="Scan quality check"
        description="Every uploaded scan gets a 0–100 score with plain-English issues (holes, resolution, units, fragments)."
      />
      <div className="flex flex-col gap-3">
        <label className="flex items-center justify-between gap-4 text-small">
          <span className="font-semibold">Check scans after upload</span>
          <Switch
            label="Check after upload"
            checked={v.analyzeOnUpload}
            onCheckedChange={(x) => setV({ ...v, analyzeOnUpload: x })}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Warn below score" htmlFor="warn">
            <Input
              id="warn"
              type="number"
              min={0}
              max={100}
              value={v.warnBelowScore}
              onChange={(e) => setV({ ...v, warnBelowScore: Number(e.target.value) })}
            />
          </Field>
          <Field
            label="Too low below score"
            htmlFor="block"
            error={bad ? 'Must be at or below the warn score' : undefined}
          >
            <Input
              id="block"
              type="number"
              min={0}
              max={100}
              value={v.blockBelowScore}
              onChange={(e) => setV({ ...v, blockBelowScore: Number(e.target.value) })}
            />
          </Field>
        </div>
        <label className="flex items-center justify-between gap-4 text-small">
          <span>
            <span className="font-semibold">Stop submit when quality is too low</span>
            <span className="block text-caption text-ink-muted">
              Off: customers are warned but can still submit.
            </span>
          </span>
          <Switch
            label="Block submit"
            checked={v.blockSubmit}
            onCheckedChange={(x) => setV({ ...v, blockSubmit: x })}
          />
        </label>
        <label className="flex items-center justify-between gap-4 text-small">
          <span>
            <span className="font-semibold">Serious issues count as too low</span>
            <span className="block text-caption text-ink-muted">
              e.g. large holes or wrong units, whatever the score.
            </span>
          </span>
          <Switch
            label="Block on serious issues"
            checked={v.blockOnErrorIssues}
            onCheckedChange={(x) => setV({ ...v, blockOnErrorIssues: x })}
          />
        </label>
        <div>
          <Button disabled={busy || bad || !dirty} onClick={() => onSave(v)}>
            Save thresholds
          </Button>
        </div>
      </div>
    </Card>
  );
}
