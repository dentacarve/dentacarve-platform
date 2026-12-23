/** Arabic — machine-assisted translation of en/ui.ts; needs native review. */
import type { HelpUi } from '../types';

export const ui: HelpUi = {
  centreTitle: 'مركز مساعدة DentaCarve',
  centreLead:
    'أدلة خطوة بخطوة وفيديوهات قصيرة لكل جزء من DentaCarve: تطبيق الهاتف، والموقع، ومساحة عمل المصمم، ولوحة الإدارة.',
  audience: {
    dentist: {
      title: 'لأطباء الأسنان والعيادات',
      lead: 'أرسل حالة، وتحدّث مع المصمم، وراجع التصميم ثلاثي الأبعاد، ووافق، وادفع، ونزّل ملفاتك الجاهزة للطباعة.',
    },
    designer: {
      title: 'للمصممين ومراجعي الجودة',
      lead: 'استلم الحالات، واقرأ ملخصها، وارفع تصميمك من exocad، واجتز مراجعة الجودة، وتابع أرباحك.',
    },
    admin: {
      title: 'للمشرفين',
      lead: 'أدِر المنصة: الحالات، والمصممين، والمدفوعات، والأسعار، والخطط، والإعدادات، والإشعارات، والتقارير.',
    },
  },
  platform: { app: 'تطبيق الهاتف', web: 'الموقع' },
  needs: 'قبل أن تبدأ',
  steps: 'الخطوات',
  tips: 'معلومات مفيدة',
  watch: 'شاهد الفيديو',
  printable: 'دليل للطباعة (PDF)',
  videoKicker: 'دليل DentaCarve',
  videoOutro: 'هذا كل شيء. تجد المزيد من الأدلة والفيديوهات في مركز مساعدة DentaCarve.',
  stepOf: 'الخطوة {{n}} من {{total}}',
};
