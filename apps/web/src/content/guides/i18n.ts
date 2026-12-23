import type { Locale } from '@/lib/i18n/config';
import { GUIDES } from './index';
import type { Guide } from './types';

type GuideText = Pick<Guide, 'title' | 'description' | 'summary'>;

/**
 * Guide titles, descriptions and summaries in other languages (cards, the
 * /guides index, metadata). Guide bodies are English for now; the guide page
 * says so in the visitor's language.
 */
const GUIDE_TEXT: Record<Exclude<Locale, 'en'>, Record<string, GuideText>> = {
  ar: {
    'export-stl-from-intraoral-scanner': {
      title: 'كيفية تصدير ملف STL من الماسح الضوئي داخل الفم للتصميم الخارجي',
      description:
        'ما المسوحات التي يحتاجها مصمم الأسنان الخارجي، والفرق بين STL وPLY وOBJ، وأين يوجد خيار التصدير عادةً في برامج الماسحات الشائعة، مع قائمة تحقق قبل الإرسال.',
      summary:
        'لا يستطيع المصمم الخارجي العمل إلا بما ترسله. يتناول هذا الدليل المسوحات التي يجب التقاطها، وصيغة الملف المفتوحة التي تُصدَّر، وأين يقع خيار التصدير عادةً في برامج الماسحات الشائعة، وما يجب التحقق منه قبل الرفع.',
    },
    'what-a-dental-cad-design-file-contains': {
      title: 'ما الذي يتضمنه ملف تصميم CAD للأسنان (وما الذي يبقى عليك)',
      description:
        'ما الذي يحتويه ملف تصميم التاج أو الجهاز النهائي، ولماذا لا يحمل STL وحدات قياس أو ألوانًا، وما الذي يضيفه 3MF، وأي الخطوات تبقى لدى طابعتك أو جهاز التفريز.',
      summary:
        'عندما تشتري تصميمًا فأنت تتسلّم ملفًا لا ترميمًا. معرفة ما يحتويه هذا الملف، وما يتركه عمدًا لبرنامج الطباعة أو التفريز لديك، تسهّل مراجعة التصميم وتجنّب المفاجآت عند التصنيع.',
    },
    'crown-and-bridge-design-prescription-checklist': {
      title: 'قائمة التحقق لوصفة التيجان والجسور في التصميم الخارجي',
      description:
        'ما يجب كتابته في وصفة التاج أو الجسر للمصمم الخارجي: الترقيم والمادة والحواف ونقاط التماس والإطباق والدمى والوصلات.',
      summary:
        'يعمل المصمم من مسوحاتك ووصفتك فقط. تسرد هذه القائمة ما يجب تضمينه للتيجان والجسور ليطابق التصميم الأول ما تريده تمامًا.',
    },
  },
  fr: {
    'export-stl-from-intraoral-scanner': {
      title: 'Exporter un STL depuis votre scanner intra-oral pour la conception externalisée',
      description:
        'Les empreintes dont un concepteur dentaire externe a besoin, STL, PLY ou OBJ, où se trouve généralement l’export dans les logiciels de scanner courants, et une check-list avant envoi.',
      summary:
        'Un concepteur externe ne peut travailler qu’avec ce que vous envoyez. Ce guide précise les empreintes à réaliser, le format ouvert à exporter, où se trouve l’export dans les logiciels de scanner courants et ce qu’il faut vérifier avant l’envoi.',
    },
    'what-a-dental-cad-design-file-contains': {
      title:
        'Ce que contient un fichier de conception CAO dentaire (et ce qui reste de votre ressort)',
      description:
        'Ce que contient un fichier de conception de couronne ou d’appareil, pourquoi le STL n’a ni unités ni couleur, ce qu’apporte le 3MF et les étapes qui restent à votre imprimante ou usineuse.',
      summary:
        'Quand vous achetez une conception, vous recevez un fichier, pas une restauration. Savoir ce qu’il contient, et ce qu’il laisse volontairement à votre logiciel d’impression ou d’usinage, aide à vérifier la conception et à éviter les surprises à la machine.',
    },
    'crown-and-bridge-design-prescription-checklist': {
      title: 'Check-list de prescription couronnes et bridges pour la conception externalisée',
      description:
        'Que noter sur une prescription de couronne ou de bridge pour un concepteur externe : numérotation, matériau, limites, contacts, occlusion, intermédiaires et connexions.',
      summary:
        'Le concepteur travaille uniquement à partir de vos empreintes et de votre prescription. Cette check-list liste ce qu’il faut indiquer pour les couronnes et bridges afin que la première proposition corresponde à votre intention.',
    },
  },
  ru: {
    'export-stl-from-intraoral-scanner': {
      title: 'Как экспортировать STL из внутриротового сканера для внешнего моделирования',
      description:
        'Какие сканы нужны внешнему стоматологическому дизайнеру, чем отличаются STL, PLY и OBJ, где обычно находится экспорт в популярных программах сканеров, и чек-лист перед отправкой.',
      summary:
        'Внешний дизайнер может работать только с тем, что вы прислали. В руководстве — какие сканы снять, в какой открытый формат экспортировать, где обычно находится экспорт в популярных программах сканеров и что проверить перед загрузкой.',
    },
    'what-a-dental-cad-design-file-contains': {
      title: 'Что содержит файл CAD-дизайна в стоматологии (и что остаётся за вами)',
      description:
        'Что внутри готового файла дизайна коронки или аппарата, почему в STL нет единиц и цвета, что добавляет 3MF и какие этапы остаются за вашим принтером или фрезером.',
      summary:
        'Покупая дизайн, вы получаете файл, а не реставрацию. Понимая, что в нём есть и что он намеренно оставляет программе печати или фрезерования, проще проверить дизайн и избежать сюрпризов на станке.',
    },
    'crown-and-bridge-design-prescription-checklist': {
      title: 'Чек-лист наряда на коронки и мосты для внешнего моделирования',
      description:
        'Что указать в наряде на коронку или мост для внешнего дизайнера: нумерация, материал, границы, контакты, окклюзия, промежуточные части и коннекторы.',
      summary:
        'Дизайнер работает только по вашим сканам и наряду. В этом чек-листе — что указать для коронок и мостов, чтобы первый вариант дизайна совпал с вашим замыслом.',
    },
  },
};

/** Guides in the visitor's language (title, description and summary; bodies stay English). */
export function guidesFor(locale: Locale): Guide[] {
  if (locale === 'en') return GUIDES;
  const t = GUIDE_TEXT[locale];
  return GUIDES.map((g) => (t[g.slug] ? { ...g, ...t[g.slug] } : g));
}

export const guideBySlugIn = (locale: Locale, slug: string) =>
  guidesFor(locale).find((g) => g.slug === slug);

/** Test hook: every guide has text in every language. */
export const GUIDE_TRANSLATIONS = GUIDE_TEXT;
