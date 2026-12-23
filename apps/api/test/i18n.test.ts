/**
 * Languages (en / ar / fr / ru): notification templates, the request locale
 * resolver, the translations helpers, error-message localisation, WhatsApp
 * per-language template choice and the localized e-mail layouts.
 */
import {
  APP_LOCALES,
  CASE_TYPE_SEEDS,
  CASE_TYPE_TRANSLATIONS,
  DEFAULT_WORKFLOW,
  localizedStatusLabel,
  localizeFields,
  localizeInputSlots,
  localizeRxForm,
  MEMBERSHIP_PLAN_SEEDS,
  parseAcceptLanguage,
  placeholdersOf,
  PLAN_SEEDS,
  PLAN_TRANSLATIONS,
  readTranslations,
  resolveLocale,
  STATUS_LABEL_TRANSLATIONS,
  TIER_SEEDS,
  TIER_TRANSLATIONS,
  TRANSLATED_LOCALES,
  translatePerks,
  translateText,
} from '@dd/shared';
import { describe, expect, it } from 'vitest';
import { API_MESSAGES, GENERIC_ERROR_MESSAGES } from '../src/common/i18n/api-messages';
import { localizeErrorMessage, matchApiMessage } from '../src/common/i18n/localize-error';
import { currentLocale, requestContext } from '../src/common/request-context';
import { otpEmail } from '../src/infra/otp/otp-email';
import { emailHtml } from '../src/modules/notifications/email-layout';
import {
  NotificationsService,
  whatsappTemplateChoices,
} from '../src/modules/notifications/notifications.service';
import { localizedDefault, NOTIFICATION_TEMPLATES } from '../src/modules/notifications/templates';
import {
  EMAIL_LAYOUT_STRINGS,
  OTP_EMAIL_STRINGS,
  TEMPLATE_TRANSLATIONS,
} from '../src/modules/notifications/templates.i18n';

describe('notification templates', () => {
  it('every built-in template has ar / fr / ru with identical placeholders', () => {
    for (const def of NOTIFICATION_TEMPLATES)
      for (const l of TRANSLATED_LOCALES) {
        const tr = TEMPLATE_TRANSLATIONS[l][def.eventCode];
        expect(tr, `${def.eventCode} ${l}`).toBeDefined();
        expect(placeholdersOf(tr!.title), `${def.eventCode} ${l} title`).toEqual(
          placeholdersOf(def.title),
        );
        expect(placeholdersOf(tr!.body), `${def.eventCode} ${l} body`).toEqual(
          placeholdersOf(def.body),
        );
        expect(tr!.title.trim()).not.toBe('');
        expect(tr!.body.trim()).not.toBe('');
      }
  });

  it('has no translations for unknown events', () => {
    const known = new Set(NOTIFICATION_TEMPLATES.map((t) => t.eventCode));
    for (const l of TRANSLATED_LOCALES)
      for (const code of Object.keys(TEMPLATE_TRANSLATIONS[l])) expect(known).toContain(code);
  });

  it('localizedDefault falls back to English', () => {
    const def = NOTIFICATION_TEMPLATES.find((t) => t.eventCode === 'CASE_SUBMITTED')!;
    expect(localizedDefault(def, 'en').title).toBe(def.title);
    expect(localizedDefault(def, 'de').title).toBe(def.title);
    expect(localizedDefault(def, 'fr-CA').title).toBe(
      TEMPLATE_TRANSLATIONS.fr.CASE_SUBMITTED!.title,
    );
  });

  it('layout and OTP strings exist in all languages with the same placeholders', () => {
    for (const l of APP_LOCALES) {
      for (const k of ['footer', 'manage'] as const)
        expect(placeholdersOf(EMAIL_LAYOUT_STRINGS[l][k])).toEqual(
          placeholdersOf(EMAIL_LAYOUT_STRINGS.en[k]),
        );
      for (const k of ['subject', 'intro', 'expires', 'ignore'] as const)
        expect(placeholdersOf(OTP_EMAIL_STRINGS[l][k])).toEqual(
          placeholdersOf(OTP_EMAIL_STRINGS.en[k]),
        );
    }
  });
});

describe('NotificationsService.render (language precedence)', () => {
  type Row = {
    locale: string;
    subject: string | null;
    body: string;
    active: boolean;
    version: number;
  };
  const svc = (rows: Row[]) =>
    new NotificationsService(
      {
        notificationTemplate: {
          findMany: async ({ where }: { where: { locale: { in: string[] } } }) =>
            rows.filter((r) => where.locale.in.includes(r.locale)),
        },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      { get: async () => ({ productName: 'DentaCarve' }) } as never,
    );
  const vars = { caseRef: 'DF-1', caseType: 'Crown' };

  it('built-in Arabic text when there is no override', async () => {
    const r = await svc([]).render('CASE_SUBMITTED', 'IN_APP', vars, 'ar');
    expect(r!.title).toBe(
      TEMPLATE_TRANSLATIONS.ar.CASE_SUBMITTED!.title.replace('{caseRef}', 'DF-1'),
    );
    expect(r!.locale).toBe('ar');
  });

  it('own-language override wins; English override does not replace a translation', async () => {
    const en = { locale: 'en', subject: 'EN custom', body: 'EN body', active: true, version: 2 };
    const fr = { locale: 'fr', subject: 'FR {caseRef}', body: 'FR body', active: true, version: 1 };
    expect((await svc([en, fr]).render('CASE_SUBMITTED', 'IN_APP', vars, 'fr'))!.title).toBe(
      'FR DF-1',
    );
    const ru = await svc([en]).render('CASE_SUBMITTED', 'IN_APP', vars, 'ru');
    expect(ru!.title).toContain('DF-1');
    expect(ru!.title).not.toBe('EN custom');
    expect((await svc([en]).render('CASE_SUBMITTED', 'IN_APP', vars, 'en'))!.title).toBe(
      'EN custom',
    );
  });

  it('switched off in English mutes languages without their own row', async () => {
    const off = { locale: 'en', subject: null, body: 'x', active: false, version: 1 };
    expect(await svc([off]).render('CASE_SUBMITTED', 'IN_APP', vars, 'ar')).toBeNull();
    const arOn = { locale: 'ar', subject: null, body: 'ع {caseRef}', active: true, version: 1 };
    expect((await svc([off, arOn]).render('CASE_SUBMITTED', 'IN_APP', vars, 'ar'))!.body).toBe(
      'ع DF-1',
    );
  });
});

describe('locale resolver', () => {
  it('user locale > Accept-Language > en', () => {
    expect(resolveLocale({ userLocale: 'ar', acceptLanguage: 'fr' })).toBe('ar');
    expect(resolveLocale({ userLocale: null, acceptLanguage: 'fr-FR,fr;q=0.9' })).toBe('fr');
    expect(resolveLocale({ userLocale: 'de', acceptLanguage: 'ru' })).toBe('ru');
    expect(resolveLocale({})).toBe('en');
  });

  it('parses Accept-Language with q weights', () => {
    expect(parseAcceptLanguage('de-DE,de;q=0.9,ru;q=0.8,en;q=0.7')).toBe('ru');
    expect(parseAcceptLanguage('en;q=0.5, ar;q=0.9')).toBe('ar');
    expect(parseAcceptLanguage('de, *;q=0.1')).toBeNull();
    expect(parseAcceptLanguage(undefined)).toBeNull();
  });

  it('currentLocale reads the request context', () => {
    expect(currentLocale()).toBe('en');
    requestContext.run({ requestId: 'r1', acceptLanguage: 'ru-RU' }, () =>
      expect(currentLocale()).toBe('ru'),
    );
    requestContext.run({ requestId: 'r2', acceptLanguage: 'ru', userLocale: 'fr' }, () =>
      expect(currentLocale()).toBe('fr'),
    );
  });
});

describe('translations helpers', () => {
  const tr = { ar: { name: 'تاج', 'inputs.prep.label': 'مسح التحضير' }, fr: { name: '' } };

  it('translateText falls back to English', () => {
    expect(translateText(tr, 'ar', 'name', 'Crown')).toBe('تاج');
    expect(translateText(tr, 'fr', 'name', 'Crown')).toBe('Crown'); // blank = untranslated
    expect(translateText(tr, 'ru', 'name', 'Crown')).toBe('Crown');
    expect(translateText(tr, 'en', 'name', 'Crown')).toBe('Crown');
    expect(translateText(null, 'ar', 'name', 'Crown')).toBe('Crown');
    expect(translateText('garbage', 'ar', 'name', 'Crown')).toBe('Crown');
  });

  it('readTranslations drops bad shapes and unknown languages', () => {
    expect(readTranslations({ ar: { a: 'x', b: 3 }, de: { a: 'y' }, fr: [] })).toEqual({
      ar: { a: 'x' },
    });
  });

  it('localizeFields / input slots / perks', () => {
    expect(localizeFields({ name: 'Crown', translations: tr }, 'ar', ['name']).name).toBe('تاج');
    expect(localizeFields({ name: 'Crown', translations: tr }, 'ru', ['name']).name).toBe('Crown');
    const slots = localizeInputSlots(
      [
        { code: 'prep', label: 'Prep scan' },
        { code: 'bite', label: 'Bite' },
      ],
      tr,
      'ar',
    );
    expect(slots.map((s) => s.label)).toEqual(['مسح التحضير', 'Bite']);
    expect(translatePerks({ fr: { perks: 'Un\nDeux' } }, 'fr', ['One', 'Two'])).toEqual([
      'Un',
      'Deux',
    ]);
    expect(translatePerks({}, 'fr', ['One'])).toEqual(['One']);
  });

  it('localizeRxForm translates text but keeps keys and values', () => {
    const form = {
      version: 1,
      fields: [
        {
          key: 'material',
          label: 'Material',
          help: 'Pick one',
          options: [
            { value: 'ZIRCONIA', label: 'Zirconia' },
            { value: 'EMAX', label: 'e.max' },
          ],
        },
      ],
    };
    const out = localizeRxForm(
      form,
      { fr: { 'material.label': 'Matériau', 'material.options.ZIRCONIA': 'Zircone' } },
      'fr',
    );
    expect(out.fields[0]!.label).toBe('Matériau');
    expect(out.fields[0]!.help).toBe('Pick one');
    expect(out.fields[0]!.options!.map((o) => [o.value, o.label])).toEqual([
      ['ZIRCONIA', 'Zircone'],
      ['EMAX', 'e.max'],
    ]);
    expect(localizeRxForm(form, null, 'fr')).toBe(form);
  });

  it('seed translations cover every seeded case type, tier, plan and status', () => {
    for (const c of CASE_TYPE_SEEDS)
      for (const l of TRANSLATED_LOCALES)
        expect(CASE_TYPE_TRANSLATIONS[c.code]?.[l]?.name, `${c.code} ${l}`).toBeTruthy();
    for (const t of TIER_SEEDS)
      for (const l of TRANSLATED_LOCALES)
        expect(TIER_TRANSLATIONS[t.code]?.[l]?.name, `${t.code} ${l}`).toBeTruthy();
    for (const p of [...PLAN_SEEDS, ...MEMBERSHIP_PLAN_SEEDS])
      for (const l of TRANSLATED_LOCALES)
        expect(PLAN_TRANSLATIONS[p.code]?.[l]?.name, `${p.code} ${l}`).toBeTruthy();
    for (const s of DEFAULT_WORKFLOW.statuses)
      for (const l of TRANSLATED_LOCALES)
        expect(STATUS_LABEL_TRANSLATIONS[l][s.code], `${s.code} ${l}`).toBeTruthy();
    expect(localizedStatusLabel('SUBMITTED', 'xx')).toBe(localizedStatusLabel('SUBMITTED', 'en'));
  });
});

describe('API error messages', () => {
  it('catalogue: unique keys, all languages, same placeholders', () => {
    const keys = new Set<string>();
    for (const m of API_MESSAGES) {
      expect(keys.has(m.key), m.key).toBe(false);
      keys.add(m.key);
      for (const l of TRANSLATED_LOCALES) {
        expect(m[l].trim(), `${m.key} ${l}`).not.toBe('');
        expect(placeholdersOf(m[l]), `${m.key} ${l}`).toEqual(placeholdersOf(m.en));
      }
    }
    for (const byLocale of Object.values(GENERIC_ERROR_MESSAGES))
      for (const l of APP_LOCALES) expect(byLocale[l]).toBeTruthy();
  });

  it('maps the thrown English to a key + params and renders the caller language', () => {
    const en = 'Invalid code. 2 attempt(s) remaining.';
    const hit = matchApiMessage(en);
    expect(hit?.params).toEqual(expect.objectContaining({ remaining: '2' }));
    expect(localizeErrorMessage('OTP_INVALID', en, 'en')).toEqual(
      expect.objectContaining({ message: en, messageKey: hit!.key }),
    );
    const ru = localizeErrorMessage('OTP_INVALID', en, 'ru');
    expect(ru.message).not.toBe(en);
    expect(ru.message).toContain('2');
    expect(ru.messageKey).toBe(hit!.key);
  });

  it('unknown messages: English as is, other languages get the generic text for the code', () => {
    const msg = 'Something very specific happened';
    expect(localizeErrorMessage('CONFLICT', msg, 'en')).toEqual({ message: msg });
    expect(localizeErrorMessage('CONFLICT', msg, 'fr').message).toBe(
      GENERIC_ERROR_MESSAGES.CONFLICT.fr,
    );
  });
});

describe('WhatsApp per-language templates', () => {
  const m = {
    templateName: 'case_received',
    language: 'en',
    byLocale: { ar: { language: 'ar' }, fr: { language: 'fr', templateName: 'case_recu' } },
  };
  it('user language first, then the default as a fallback', () => {
    expect(whatsappTemplateChoices(m, 'ar')).toEqual([
      { templateName: 'case_received', language: 'ar' },
      { templateName: 'case_received', language: 'en' },
    ]);
    expect(whatsappTemplateChoices(m, 'fr')[0]).toEqual({
      templateName: 'case_recu',
      language: 'fr',
    });
    expect(whatsappTemplateChoices(m, 'ru')).toEqual([
      { templateName: 'case_received', language: 'en' },
    ]);
    expect(whatsappTemplateChoices(m, 'en')).toHaveLength(1);
  });
});

describe('e-mail layouts', () => {
  it('Arabic e-mails are right-to-left; others left-to-right', () => {
    const ar = emailHtml({
      title: 'عنوان',
      body: 'a\n\nb <x>',
      locale: 'ar',
      productName: 'DentaCarve',
    });
    expect(ar).toContain('dir="rtl"');
    expect(ar).toContain('lang="ar"');
    expect(ar).toContain('&lt;x&gt;');
    expect(emailHtml({ title: 't', body: 'b', locale: 'fr', productName: 'D' })).toContain(
      'dir="ltr"',
    );
  });

  it('OTP e-mail in the user language keeps the code', () => {
    const ru = otpEmail('123456', 10, 'ru');
    expect(ru.subject).toContain('123456');
    expect(ru.text).toContain('10');
    expect(otpEmail('123456', 10, 'ar').html).toContain('dir="rtl"');
    expect(otpEmail('123456', 10).subject).toBe('123456 is your DentaCarve code');
  });
});
