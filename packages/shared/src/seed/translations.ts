/**
 * ar / fr / ru display text for the seeded catalogue (case types, tiers,
 * plans, Rx forms, reference lists). English stays in the normal columns;
 * these go into each row's `translations` JSON (see ../i18n). Admins can edit
 * them later in the admin console. Native-speaker review recommended.
 */
import type { TranslatedLocale, Translations } from '../i18n';
import { CASE_TYPE_SEEDS, UNSPECIFIED_CASE_TYPE_SEED } from './case-types';

type PerLocale = Record<TranslatedLocale, string>;
const L = (ar: string, fr: string, ru: string): PerLocale => ({ ar, fr, ru });

/** Build a Translations object from key -> per-locale strings. */
function build(entries: Record<string, PerLocale>): Translations {
  const out: Translations = { ar: {}, fr: {}, ru: {} };
  for (const [key, v] of Object.entries(entries)) {
    out.ar![key] = v.ar;
    out.fr![key] = v.fr;
    out.ru![key] = v.ru;
  }
  return out;
}

// ── Case types ────────────────────────────────────────────────────────

const CASE_TYPE_NAMES: Record<string, PerLocale> = {
  CROWN: L('تاج', 'Couronne', 'Коронка'),
  BRIDGE_UNIT: L('جسر (لكل وحدة)', 'Bridge (par élément)', 'Мостовидный протез (за единицу)'),
  INLAY_ONLAY: L(
    'حشوة داخلية / خارجية (Inlay / Onlay)',
    'Inlay / onlay',
    'Вкладка (inlay / onlay)',
  ),
  VENEER: L('قشرة تجميلية (فينير)', 'Facette', 'Винир'),
  IMPLANT_CROWN: L(
    'تاج على زرعة (قاعدة Ti-base جاهزة، مثبت بلولب)',
    'Couronne sur implant (Ti-base standard, transvissée)',
    'Коронка на импланте (стандартное Ti-основание, винтовая фиксация)',
  ),
  CUSTOM_ABUTMENT: L(
    'دعامة مخصصة + تاج',
    'Pilier personnalisé + couronne',
    'Индивидуальный абатмент + коронка',
  ),
  SURGICAL_GUIDE: L(
    'دليل جراحي (يشمل التخطيط)',
    'Guide chirurgical (planification incluse)',
    'Хирургический шаблон (включая планирование)',
  ),
  NIGHT_GUARD: L('واقي ليلي / جبيرة', 'Gouttière nocturne / occlusale', 'Ночная капа / сплинт'),
  DENTURE_ARCH: L(
    'طقم أسنان كامل (لكل فك)',
    'Prothèse complète (par arcade)',
    'Полный съёмный протез (на челюсть)',
  ),
  ALIGNER_CASE: L(
    'إعداد ومراحل التقويم الشفاف',
    'Set-up et séquençage d’aligneurs',
    'Сетап и стадирование элайнеров',
  ),
  SMILE_DESIGN: L(
    'تصميم الابتسامة / نموذج تجريبي',
    'Smile design / mock-up',
    'Дизайн улыбки / мокап',
  ),
  UNSPECIFIED: L('لم يُحدَّد بعد', 'Pas encore choisi', 'Ещё не выбрано'),
};

/** Input slot labels by slot code (same wording in every case type). */
const SLOT_LABELS: Record<string, PerLocale> = {
  prep: L('مسح الفك المحضَّر', 'Scan de l’arcade préparée', 'Скан препарированной челюсти'),
  opposing: L('مسح الفك المقابل', 'Scan de l’arcade antagoniste', 'Скан челюсти-антагониста'),
  bite: L('مسح العضة', 'Scan d’occlusion', 'Скан прикуса'),
  arch: L('مسح (مسوح) الفك', 'Scan(s) d’arcade', 'Скан(ы) челюсти'),
  cbct: L(
    'CBCT (مجلد DICOM أو ملف ZIP)',
    'CBCT (dossier DICOM ou ZIP)',
    'КЛКТ (папка DICOM или ZIP)',
  ),
  photos: L('الصور', 'Photos', 'Фотографии'),
  attachments: L('مرفقات أخرى', 'Autres pièces jointes', 'Другие вложения'),
  scan: L('ملف المسح', 'Fichier de scan', 'Файл скана'),
  other: L('مرفقات أخرى', 'Autres pièces jointes', 'Другие вложения'),
};

const SCAN_BODY_PREP = L(
  'مسح الفك مع جسم المسح (Scan body)',
  'Scan de l’arcade avec scan body',
  'Скан челюсти со скан-боди',
);

function caseTypeTranslations(c: {
  code: string;
  category: string;
  inputs: { code: string }[];
}): Translations {
  const entries: Record<string, PerLocale> = {};
  const name = CASE_TYPE_NAMES[c.code];
  if (name) entries.name = name;
  for (const slot of c.inputs) {
    const label =
      slot.code === 'prep' && c.category === 'IMPLANT' ? SCAN_BODY_PREP : SLOT_LABELS[slot.code];
    if (label) entries[`inputs.${slot.code}.label`] = label;
  }
  return build(entries);
}

/** Case type code -> translations (name + input slot labels). */
export const CASE_TYPE_TRANSLATIONS: Record<string, Translations> = Object.fromEntries(
  [...CASE_TYPE_SEEDS, UNSPECIFIED_CASE_TYPE_SEED].map((c) => [c.code, caseTypeTranslations(c)]),
);

// ── Turnaround tiers ──────────────────────────────────────────────────

export const TIER_TRANSLATIONS: Record<string, Translations> = {
  STANDARD: build({ name: L('قياسي (24 ساعة)', 'Standard (24 h)', 'Стандарт (24 ч)') }),
  EXPRESS: build({ name: L('سريع (8 ساعات)', 'Express (8 h)', 'Экспресс (8 ч)') }),
  RUSH: build({ name: L('عاجل (2–3 ساعات)', 'Urgent (2–3 h)', 'Срочно (2–3 ч)') }),
};

// ── Plans (perks: one per line, same order as English) ────────────────

const perks = (...lines: PerLocale[]): PerLocale =>
  L(
    lines.map((x) => x.ar).join('\n'),
    lines.map((x) => x.fr).join('\n'),
    lines.map((x) => x.ru).join('\n'),
  );

export const PLAN_TRANSLATIONS: Record<string, Translations> = {
  CLINIC_STARTER: build({
    name: L('العيادة – المبتدئة', 'Clinique Starter', 'Клиника Старт'),
    perks: perks(
      L('القياسي افتراضيًا', 'Standard par défaut', 'Стандарт по умолчанию'),
      L('ترقيتان عاجلتان مجانًا', '2 passages en urgent offerts', '2 бесплатных перевода в срочные'),
    ),
  }),
  CLINIC_PRO: build({
    name: L('العيادة – الاحترافية', 'Clinique Pro', 'Клиника Про'),
    perks: perks(
      L('السريع بسعر القياسي', 'Express au prix standard', 'Экспресс по цене стандарта'),
      L('5 ترقيات عاجلة', '5 passages en urgent', '5 переводов в срочные'),
    ),
  }),
  LAB_100: build({
    name: L('المختبر 100', 'Laboratoire 100', 'Лаборатория 100'),
    perks: perks(
      L('السريع افتراضيًا', 'Express par défaut', 'Экспресс по умолчанию'),
      L('أولوية في قائمة الانتظار', 'File prioritaire', 'Приоритетная очередь'),
      L('10 ترقيات عاجلة', '10 passages en urgent', '10 переводов в срочные'),
    ),
  }),
  LAB_300: build({
    name: L(
      'المختبر 300 / فريق مخصص',
      'Laboratoire 300 / équipe dédiée',
      'Лаборатория 300 / выделенная команда',
    ),
    perks: perks(
      L(
        'فريق مصممين مخصص بالاسم',
        'Équipe de designers attitrée',
        'Закреплённая команда дизайнеров',
      ),
      L(
        'إعدادات التصميم الخاصة بالمختبر',
        'Préréglages de design propres au laboratoire',
        'Собственные пресеты дизайна лаборатории',
      ),
      L(
        'العاجل خلال ساعات العمل المتاحة',
        'Urgent pendant les heures d’équipe',
        'Срочные заказы в рабочие часы команды',
      ),
    ),
  }),
  MEMBER_MONTHLY_PRO: build({
    name: L('العضوية الشهرية Pro', 'Pro mensuel', 'Про — ежемесячно'),
    perks: perks(
      L('خصم 10% على كل حالة', '10 % de remise sur chaque cas', 'Скидка 10% на каждый кейс'),
      L('إلغاء في أي وقت', 'Résiliable à tout moment', 'Отмена в любой момент'),
    ),
  }),
  MEMBER_HALF_YEARLY_PRO: build({
    name: L('العضوية نصف السنوية Pro', 'Pro semestriel', 'Про — на полгода'),
    perks: perks(
      L('خصم 15% على كل حالة', '15 % de remise sur chaque cas', 'Скидка 15% на каждый кейс'),
      L(
        'أفضل قيمة للعيادات المنتظمة',
        'Le meilleur rapport qualité-prix pour les cabinets réguliers',
        'Самый выгодный вариант для постоянных клиник',
      ),
    ),
  }),
};

// ── Rx forms ──────────────────────────────────────────────────────────

/** Every Rx field key used by defaultRxForm (labels, help, units, inline options). */
const RX_TEXT: Record<string, PerLocale> = {
  'shade.label': L('اللون (للعلم فقط)', 'Teinte (à titre indicatif)', 'Цвет (справочно)'),
  'material.label': L('المادة', 'Matériau', 'Материал'),
  'manufacturingMethod.label': L('طريقة التصنيع', 'Méthode de fabrication', 'Способ изготовления'),
  'notes.label': L('ملاحظات للمصمم', 'Notes pour le designer', 'Комментарии для дизайнера'),
  'notes.help': L(
    'لا تكتب أسماء المرضى — استخدم رقم الحالة.',
    'Pas de nom de patient — utilisez l’identifiant du cas.',
    'Без имён пациентов — используйте номер кейса.',
  ),
  'marginType.label': L('نوع الحافة', 'Type de limite', 'Тип уступа'),
  'marginType.options.CHAMFER': L('شطفة (Chamfer)', 'Congé', 'Скос (шамфер)'),
  'marginType.options.SHOULDER': L('كتف (Shoulder)', 'Épaulement', 'Уступ (плечо)'),
  'marginType.options.FEATHER': L('حافة ريشية', 'Limite en biseau fin', 'Перьевой край'),
  'marginType.options.KNIFE': L('حافة سكينية', 'Limite en lame de couteau', 'Ножевидный край'),
  'contactStrength.label': L(
    'قوة نقطة التماس',
    'Force du point de contact',
    'Сила контактного пункта',
  ),
  'contactStrength.options.LIGHT': L('خفيفة', 'Léger', 'Лёгкий'),
  'contactStrength.options.MEDIUM': L('متوسطة', 'Moyen', 'Средний'),
  'contactStrength.options.HEAVY': L('قوية', 'Fort', 'Плотный'),
  'occlusalContact.label': L('التماس الإطباقي', 'Contact occlusal', 'Окклюзионный контакт'),
  'occlusalContact.options.LIGHT': L('خفيف', 'Léger', 'Лёгкий'),
  'occlusalContact.options.MEDIUM': L('متوسط', 'Moyen', 'Средний'),
  'occlusalContact.options.OUT': L('خارج الإطباق', 'Hors occlusion', 'Вне окклюзии'),
  'cementGapMicrons.label': L('فراغ الإسمنت', 'Espace pour le ciment', 'Цементный зазор'),
  'cementGapMicrons.unit': L('ميكرومتر', 'µm', 'мкм'),
  'minThicknessMm.label': L('الحد الأدنى للسماكة', 'Épaisseur minimale', 'Минимальная толщина'),
  'minThicknessMm.unit': L('مم', 'mm', 'мм'),
  'implantSystem.label': L('نظام الزرعة', 'Système d’implant', 'Система имплантов'),
  'platform.label': L('المنصة / القطر', 'Plateforme / diamètre', 'Платформа / диаметр'),
  'scanBody.label': L('جسم المسح (Scan body)', 'Scan body', 'Скан-боди'),
  'retention.label': L('طريقة التثبيت', 'Rétention', 'Фиксация'),
  'retention.options.SCREW': L('مثبت بلولب', 'Transvissée', 'Винтовая'),
  'retention.options.CEMENT': L('مثبت بالإسمنت', 'Scellée', 'Цементная'),
  'arch.label': L('الفك', 'Arcade', 'Челюсть'),
  'arch.options.UPPER': L('العلوي', 'Maxillaire', 'Верхняя'),
  'arch.options.LOWER': L('السفلي', 'Mandibulaire', 'Нижняя'),
  'thicknessMm.label': L('السماكة', 'Épaisseur', 'Толщина'),
  'thicknessMm.unit': L('مم', 'mm', 'мм'),
  'hardness.label': L('صلب / لين', 'Dur / souple', 'Жёсткая / мягкая'),
  'hardness.options.HARD': L('صلب', 'Dur', 'Жёсткая'),
  'hardness.options.SOFT': L('لين', 'Souple', 'Мягкая'),
  'hardness.options.DUAL': L('مزدوج الطبقات', 'Double couche', 'Двухслойная'),
};

/**
 * Rx text for one form: only the keys of fields it actually has (field key is
 * the part before the first dot).
 */
export function rxFormTranslations(fieldKeys: readonly string[]): Translations {
  const keys = new Set(fieldKeys);
  return build(
    Object.fromEntries(Object.entries(RX_TEXT).filter(([k]) => keys.has(k.split('.')[0]!))),
  );
}

/** All Rx text keyed '<fieldKey>.label' etc. (superset for every default form). */
export const RX_FORM_TRANSLATIONS: Translations = build(RX_TEXT);

// ── Reference lists (key `${listCode}.${code}`) ───────────────────────

const REF: Record<string, PerLocale> = {
  'ORG_TYPE.CLINIC': L('عيادة', 'Cabinet dentaire', 'Клиника'),
  'ORG_TYPE.LAB': L('مختبر', 'Laboratoire', 'Лаборатория'),
  'ORG_TYPE.INDIVIDUAL': L('ممارس مستقل', 'Praticien indépendant', 'Частнопрактикующий врач'),
  'ORG_TYPE.OTHER': L('أخرى', 'Autre', 'Другое'),
  'ORG_TYPE.INTERNAL': L('المنصة (داخلي)', 'Plateforme (interne)', 'Платформа (внутренняя)'),
  'MANUFACTURING_METHOD.MILL': L('التفريز', 'Usinage', 'Фрезерование'),
  'MANUFACTURING_METHOD.PRINT': L('الطباعة ثلاثية الأبعاد', 'Impression 3D', '3D-печать'),
  'MATERIAL.ZIRCONIA': L('زركونيا', 'Zircone', 'Диоксид циркония'),
  'MATERIAL.LITHIUM_DISILICATE': L(
    'ثنائي سيليكات الليثيوم',
    'Disilicate de lithium',
    'Дисиликат лития',
  ),
  'MATERIAL.PMMA': L('PMMA (مؤقت)', 'PMMA (provisoire)', 'ПММА (временная)'),
  'MATERIAL.PRINTED_RESIN': L(
    'راتنج دائم مطبوع',
    'Résine définitive imprimée',
    'Печатный постоянный полимер',
  ),
  'MATERIAL.COMPOSITE': L('كومبوزيت', 'Composite', 'Композит'),
  'MATERIAL.METAL': L('معدن / PFM', 'Métal / céramo-métallique', 'Металл / металлокерамика'),
  'HOLD_REASON.MISSING_SCAN': L('المسح مفقود', 'Scan manquant', 'Нет скана'),
  'HOLD_REASON.POOR_SCAN': L(
    'جودة المسح منخفضة جدًا',
    'Qualité du scan insuffisante',
    'Слишком низкое качество скана',
  ),
  'HOLD_REASON.MARGIN_UNCLEAR': L(
    'الحافة غير واضحة',
    'Limite non visible',
    'Граница препарирования не видна',
  ),
  'HOLD_REASON.RX_INCOMPLETE': L(
    'الوصفة غير مكتملة',
    'Prescription incomplète',
    'Рецепт заполнен не полностью',
  ),
  'HOLD_REASON.CLARIFICATION': L('يلزم توضيح', 'Précision nécessaire', 'Нужно уточнение'),
  'QC_FAIL_REASON.MARGIN': L('الحافة', 'Limite', 'Граница'),
  'QC_FAIL_REASON.CONTACTS': L('نقاط التماس', 'Points de contact', 'Контактные пункты'),
  'QC_FAIL_REASON.OCCLUSION': L('الإطباق', 'Occlusion', 'Окклюзия'),
  'QC_FAIL_REASON.THICKNESS': L('الحد الأدنى للسماكة', 'Épaisseur minimale', 'Минимальная толщина'),
  'QC_FAIL_REASON.ANATOMY': L(
    'التشريح / الجماليات',
    'Anatomie / esthétique',
    'Анатомия / эстетика',
  ),
  'QC_FAIL_REASON.RX_MISMATCH': L(
    'لا يطابق الوصفة',
    'Non conforme à la prescription',
    'Не соответствует рецепту',
  ),
  'TOOTH_ROLE.PREP': L('سن محضَّر', 'Dent préparée', 'Препарированный зуб'),
  'TOOTH_ROLE.PONTIC': L('سن وسيط (Pontic)', 'Intermédiaire de bridge', 'Промежуточная часть'),
  'TOOTH_ROLE.IMPLANT': L('موضع الزرعة', 'Site implantaire', 'Место импланта'),
  'TOOTH_ROLE.ABUTMENT': L('دعامة', 'Pilier', 'Опорный зуб'),
};

/** `${listCode}.${code}` -> translations ({label}). */
export const REFERENCE_LIST_TRANSLATIONS: Record<string, Translations> = Object.fromEntries(
  Object.entries(REF).map(([k, v]) => [k, build({ label: v })]),
);
