import type { ManualContent } from '../types';
import { app } from './dentist-app';
import { web } from './dentist-web';

/** Dentist manual: phone app and clinic website written separately, merged here. */
export const content: ManualContent = {
  intro: app.intro,
  sections: { ...web.sections, ...app.sections },
  common: { ...web.common, ...app.common },
  screens: { ...app.screens, ...web.screens },
};
