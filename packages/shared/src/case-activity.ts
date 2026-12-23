/**
 * What happened on a case (AuditLog.action) as the dentist sees it in the case
 * "Activity" list. Only these actions are shown to customers: internal steps
 * (quality check, internal notes, chat moderation, deadlines) stay staff-only.
 */
type Lang = 'en' | 'ar' | 'fr' | 'ru';
type Labels = Record<Lang, string>;
const L = (en: string, ar: string, fr: string, ru: string): Labels => ({ en, ar, fr, ru });

const ACTIVITY: Record<string, Labels> = {
  'case.created': L('Case created', 'تم إنشاء الحالة', 'Cas créé', 'Работа создана'),
  'case.updated': L(
    'Case details updated',
    'تم تحديث تفاصيل الحالة',
    'Détails du cas mis à jour',
    'Данные работы обновлены',
  ),
  'file.uploaded': L('File uploaded', 'تم رفع ملف', 'Fichier envoyé', 'Файл загружен'),
  'file.deleted': L('File removed', 'تم حذف ملف', 'Fichier supprimé', 'Файл удалён'),
  'case.assigned': L(
    'Designer assigned',
    'تم تعيين مصمم',
    'Designer attribué',
    'Назначен дизайнер',
  ),
  'case.reassigned': L(
    'New designer assigned',
    'تم تعيين مصمم جديد',
    'Nouveau designer attribué',
    'Назначен новый дизайнер',
  ),
  'case.design_version.submitted': L(
    'Design sent',
    'تم إرسال التصميم',
    'Design envoyé',
    'Дизайн отправлен',
  ),
  'case.note.added': L('Note added', 'تمت إضافة ملاحظة', 'Note ajoutée', 'Добавлена заметка'),
  'case.changes_requested': L(
    'Changes requested',
    'تم طلب تعديلات',
    'Modifications demandées',
    'Запрошены правки',
  ),
  'case.approved': L('Design approved', 'تم اعتماد التصميم', 'Design approuvé', 'Дизайн утверждён'),
  'credits.consumed': L(
    'Paid with credits',
    'تم الدفع بالأرصدة',
    'Payé avec des crédits',
    'Оплачено кредитами',
  ),
  'file.download_link.issued': L(
    'File downloaded',
    'تم تنزيل ملف',
    'Fichier téléchargé',
    'Файл скачан',
  ),
  'case.bundle.downloaded': L(
    'All files downloaded',
    'تم تنزيل كل الملفات',
    'Tous les fichiers téléchargés',
    'Все файлы скачаны',
  ),
};

/** Whether the dentist's clinic may see this action in the case Activity list. */
export function isCustomerActivity(action: string): boolean {
  return action in ACTIVITY;
}

/** The action in the reader's language; null for actions without a customer wording. */
export function caseActivityLabel(action: string, locale: string): string | null {
  const a = ACTIVITY[action];
  return a ? a[(locale in a ? locale : 'en') as Lang] : null;
}
