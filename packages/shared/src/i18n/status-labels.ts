/**
 * Customer-facing case status labels in ar / fr / ru. Same wording as the
 * mobile dictionaries (apps/mobile/src/i18n/locales/<l>/common.ts → status)
 * so app, web and server-rendered text agree. English comes from the default
 * workflow (customerStatusLabel).
 */
import { customerStatusLabel } from '../customer/status';
import { matchAppLocale, type TranslatedLocale } from './index';

export const STATUS_LABEL_TRANSLATIONS: Record<TranslatedLocale, Record<string, string>> = {
  ar: {
    DRAFT: 'مسودة',
    SUBMITTED: 'مُرسلة',
    VALIDATING: 'جارٍ فحص الملفات',
    INTAKE_REVIEW: 'جارٍ فحص الملفات',
    ON_HOLD: 'مطلوب معلومات',
    READY_FOR_ASSIGNMENT: 'في قائمة الانتظار',
    ASSIGNED: 'قيد التصميم',
    IN_DESIGN: 'قيد التصميم',
    IN_QC: 'فحص الجودة',
    PREVIEW_PROCESSING: 'جارٍ تجهيز المعاينة',
    PREVIEW_READY: 'المعاينة جاهزة',
    REVISION_REQUESTED: 'طُلب تعديل',
    APPROVED: 'معتمدة',
    AWAITING_PAYMENT: 'بانتظار الدفع',
    PAYMENT_VERIFICATION: 'جارٍ التحقق من الدفع',
    PAID: 'مدفوعة',
    FILES_RELEASED: 'تم تسليم الملفات',
    COMPLETED: 'مكتملة',
    REMAKE_REQUESTED: 'طُلبت إعادة العمل',
    CANCELLED: 'ملغاة',
    CLOSED: 'مغلقة',
  },
  fr: {
    DRAFT: 'Brouillon',
    SUBMITTED: 'Envoyé',
    VALIDATING: 'Vérification des fichiers',
    INTAKE_REVIEW: 'Vérification des fichiers',
    ON_HOLD: 'Informations requises',
    READY_FOR_ASSIGNMENT: 'En file d’attente',
    ASSIGNED: 'En conception',
    IN_DESIGN: 'En conception',
    IN_QC: 'Contrôle qualité',
    PREVIEW_PROCESSING: 'Aperçu en préparation',
    PREVIEW_READY: 'Aperçu prêt',
    REVISION_REQUESTED: 'Révision demandée',
    APPROVED: 'Approuvé',
    AWAITING_PAYMENT: 'En attente de paiement',
    PAYMENT_VERIFICATION: 'Vérification du paiement',
    PAID: 'Payé',
    FILES_RELEASED: 'Fichiers livrés',
    COMPLETED: 'Terminé',
    REMAKE_REQUESTED: 'Refabrication demandée',
    CANCELLED: 'Annulé',
    CLOSED: 'Clôturé',
  },
  ru: {
    DRAFT: 'Черновик',
    SUBMITTED: 'Отправлен',
    VALIDATING: 'Проверка файлов',
    INTAKE_REVIEW: 'Проверка файлов',
    ON_HOLD: 'Нужна информация',
    READY_FOR_ASSIGNMENT: 'В очереди',
    ASSIGNED: 'В работе у дизайнера',
    IN_DESIGN: 'В работе у дизайнера',
    IN_QC: 'Контроль качества',
    PREVIEW_PROCESSING: 'Готовим предпросмотр',
    PREVIEW_READY: 'Предпросмотр готов',
    REVISION_REQUESTED: 'Запрошена доработка',
    APPROVED: 'Утверждён',
    AWAITING_PAYMENT: 'Ожидает оплаты',
    PAYMENT_VERIFICATION: 'Проверка оплаты',
    PAID: 'Оплачен',
    FILES_RELEASED: 'Файлы выданы',
    COMPLETED: 'Завершён',
    REMAKE_REQUESTED: 'Запрошена переделка',
    CANCELLED: 'Отменён',
    CLOSED: 'Закрыт',
  },
};

/** Customer status label in `locale` (English / unknown status → customerStatusLabel). */
export function localizedStatusLabel(
  status: string,
  locale: string | null | undefined,
  fallback?: string,
): string {
  const l = matchAppLocale(locale);
  if (l && l !== 'en') {
    const t = STATUS_LABEL_TRANSLATIONS[l][status];
    if (t) return t;
  }
  return customerStatusLabel(status, fallback);
}
