/**
 * Built-in notification text in Arabic, French and Russian (English is the
 * source in templates.ts). Same {placeholders} as the English title / body —
 * a unit test checks every event has all three languages with matching sets.
 * Admins can still override any language version in the config centre
 * (NotificationTemplate rows per locale).
 *
 * Terminology: case = الحالة / cas / кейс; draft = المسودة / brouillon /
 * черновик; order = заказ (ru). "DentaCarve" is never translated ({productName}).
 * Should be reviewed by a native speaker before launch.
 */
import type { AppLocale, TranslatedLocale } from '@dd/shared';

export interface LocalizedTemplate {
  title: string;
  body: string;
}

const ar: Record<string, LocalizedTemplate> = {
  ACCOUNT_DELETION_SCHEDULED: {
    title: 'تمت جدولة حذف الحساب',
    body: 'سيتم حذف حسابك في {productName} بتاريخ {scheduledFor}. سجّل الدخول وألغِ الطلب قبل ذلك إذا كان ذلك عن طريق الخطأ.',
  },
  ACCOUNT_DELETION_CANCELLED: {
    title: 'تم إلغاء حذف الحساب',
    body: 'لن يتم حذف حسابك في {productName}.',
  },
  ACCOUNT_DELETION_BLOCKED: {
    title: 'تعذّر حذف حسابك حاليًا',
    body: '{reason} انقل الملكية أو أكمل الحالات المفتوحة، ثم اطلب الحذف مرة أخرى.',
  },
  DATA_EXPORT_READY: {
    title: 'ملف بياناتك جاهز',
    body: 'نزّله من الحساب ← الخصوصية قبل {expiresAt}.',
  },
  REPORT_READY: {
    title: 'تقرير {reportTitle} جاهز',
    body: 'تقرير {reportTitle} للفترة {period} جاهز. نزّله من الإدارة ← التقارير قبل {expiresAt}.',
  },
  ADMIN_ALERT: {
    title: 'تنبيه: {ruleName}',
    body: '{message}',
  },
  ADMIN_ALERT_EMAIL: {
    title: '[تنبيه {productName}] {ruleName}',
    body: '{message}\n\nافتح لوحة المراقبة في الإدارة للاطلاع على التفاصيل.',
  },
  CASE_SUBMITTED: {
    title: 'تم استلام الحالة {caseRef}',
    body: 'استلمنا حالة {caseType} الخاصة بك. سنراجع الملفات ونبدأ العمل.',
  },
  CASE_ON_HOLD: {
    title: 'الحالة {caseRef} تحتاج إلى انتباهك',
    body: 'أوقفنا هذه الحالة مؤقتًا: {reason}. افتح الحالة لمعالجة ذلك.',
  },
  CASE_IN_DESIGN: {
    title: 'بدأ التصميم',
    body: 'الحالة {caseRef} قيد التصميم الآن.',
  },
  PREVIEW_READY: {
    title: 'المسودة {version} جاهزة للمراجعة',
    body: 'الحالة {caseRef}: المسودة {version} من تصميمك جاهزة. اعرضها ثلاثية الأبعاد أو نزّل ملف HTML، ثم وافق عليها أو اطلب تعديلات.',
  },
  REVISED_DRAFT_READY: {
    title: 'المسودة المعدّلة {version} جاهزة',
    body: 'الحالة {caseRef}: أجرى المصمم التعديلات المطلوبة على المسودة {previous}. المسودة {version} جاهزة للمراجعة.',
  },
  REVISION_REQUESTED: {
    title: 'تم إرسال طلب التعديل',
    body: 'وصلت تعديلاتك على المسودة {version} من الحالة {caseRef} إلى المصمم.',
  },
  DESIGNER_CHANGES_REQUESTED: {
    title: 'طلب تعديلات على {caseRef} المسودة {version}',
    body: 'طلب الطبيب تعديلات على المسودة {version}: {categories}{attachments}. افتح الحالة لقراءة التعليق، ثم أرسل المسودة {next}.',
  },
  DESIGNER_DRAFT_APPROVED: {
    title: 'تمت الموافقة على {caseRef} المسودة {version}',
    body: 'وافق الطبيب على المسودة {version} من الحالة {caseRef}. تُسلَّم الملفات النهائية بعد الدفع.',
  },
  DESIGNER_FILES_RELEASED: {
    title: '{caseRef}: سُلّمت الملفات',
    body: 'الملفات النهائية للمسودة {version} للحالة {caseRef} أصبحت لدى الطبيب.',
  },
  PAYMENT_DUE: {
    title: 'تمت الموافقة — الدفع مستحق',
    body: 'تمت الموافقة على الحالة {caseRef}. ادفع {amount} لتنزيل الملفات النهائية.',
  },
  PAYMENT_RECEIVED: {
    title: 'تم استلام الدفعة',
    body: 'شكرًا لك — تم استلام {amount} عن الحالة {caseRef}.',
  },
  COVERED_BY_CREDITS: {
    title: 'مغطاة برصيد الاشتراك',
    body: 'الحالة {caseRef} مغطاة باشتراكك (تم استخدام {credits} من الرصيد). لا يلزم أي دفع.',
  },
  FILES_RELEASED: {
    title: 'الملفات جاهزة للتنزيل',
    body: 'الملفات النهائية للحالة {caseRef} جاهزة للتنزيل.',
  },
  CASE_CANCELLED: {
    title: 'تم إلغاء الحالة {caseRef}',
    body: 'تم إلغاء الحالة {caseRef}.',
  },
  ORG_MEMBER_ADDED: {
    title: 'انضممت إلى {orgName}',
    body: 'تمت إضافتك إلى {orgName} بصفة {roleName}.',
  },
  ORG_INVITE: {
    title: 'أنت مدعو للانضمام إلى {orgName} على {productName}',
    body: 'تمت دعوتك للانضمام إلى {orgName} بصفة {roleName}. سجّل الدخول إلى {productName} بعنوان البريد الإلكتروني هذا لقبول الدعوة.',
  },
  CASE_ASSIGNED: {
    title: 'حالة جديدة {caseRef}',
    body: 'أُسندت إليك حالة {caseType}. موعد التسليم {dueAt}.',
  },
  QC_FAILED: {
    title: 'يلزم إعادة العمل على {caseRef}',
    body: 'لم يجتز التصميم فحص الجودة: {reasons}. افتح الحالة لقراءة ملاحظات المراجع.',
  },
  SLA_AT_RISK: {
    title: 'موعد تسليم {caseRef} قريب',
    body: 'موعد تسليم الحالة {caseRef} هو {dueAt}.',
  },
  SLA_BREACHED: {
    title: 'تأخر تسليم {caseRef}',
    body: 'تجاوزت الحالة {caseRef} موعد تسليمها ({dueAt}).',
  },
  BANK_TRANSFER_SUBMITTED: {
    title: 'تحويل بنكي بانتظار التحقق',
    body: 'أفادت {orgName} بدفع {amount} (المرجع {reference}).',
  },
  PAYMENT_REJECTED: {
    title: 'تعذّر علينا التحقق من دفعتك',
    body: 'تعذّر التحقق من تحويلك بمبلغ {amount}: {reason}. يُرجى التحقق من رقم المرجع والمحاولة مرة أخرى.',
  },
  SUBSCRIPTION_ACTIVATED: {
    title: 'اشتراك {planName} مفعّل',
    body: 'تمت إضافة {credits} من أرصدة التصميم إلى حسابك.',
  },
  SUBSCRIPTION_CANCELLED: {
    title: 'تم إلغاء اشتراك {planName}',
    body: 'ينتهي اشتراكك في {endsAt}. يخضع الرصيد غير المستخدم لقواعد الاشتراك.',
  },
  INVOICE_ISSUED: {
    title: 'الفاتورة {number}',
    body: 'الفاتورة {number} بمبلغ {amount} جاهزة للتنزيل.',
  },
  CHAT_MESSAGE: {
    title: 'رسالة جديدة بشأن {caseRef}',
    body: 'أرسل إليك {from} رسالة بخصوص الحالة {caseRef}.',
  },
  CHAT_BREACH: {
    title: 'تنبيه أحمر في المحادثة بشأن {caseRef}',
    body: 'حاول {who} مشاركة بيانات اتصال أو نقل الحالة خارج المنصة ({reasons}). تم إخفاء الرسالة.',
  },
  CHAT_REPORT: {
    title: 'الإبلاغ عن رسالة في محادثة {caseRef}',
    body: 'أبلغ {who} عن رسالة: {reason}. يُرجى مراجعة المحادثة.',
  },
};

const fr: Record<string, LocalizedTemplate> = {
  ACCOUNT_DELETION_SCHEDULED: {
    title: 'Suppression du compte programmée',
    body: 'Votre compte {productName} sera supprimé le {scheduledFor}. Connectez-vous et annulez avant cette date s’il s’agit d’une erreur.',
  },
  ACCOUNT_DELETION_CANCELLED: {
    title: 'Suppression du compte annulée',
    body: 'Votre compte {productName} ne sera pas supprimé.',
  },
  ACCOUNT_DELETION_BLOCKED: {
    title: 'Nous ne pouvons pas encore supprimer votre compte',
    body: '{reason} Transférez la propriété ou terminez les cas en cours, puis demandez à nouveau la suppression.',
  },
  DATA_EXPORT_READY: {
    title: 'Votre export de données est prêt',
    body: 'Téléchargez-le depuis Compte → Confidentialité avant le {expiresAt}.',
  },
  REPORT_READY: {
    title: 'Votre rapport {reportTitle} est prêt',
    body: '{reportTitle} pour {period} est prêt. Téléchargez-le depuis Admin → Rapports avant le {expiresAt}.',
  },
  ADMIN_ALERT: {
    title: 'Alerte : {ruleName}',
    body: '{message}',
  },
  ADMIN_ALERT_EMAIL: {
    title: '[Alerte {productName}] {ruleName}',
    body: '{message}\n\nOuvrez le tableau de bord de supervision pour plus de détails.',
  },
  CASE_SUBMITTED: {
    title: 'Cas {caseRef} reçu',
    body: 'Nous avons bien reçu votre cas {caseType}. Nous allons vérifier les fichiers et commencer.',
  },
  CASE_ON_HOLD: {
    title: 'Le cas {caseRef} requiert votre attention',
    body: 'Nous avons mis ce cas en attente : {reason}. Ouvrez le cas pour corriger le problème.',
  },
  CASE_IN_DESIGN: {
    title: 'Conception démarrée',
    body: 'Le cas {caseRef} est en cours de conception.',
  },
  PREVIEW_READY: {
    title: 'Brouillon {version} prêt à valider',
    body: 'Cas {caseRef} : le brouillon {version} de votre conception est prêt. Affichez-le en 3D ou téléchargez le fichier HTML, puis validez-le ou demandez des modifications.',
  },
  REVISED_DRAFT_READY: {
    title: 'Brouillon révisé {version} prêt',
    body: 'Cas {caseRef} : le prothésiste a apporté vos modifications au brouillon {previous}. Le brouillon {version} est prêt à valider.',
  },
  REVISION_REQUESTED: {
    title: 'Demande de modification envoyée',
    body: 'Vos modifications du brouillon {version} du cas {caseRef} ont été transmises au prothésiste.',
  },
  DESIGNER_CHANGES_REQUESTED: {
    title: 'Modifications demandées sur {caseRef}, brouillon {version}',
    body: 'Le praticien demande des modifications du brouillon {version} : {categories}{attachments}. Ouvrez le cas pour lire le commentaire, puis envoyez le brouillon {next}.',
  },
  DESIGNER_DRAFT_APPROVED: {
    title: '{caseRef}, brouillon {version} validé',
    body: 'Le praticien a validé le brouillon {version} du cas {caseRef}. Les fichiers finaux sont livrés après paiement.',
  },
  DESIGNER_FILES_RELEASED: {
    title: '{caseRef} : fichiers livrés',
    body: 'Les fichiers finaux du brouillon {version} du cas {caseRef} ont été livrés au praticien.',
  },
  PAYMENT_DUE: {
    title: 'Validé — paiement attendu',
    body: 'Le cas {caseRef} est validé. Réglez {amount} pour télécharger les fichiers finaux.',
  },
  PAYMENT_RECEIVED: {
    title: 'Paiement reçu',
    body: 'Merci — {amount} reçu pour le cas {caseRef}.',
  },
  COVERED_BY_CREDITS: {
    title: 'Couvert par les crédits de l’abonnement',
    body: 'Le cas {caseRef} est couvert par votre abonnement ({credits} crédits utilisés). Rien à payer.',
  },
  FILES_RELEASED: {
    title: 'Fichiers prêts à télécharger',
    body: 'Les fichiers finaux du cas {caseRef} sont prêts à être téléchargés.',
  },
  CASE_CANCELLED: {
    title: 'Cas {caseRef} annulé',
    body: 'Le cas {caseRef} a été annulé.',
  },
  ORG_MEMBER_ADDED: {
    title: 'Vous avez rejoint {orgName}',
    body: 'Vous avez été ajouté à {orgName} en tant que {roleName}.',
  },
  ORG_INVITE: {
    title: 'Vous êtes invité à rejoindre {orgName} sur {productName}',
    body: 'Vous êtes invité à rejoindre {orgName} en tant que {roleName}. Connectez-vous à {productName} avec cette adresse e-mail pour accepter.',
  },
  CASE_ASSIGNED: {
    title: 'Nouveau cas {caseRef}',
    body: '{caseType} vous a été attribué. Échéance : {dueAt}.',
  },
  QC_FAILED: {
    title: 'Reprise nécessaire sur {caseRef}',
    body: 'La conception n’a pas passé le contrôle qualité : {reasons}. Ouvrez le cas pour lire les notes du contrôleur.',
  },
  SLA_AT_RISK: {
    title: 'Échéance proche pour {caseRef}',
    body: 'Le cas {caseRef} est dû le {dueAt}.',
  },
  SLA_BREACHED: {
    title: '{caseRef} est en retard',
    body: 'Le cas {caseRef} a dépassé son échéance ({dueAt}).',
  },
  BANK_TRANSFER_SUBMITTED: {
    title: 'Virement bancaire à vérifier',
    body: '{orgName} déclare avoir payé {amount} (réf. {reference}).',
  },
  PAYMENT_REJECTED: {
    title: 'Nous n’avons pas pu vérifier votre paiement',
    body: 'Votre virement de {amount} n’a pas pu être vérifié : {reason}. Vérifiez la référence et réessayez.',
  },
  SUBSCRIPTION_ACTIVATED: {
    title: '{planName} est actif',
    body: '{credits} crédits de conception ont été ajoutés à votre compte.',
  },
  SUBSCRIPTION_CANCELLED: {
    title: '{planName} résilié',
    body: 'Votre abonnement prend fin le {endsAt}. Les crédits non utilisés suivent les règles de l’abonnement.',
  },
  INVOICE_ISSUED: {
    title: 'Facture {number}',
    body: 'La facture {number} d’un montant de {amount} est prête à télécharger.',
  },
  CHAT_MESSAGE: {
    title: 'Nouveau message sur {caseRef}',
    body: '{from} vous a envoyé un message concernant le cas {caseRef}.',
  },
  CHAT_BREACH: {
    title: 'Alerte rouge dans la messagerie du cas {caseRef}',
    body: '{who} a tenté de partager des coordonnées ou de traiter le cas hors de la plateforme ({reasons}). Le message a été masqué.',
  },
  CHAT_REPORT: {
    title: 'Message signalé dans la messagerie du cas {caseRef}',
    body: '{who} a signalé un message : {reason}. Veuillez vérifier la discussion.',
  },
};

const ru: Record<string, LocalizedTemplate> = {
  ACCOUNT_DELETION_SCHEDULED: {
    title: 'Удаление аккаунта запланировано',
    body: 'Ваш аккаунт {productName} будет удалён {scheduledFor}. Если это ошибка, войдите и отмените удаление до этой даты.',
  },
  ACCOUNT_DELETION_CANCELLED: {
    title: 'Удаление аккаунта отменено',
    body: 'Ваш аккаунт {productName} не будет удалён.',
  },
  ACCOUNT_DELETION_BLOCKED: {
    title: 'Пока не удалось удалить ваш аккаунт',
    body: '{reason} Передайте права владельца или завершите открытые кейсы, затем снова запросите удаление.',
  },
  DATA_EXPORT_READY: {
    title: 'Выгрузка ваших данных готова',
    body: 'Скачайте её в разделе «Аккаунт → Конфиденциальность» до {expiresAt}.',
  },
  REPORT_READY: {
    title: 'Отчёт «{reportTitle}» готов',
    body: 'Отчёт «{reportTitle}» за {period} готов. Скачайте его в разделе «Администрирование → Отчёты» до {expiresAt}.',
  },
  ADMIN_ALERT: {
    title: 'Оповещение: {ruleName}',
    body: '{message}',
  },
  ADMIN_ALERT_EMAIL: {
    title: '[Оповещение {productName}] {ruleName}',
    body: '{message}\n\nПодробности — на панели мониторинга в админке.',
  },
  CASE_SUBMITTED: {
    title: 'Кейс {caseRef} получен',
    body: 'Мы получили ваш кейс «{caseType}». Проверим файлы и приступим к работе.',
  },
  CASE_ON_HOLD: {
    title: 'Кейс {caseRef} требует вашего внимания',
    body: 'Мы приостановили этот кейс: {reason}. Откройте кейс, чтобы это исправить.',
  },
  CASE_IN_DESIGN: {
    title: 'Моделирование начато',
    body: 'Кейс {caseRef} передан в моделирование.',
  },
  PREVIEW_READY: {
    title: 'Черновик {version} готов к проверке',
    body: 'Кейс {caseRef}: черновик {version} вашей конструкции готов. Посмотрите его в 3D или скачайте HTML, затем утвердите или запросите правки.',
  },
  REVISED_DRAFT_READY: {
    title: 'Исправленный черновик {version} готов',
    body: 'Кейс {caseRef}: техник внёс ваши правки в черновик {previous}. Черновик {version} готов к проверке.',
  },
  REVISION_REQUESTED: {
    title: 'Запрос на правки отправлен',
    body: 'Ваши правки к черновику {version} кейса {caseRef} переданы технику.',
  },
  DESIGNER_CHANGES_REQUESTED: {
    title: 'Правки к {caseRef}, черновик {version}',
    body: 'Врач запросил правки к черновику {version}: {categories}{attachments}. Откройте кейс, чтобы прочитать комментарий, затем отправьте черновик {next}.',
  },
  DESIGNER_DRAFT_APPROVED: {
    title: '{caseRef}, черновик {version} утверждён',
    body: 'Врач утвердил черновик {version} кейса {caseRef}. Итоговые файлы будут переданы после оплаты.',
  },
  DESIGNER_FILES_RELEASED: {
    title: '{caseRef}: файлы переданы',
    body: 'Итоговые файлы черновика {version} по кейсу {caseRef} переданы врачу.',
  },
  PAYMENT_DUE: {
    title: 'Утверждено — ожидается оплата',
    body: 'Кейс {caseRef} утверждён. Оплатите {amount}, чтобы скачать итоговые файлы.',
  },
  PAYMENT_RECEIVED: {
    title: 'Оплата получена',
    body: 'Спасибо — получено {amount} за кейс {caseRef}.',
  },
  COVERED_BY_CREDITS: {
    title: 'Оплачено кредитами тарифа',
    body: 'Кейс {caseRef} покрыт вашим тарифом (списано кредитов: {credits}). Платить ничего не нужно.',
  },
  FILES_RELEASED: {
    title: 'Файлы готовы к скачиванию',
    body: 'Итоговые файлы по кейсу {caseRef} готовы к скачиванию.',
  },
  CASE_CANCELLED: {
    title: 'Кейс {caseRef} отменён',
    body: 'Кейс {caseRef} был отменён.',
  },
  ORG_MEMBER_ADDED: {
    title: 'Вы присоединились к {orgName}',
    body: 'Вас добавили в {orgName} с ролью «{roleName}».',
  },
  ORG_INVITE: {
    title: 'Приглашение в {orgName} на {productName}',
    body: 'Вас пригласили в {orgName} с ролью «{roleName}». Войдите в {productName} с этим адресом электронной почты, чтобы принять приглашение.',
  },
  CASE_ASSIGNED: {
    title: 'Новый кейс {caseRef}',
    body: 'Вам назначен кейс «{caseType}». Срок: {dueAt}.',
  },
  QC_FAILED: {
    title: 'Требуется доработка {caseRef}',
    body: 'Конструкция не прошла контроль качества: {reasons}. Откройте кейс, чтобы прочитать замечания проверяющего.',
  },
  SLA_AT_RISK: {
    title: 'Срок по {caseRef} скоро истекает',
    body: 'Срок по кейсу {caseRef}: {dueAt}.',
  },
  SLA_BREACHED: {
    title: 'Кейс {caseRef} просрочен',
    body: 'Кейс {caseRef} не выполнен в срок ({dueAt}).',
  },
  BANK_TRANSFER_SUBMITTED: {
    title: 'Банковский перевод на проверку',
    body: '{orgName} сообщает об оплате {amount} (номер {reference}).',
  },
  PAYMENT_REJECTED: {
    title: 'Не удалось подтвердить вашу оплату',
    body: 'Ваш перевод на сумму {amount} не удалось подтвердить: {reason}. Проверьте номер платежа и попробуйте снова.',
  },
  SUBSCRIPTION_ACTIVATED: {
    title: 'Тариф {planName} активирован',
    body: 'На ваш счёт начислено кредитов на моделирование: {credits}.',
  },
  SUBSCRIPTION_CANCELLED: {
    title: 'Тариф {planName} отменён',
    body: 'Ваш тариф действует до {endsAt}. Неиспользованные кредиты сгорают или переносятся по правилам тарифа.',
  },
  INVOICE_ISSUED: {
    title: 'Счёт {number}',
    body: 'Счёт {number} на сумму {amount} готов к скачиванию.',
  },
  CHAT_MESSAGE: {
    title: 'Новое сообщение по {caseRef}',
    body: '{from} отправил(а) вам сообщение по кейсу {caseRef}.',
  },
  CHAT_BREACH: {
    title: 'Красный флаг в чате {caseRef}',
    body: '{who} пытается передать контактные данные или увести кейс с платформы ({reasons}). Сообщение скрыто.',
  },
  CHAT_REPORT: {
    title: 'Жалоба на сообщение в чате {caseRef}',
    body: '{who}: жалоба на сообщение ({reason}). Проверьте чат.',
  },
};

export const TEMPLATE_TRANSLATIONS: Record<TranslatedLocale, Record<string, LocalizedTemplate>> = {
  ar,
  fr,
  ru,
};

/** Footer lines of the HTML / text notification e-mail layout. */
export const EMAIL_LAYOUT_STRINGS: Record<AppLocale, { footer: string; manage: string }> = {
  en: {
    footer: 'You received this email because you have a {productName} account.',
    manage: 'Manage notifications in Account → Settings.',
  },
  ar: {
    footer: 'تلقيت هذه الرسالة لأن لديك حسابًا في {productName}.',
    manage: 'يمكنك إدارة الإشعارات من الحساب ← الإعدادات.',
  },
  fr: {
    footer: 'Vous recevez cet e-mail car vous avez un compte {productName}.',
    manage: 'Gérez vos notifications dans Compte → Paramètres.',
  },
  ru: {
    footer: 'Вы получили это письмо, потому что у вас есть аккаунт {productName}.',
    manage: 'Настроить уведомления можно в разделе «Аккаунт → Настройки».',
  },
};

/** One-time sign-in / verification code e-mail. */
export const OTP_EMAIL_STRINGS: Record<
  AppLocale,
  { subject: string; intro: string; expires: string; ignore: string }
> = {
  en: {
    subject: '{code} is your {productName} code',
    intro: 'Your {productName} verification code is',
    expires: 'It expires in {minutes} minutes.',
    ignore: "If you didn't ask for it, ignore this email.",
  },
  ar: {
    subject: '{code} هو رمز التحقق الخاص بك في {productName}',
    intro: 'رمز التحقق الخاص بك في {productName} هو',
    expires: 'تنتهي صلاحيته خلال {minutes} دقيقة.',
    ignore: 'إذا لم تطلب هذا الرمز، فتجاهل هذه الرسالة.',
  },
  fr: {
    subject: '{code} est votre code {productName}',
    intro: 'Votre code de vérification {productName} est',
    expires: 'Il expire dans {minutes} minutes.',
    ignore: 'Si vous ne l’avez pas demandé, ignorez cet e-mail.',
  },
  ru: {
    subject: '{code} — ваш код {productName}',
    intro: 'Ваш код подтверждения {productName}:',
    expires: 'Код действует {minutes} мин.',
    ignore: 'Если вы не запрашивали код, просто проигнорируйте это письмо.',
  },
};
