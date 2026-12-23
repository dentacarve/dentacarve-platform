import type { Locale } from './config';

/**
 * Translations of the default QC checklist labels (packages/shared/src/seed/qc-checklists.ts).
 * Keyed by the default English label, so a label an admin rewrote is shown as written.
 */
const LABELS: Record<string, Partial<Record<Locale, string>>> = {
  'Anatomy and emergence profile acceptable': {
    ar: 'التشريح وبروفايل البزوغ مقبولان',
    fr: 'Anatomie et profil d’émergence acceptables',
    ru: 'Анатомия и профиль прорезывания приемлемы',
  },
  'Borders / extensions correct': {
    ar: 'الحواف والامتدادات صحيحة',
    fr: 'Bords / extensions corrects',
    ru: 'Границы и протяжённость верные',
  },
  'Design matches the prescription (material, shade, type)': {
    ar: 'التصميم يطابق الوصفة (المادة، اللون، النوع)',
    fr: 'Le design correspond à la prescription (matériau, teinte, type)',
    ru: 'Дизайн соответствует назначению (материал, цвет, тип)',
  },
  'Guide seats fully, inspection windows present': {
    ar: 'الدليل يستقر بالكامل ونوافذ الفحص موجودة',
    fr: 'Le guide s’assoit complètement, fenêtres de contrôle présentes',
    ru: 'Шаблон садится полностью, смотровые окна есть',
  },
  'Guide thickness and rigidity adequate': {
    ar: 'سماكة الدليل وصلابته كافيتان',
    fr: 'Épaisseur et rigidité du guide suffisantes',
    ru: 'Толщина и жёсткость шаблона достаточны',
  },
  'Margin line follows the prep, no gaps or overhangs': {
    ar: 'خط الحافة يتبع التحضير، بلا فجوات أو بروزات',
    fr: 'La limite suit la préparation, sans espace ni débord',
    ru: 'Граница повторяет препарирование, без зазоров и нависаний',
  },
  'Minimum material thickness respected': {
    ar: 'الحد الأدنى لسماكة المادة محترم',
    fr: 'Épaisseur minimale du matériau respectée',
    ru: 'Минимальная толщина материала соблюдена',
  },
  'Minimum thickness respected': {
    ar: 'الحد الأدنى للسماكة محترم',
    fr: 'Épaisseur minimale respectée',
    ru: 'Минимальная толщина соблюдена',
  },
  'Occlusion / vertical dimension checked': {
    ar: 'تم فحص الإطباق والبعد العمودي',
    fr: 'Occlusion / dimension verticale vérifiées',
    ru: 'Окклюзия и высота прикуса проверены',
  },
  'Occlusion checked against the antagonist': {
    ar: 'تم فحص الإطباق مقابل الفك المقابل',
    fr: 'Occlusion vérifiée avec l’antagoniste',
    ru: 'Окклюзия проверена по антагонисту',
  },
  'Output files named and complete': {
    ar: 'ملفات الإخراج مسماة وكاملة',
    fr: 'Fichiers de sortie nommés et complets',
    ru: 'Выходные файлы названы правильно и полные',
  },
  'Proximal contacts present and within tolerance': {
    ar: 'نقاط التماس الجانبية موجودة وضمن الحدود',
    fr: 'Points de contact proximaux présents et dans la tolérance',
    ru: 'Апроксимальные контакты есть и в допуске',
  },
  'Sleeve positions match the implant plan': {
    ar: 'مواضع الأكمام تطابق خطة الزرع',
    fr: 'Positions des douilles conformes au plan implantaire',
    ru: 'Положение втулок соответствует плану имплантации',
  },
  'Staging and movements plausible': {
    ar: 'المراحل والحركات معقولة',
    fr: 'Étapes et mouvements plausibles',
    ru: 'Этапы и перемещения правдоподобны',
  },
};

export function checklistLabel(label: string, locale: Locale): string {
  return LABELS[label]?.[locale] ?? label;
}
