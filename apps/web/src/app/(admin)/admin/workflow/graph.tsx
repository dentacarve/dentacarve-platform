'use client';
import { palette } from '@dd/design-tokens';
import type { WorkflowDefinition } from '@dd/shared';
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo } from 'react';

const COLUMNS = [
  'draft',
  'intake',
  'production',
  'review',
  'payment',
  'done',
  'cancelled',
] as const;
const FILL: Record<string, string> = {
  draft: palette.raisedCard,
  intake: palette.card,
  production: palette.lime200,
  review: palette.lime300,
  payment: palette.warningBg,
  done: palette.successBg,
  cancelled: palette.dangerBg,
};

export function WorkflowGraph({
  def,
  editable,
  selectedEdge,
  onSelectEdge,
  onConnect,
}: {
  def: WorkflowDefinition;
  editable: boolean;
  selectedEdge: string | null;
  onSelectEdge: (id: string | null) => void;
  onConnect: (c: Connection) => void;
}) {
  const disabledSteps = new Set(def.steps.filter((s) => !s.enabled).map((s) => s.code));
  const nodes: Node[] = useMemo(() => {
    const perCol: Record<string, number> = {};
    return def.statuses.map((s) => {
      const col = COLUMNS.indexOf(s.category);
      const row = (perCol[s.category] = (perCol[s.category] ?? -1) + 1);
      const off = s.step ? disabledSteps.has(s.step) : false;
      return {
        id: s.code,
        position: { x: col * 190, y: row * 70 },
        data: { label: s.label },
        draggable: true,
        connectable: editable,
        style: {
          background: FILL[s.category],
          color: palette.ink,
          border: `${s.code === def.initialStatus ? 2 : 1}px solid ${s.code === def.initialStatus ? palette.forest700 : palette.border}`,
          borderRadius: 14,
          fontSize: 13,
          fontWeight: 600,
          width: 160,
          padding: '8px 10px',
          opacity: off ? 0.45 : 1,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, editable]);
  const edges: Edge[] = def.transitions.map((t) => {
    const id = `${t.from}->${t.to}`;
    const sel = id === selectedEdge;
    const stroke = sel ? palette.lime500 : t.system ? palette.mutedOnLight : palette.forest700;
    return {
      id,
      source: t.from,
      target: t.to,
      animated: t.system,
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke },
      style: {
        stroke,
        strokeOpacity: sel ? 1 : 0.55,
        strokeWidth: sel ? 3 : 1.2,
        strokeDasharray: t.requiresReason ? '5 4' : undefined,
      },
    };
  });
  return (
    <div
      className="h-[460px] w-full overflow-hidden rounded-card border border-border bg-surface-raised"
      data-testid="workflow-graph"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.04 }}
        nodesConnectable={editable}
        onConnect={onConnect}
        onEdgeClick={(_, e) => onSelectEdge(e.id)}
        onPaneClick={() => onSelectEdge(null)}
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
      >
        <Background color={palette.border} gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
