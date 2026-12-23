/** Extra help-centre page wording (search, navigation, print) in all four languages. */
import type { HelpLocale } from './types';

export interface HelpChrome {
  guides: string;
  videos: string;
  search: string;
  searchHint: string;
  noResults: string;
  englishGuide: string;
  englishVideo: string;
  noVideo: string;
  prev: string;
  next: string;
  inThisSection: string;
  print: string;
  printTitle: string;
  contents: string;
  stuck: string;
  openGuide: string;
}

export const HELP_CHROME: Record<HelpLocale, HelpChrome> = {
  en: {
    guides: '{{n}} guides',
    videos: '{{n}} videos',
    search: 'Search the help centre',
    searchHint: 'For example: approve, payment, upload, revision',
    noResults: 'Nothing found. Try a shorter word.',
    englishGuide: 'This guide is in English for now. A translation is on the way.',
    englishVideo: 'This video is in English for now.',
    noVideo: 'Video coming soon. Follow the steps below.',
    prev: 'Previous',
    next: 'Next',
    inThisSection: 'In this section',
    print: 'Print or save as PDF',
    printTitle: 'User guide',
    contents: 'Contents',
    stuck: 'Still stuck? Write to support@dentacarve.com or use the chat in your case.',
    openGuide: 'Open the guide',
  },
  ar: {
    guides: '{{n}} دليل',
    videos: '{{n}} فيديو',
    search: 'ابحث في مركز المساعدة',
    searchHint: 'مثلاً: موافقة، دفع، رفع، تعديل',
    noResults: 'لم نجد شيئاً. جرّب كلمة أقصر.',
    englishGuide: 'هذا الدليل بالإنجليزية حالياً. الترجمة في الطريق.',
    englishVideo: 'هذا الفيديو بالإنجليزية حالياً.',
    noVideo: 'الفيديو قريباً. اتبع الخطوات أدناه.',
    prev: 'السابق',
    next: 'التالي',
    inThisSection: 'في هذا القسم',
    print: 'اطبع أو احفظ كملف PDF',
    printTitle: 'دليل الاستخدام',
    contents: 'المحتويات',
    stuck:
      'هل ما زلت بحاجة إلى مساعدة؟ راسلنا على support@dentacarve.com أو استخدم المحادثة في حالتك.',
    openGuide: 'افتح الدليل',
  },
  fr: {
    guides: '{{n}} guides',
    videos: '{{n}} vidéos',
    search: 'Rechercher dans le centre d’aide',
    searchHint: 'Par exemple : valider, paiement, envoi, retouche',
    noResults: 'Aucun résultat. Essayez un mot plus court.',
    englishGuide: 'Ce guide est en anglais pour le moment. La traduction arrive bientôt.',
    englishVideo: 'Cette vidéo est en anglais pour le moment.',
    noVideo: 'Vidéo bientôt disponible. Suivez les étapes ci-dessous.',
    prev: 'Précédent',
    next: 'Suivant',
    inThisSection: 'Dans cette section',
    print: 'Imprimer ou enregistrer en PDF',
    printTitle: 'Guide d’utilisation',
    contents: 'Sommaire',
    stuck: 'Besoin d’aide ? Écrivez à support@dentacarve.com ou utilisez le chat de votre cas.',
    openGuide: 'Ouvrir le guide',
  },
  ru: {
    guides: 'Руководств: {{n}}',
    videos: 'Видео: {{n}}',
    search: 'Поиск по центру помощи',
    searchHint: 'Например: одобрить, оплата, загрузка, доработка',
    noResults: 'Ничего не найдено. Попробуйте более короткое слово.',
    englishGuide: 'Пока это руководство на английском. Перевод скоро появится.',
    englishVideo: 'Пока это видео на английском.',
    noVideo: 'Видео скоро появится. Следуйте шагам ниже.',
    prev: 'Назад',
    next: 'Далее',
    inThisSection: 'В этом разделе',
    print: 'Печать или сохранение в PDF',
    printTitle: 'Руководство пользователя',
    contents: 'Содержание',
    stuck: 'Нужна помощь? Напишите на support@dentacarve.com или в чат вашего кейса.',
    openGuide: 'Открыть руководство',
  },
};

export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));
