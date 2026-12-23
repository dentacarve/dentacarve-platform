/**
 * Why a case changed status (CaseStatusEvent.reasonCode), in words a dentist
 * understands, for the status timeline on the phone and the website.
 */
type Lang = 'en' | 'ar' | 'fr' | 'ru';
type Labels = Record<Lang, string>;
const L = (en: string, ar: string, fr: string, ru: string): Labels => ({ en, ar, fr, ru });

const REASONS: Record<string, Labels | null> = {
  // Seed / demo data: says nothing to a reader.
  DEMO: null,
  CLARIFICATION: L(
    'Designer asked a question',
    'سؤال من المصمم',
    'Question du designer',
    'Вопрос дизайнера',
  ),
  CLARIFICATION_ANSWERED: L('You answered', 'أجبتَ على السؤال', 'Vous avez répondu', 'Вы ответили'),
  CUSTOMER_REQUEST: L('At your request', 'بناءً على طلبك', 'À votre demande', 'По вашему запросу'),
  MISSING_SCAN: L('Scan missing', 'المسح مفقود', 'Scan manquant', 'Нет скана'),
  POOR_SCAN: L(
    'Scan quality too low',
    'جودة المسح منخفضة جدًا',
    'Qualité du scan trop faible',
    'Низкое качество скана',
  ),
  MARGIN_UNCLEAR: L(
    'Margin not visible',
    'الحافة غير واضحة',
    'Limite non visible',
    'Граница не видна',
  ),
  RX_INCOMPLETE: L(
    'Rx incomplete',
    'الوصفة غير مكتملة',
    'Prescription incomplète',
    'Назначение неполное',
  ),
  PAYMENT_NOT_RECEIVED: L(
    'Payment not received',
    'لم يصل الدفع',
    'Paiement non reçu',
    'Оплата не получена',
  ),
  REFUNDED: L('Refunded', 'تم الاسترداد', 'Remboursé', 'Средства возвращены'),
  REVISION_STARTED: L(
    'Designer started your changes',
    'بدأ المصمم تعديلاتك',
    'Le designer a commencé vos modifications',
    'Дизайнер начал правки',
  ),
  ADMIN_OVERRIDE: L(
    'Updated by our team',
    'حدّثها فريقنا',
    'Mis à jour par notre équipe',
    'Обновлено нашей командой',
  ),
  ADMIN_REASSIGN: L(
    'New designer assigned',
    'تم تعيين مصمم جديد',
    'Nouveau designer attribué',
    'Назначен новый дизайнер',
  ),
  CLAIM: L('Designer assigned', 'تم تعيين مصمم', 'Designer attribué', 'Назначен дизайнер'),
  NEXT_CASE: L('Designer assigned', 'تم تعيين مصمم', 'Designer attribué', 'Назначен дизайнер'),
  SLA_BREACHED: L('Running late', 'متأخرة عن الموعد', 'En retard', 'С опозданием'),
  // Quality check (QC_FAIL_REASON).
  MARGIN: L('Margin', 'الحافة', 'Limite', 'Граница'),
  CONTACTS: L('Contacts', 'نقاط التماس', 'Points de contact', 'Контактные пункты'),
  OCCLUSION: L('Occlusion', 'الإطباق', 'Occlusion', 'Окклюзия'),
  THICKNESS: L(
    'Minimum thickness',
    'الحد الأدنى للسماكة',
    'Épaisseur minimale',
    'Минимальная толщина',
  ),
  ANATOMY: L(
    'Anatomy / aesthetics',
    'التشريح / الجماليات',
    'Anatomie / esthétique',
    'Анатомия / эстетика',
  ),
  RX_MISMATCH: L(
    'Does not match Rx',
    'لا يطابق الوصفة',
    'Non conforme à la prescription',
    'Не соответствует назначению',
  ),
  MESH_ERROR: L('Mesh error', 'خطأ في الشبكة', 'Erreur de maillage', 'Ошибка сетки'),
  FILE_NAMING: L('File naming', 'تسمية الملفات', 'Nommage des fichiers', 'Именование файлов'),
};

/**
 * The reason in the reader's language; null when there is nothing worth
 * showing. Unknown codes (added later by admins) read as plain words.
 */
export function caseReasonLabel(code: string | null | undefined, locale: string): string | null {
  if (!code) return null;
  const r = REASONS[code];
  if (r === null) return null;
  if (r) return r[(locale in r ? locale : 'en') as Lang];
  return code.replace(/_/g, ' ').toLowerCase();
}
