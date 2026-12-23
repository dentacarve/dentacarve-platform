// Russian — machine-assisted translation of en/ui.ts; needs native review.
import type { HelpUi } from '../types';

export const ui: HelpUi = {
  centreTitle: 'Центр помощи DentaCarve',
  centreLead:
    'Пошаговые инструкции и короткие видео по всем частям DentaCarve: приложению, сайту, кабинету дизайнера и админ-консоли.',
  audience: {
    dentist: {
      title: 'Для врачей и клиник',
      lead: 'Отправьте работу, общайтесь с дизайнером, смотрите 3D-дизайн, одобряйте, платите и скачивайте файлы для печати.',
    },
    designer: {
      title: 'Для дизайнеров и QC',
      lead: 'Берите работы, читайте задание, загружайте дизайн из exocad, проходите контроль качества и следите за заработком.',
    },
    admin: {
      title: 'Для администраторов',
      lead: 'Управляйте платформой: работы, дизайнеры, платежи, цены, планы, настройки, уведомления и отчёты.',
    },
  },
  platform: { app: 'Приложение', web: 'Сайт' },
  needs: 'Перед началом',
  steps: 'Шаги',
  tips: 'Полезно знать',
  watch: 'Смотреть видео',
  printable: 'Инструкция для печати (PDF)',
  videoKicker: 'DentaCarve: как это сделать',
  videoOutro: 'Готово. Больше инструкций и видео — в центре помощи DentaCarve.',
  stepOf: 'Шаг {{n}} из {{total}}',
};
