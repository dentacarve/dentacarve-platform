import type { ManualContent } from '../types';
import { ops } from './admin-ops';
import { setup } from './admin-setup';

/** Admin manual: two halves written separately, merged here. */
export const content: ManualContent = {
  intro: ops.intro,
  sections: { ...ops.sections, ...setup.sections },
  common: { ...setup.common, ...ops.common },
  screens: { ...ops.screens, ...setup.screens },
};
