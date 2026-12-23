/**
 * Russian — machine-assisted translation of en/admin.ts; needs native review.
 * Help centre: admin console guide. The console lives on the website at /admin
 * and is English only, so on-screen labels stay in English inside «…».
 * Same ids and step ids in every language.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'admin', title: 'Начало работы', order: 1 },
  { id: 'cases-and-designers', audience: 'admin', title: 'Работы и дизайнеры', order: 2 },
  { id: 'payments-and-finance', audience: 'admin', title: 'Платежи и финансы', order: 3 },
  { id: 'catalogue-and-pricing', audience: 'admin', title: 'Каталог и цены', order: 4 },
  { id: 'workflow-and-settings', audience: 'admin', title: 'Процесс и настройки', order: 5 },
  { id: 'notifications-and-app', audience: 'admin', title: 'Уведомления и приложение', order: 6 },
  { id: 'people-and-security', audience: 'admin', title: 'Люди и безопасность', order: 7 },
  { id: 'reports-and-audit', audience: 'admin', title: 'Отчёты и аудит', order: 8 },
];

export const articles: HelpArticle[] = [
  // ── Getting started ────────────────────────────────────────────────
  {
    id: 'admin-getting-around-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Вход в админ-консоль и навигация',
    summary:
      'В админ-консоли команда DentaCarve управляет платформой. Вы видите только страницы своей роли, а каждое изменение записывается вместе с причиной.',
    needs: ['Роль сотрудника DentaCarve: Super admin, Admin, Operations или Finance.'],
    steps: [
      {
        id: 'sign-in',
        say: 'Откройте dentacarve.com, нажмите «Войти» и войдите по одноразовому коду.',
        more: 'Паролей нет. Сотрудники входят так же, как клиенты: по коду на номер мобильного или e-mail.',
      },
      {
        id: 'open',
        say: 'Откройте dentacarve.com/admin. Откроется страница «Overview».',
        more: 'Если у вас нет роли сотрудника, вас вернут на обычную главную страницу.',
      },
      {
        id: 'sidebar',
        say: 'Посмотрите на боковое меню. Страницы сгруппированы: Operations, Finance, Configuration, People и Governance.',
        more: 'Operations: Overview, Monitoring, Cases, Designers, Chats. Finance: Payments, Invoices, Payment routing, Credit packs, Reports, Expenses, Analytics. Configuration: Config centre, Case types, Turnaround tiers, Pricing, Workflow, Plans & credits, Notification templates, WhatsApp, Scanner integrations, AI & scan checks, App releases, Push notifications. People: Customers, Users, Roles & permissions. Governance: Audit log.',
      },
      {
        id: 'roles',
        say: 'Посмотрите, какие страницы вам видны. Это зависит от вашей роли.',
        more: 'Super admin видит всё, включая переключатели модулей, роли и чувствительные настройки. Admin видит всё остальное. Operations ведёт работы, назначения, дизайнеров, чаты, клиентов, интеграции сканеров, мониторинг и отчёты. Finance ведёт платежи, возвраты, счета, кредиты, отчёты и расходы. Контролёр QC не пользуется админ-консолью: он работает в разделе дизайнеров.',
      },
      {
        id: 'reason',
        say: 'При сохранении впишите причину в «Reason (saved to the audit log)» и подтвердите.',
        more: 'Причина — не короче 5 символов. Каждое изменение, его автор и причина попадают в «Audit log».',
      },
    ],
    tips: [
      'Страница «Forbidden» — вне вашей роли. Если нужен доступ, обратитесь к super admin.',
      'Админ-консоль всегда на английском, какой бы язык вы ни выбрали в других местах.',
      'Пишите причины так, чтобы коллега потом понял, например «Клиент попросил отменить по телефону».',
    ],
    video: true,
  },
  {
    id: 'admin-overview-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Панель Overview',
    summary:
      'Overview показывает, как идут дела прямо сейчас: открытые работы, сроки под угрозой, выручку и банковские переводы, которые ждут проверки.',
    needs: ['Любая роль сотрудника.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Overview» в боковом меню.',
      },
      {
        id: 'window',
        say: 'Выберите «Window»: 7, 14 или 30 дней.',
        more: 'Период меняет карточку выручки и графики.',
      },
      {
        id: 'cards',
        say: 'Посмотрите карточки: «Open cases», «SLA at risk», «Revenue» и «Bank transfers to verify».',
        more: 'SLA — это таймер срока работы. «SLA at risk» считает работы, близкие к сроку, и показывает, сколько уже просрочено или на паузе.',
      },
      {
        id: 'queue',
        say: 'Нажмите «Open queue» на карточке переводов, чтобы проверить ожидающие платежи.',
      },
      {
        id: 'charts',
        say: 'Ниже — «Revenue per day», «Cases by status», «SLA health» и «Designer utilisation».',
        more: 'Выручка показана по каждой валюте отдельно и никогда не суммируется между валютами. Designer utilisation — активные работы каждого дизайнера относительно лимита. Нажмите там «Manage», чтобы открыть страницу Designers.',
      },
    ],
    tips: ['Страница обновляется сама каждые 60 секунд.'],
    video: true,
  },
  {
    id: 'admin-monitoring-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Состояние системы в Monitoring',
    summary:
      'Monitoring показывает, всё ли в порядке с DentaCarve: API, база данных, ошибки и фоновые задачи. Заходите сюда, если что-то тормозит или не работает.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Monitoring» в боковом меню.',
      },
      {
        id: 'health',
        say: 'Посмотрите верхние карточки: «API», «Database», «Errors · 24 h» и «Job queue».',
      },
      {
        id: 'errors',
        say: 'В «Errors, grouped» выберите «Source», чтобы видеть ошибки api, web, mobile или worker.',
        more: 'Одна и та же ошибка в одном месте — одна группа, так видно, как часто она случается.',
      },
      {
        id: 'jobs',
        say: 'В «Background jobs» найдите упавшую задачу и нажмите кнопку повтора.',
        more: 'Фоновые задачи работают незаметно, например создают предпросмотры или отправляют письма.',
      },
      {
        id: 'retry',
        say: 'В окне «Retry this job» напишите причину и нажмите «Retry».',
        more: 'Задача запустится снова с теми же данными.',
      },
      {
        id: 'latency',
        say: 'Прокрутите до «Latency by route», чтобы увидеть медленные страницы и запросы.',
      },
    ],
    video: true,
  },

  // ── Cases and designers ────────────────────────────────────────────
  {
    id: 'admin-find-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Найти работу',
    summary: 'На странице Cases — все работы всех клиник. Фильтры помогают быстро найти нужную.',
    needs: ['Роль Operations, Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Cases» в боковом меню. Откроется список «All cases».',
      },
      {
        id: 'search',
        say: 'Введите номер работы в «Search», например DC-24790.',
      },
      {
        id: 'filters',
        say: 'Сузьте список фильтрами «Status», «Case type», «Tier» и «SLA».',
        more: 'Tier — скорость выполнения, которую выбрал клиент. Страница запоминает ваши фильтры.',
      },
      {
        id: 'open-case',
        say: 'Нажмите «Open» в строке, чтобы открыть работу целиком.',
      },
    ],
    tips: ['Ничего не найдено? Снимайте фильтры по одному, чтобы увидеть больше работ.'],
    video: true,
  },
  {
    id: 'admin-read-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Страница работы',
    summary:
      'Страница работы показывает всё о ней: статус, заказ-наряд, зубы, версии дизайна, файлы и историю.',
    needs: ['Роль Operations, Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Откройте работу из списка «Cases».',
      },
      {
        id: 'badges',
        say: 'Посмотрите метки вверху: статус, tier, кредиты, цена и срок SLA.',
      },
      {
        id: 'payment',
        say: 'Если видите плашку о незавершённой оплате, нажмите «Open payments», чтобы разобраться.',
      },
      {
        id: 'rx',
        say: 'Посмотрите «Rx» и «Teeth», чтобы понять, что заказал врач.',
        more: 'Rx — это заказ-наряд: указания врача для дизайна.',
      },
      {
        id: 'versions',
        say: 'Следите за работой в «Design versions», «Files» и «Activity».',
        more: '«Activity» — история статусов со временем каждого изменения.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-reassign-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Передать работу другому дизайнеру',
    summary: 'Передайте работу другому дизайнеру, например если кто-то заболел или перегружен.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Откройте работу из списка «Cases».',
      },
      {
        id: 'reassign',
        say: 'Нажмите «Reassign» вверху страницы.',
      },
      {
        id: 'designer',
        say: 'Выберите нового человека в «Designer».',
        more: 'У каждого имени видны активные работы и лимит, а также «off shift», если человек сейчас не на смене.',
      },
      {
        id: 'reason',
        say: 'Напишите причину и нажмите «Reassign».',
        more: 'Новый дизайнер получит уведомление. Прежний дизайнер теряет доступ к работе.',
      },
    ],
    tips: [
      'В списке только люди с ролью Designer или Freelancer.',
      'Выбирайте того, кто на смене и не загружен, чтобы не сорвать срок.',
    ],
    video: true,
  },
  {
    id: 'admin-force-transition-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Сменить статус работы вручную',
    summary:
      'Force transition переводит работу в следующий статус вручную, если обычный процесс застрял. Пользуйтесь осторожно.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Откройте работу из списка «Cases».',
      },
      {
        id: 'force',
        say: 'Нажмите «Force transition» вверху страницы.',
      },
      {
        id: 'move-to',
        say: 'Выберите новый статус в «Move to».',
        more: 'Видны только статусы, которые процесс разрешает из текущего.',
      },
      {
        id: 'confirm',
        say: 'Напишите понятную причину и нажмите «Force transition».',
        more: 'Новый статус сразу видно в метках и в «Activity».',
      },
    ],
    tips: [
      'Процесс не разрешает переходы, которых в нём нет, даже администраторам.',
      'Для некоторых переходов нужно особое разрешение. Если видите ошибку, попросите человека с нужной ролью.',
    ],
    video: true,
  },
  {
    id: 'admin-release-case-from-intake-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Выпустить работу после проверки приёмки',
    summary:
      'Работа в статусе «Intake review» ждёт проверки человеком. Выпустите её, чтобы дизайнеры могли её взять.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'filter',
        say: 'Откройте «Cases» и поставьте «Status» на «Intake review».',
      },
      {
        id: 'open',
        say: 'Нажмите «Open» у работы, которую нужно выпустить.',
      },
      {
        id: 'check',
        say: 'Проверьте «Rx», «Teeth» и «Files», чтобы убедиться, что заказ полный.',
      },
      {
        id: 'force',
        say: 'Нажмите «Force transition».',
      },
      {
        id: 'move-to',
        say: 'В «Move to» выберите «Ready for assignment».',
        more: 'Можно выбрать «On hold», если чего-то не хватает, или «Cancelled».',
      },
      {
        id: 'confirm',
        say: 'Напишите причину и нажмите «Force transition». Теперь дизайнеры могут взять работу.',
      },
    ],
    tips: [
      'Проверка приёмки человеком по умолчанию выключена в «Workflow», и новые работы сразу идут дизайнерам. Этот статус бывает, только если её кто-то включил.',
    ],
    video: true,
  },
  {
    id: 'admin-designer-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Навыки, смена и лимит дизайнера',
    summary:
      'Навыки определяют, какие работы может брать дизайнер. Смена и лимит — когда и сколько.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Designers» в боковом меню. Откроется список «Design team».',
      },
      {
        id: 'edit',
        say: 'Нажмите «Edit» в строке дизайнера.',
      },
      {
        id: 'skills',
        say: 'В поле «Skills» впишите типы работ через запятую, например CROWN_BRIDGE, IMPLANT.',
      },
      {
        id: 'shift',
        say: 'Задайте «Shift start», «Shift end» и «Time zone».',
      },
      {
        id: 'capacity',
        say: 'Задайте «Max active cases» и «Cases per day».',
        more: 'Эти лимиты не дают одному человеку получить слишком много работ сразу.',
      },
      {
        id: 'pay',
        say: 'Задайте «Rate per credit» и отметьте «Freelancer», если человек не в штате.',
      },
      {
        id: 'active',
        say: 'Оставьте «Active (receives cases)» отмеченным, если человек должен получать новые работы.',
      },
      {
        id: 'save',
        say: 'Напишите причину и нажмите «Save».',
      },
    ],
    tips: [
      'Изменения касаются новых назначений. Уже назначенные работы остаются у дизайнера.',
      'Когда человек уходит в отпуск, снимите «Active (receives cases)», а не удаляйте роль.',
    ],
    video: true,
  },
  {
    id: 'admin-add-designer-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Добавить нового дизайнера',
    summary:
      'Человек становится дизайнером, когда получает роль Designer или Freelancer. Затем вы задаёте навыки и смену.',
    needs: [
      'Роль Admin или Super admin.',
      'Человек хотя бы раз входил в DentaCarve и уже состоит в команде DentaCarve Platform.',
    ],
    steps: [
      {
        id: 'users',
        say: 'Нажмите «Users» в боковом меню.',
      },
      {
        id: 'search',
        say: 'Введите имя человека в «Search».',
      },
      {
        id: 'badge',
        say: 'В «Memberships» нажмите на метку роли рядом с «DentaCarve Platform».',
      },
      {
        id: 'role',
        say: 'В «Role» выберите «Designer» или «Freelance designer».',
      },
      {
        id: 'save-role',
        say: 'Напишите причину и нажмите «Save role».',
        more: 'Новая роль работает со следующего действия человека. Входить заново не нужно.',
      },
      {
        id: 'designers',
        say: 'Теперь нажмите «Designers» в боковом меню и найдите нового человека.',
      },
      {
        id: 'edit',
        say: 'Нажмите «Edit», задайте навыки, смену и лимит, затем нажмите «Save».',
        more: 'Подробно о каждом поле — в статье «Навыки, смена и лимит дизайнера».',
      },
    ],
    tips: [
      'Кнопки приглашения пока нет. Человек должен сначала один раз войти.',
      'Роли сотрудников дают только в команде DentaCarve Platform, не в клинике. Если в «Memberships» у человека только клиника, консоль пока не может добавить его в команду.',
      'Роль контролёра QC выдаётся так же.',
    ],
    video: true,
  },
  {
    id: 'admin-chats-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Проверка чатов дизайнеров и врачей',
    summary:
      'Все чаты между дизайнером и врачом сохраняются. DentaCarve отмечает сообщения с контактами или предложениями работать вне платформы.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Chats» в боковом меню.',
      },
      {
        id: 'filter',
        say: 'Выберите «Filter»: «Breach (red)», «Warnings», «Reported», «Unreviewed» или «All».',
        more: 'Нарушение (breach) — это контакты или предложение вне платформы. Предупреждение — что-то, что может им быть. «Reported» — врач или дизайнер пожаловался на сообщение.',
      },
      {
        id: 'search',
        say: 'Чтобы найти одну работу, введите её номер в поиск.',
      },
      {
        id: 'thread',
        say: 'Нажмите на чат, чтобы открыть его.',
      },
      {
        id: 'compare',
        say: 'Сравните исходный текст с «Recipient saw» и прочитайте вердикт ИИ.',
        more: 'Контакты скрыты от собеседника, поэтому в «Recipient saw» видна скрытая версия.',
      },
      {
        id: 'mark',
        say: 'Нажмите «Mark reviewed» у сообщения или «Mark all reviewed» для всего чата.',
      },
    ],
    tips: [
      'Каждое нарушение автоматически даёт дизайнеру страйк. Страйки видны в сводке чата.',
      'Страница только для проверки. Отправлять или удалять сообщения здесь нельзя.',
      'Сброс страйков пока недоступен.',
    ],
    video: true,
  },

  // ── Payments and finance ───────────────────────────────────────────
  {
    id: 'admin-verify-bank-transfer-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Проверить банковский перевод',
    summary:
      'Когда клиент платит переводом, вы проверяете, что деньги пришли, и только потом открываются его файлы.',
    needs: ['Роль Finance, Admin или Super admin.', 'Выписка с банковского счёта компании.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Payments» в боковом меню и выберите «Bank transfers to verify».',
      },
      {
        id: 'review',
        say: 'Нажмите «Review» у перевода.',
      },
      {
        id: 'compare',
        say: 'Сверьте сумму «Expected» и UTR с банковской выпиской.',
        more: 'UTR — номер перевода в банке. Посмотрите и подтверждение оплаты, если клиент его загрузил.',
      },
      {
        id: 'amount',
        say: 'Введите фактически полученную сумму в «Amount received».',
      },
      {
        id: 'verify',
        say: 'Если всё совпадает, нажмите «Verify», напишите причину и нажмите «Verify payment».',
        more: 'Платёж отмечается как полученный, файлы открываются клиенту, и выставляется счёт.',
      },
      {
        id: 'reject',
        say: 'Если денег нет, нажмите «Reject» и напишите причину — клиент её прочитает.',
        more: 'Клиент увидит вашу причину и сможет отправить перевод снова.',
      },
    ],
    tips: [
      'Если сумма другая, «Verify» заблокирован. Отмечайте «Verify anyway (audited)» только когда уверены, например при комиссии банка.',
      'Нет подтверждения? Найдите UTR в выписке перед подтверждением.',
    ],
    video: true,
  },
  {
    id: 'admin-refund-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Вернуть платёж',
    summary:
      'Верните деньги за оплаченный заказ полностью или частично. На каждый возврат выставляется кредит-нота.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Payments» в боковом меню и выберите «All payments».',
      },
      {
        id: 'refund',
        say: 'Найдите платёж и нажмите «Refund».',
      },
      {
        id: 'amount',
        say: 'Введите сумму возврата в «Amount».',
        more: 'Можно вернуть не больше остатка по платежу. Полный остаток подставляется сам.',
      },
      {
        id: 'cancel',
        say: 'Отметьте «Also cancel the paid cases», если работы тоже нужно остановить.',
      },
      {
        id: 'confirm',
        say: 'Напишите причину и нажмите «Issue refund».',
      },
    ],
    tips: [
      'Admin и Finance могут вернуть сумму в пределах лимита роли — по умолчанию 100 в валюте платежа. Больший возврат делает super admin.',
      'Вернуть можно только уже полученные платежи.',
      'Возвраты со страницы работы пока недоступны. Всегда используйте «Payments».',
    ],
    video: false,
  },
  {
    id: 'admin-invoices-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Найти и скачать счета',
    summary:
      'Счета и кредит-ноты создаются автоматически, когда платёж получен или возвращён. Здесь их можно найти и скачать.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Invoices» в боковом меню.',
      },
      {
        id: 'status',
        say: 'Выберите «Status», чтобы видеть выставленные, оплаченные или аннулированные счета.',
      },
      {
        id: 'download',
        say: 'Нажмите кнопку PDF в строке, чтобы скачать счёт.',
      },
    ],
    tips: [
      'Счета нумеруются в пределах финансового года.',
      'В экспортных счетах вместо IGST указан текст LUT.',
    ],
    video: true,
  },
  {
    id: 'admin-payment-routing-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Выбор платёжного провайдера для клиентов',
    summary:
      'Маршрутизация платежей решает, чем платит клиент — Razorpay, Stripe или банковским переводом — по валюте и стране.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Payment routing» в боковом меню.',
      },
      {
        id: 'add',
        say: 'Нажмите «Add rule».',
      },
      {
        id: 'rule',
        say: 'Задайте для правила «Currency», «Country» и «Provider».',
        more: 'Оставьте валюту или страну пустой, чтобы подходила любая.',
      },
      {
        id: 'order',
        say: 'Стрелками вверх и вниз поставьте самое важное правило наверх.',
        more: 'Правила проверяются сверху вниз. Срабатывает первое подходящее.',
      },
      {
        id: 'default',
        say: 'Выберите «Default provider» для платежей, к которым не подошло ни одно правило.',
      },
      {
        id: 'fallback',
        say: 'Включите «Fall back to bank transfer», если нужен запасной вариант, когда провайдер недоступен.',
      },
      {
        id: 'preview',
        say: 'Посмотрите панель «Right now» — что получит клиент.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save routing», напишите причину и подтвердите.',
      },
    ],
    tips: [
      'Предпросмотр учитывает и несохранённые изменения, поэтому проверьте его перед сохранением.',
    ],
    video: true,
  },
  {
    id: 'admin-credit-packs-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Настроить пакеты кредитов',
    summary:
      'Пакеты кредитов позволяют клиентам покупать кредиты сверх плана или без плана. Кредитами оплачиваются работы.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Credit packs» в боковом меню.',
      },
      {
        id: 'enable',
        say: 'Включите «Customers can buy credit packs».',
      },
      {
        id: 'expiry',
        say: 'Задайте «Bought credits expire after (days)» или оставьте пустым, чтобы кредиты не сгорали.',
      },
      {
        id: 'add',
        say: 'Нажмите «Add pack».',
      },
      {
        id: 'details',
        say: 'Заполните «Code», «Label» и «Credits», затем отметьте «Active». Новый пакет сначала выключен.',
      },
      {
        id: 'price',
        say: 'Добавьте цену для каждой валюты, в которой вы продаёте.',
        more: 'Пакет без цены в валюте клиента этому клиенту не показывается.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save packs», напишите причину и подтвердите.',
      },
    ],
    tips: ['Клиенты видят пакеты в порядке этого списка. Меняйте порядок стрелками.'],
    video: true,
  },
  {
    id: 'admin-adjust-credits-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Добавить или списать кредиты клиента',
    summary:
      'Начислите клиенту кредиты, например в знак доброй воли, или спишите кредиты, выданные по ошибке.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Plans & credits» в боковом меню.',
      },
      {
        id: 'adjust',
        say: 'Нажмите «Adjust credits».',
      },
      {
        id: 'customer',
        say: 'Выберите клинику в «Customer».',
      },
      {
        id: 'credits',
        say: 'Введите число в «Credits». Чтобы списать, поставьте минус.',
      },
      {
        id: 'options',
        say: 'При необходимости задайте «Expires» и отметьте «Bonus credits», если клиент за них не платил.',
      },
      {
        id: 'apply',
        say: 'Напишите причину и нажмите «Apply».',
      },
    ],
    tips: ['Каждое изменение записывается в историю кредитов клиента.'],
    video: true,
  },
  {
    id: 'admin-add-expense-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Записать расход компании',
    summary: 'Ведите учёт расходов компании — и уже оплаченных, и ожидающих оплаты.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Expenses» в боковом меню.',
      },
      {
        id: 'add',
        say: 'Нажмите «Add expense».',
      },
      {
        id: 'status',
        say: 'Выберите «Paid» или «Pending (not paid yet)», если расход учтён, но не оплачен.',
      },
      {
        id: 'details',
        say: 'Заполните «Date», «Category», «Item», «Vendor / detail» и «Amount».',
      },
      {
        id: 'payer',
        say: 'Укажите, кто платил, в «Paid by», и «Payment mode».',
        more: 'Для ожидающего расхода можно вместо этого указать «Due date».',
      },
      {
        id: 'receipt',
        say: 'Приложите «Receipt» и добавьте «Notes», если нужно.',
      },
      {
        id: 'reimburse',
        say: 'Отметьте «Reimbursable», если партнёр платил лично и ему нужно вернуть деньги.',
      },
      {
        id: 'save',
        say: 'Нажмите «Add expense», чтобы сохранить. Расход появится в «All expenses».',
      },
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },
  {
    id: 'admin-settle-expenses-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Оплатить расходы и рассчитаться между партнёрами',
    summary: 'Отмечайте ожидающие расходы как оплаченные и смотрите, кто из партнёров кому должен.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Expenses» в боковом меню.',
      },
      {
        id: 'pending',
        say: 'В «Pending payments» нажмите «Mark as paid» у расхода.',
      },
      {
        id: 'paid',
        say: 'Заполните «Paid by», «Payment mode», «Paid on» и итоговую сумму, затем нажмите «Mark as paid».',
      },
      {
        id: 'owes',
        say: 'Прокрутите до «Who owes whom»: сколько заплатил каждый партнёр, его доля и итог.',
        more: 'Здесь учитываются только возмещаемые расходы, оплаченные лично и ещё не закрытые.',
      },
      {
        id: 'square',
        say: 'В «To square up» видно, кто кому и сколько должен заплатить.',
      },
      {
        id: 'settle',
        say: 'Когда деньги вернули, нажмите «Mark all as reimbursed» и подтвердите.',
      },
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },
  {
    id: 'admin-expense-options-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Импорт, экспорт и списки для расходов',
    summary:
      'Загружайте расходы из таблицы, скачивайте их и редактируйте списки для формы расходов.',
    needs: ['Роль Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Expenses» в боковом меню.',
      },
      {
        id: 'import',
        say: 'Нажмите «Import CSV», затем выберите файл или вставьте текст CSV.',
        more: 'В окне перечислены нужные столбцы файла.',
      },
      {
        id: 'export',
        say: 'Нажмите «Export CSV», чтобы скачать расходы.',
      },
      {
        id: 'options',
        say: 'Нажмите «Options», чтобы изменить плательщиков и партнёров, категории и способы оплаты.',
      },
      {
        id: 'shares',
        say: 'Для каждого партнёра задайте его долю в процентах.',
      },
    ],
    tips: [
      'Доли партнёров в сумме должны быть 100%.',
      'Переименование варианта меняет его и в прошлых расходах.',
      'Удалённый расход не восстановить. Проверьте дважды перед подтверждением.',
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },

  // ── Catalogue and pricing ──────────────────────────────────────────
  {
    id: 'admin-case-types-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Добавить или изменить тип работы',
    summary:
      'Типы работ — то, что могут заказать врачи, например коронка или мост. У каждого свои файлы, форма заказ-наряда и чек-лист качества.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Case types» в боковом меню.',
      },
      {
        id: 'new',
        say: 'Нажмите «New case type» или «Edit» у существующего.',
      },
      {
        id: 'basics',
        say: 'На вкладке «Basics» заполните название, код, категорию, вес в кредитах и навык дизайнера.',
        more: 'Вес в кредитах — сколько кредитов плана тратит одна единица. 1.00 — одна коронка. Задайте также мин. и макс. единиц, допустимые tiers и нужны ли соседние зубы (для мостов).',
      },
      {
        id: 'files',
        say: 'На вкладке «Required files» нажмите «Add file slot» для каждого файла от врача.',
      },
      {
        id: 'rx',
        say: 'На вкладке «Rx form» добавьте вопросы для врача. Смотрите живой предпросмотр.',
      },
      {
        id: 'qc',
        say: 'На вкладке «QC checklist» нажмите «Add check» для каждого пункта проверки.',
      },
      {
        id: 'translations',
        say: 'На вкладке «Translations» добавьте названия на арабском, французском и русском.',
      },
      {
        id: 'save',
        say: 'Нажмите «Review & save», напишите причину и нажмите «Save case type».',
      },
    ],
    tips: [
      'Изменения касаются новых заказов. Существующие работы сохраняют свою форму заказ-наряда.',
      'Цены на типы работ задаются в «Pricing».',
    ],
    video: true,
  },
  {
    id: 'admin-tiers-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Настроить сроки выполнения (tiers)',
    summary:
      'Tiers — скорости выполнения на выбор клиента, например стандарт или экспресс. У каждого свой срок, лимит и цена.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Turnaround tiers» в боковом меню.',
      },
      {
        id: 'edit',
        say: 'Нажмите «Edit» у tier или «New tier», чтобы добавить.',
      },
      {
        id: 'hours',
        say: 'Задайте «Turnaround (hours)» и «Calendar».',
        more: 'Календарь определяет, когда идёт таймер: круглосуточно каждый день, в рабочие часы или в часы работы команды.',
      },
      {
        id: 'capacity',
        say: 'Задайте «Daily capacity» и что происходит «When full».',
        more: 'Пустой лимит — без ограничений. При заполнении можно показать следующий слот, вести лист ожидания или скрыть tier.',
      },
      {
        id: 'price',
        say: 'Задайте «Price multiplier». 1.00 — это базовая цена.',
      },
      {
        id: 'save',
        say: 'Проверьте «Time zone» и переводы, напишите причину и нажмите «Save tier».',
      },
    ],
    tips: ['Изменения tier касаются только новых работ. У текущих работ срок не меняется.'],
    video: true,
  },
  {
    id: 'admin-pricing-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Изменить цены',
    summary:
      'Цены хранятся в прайс-листах с версиями. Вы создаёте черновик, меняете его и публикуете с выбранной даты.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Pricing» в боковом меню.',
      },
      {
        id: 'draft',
        say: 'Нажмите «New draft».',
      },
      {
        id: 'details',
        say: 'Выберите «Price list» и дату «Effective from», напишите причину и нажмите «Create draft».',
        more: 'Черновик копирует последнюю версию. Для клиентов ничего не меняется до публикации.',
      },
      {
        id: 'currency',
        say: 'Выберите «Currency», которую хотите изменить.',
      },
      {
        id: 'edit',
        say: 'Измените цены для каждого типа работы и tier. Изменённые цены становятся янтарными.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save draft».',
      },
      {
        id: 'publish',
        say: 'Нажмите «Publish», напишите причину и подтвердите.',
      },
      {
        id: 'preview',
        say: 'В «Price preview» проверьте, сколько заплатит клиент.',
        more: 'Выберите организацию, тип работы, единицы и tier. Расчёт тот же, что при оплате.',
      },
    ],
    tips: [
      'Старые заказы сохраняют цену, по которой были оформлены. Новые цены действуют с даты вступления в силу.',
    ],
    video: true,
  },
  {
    id: 'admin-plans-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Создать или изменить план',
    summary:
      'Планы — это подписки для клиентов. План может включать кредиты, скидку на каждую работу или и то, и другое.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Plans & credits» в боковом меню.',
      },
      {
        id: 'new',
        say: 'Нажмите «New plan» или «Edit plan» у существующего.',
      },
      {
        id: 'basics',
        say: 'Заполните «Name», «Code», «Duration» и «Discount on every case (%)».',
      },
      {
        id: 'price',
        say: 'Задайте основную валюту и цену, добавьте цены в других валютах.',
      },
      {
        id: 'credits',
        say: 'Задайте «Credits included», «Overage per credit» и «Rollover periods».',
        more: '0 кредитов — подписка только со скидкой. Overage — цена каждого лишнего кредита. Пусто — без перерасхода.',
      },
      {
        id: 'perks',
        say: 'Впишите «Perks», по одному в строке, и добавьте переводы.',
      },
      {
        id: 'flags',
        say: 'Отметьте «Private» для плана для одного клиента и оставьте «Active» отмеченным.',
      },
      {
        id: 'save',
        say: 'Напишите причину и нажмите «Save plan».',
      },
    ],
    tips: [
      'При сохранении создаётся новая версия плана. Текущие подписчики перейдут на неё при следующем продлении.',
    ],
    video: true,
  },

  // ── Workflow and settings ──────────────────────────────────────────
  {
    id: 'admin-workflow-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Изменить процесс работы',
    summary:
      'Процесс (workflow) — список шагов, через которые проходит каждая работа. Можно включать и выключать необязательные шаги и публиковать новую версию.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Workflow» в боковом меню.',
      },
      {
        id: 'draft',
        say: 'Нажмите «Edit as new draft».',
        more: 'Опубликованную версию нельзя менять напрямую. Вы всегда работаете с черновиком.',
      },
      {
        id: 'steps',
        say: 'В «Steps» включите или выключите необязательные шаги.',
        more: 'Шаги: проверка приёмки человеком (по умолчанию выкл.), контроль качества (вкл.), оплата до выдачи файлов (всегда вкл.), автоназначение и автозакрытие после скачивания.',
      },
      {
        id: 'graph',
        say: 'На схеме протяните от одного статуса к другому, чтобы добавить переход.',
        more: 'Нажмите на линию, чтобы увидеть, кто может сделать этот переход, или удалить его.',
      },
      {
        id: 'validate',
        say: 'Нажмите «Validate», чтобы проверить процесс на ошибки.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save draft».',
      },
      {
        id: 'publish',
        say: 'Нажмите «Publish», напишите причину и нажмите «Publish workflow».',
      },
    ],
    tips: [
      'Публикация касается только новых работ. Текущие работы остаются на своей версии.',
      'Оплата до выдачи файлов всегда включена, поэтому файлы никогда не выдаются до оплаты.',
    ],
    video: true,
  },
  {
    id: 'admin-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Изменить настройку или флаг функции',
    summary:
      'В Config centre — все настройки и переключатели функций. Настройку можно изменить для всех или только для страны, плана, клиники, роли или пользователя.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Config centre» в боковом меню.',
      },
      {
        id: 'search',
        say: 'Введите часть названия настройки в «Search settings».',
        more: 'Отметьте «Flags only», чтобы видеть только переключатели вкл./выкл.',
      },
      {
        id: 'edit',
        say: 'Нажмите «Edit» у настройки.',
      },
      {
        id: 'scope',
        say: 'Выберите «Scope»: Global, Country, Plan, Organization, Role или User.',
        more: 'Scope — для кого действует настройка. Для всего, кроме Global, заполните также «Scope id».',
      },
      {
        id: 'value',
        say: 'Измените значение в форме.',
        more: 'Некоторые настройки показаны как текст JSON. Внимательно проверьте скобки.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save», напишите причину и нажмите «Save setting».',
        more: 'Изменение действует сразу.',
      },
      {
        id: 'reset',
        say: 'Чтобы отменить переопределение, нажмите «Reset to default».',
      },
    ],
    tips: [
      'Побеждает самый точный scope: пользователь, затем организация, роль, план, страна и в конце global.',
      'В «All overrides» видны все scope, где настройка изменена.',
      'Настройки с пометкой «Sensitive» может менять только super admin.',
    ],
    video: true,
  },
  {
    id: 'admin-modules-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Включить или выключить модуль',
    summary:
      'Модули — крупные части DentaCarve, например способ оплаты или интеграция. Super admin может их включать и выключать.',
    needs: ['Роль Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Config centre» в боковом меню и прокрутите до «Module registry».',
      },
      {
        id: 'check',
        say: 'Перед изменением прочитайте зависимости модуля.',
        more: 'Модуль, от которого зависят другие, нельзя выключить, пока они включены.',
      },
      {
        id: 'toggle',
        say: 'Нажмите переключатель модуля.',
      },
      {
        id: 'confirm',
        say: 'Напишите причину и подтвердите.',
      },
    ],
    tips: [
      'Модули с пометкой «Core» заблокированы и всегда включены.',
      'Выключенный модуль скрывает свои страницы и функции для всех. Сначала предупредите команду.',
    ],
    video: false,
  },
  {
    id: 'admin-ai-scan-checks-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Черновики ИИ и проверка качества сканов',
    summary:
      'DentaCarve может проверять каждый загруженный скан и ставить ему оценку, а также готовить для дизайнеров первый черновик от ИИ.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «AI & scan checks» в боковом меню.',
      },
      {
        id: 'ai',
        say: 'В блоке «AI first draft» включите или выключите «AI prep package on». Сохраняется сразу.',
        more: 'Можно также запускать его автоматически при отправке и выбирать по типу работы.',
      },
      {
        id: 'check',
        say: 'В «Scan quality check» включите «Check scans after upload».',
        more: 'Каждый скан получает оценку от 0 до 100 с понятным описанием проблем, например дыр или низкого разрешения.',
      },
      {
        id: 'scores',
        say: 'Задайте «Warn below score» и «Too low below score».',
      },
      {
        id: 'block',
        say: 'Включите «Stop submit when quality is too low», если плохие сканы нужно блокировать.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save thresholds». Пороги сохраняются сразу.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-scanner-integrations-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Интеграции сканеров',
    summary:
      'Клиенты могут подключить облако своего сканера, например 3Shape или Medit, и сканы будут сами приходить в DentaCarve.',
    needs: ['Роль Operations, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Scanner integrations» в боковом меню.',
      },
      {
        id: 'connectors',
        say: 'В «Connectors» включите облака сканеров, которые могут подключать клиенты.',
        more: 'Облака с пометкой «Partner agreement needed» недоступны клиентам, пока не настроены ключи.',
      },
      {
        id: 'sync',
        say: 'В «Sync options» выберите «Hourly polling» и «Create draft orders automatically».',
        more: 'Опрос значит, что DentaCarve каждый час ищет новые сканы. Задайте тип работы и срок по умолчанию для черновиков и нажмите «Save defaults».',
      },
      {
        id: 'connections',
        say: 'В «Connections» нажмите «Sync», чтобы сразу получить новые сканы клиента.',
      },
      {
        id: 'log',
        say: 'Смотрите «Sync log» — там все попытки и ошибки.',
      },
    ],
    video: true,
  },

  // ── Notifications and the app ──────────────────────────────────────
  {
    id: 'admin-templates-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Тексты уведомлений',
    summary:
      'Меняйте текст писем, push-уведомлений и сообщений в приложении DentaCarve на каждом языке.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Notification templates» в боковом меню.',
      },
      {
        id: 'language',
        say: 'Выберите «Language»: английский, арабский, французский или русский.',
      },
      {
        id: 'event',
        say: 'Выберите в списке сообщение, которое хотите изменить.',
        more: 'Каждое сообщение связано с событием, например «дизайн готов», и отправляется по e-mail, push или в приложении.',
      },
      {
        id: 'switch',
        say: 'Переключатель «Send this notification» включает или выключает сообщение.',
      },
      {
        id: 'text',
        say: 'Измените «Subject» и «Body». Переменные в фигурных скобках не трогайте.',
        more: 'Переменные подставляются для каждого человека, например номер работы. Список допустимых переменных — под текстом.',
      },
      {
        id: 'preview',
        say: 'Проверьте «Preview».',
      },
      {
        id: 'save',
        say: 'Нажмите «Save», напишите причину и нажмите «Save template».',
      },
    ],
    tips: [
      'Ошиблись? Нажмите «Restore default text».',
      'SMS и сообщения с кодом входа здесь пока не редактируются.',
    ],
    video: true,
  },
  {
    id: 'admin-whatsapp-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Сообщения WhatsApp и приём сканов',
    summary:
      'DentaCarve может присылать новости по работам в WhatsApp и принимать сканы, которые врачи отправляют на номер WhatsApp.',
    needs: [
      'Роль Admin или Super admin.',
      'Шаблоны, одобренные Meta для вашего аккаунта WhatsApp.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «WhatsApp» в боковом меню.',
      },
      {
        id: 'event',
        say: 'В «Template messages» выберите событие и нажмите «Add».',
      },
      {
        id: 'template',
        say: 'Введите название шаблона Meta и язык, затем включите его.',
      },
      {
        id: 'save-templates',
        say: 'Нажмите «Save templates», напишите причину и подтвердите.',
      },
      {
        id: 'intake',
        say: 'В «Scan intake» включите «Accept scans on WhatsApp».',
      },
      {
        id: 'defaults',
        say: 'Задайте тип работы и срок по умолчанию для сообщений, где они не указаны.',
        more: 'Задайте также, сколько времени файлы добавляются в один черновик и сколько сообщений в час можно от одного отправителя.',
      },
      {
        id: 'save-intake',
        say: 'Нажмите «Save intake», напишите причину и подтвердите.',
      },
    ],
    tips: [
      'Если на странице написано, что канал WhatsApp выключен, сначала включите его в «Config centre».',
      'Так отправлять сканы могут только врачи с подтверждённым номером мобильного.',
    ],
    video: true,
  },
  {
    id: 'admin-push-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Отправить push-уведомление пользователям',
    summary:
      'Отправьте сообщение на телефоны, например чтобы рассказать о новой услуге. Вы выбираете, кому и когда.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Push notifications» в боковом меню. Откроется вкладка «Compose».',
      },
      {
        id: 'text',
        say: 'Введите «Title» и «Message» и при желании добавьте картинку.',
      },
      {
        id: 'tap',
        say: 'Выберите, что откроется, в «When tapped, open».',
      },
      {
        id: 'audience',
        say: 'Выберите «Audience»: Everyone, Customers, Designers, Staff, одна организация или один пользователь.',
        more: 'Откройте «Refine», чтобы выбрать по платформе, версии приложения, языку или недавней активности.',
      },
      {
        id: 'test',
        say: 'Нажмите «Send test to me», чтобы увидеть уведомление на своём телефоне.',
      },
      {
        id: 'when',
        say: 'Выберите «Send now» или «Schedule» и укажите время.',
      },
      {
        id: 'send',
        say: 'Нажмите кнопку отправки и подтвердите.',
      },
    ],
    tips: [
      'Отправленный push нельзя отозвать. Запланированный можно отменить в «Campaigns» до отправки.',
      'Кнопка «Reuse» в «Campaigns» копирует старое сообщение.',
      'В «Devices» нажмите «Prune stale», чтобы убрать телефоны, которые больше не получают сообщения.',
      'Те, кто выключил push в настройках, ничего не получат.',
    ],
    video: false,
  },
  {
    id: 'admin-app-releases-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Выпуск обновлений приложения и минимальная версия',
    summary:
      'Управляйте тем, кто получает обновление приложения, и запрещайте очень старые версии.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «App releases» в боковом меню.',
      },
      {
        id: 'channel',
        say: 'Выберите «Channel» и «Platform».',
      },
      {
        id: 'rollout',
        say: 'В блоке обновлений по воздуху нажмите процент, чтобы отправить обновление большему числу людей.',
        more: 'OTA — обновление приложения без магазина приложений. Начните с малого, например 20%, и дойдите до 100%, если всё хорошо.',
      },
      {
        id: 'problems',
        say: 'Если что-то пошло не так, нажмите «Pause» или «Roll back».',
        more: '«Archive» скрывает старое обновление из списка.',
      },
      {
        id: 'gate',
        say: 'В «Native version gate» задайте «Latest build» и «Minimum supported build».',
        more: 'Сборки старше минимальной блокируются и должны обновиться из магазина. Проверьте также «Store link» и текст об обновлении.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save gate», напишите причину и подтвердите.',
      },
    ],
    tips: [
      'Новые обновления публикуют разработчики через CI. Они появляются здесь, чтобы вы их раскатили.',
      'Поднимайте минимальную сборку, только когда старые версии должны перестать работать.',
    ],
    video: true,
  },

  // ── People and security ────────────────────────────────────────────
  {
    id: 'admin-customers-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Найти, приостановить или восстановить клиента',
    summary:
      'На странице Customers — все клиники и лаборатории. Клиента можно приостановить, например за неоплаченные счета.',
    needs: [
      'Смотреть клиентов может любая роль сотрудника.',
      'Приостановить или восстановить — роль Admin или Super admin.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Customers» в боковом меню.',
      },
      {
        id: 'search',
        say: 'Введите название клиники в «Search».',
        more: 'В каждой строке — страна, валюта, план, кредиты, участники и работы.',
      },
      {
        id: 'suspend',
        say: 'Нажмите «Suspend» в строке.',
      },
      {
        id: 'confirm',
        say: 'Напишите причину и снова нажмите «Suspend».',
        more: 'Участники выходят из системы и не могут делать новые заказы. Текущие работы продолжаются.',
      },
      {
        id: 'reactivate',
        say: 'Чтобы потом отменить, нажмите «Reactivate» и подтвердите.',
      },
    ],
    tips: ['Добавлять или удалять участников клиники здесь пока нельзя.'],
    video: true,
  },
  {
    id: 'admin-users-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Сменить роль пользователя или приостановить его',
    summary: 'На странице Users — все люди. Здесь меняют роль человека или запрещают ему вход.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Users» в боковом меню.',
      },
      {
        id: 'find',
        say: 'Введите имя в «Search». Отметьте «Staff only», чтобы видеть только команду DentaCarve.',
        more: 'Телефоны и e-mail частично скрыты ради приватности.',
      },
      {
        id: 'badge',
        say: 'Нажмите на метку роли в «Memberships», чтобы изменить эту роль.',
      },
      {
        id: 'role',
        say: 'Выберите новую «Role», напишите причину и нажмите «Save role».',
        more: 'Изменение действует со следующего действия человека.',
      },
      {
        id: 'suspend',
        say: 'Чтобы заблокировать, нажмите «Suspend», напишите причину и подтвердите.',
        more: 'Все сеансы человека сразу завершаются. Нажмите «Reactivate», чтобы вернуть доступ.',
      },
    ],
    tips: [
      'Так человек становится дизайнером, контролёром QC или администратором. Кнопки приглашения нет.',
      'Роль Super admin может выдать только super admin.',
      'Свою роль сотрудника изменить нельзя.',
    ],
    video: true,
  },
  {
    id: 'admin-roles-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Роли и разрешения',
    summary:
      'Роль — это набор разрешений. Super admin может менять, что разрешено каждой роли, или создать новую роль.',
    needs: ['Роль Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Roles & permissions» в боковом меню.',
      },
      {
        id: 'pick',
        say: 'Выберите роль из списка или нажмите «New role».',
      },
      {
        id: 'details',
        say: 'Для новой роли заполните «Name», «Scope» и «Description».',
        more: 'Scope — для кого роль: для организации клиента или для платформы сотрудников DentaCarve.',
      },
      {
        id: 'permissions',
        say: 'Отметьте нужные роли разрешения. Они сгруппированы по модулям.',
      },
      {
        id: 'save',
        say: 'Нажмите «Save role», напишите причину и подтвердите.',
      },
    ],
    tips: [
      'Все с этой ролью получат новые разрешения при следующем действии.',
      'Давайте роли только то, что нужно. Снятие разрешения может помешать ежедневной работе людей.',
    ],
    video: false,
  },

  // ── Reports and audit ──────────────────────────────────────────────
  {
    id: 'admin-reports-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Построить и скачать отчёт',
    summary:
      'Отчёты показывают выручку, работы, сроки, работу дизайнеров и балансы клиентов за любой период.',
    needs: ['Роль Operations, Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Reports» в боковом меню.',
      },
      {
        id: 'report',
        say: 'Выберите «Report», например выручку, выполнение SLA или продуктивность дизайнеров.',
      },
      {
        id: 'period',
        say: 'Задайте даты «From» и «To» и «Group by» по неделям или месяцам.',
      },
      {
        id: 'run',
        say: 'Нажмите «Run», чтобы увидеть отчёт на экране.',
      },
      {
        id: 'download',
        say: 'Нажмите «CSV» или «PDF», чтобы скачать.',
      },
      {
        id: 'background',
        say: 'Для долгого периода нажмите «Run in background». Мы пришлём письмо, когда отчёт будет готов.',
        more: 'Готовые фоновые отчёты также появляются в «Recent runs». Ссылки на скачивание действуют недолго.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-analytics-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Аналитика сайта и приложения',
    summary:
      'Analytics показывает, как люди находят DentaCarve и сколько из них регистрируются, заказывают и платят.',
    needs: ['Роль Operations, Finance, Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Analytics» в боковом меню.',
      },
      {
        id: 'period',
        say: 'Выберите период и «Platform».',
      },
      {
        id: 'totals',
        say: 'Посмотрите итоги: «Visitors», «Sessions», «Sign-ups», «Paid orders» и «Revenue».',
      },
      {
        id: 'funnel',
        say: 'В «Conversion funnel» видно, на каком шаге люди уходят.',
        more: 'Воронка идёт от посетителей к новым аккаунтам, первым заказам, одобренным дизайнам и оплаченным заказам.',
      },
      {
        id: 'sources',
        say: 'Ниже — «Daily trend», «Acquisition» и топ страниц, CTA и событий.',
        more: 'Acquisition показывает, откуда пришли посетители. CTA — кнопка, призывающая к действию, например «Sign up».',
      },
      {
        id: 'explore',
        say: 'В «Events explorer» отфильтруйте события и нажмите «Export CSV», чтобы скачать их.',
      },
    ],
    tips: ['В число посетителей входят только те, кто принял cookie аналитики.'],
    video: true,
  },
  {
    id: 'admin-audit-log-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Кто что изменил: журнал аудита',
    summary: 'Журнал аудита записывает каждое изменение в консоли: кто, когда и с какой причиной.',
    needs: ['Роль Admin или Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Нажмите «Audit log» в боковом меню.',
      },
      {
        id: 'filter',
        say: 'Фильтруйте по «Entity», «Action», id пользователя или датам «From» и «To».',
        more: 'Entity — вид изменённого объекта, например Setting или Case.',
      },
      {
        id: 'expand',
        say: 'Нажмите «Show before and after» в строке, чтобы точно увидеть изменения.',
        more: 'Там же виден request id — он помогает разработчикам найти нужные логи.',
      },
      {
        id: 'more',
        say: 'Нажмите «Load more», чтобы увидеть более старые записи.',
      },
    ],
    tips: ['Записи нельзя изменить или удалить.'],
    video: true,
  },
];
