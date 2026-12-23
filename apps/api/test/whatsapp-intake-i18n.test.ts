import { APP_LOCALES, placeholdersOf } from '@dd/shared';
import { describe, expect, it } from 'vitest';
import { clinicQuestion } from '../src/modules/whatsapp/clinic-choice';
import { INTAKE_STRINGS, reasonText, t } from '../src/modules/whatsapp/intake-i18n';

describe('WhatsApp intake replies i18n', () => {
  const keys = Object.keys(INTAKE_STRINGS.en) as (keyof typeof INTAKE_STRINGS.en)[];

  it('every key exists in every language with the same placeholders', () => {
    for (const l of APP_LOCALES)
      for (const k of keys) {
        const s = INTAKE_STRINGS[l][k];
        expect(s, `${l}.${k}`).toBeTruthy();
        expect(placeholdersOf(s), `${l}.${k}`).toEqual(placeholdersOf(INTAKE_STRINGS.en[k]));
      }
  });

  it('renders a French draft reply', () => {
    const msg = t('fr', 'addedNote', { ref: 'DC-1001', where: '', link: 'https://x/app/cases/1' });
    expect(msg).toBe(
      'Note ajoutée au brouillon DC-1001. Finalisez votre commande : https://x/app/cases/1',
    );
  });

  it('falls back to English for unknown locales and keeps English byte-identical', () => {
    expect(t('pt', 'clinicChosen', { clinic: 'Alpha' })).toBe(
      'OK, Alpha. Send your scans as documents with a note, e.g. "crown 36".',
    );
    expect(clinicQuestion(['A', 'B', 'C'], 30)).toBe(
      'Which clinic is this for? Reply 1, 2 or 3:\n1. A\n2. B\n3. C\nWe\'ll hold what you sent for 30 min. Next time you can start with e.g. "clinic 2 crown 36".',
    );
  });

  it('localizes the clinic question and known file reasons', () => {
    expect(clinicQuestion(['A', 'B'], 30, true, 'ru')).toContain('1 или 2');
    expect(reasonText('fr', 'it is too large')).toBe('il est trop volumineux');
    expect(reasonText('fr', 'some sniff reason')).toBe('some sniff reason');
  });
});
