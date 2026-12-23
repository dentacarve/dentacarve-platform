/**
 * WhatsApp intake replies in the dentist's language (User.locale). Unknown
 * numbers get English. Placeholders are {name}; every language has the same
 * set per key. The quoted commands ("clinic 2 crown 36") stay English in every
 * language because the intake parser reads English keywords.
 * Russian: "кейс" = case, "черновик" = draft, "заказ" = order.
 * Should be reviewed by a native speaker before launch.
 */
import { type AppLocale, matchAppLocale } from '@dd/shared';

const en = {
  rateLimited:
    'We received a lot of messages from this number. Please wait a while, or finish your order in the app.',
  unknownSender:
    "Hello from {product}! We couldn't find an account for this number. Sign up (it takes a minute) and verify this mobile number, then send your scans here again: {url}",
  noClinic:
    "Your account isn't linked to a clinic that can place orders yet. Finish setting up in the app: {url}",
  unsupported:
    'Please send scans as a document (STL, PLY, OBJ or ZIP) with a short note, e.g. "crown 36".',
  expiredOne:
    'The message you sent earlier wasn\'t added: we hold files for {minutes} min while waiting for the clinic number. Please send it again, starting with e.g. "clinic 2 crown 36".',
  expiredMany:
    'The {n} messages you sent earlier weren\'t added: we hold files for {minutes} min while waiting for the clinic number. Please send them again, starting with e.g. "clinic 2 crown 36".',
  stillUnclear:
    'We still couldn\'t tell which clinic, so what you sent wasn\'t added. Please send it again, starting with e.g. "clinic 2 crown 36".',
  clinicChosenRemember:
    'OK, what you send here in the next {hours} h goes to {clinic}. Send your scans as documents with a note, e.g. "crown 36".',
  clinicChosen: 'OK, {clinic}. Send your scans as documents with a note, e.g. "crown 36".',
  clinicAsk:
    'Which clinic is this for? Reply {replyWith}:\n{list}\nWe\'ll hold what you sent for {minutes} min. Next time you can start with e.g. "clinic 2 crown 36".',
  clinicAskAgain:
    "Sorry, we didn't catch that. Which clinic is this for? Reply {replyWith}:\n{list}",
  orJoin: '{first} or {last}',
  forClinic: ' for {clinic}',
  remembered:
    '\n{clinic} stays your WhatsApp clinic for {hours} h. Start a message with "clinic 1", "clinic 2"… to switch.',
  rejectedOne: "We couldn't use that file{details}. Send STL, PLY, OBJ or ZIP scans as documents.",
  rejectedMany:
    "We couldn't use those files{details}. Send STL, PLY, OBJ or ZIP scans as documents.",
  draftStartedSuffix: ' Your draft {ref}{where} is started: {link}',
  createdWithFiles:
    'Thanks{name}! Draft {ref} ({caseType}){where} started with {files}. Add teeth, Rx and turnaround, then submit: {link}\nMore files sent here in the next {minutes} min join this draft.',
  createdNoFiles:
    'Thanks{name}! Draft {ref} ({caseType}){where} started. Send the scan files here as documents (STL, PLY, OBJ or ZIP), or finish in the app: {link}',
  addedFiles: 'Added {files} to draft {ref}{where}. Finish your order: {link}',
  addedNote: 'Note added to draft {ref}{where}. Finish your order: {link}',
  skippedOne: "\nWe couldn't use one file{details}.",
  skippedMany: "\nWe couldn't use {n} files{details}.",
  reasonType: 'this file type is not accepted',
  reasonTooLarge: 'it is too large',
  reasonDownload: 'we could not download it',
  reasonEmpty: 'the file is empty',
  reasonCorrupt: 'the file was corrupted in transit',
  reasonCaseLimit: 'this case has reached its upload limit',
  reasonUnsupported: 'unsupported file',
};

export type IntakeKey = keyof typeof en;
type Dict = Record<IntakeKey, string>;

const ar: Dict = {
  rateLimited:
    'تلقّينا عددًا كبيرًا من الرسائل من هذا الرقم. يُرجى الانتظار قليلًا، أو إكمال طلبك من التطبيق.',
  unknownSender:
    'مرحبًا من {product}! لم نعثر على حساب مرتبط بهذا الرقم. سجّل (يستغرق دقيقة واحدة) وأكّد رقم الجوال هذا، ثم أعد إرسال المسوحات هنا: {url}',
  noClinic: 'حسابك غير مرتبط بعد بعيادة يمكنها تقديم الطلبات. أكمل الإعداد في التطبيق: {url}',
  unsupported:
    'يُرجى إرسال المسوحات كمستند (STL أو PLY أو OBJ أو ZIP) مع ملاحظة قصيرة، مثل "crown 36".',
  expiredOne:
    'لم تُضَف الرسالة التي أرسلتها سابقًا: نحتفظ بالملفات لمدة {minutes} دقيقة بانتظار رقم العيادة. يُرجى إرسالها مجددًا، مع البدء مثلًا بـ "clinic 2 crown 36".',
  expiredMany:
    'لم تُضَف الرسائل الـ {n} التي أرسلتها سابقًا: نحتفظ بالملفات لمدة {minutes} دقيقة بانتظار رقم العيادة. يُرجى إرسالها مجددًا، مع البدء مثلًا بـ "clinic 2 crown 36".',
  stillUnclear:
    'لم نتمكن بعد من تحديد العيادة، لذا لم يُضَف ما أرسلته. يُرجى إرساله مجددًا، مع البدء مثلًا بـ "clinic 2 crown 36".',
  clinicChosenRemember:
    'حسنًا، ما ترسله هنا خلال الـ {hours} ساعة القادمة سيُوجَّه إلى {clinic}. أرسل المسوحات كمستندات مع ملاحظة، مثل "crown 36".',
  clinicChosen: 'حسنًا، {clinic}. أرسل المسوحات كمستندات مع ملاحظة، مثل "crown 36".',
  clinicAsk:
    'لأي عيادة هذا الطلب؟ أجب بـ {replyWith}:\n{list}\nسنحتفظ بما أرسلته لمدة {minutes} دقيقة. في المرة القادمة يمكنك البدء مثلًا بـ "clinic 2 crown 36".',
  clinicAskAgain: 'عذرًا، لم نفهم ردك. لأي عيادة هذا الطلب؟ أجب بـ {replyWith}:\n{list}',
  orJoin: '{first} أو {last}',
  forClinic: ' لـ {clinic}',
  remembered:
    '\nستبقى {clinic} عيادتك على واتساب لمدة {hours} ساعة. ابدأ رسالتك بـ "clinic 1" أو "clinic 2"… للتبديل.',
  rejectedOne: 'تعذّر استخدام هذا الملف{details}. أرسل مسوحات STL أو PLY أو OBJ أو ZIP كمستندات.',
  rejectedMany: 'تعذّر استخدام هذه الملفات{details}. أرسل مسوحات STL أو PLY أو OBJ أو ZIP كمستندات.',
  draftStartedSuffix: ' تم إنشاء مسودتك {ref}{where}: {link}',
  createdWithFiles:
    'شكرًا{name}! تم إنشاء المسودة {ref} ({caseType}){where} مع {files}. أضف الأسنان والوصفة ومدة التسليم، ثم أرسل الطلب: {link}\nالملفات التي ترسلها هنا خلال الـ {minutes} دقيقة القادمة ستُضاف إلى هذه المسودة.',
  createdNoFiles:
    'شكرًا{name}! تم إنشاء المسودة {ref} ({caseType}){where}. أرسل ملفات المسح هنا كمستندات (STL أو PLY أو OBJ أو ZIP)، أو أكمل في التطبيق: {link}',
  addedFiles: 'تمت إضافة {files} إلى المسودة {ref}{where}. أكمل طلبك: {link}',
  addedNote: 'تمت إضافة ملاحظة إلى المسودة {ref}{where}. أكمل طلبك: {link}',
  skippedOne: '\nتعذّر استخدام ملف واحد{details}.',
  skippedMany: '\nتعذّر استخدام {n} ملفات{details}.',
  reasonType: 'نوع الملف هذا غير مقبول',
  reasonTooLarge: 'حجمه كبير جدًا',
  reasonDownload: 'تعذّر تنزيله',
  reasonEmpty: 'الملف فارغ',
  reasonCorrupt: 'تلف الملف أثناء النقل',
  reasonCaseLimit: 'بلغت هذه الحالة الحد الأقصى للرفع',
  reasonUnsupported: 'ملف غير مدعوم',
};

const fr: Dict = {
  rateLimited:
    'Nous avons reçu beaucoup de messages de ce numéro. Merci de patienter un peu, ou de finaliser votre commande dans l’application.',
  unknownSender:
    'Bonjour de la part de {product} ! Nous n’avons trouvé aucun compte pour ce numéro. Inscrivez-vous (cela prend une minute) et vérifiez ce numéro de mobile, puis renvoyez vos scans ici : {url}',
  noClinic:
    'Votre compte n’est pas encore rattaché à un cabinet autorisé à passer commande. Terminez la configuration dans l’application : {url}',
  unsupported:
    'Merci d’envoyer les scans en tant que document (STL, PLY, OBJ ou ZIP) avec une courte note, par ex. "crown 36".',
  expiredOne:
    'Le message envoyé plus tôt n’a pas été ajouté : nous conservons les fichiers {minutes} min en attendant le numéro du cabinet. Merci de le renvoyer en commençant par ex. par "clinic 2 crown 36".',
  expiredMany:
    'Les {n} messages envoyés plus tôt n’ont pas été ajoutés : nous conservons les fichiers {minutes} min en attendant le numéro du cabinet. Merci de les renvoyer en commençant par ex. par "clinic 2 crown 36".',
  stillUnclear:
    'Nous n’avons toujours pas pu identifier le cabinet, votre envoi n’a donc pas été ajouté. Merci de le renvoyer en commençant par ex. par "clinic 2 crown 36".',
  clinicChosenRemember:
    'D’accord, ce que vous envoyez ici dans les {hours} h à venir ira à {clinic}. Envoyez vos scans en tant que documents avec une note, par ex. "crown 36".',
  clinicChosen:
    'D’accord, {clinic}. Envoyez vos scans en tant que documents avec une note, par ex. "crown 36".',
  clinicAsk:
    'Pour quel cabinet est-ce ? Répondez {replyWith} :\n{list}\nNous conservons votre envoi {minutes} min. La prochaine fois, vous pouvez commencer par ex. par "clinic 2 crown 36".',
  clinicAskAgain:
    'Désolé, nous n’avons pas compris. Pour quel cabinet est-ce ? Répondez {replyWith} :\n{list}',
  orJoin: '{first} ou {last}',
  forClinic: ' pour {clinic}',
  remembered:
    '\n{clinic} reste votre cabinet WhatsApp pendant {hours} h. Commencez un message par "clinic 1", "clinic 2"… pour changer.',
  rejectedOne:
    'Nous n’avons pas pu utiliser ce fichier{details}. Envoyez des scans STL, PLY, OBJ ou ZIP en tant que documents.',
  rejectedMany:
    'Nous n’avons pas pu utiliser ces fichiers{details}. Envoyez des scans STL, PLY, OBJ ou ZIP en tant que documents.',
  draftStartedSuffix: ' Votre brouillon {ref}{where} est créé : {link}',
  createdWithFiles:
    'Merci{name} ! Brouillon {ref} ({caseType}){where} créé avec {files}. Ajoutez les dents, la prescription et le délai, puis envoyez : {link}\nLes fichiers envoyés ici dans les {minutes} min à venir rejoindront ce brouillon.',
  createdNoFiles:
    'Merci{name} ! Brouillon {ref} ({caseType}){where} créé. Envoyez les fichiers de scan ici en tant que documents (STL, PLY, OBJ ou ZIP), ou terminez dans l’application : {link}',
  addedFiles: '{files} ajouté(s) au brouillon {ref}{where}. Finalisez votre commande : {link}',
  addedNote: 'Note ajoutée au brouillon {ref}{where}. Finalisez votre commande : {link}',
  skippedOne: '\nNous n’avons pas pu utiliser un fichier{details}.',
  skippedMany: '\nNous n’avons pas pu utiliser {n} fichiers{details}.',
  reasonType: 'ce type de fichier n’est pas accepté',
  reasonTooLarge: 'il est trop volumineux',
  reasonDownload: 'nous n’avons pas pu le télécharger',
  reasonEmpty: 'le fichier est vide',
  reasonCorrupt: 'le fichier a été corrompu pendant le transfert',
  reasonCaseLimit: 'ce cas a atteint sa limite d’envoi',
  reasonUnsupported: 'fichier non pris en charge',
};

const ru: Dict = {
  rateLimited:
    'Мы получили много сообщений с этого номера. Пожалуйста, подождите немного или завершите заказ в приложении.',
  unknownSender:
    'Здравствуйте, это {product}! Мы не нашли аккаунт для этого номера. Зарегистрируйтесь (это займёт минуту) и подтвердите этот номер телефона, затем снова отправьте сканы сюда: {url}',
  noClinic:
    'Ваш аккаунт пока не привязан к клинике, которая может оформлять заказы. Завершите настройку в приложении: {url}',
  unsupported:
    'Пожалуйста, отправляйте сканы как документ (STL, PLY, OBJ или ZIP) с короткой заметкой, например "crown 36".',
  expiredOne:
    'Сообщение, отправленное ранее, не было добавлено: мы храним файлы {minutes} мин, ожидая номер клиники. Отправьте его снова, начав, например, с "clinic 2 crown 36".',
  expiredMany:
    'Сообщения, отправленные ранее ({n}), не были добавлены: мы храним файлы {minutes} мин, ожидая номер клиники. Отправьте их снова, начав, например, с "clinic 2 crown 36".',
  stillUnclear:
    'Мы так и не поняли, для какой клиники это, поэтому отправленное не добавлено. Отправьте его снова, начав, например, с "clinic 2 crown 36".',
  clinicChosenRemember:
    'Хорошо, всё, что вы отправите сюда в течение {hours} ч, попадёт в {clinic}. Отправляйте сканы как документы с заметкой, например "crown 36".',
  clinicChosen:
    'Хорошо, {clinic}. Отправляйте сканы как документы с заметкой, например "crown 36".',
  clinicAsk:
    'Для какой клиники это? Ответьте {replyWith}:\n{list}\nМы сохраним отправленное на {minutes} мин. В следующий раз можно начать, например, с "clinic 2 crown 36".',
  clinicAskAgain:
    'Извините, мы не поняли ответ. Для какой клиники это? Ответьте {replyWith}:\n{list}',
  orJoin: '{first} или {last}',
  forClinic: ' для {clinic}',
  remembered:
    '\n{clinic} остаётся вашей клиникой в WhatsApp на {hours} ч. Чтобы сменить её, начните сообщение с "clinic 1", "clinic 2"…',
  rejectedOne:
    'Не удалось использовать этот файл{details}. Отправляйте сканы STL, PLY, OBJ или ZIP как документы.',
  rejectedMany:
    'Не удалось использовать эти файлы{details}. Отправляйте сканы STL, PLY, OBJ или ZIP как документы.',
  draftStartedSuffix: ' Ваш черновик {ref}{where} создан: {link}',
  createdWithFiles:
    'Спасибо{name}! Черновик {ref} ({caseType}){where} создан, файлы: {files}. Укажите зубы, назначение и срок, затем отправьте кейс: {link}\nФайлы, отправленные сюда в течение {minutes} мин, будут добавлены в этот черновик.',
  createdNoFiles:
    'Спасибо{name}! Черновик {ref} ({caseType}){where} создан. Отправьте файлы сканов сюда как документы (STL, PLY, OBJ или ZIP) или завершите в приложении: {link}',
  addedFiles: 'Файлы {files} добавлены в черновик {ref}{where}. Завершите заказ: {link}',
  addedNote: 'Заметка добавлена в черновик {ref}{where}. Завершите заказ: {link}',
  skippedOne: '\nНе удалось использовать один файл{details}.',
  skippedMany: '\nНе удалось использовать файлы ({n}){details}.',
  reasonType: 'этот тип файла не принимается',
  reasonTooLarge: 'он слишком большой',
  reasonDownload: 'не удалось его скачать',
  reasonEmpty: 'файл пустой',
  reasonCorrupt: 'файл повреждён при передаче',
  reasonCaseLimit: 'для этого кейса достигнут лимит загрузки',
  reasonUnsupported: 'неподдерживаемый файл',
};

export const INTAKE_STRINGS: Record<AppLocale, Dict> = { en, ar, fr, ru };

/** English reason text (attach()) → key, so the reply can show it in the dentist's language. */
const REASON_KEYS = new Map<string, IntakeKey>(
  (Object.keys(en) as IntakeKey[]).filter((k) => k.startsWith('reason')).map((k) => [en[k], k]),
);

/** One intake string in `locale` (English fallback), {params} filled. */
export function t(
  locale: string | null | undefined,
  key: IntakeKey,
  params: Record<string, string | number> = {},
): string {
  const l = matchAppLocale(locale) ?? 'en';
  const s = INTAKE_STRINGS[l][key] ?? en[key];
  return s.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/** A known attach() reason in `locale`; other (e.g. sniff) reasons stay as they are. */
export function reasonText(locale: string | null | undefined, reason: string): string {
  const k = REASON_KEYS.get(reason);
  return k ? t(locale, k) : reason;
}
