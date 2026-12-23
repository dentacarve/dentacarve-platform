/**
 * Summary header for the merged Cases dashboard (pure, unit-tested):
 * counts by stage and the "needs your action" call-outs.
 */
import { caseAction, caseMatchesFilter } from '@dd/shared';
import { t } from '../../i18n/core';

export interface CasesSummary {
  active: number;
  inDesign: number;
  toApprove: number;
  toPay: number;
  done: number;
  /** Designs waiting for the customer's approval (PREVIEW_READY). */
  awaitingApproval: number;
  /** Cases on hold waiting for information from the customer. */
  needsInfo: number;
}

export function summarizeCases(items: readonly { status: string }[]): CasesSummary {
  const s: CasesSummary = {
    active: 0,
    inDesign: 0,
    toApprove: 0,
    toPay: 0,
    done: 0,
    awaitingApproval: 0,
    needsInfo: 0,
  };
  for (const { status } of items) {
    if (caseMatchesFilter(status, 'done')) s.done++;
    else if (caseMatchesFilter(status, 'active')) s.active++;
    if (caseMatchesFilter(status, 'review')) s.toApprove++;
    const action = caseAction(status);
    if (action === 'review') s.awaitingApproval++;
    else if (action === 'pay') s.toPay++;
    else if (action === 'info') s.needsInfo++;
    if (
      status === 'IN_DESIGN' ||
      status === 'ASSIGNED' ||
      status === 'IN_QC' ||
      status === 'REVISION_REQUESTED'
    )
      s.inDesign++;
  }
  return s;
}

export interface ActionCallout {
  key: 'approve' | 'pay' | 'info';
  text: string;
}

/** "2 designs waiting for your approval" etc., most urgent first. */
export function actionCallouts(s: CasesSummary): ActionCallout[] {
  const out: ActionCallout[] = [];
  if (s.awaitingApproval > 0)
    out.push({
      key: 'approve',
      text: t(
        s.awaitingApproval === 1 ? 'cases.callouts.approveOne' : 'cases.callouts.approveMany',
        {
          count: s.awaitingApproval,
        },
      ),
    });
  if (s.toPay > 0)
    out.push({
      key: 'pay',
      text: t(s.toPay === 1 ? 'cases.callouts.payOne' : 'cases.callouts.payMany', {
        count: s.toPay,
      }),
    });
  if (s.needsInfo > 0)
    out.push({
      key: 'info',
      text: t(s.needsInfo === 1 ? 'cases.callouts.infoOne' : 'cases.callouts.infoMany', {
        count: s.needsInfo,
      }),
    });
  return out;
}
