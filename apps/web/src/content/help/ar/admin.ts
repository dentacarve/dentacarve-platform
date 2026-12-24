/**
 * Arabic — machine-assisted translation of en/admin.ts; needs native review.
 *
 * Help centre: admin console guide. The console lives on the website at /admin
 * and is English only, so on-screen labels stay in English inside «…».
 * Same ids and step ids in every language.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'admin', title: 'البداية', order: 1 },
  { id: 'cases-and-designers', audience: 'admin', title: 'الحالات والمصممون', order: 2 },
  { id: 'payments-and-finance', audience: 'admin', title: 'المدفوعات والمالية', order: 3 },
  { id: 'catalogue-and-pricing', audience: 'admin', title: 'الكتالوج والأسعار', order: 4 },
  { id: 'workflow-and-settings', audience: 'admin', title: 'سير العمل والإعدادات', order: 5 },
  { id: 'notifications-and-app', audience: 'admin', title: 'الإشعارات والتطبيق', order: 6 },
  { id: 'people-and-security', audience: 'admin', title: 'الأشخاص والأمان', order: 7 },
  { id: 'reports-and-audit', audience: 'admin', title: 'التقارير وسجل التدقيق', order: 8 },
];

export const articles: HelpArticle[] = [
  // ── Getting started ────────────────────────────────────────────────
  {
    id: 'admin-getting-around-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'تسجيل الدخول والتنقل في لوحة الإدارة',
    summary:
      'لوحة الإدارة هي المكان الذي يدير منه فريق DentaCarve المنصة. ترى فقط الصفحات التي يسمح بها دورك، ويُسجَّل كل تغيير مع السبب الذي تكتبه.',
    needs: ['دور ضمن فريق DentaCarve: Super admin أو Admin أو Operations أو Finance.'],
    steps: [
      {
        id: 'sign-in',
        say: 'افتح dentacarve.com، واضغط «تسجيل الدخول»، وادخل بالرمز الذي نرسله لك.',
        more: 'لا توجد كلمات مرور. يسجّل الفريق الدخول مثل العملاء، برمز يصل إلى الجوال أو البريد الإلكتروني.',
      },
      {
        id: 'open',
        say: 'افتح dentacarve.com/admin. تُفتح صفحة «Overview».',
        more: 'إذا لم يكن لديك دور في الفريق، تعود إلى صفحتك الرئيسية العادية.',
      },
      {
        id: 'sidebar',
        say: 'انظر إلى القائمة الجانبية. الصفحات مقسّمة إلى Operations وFinance وConfiguration وPeople وGovernance.',
        more: 'Operations: Overview وMonitoring وCases وDesigners وChats. Finance: Payments وInvoices وPayment routing وCredit packs وReports وExpenses وAnalytics. Configuration: Config centre وCase types وTurnaround tiers وPricing وWorkflow وPlans & credits وNotification templates وWhatsApp وScanner integrations وAI & scan checks وApp releases وPush notifications. People: Customers وUsers وRoles & permissions. Governance: Audit log.',
      },
      {
        id: 'roles',
        say: 'لاحظ الصفحات التي تراها. دورك هو الذي يحددها.',
        more: 'يرى Super admin كل شيء، بما في ذلك مفاتيح الوحدات والأدوار والإعدادات الحساسة. ويرى Admin كل ما عدا ذلك. ويتولى Operations الحالات والإسناد والمصممين والمحادثات والعملاء وتكاملات الماسحات والمراقبة والتقارير. ويتولى Finance المدفوعات والاستردادات والفواتير والأرصدة والتقارير والمصروفات. لا يستخدم مراجع الجودة لوحة الإدارة، بل يعمل في مساحة المصمم.',
      },
      {
        id: 'reason',
        say: 'عند حفظ تغيير، اكتب السبب في «Reason (saved to the audit log)»، ثم أكّد.',
        more: 'يجب أن يكون السبب 5 أحرف على الأقل. يُسجَّل كل تغيير، ومن قام به، ولماذا في «Audit log».',
      },
    ],
    tips: [
      'الصفحة التي تقول «Forbidden» خارج صلاحيات دورك. اطلب الوصول من Super admin إن احتجته.',
      'لوحة الإدارة بالإنجليزية دائماً، مهما كانت اللغة التي اخترتها في مكان آخر.',
      'اكتب أسباباً يفهمها زميلك لاحقاً، مثلاً «طلب العميل الإلغاء هاتفياً».',
    ],
    video: true,
  },
  {
    id: 'admin-overview-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'قراءة لوحة Overview',
    summary:
      'تبيّن صفحة Overview حال العمل الآن: الحالات المفتوحة، والمواعيد المعرّضة للتأخير، والإيرادات، والتحويلات البنكية التي تنتظرك.',
    needs: ['أي دور ضمن الفريق.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Overview» في القائمة الجانبية.',
      },
      {
        id: 'window',
        say: 'اختر «Window» بمدة 7 أو 14 أو 30 يوماً.',
        more: 'تغيّر المدة بطاقة الإيرادات والرسوم البيانية.',
      },
      {
        id: 'cards',
        say: 'اقرأ البطاقات: «Open cases» و«SLA at risk» و«Revenue» و«Bank transfers to verify».',
        more: 'SLA هو مؤقت الموعد النهائي للحالة. تعدّ «SLA at risk» الحالات القريبة من موعدها، وتبيّن أيضاً عدد المتأخرة أو المتوقفة.',
      },
      {
        id: 'queue',
        say: 'اضغط «Open queue» في بطاقة التحويلات البنكية لمراجعة المدفوعات المنتظرة.',
      },
      {
        id: 'charts',
        say: 'مرّر للأسفل لترى «Revenue per day» و«Cases by status» و«SLA health» و«Designer utilisation».',
        more: 'تظهر الإيرادات لكل عملة على حدة ولا تُجمع بين العملات. ويبيّن Designer utilisation الحالات النشطة مقابل حدّ كل مصمم. اضغط «Manage» هناك لفتح صفحة Designers.',
      },
    ],
    tips: ['تتحدث الصفحة تلقائياً كل 60 ثانية.'],
    video: true,
  },
  {
    id: 'admin-monitoring-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'فحص صحة النظام في Monitoring',
    summary:
      'تبيّن صفحة Monitoring إن كانت DentaCarve تعمل بشكل سليم: الـ API، وقاعدة البيانات، والأخطاء، والمهام الخلفية. استخدمها عندما يبدو شيء بطيئاً أو معطلاً.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Monitoring» في القائمة الجانبية.',
      },
      {
        id: 'health',
        say: 'اقرأ البطاقات العلوية: «API» و«Database» و«Errors · 24 h» و«Job queue».',
      },
      {
        id: 'errors',
        say: 'في «Errors, grouped»، اختر «Source» لترى أخطاء api أو web أو mobile أو worker.',
        more: 'الخطأ نفسه في المكان نفسه يُجمع في مجموعة واحدة، فترى كم مرة يتكرر.',
      },
      {
        id: 'jobs',
        say: 'في «Background jobs»، ابحث عن مهمة فاشلة واضغط زر إعادة المحاولة بجانبها.',
        more: 'المهام الخلفية أعمال تجري خلف الكواليس، مثل تجهيز المعاينات أو إرسال الرسائل.',
      },
      {
        id: 'retry',
        say: 'في «Retry this job»، اكتب السبب واضغط «Retry».',
        more: 'تعمل المهمة مجدداً بالمدخلات نفسها.',
      },
      {
        id: 'latency',
        say: 'مرّر إلى «Latency by route» لترى الصفحات أو الطلبات البطيئة.',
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
    title: 'البحث عن حالة',
    summary: 'تعرض صفحة Cases كل حالة من كل عيادة. استخدم الفلاتر لتجد الحالة بسرعة.',
    needs: ['دور Operations أو Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Cases» في القائمة الجانبية. تُفتح قائمة «All cases».',
      },
      {
        id: 'search',
        say: 'اكتب رقم الحالة في «Search»، مثلاً DC-24790.',
      },
      {
        id: 'filters',
        say: 'ضيّق القائمة بفلاتر «Status» و«Case type» و«Tier» و«SLA».',
        more: 'Tier هي سرعة التسليم التي اختارها العميل. وتتذكر الصفحة فلاترك في المرة القادمة.',
      },
      {
        id: 'open-case',
        say: 'اضغط «Open» على صف لترى الحالة كاملة.',
      },
    ],
    tips: ['لا نتائج؟ أزل فلتراً واحداً كل مرة لترى حالات أكثر.'],
    video: true,
  },
  {
    id: 'admin-read-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'قراءة صفحة الحالة',
    summary:
      'تعرض صفحة الحالة كل شيء عنها: حالتها، والوصفة، والأسنان، وإصدارات التصميم، والملفات، والسجل.',
    needs: ['دور Operations أو Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'افتح حالة من قائمة «Cases».',
      },
      {
        id: 'badges',
        say: 'اقرأ الشارات في الأعلى: الحالة، والفئة، والأرصدة، والسعر، وموعد SLA.',
      },
      {
        id: 'payment',
        say: 'إذا رأيت شريط دفع غير مكتمل، اضغط «Open payments» لمتابعته.',
      },
      {
        id: 'rx',
        say: 'راجع «Rx» و«Teeth» لترى ما طلبه طبيب الأسنان.',
        more: 'Rx هي الوصفة: تعليمات طبيب الأسنان للتصميم.',
      },
      {
        id: 'versions',
        say: 'انظر إلى «Design versions» و«Files» و«Activity» لتتابع العمل.',
        more: '«Activity» هو سجل الحالات، مع وقت كل تغيير.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-reassign-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'نقل حالة إلى مصمم آخر',
    summary: 'انقل الحالة إلى مصمم آخر، مثلاً عندما يكون أحدهم مريضاً أو مثقلاً بالعمل.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'افتح الحالة من قائمة «Cases».',
      },
      {
        id: 'reassign',
        say: 'اضغط «Reassign» في أعلى الصفحة.',
      },
      {
        id: 'designer',
        say: 'اختر الشخص الجديد في «Designer».',
        more: 'يظهر بجانب كل اسم عدد حالاته النشطة مقابل حدّه، و«off shift» إن لم يكن يعمل الآن.',
      },
      {
        id: 'reason',
        say: 'اكتب السبب، ثم اضغط «Reassign».',
        more: 'يصل إشعار للمصمم الجديد. ويفقد المصمم السابق الوصول إلى الحالة.',
      },
    ],
    tips: [
      'يظهر في القائمة فقط من لديهم دور Designer أو Freelancer.',
      'اختر شخصاً في مناوبته ولديه سعة متاحة حتى لا يفوت الموعد.',
    ],
    video: true,
  },
  {
    id: 'admin-force-transition-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'نقل الحالة إلى حالة أخرى يدوياً',
    summary:
      'يتيح لك «Force transition» نقل الحالة بنفسك إلى خطوتها التالية عندما يتعطل المسار العادي. استخدمه بحذر.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'افتح الحالة من قائمة «Cases».',
      },
      {
        id: 'force',
        say: 'اضغط «Force transition» في أعلى الصفحة.',
      },
      {
        id: 'move-to',
        say: 'اختر الحالة الجديدة في «Move to».',
        more: 'ترى فقط الحالات التي يسمح بها سير العمل انطلاقاً من الحالة الحالية.',
      },
      {
        id: 'confirm',
        say: 'اكتب سبباً واضحاً، ثم اضغط «Force transition».',
        more: 'تظهر الحالة الجديدة فوراً في الشارات وفي «Activity».',
      },
    ],
    tips: [
      'يرفض سير العمل أي انتقال غير معرَّف، حتى للمشرفين.',
      'بعض الانتقالات تحتاج صلاحية خاصة. إذا ظهر خطأ، اطلب ذلك ممن لديه الدور المناسب.',
    ],
    video: true,
  },
  {
    id: 'admin-release-case-from-intake-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'إطلاق حالة من مراجعة الاستقبال',
    summary: 'الحالة في «Intake review» تنتظر أن يفحصها شخص. أطلقها ليستلمها المصممون.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'filter',
        say: 'افتح «Cases» واجعل «Status» على «Intake review».',
      },
      {
        id: 'open',
        say: 'اضغط «Open» على الحالة التي تريد إطلاقها.',
      },
      {
        id: 'check',
        say: 'راجع «Rx» و«Teeth» و«Files» لتتأكد أن الطلب مكتمل.',
      },
      {
        id: 'force',
        say: 'اضغط «Force transition».',
      },
      {
        id: 'move-to',
        say: 'في «Move to»، اختر «Ready for assignment».',
        more: 'ويمكنك أيضاً اختيار «On hold» إذا كان شيء ناقصاً، أو «Cancelled».',
      },
      {
        id: 'confirm',
        say: 'اكتب السبب، ثم اضغط «Force transition». يستطيع المصممون الآن استلام الحالة.',
      },
    ],
    tips: [
      'مراجعة الاستقبال اليدوية متوقفة افتراضياً في «Workflow»، فتذهب الحالات الجديدة مباشرة إلى المصممين. لن ترى هذه الحالة إلا إذا فعّلها أحد.',
    ],
    video: true,
  },
  {
    id: 'admin-designer-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'ضبط مهارات المصمم ومناوبته وسعته',
    summary:
      'تحدد المهارات الحالات التي يستطيع المصمم استلامها. وتحدد المناوبة والسعة متى وكم حالة.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Designers» في القائمة الجانبية. تُفتح قائمة «Design team».',
      },
      {
        id: 'edit',
        say: 'اضغط «Edit» على صف المصمم.',
      },
      {
        id: 'skills',
        say: 'في «Skills»، اكتب أنواع الحالات التي يصممها، مفصولة بفواصل، مثل CROWN_BRIDGE, IMPLANT.',
      },
      {
        id: 'shift',
        say: 'اضبط «Shift start» و«Shift end» و«Time zone».',
      },
      {
        id: 'capacity',
        say: 'اضبط «Max active cases» و«Cases per day».',
        more: 'تمنع هذه الحدود أن يحصل شخص واحد على حالات كثيرة في وقت واحد.',
      },
      {
        id: 'pay',
        say: 'اضبط «Rate per credit»، وحدّد «Freelancer» إذا لم يكن من الفريق الداخلي.',
      },
      {
        id: 'active',
        say: 'أبقِ «Active (receives cases)» محدداً، إلا إذا كان يجب ألا يستلم حالات جديدة.',
      },
      {
        id: 'save',
        say: 'اكتب السبب، ثم اضغط «Save».',
      },
    ],
    tips: [
      'تنطبق التغييرات على الإسنادات الجديدة. تبقى الحالات المُسندة مع المصمم.',
      'ألغِ تحديد «Active (receives cases)» عندما يأخذ أحدهم إجازة، بدلاً من حذف دوره.',
    ],
    video: true,
  },
  {
    id: 'admin-add-designer-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'إضافة مصمم جديد',
    summary:
      'يصبح الشخص مصمماً عندما يحصل على دور Designer أو Freelancer. بعدها تضبط مهاراته ومناوبته.',
    needs: [
      'دور Admin أو Super admin.',
      'سجّل الشخص الدخول إلى DentaCarve مرة واحدة على الأقل، وهو عضو في فريق DentaCarve Platform.',
    ],
    steps: [
      {
        id: 'users',
        say: 'اضغط «Users» في القائمة الجانبية.',
      },
      {
        id: 'search',
        say: 'اكتب اسم الشخص في «Search».',
      },
      {
        id: 'badge',
        say: 'تحت «Memberships»، اضغط شارة الدور بجانب «DentaCarve Platform».',
      },
      {
        id: 'role',
        say: 'في «Role»، اختر «Designer» أو «Freelance designer».',
      },
      {
        id: 'save-role',
        say: 'اكتب السبب، ثم اضغط «Save role».',
        more: 'يعمل الدور الجديد من الإجراء التالي للشخص. لا يحتاج إلى تسجيل الدخول مجدداً.',
      },
      {
        id: 'designers',
        say: 'الآن اضغط «Designers» في القائمة الجانبية وابحث عن الشخص الجديد.',
      },
      {
        id: 'edit',
        say: 'اضغط «Edit» واضبط مهاراته ومناوبته وسعته، ثم اضغط «Save».',
        more: 'راجع دليل «ضبط مهارات المصمم ومناوبته وسعته» لكل حقل.',
      },
    ],
    tips: [
      'لا يوجد زر دعوة بعد. يجب أن يسجّل الشخص الدخول مرة أولاً.',
      'أدوار الفريق تُعطى فقط في فريق DentaCarve Platform، لا في عيادة. إذا ظهرت للشخص عيادة فقط تحت «Memberships»، فلا تستطيع اللوحة إضافته إلى الفريق بعد.',
      'تُعطي دور مراجع الجودة بالطريقة نفسها.',
    ],
    video: true,
  },
  {
    id: 'admin-chats-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'مراجعة محادثات المصممين وأطباء الأسنان',
    summary:
      'تُحفظ كل محادثة بين مصمم وطبيب أسنان. تعلّم DentaCarve الرسائل التي تشارك بيانات تواصل أو تعرض عملاً خارج المنصة.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Chats» في القائمة الجانبية.',
      },
      {
        id: 'filter',
        say: 'اختر «Filter»: «Breach (red)» أو «Warnings» أو «Reported» أو «Unreviewed» أو «All».',
        more: 'المخالفة (Breach) تعني بيانات تواصل أو عرضاً خارج المنصة. والتحذير شيء قد يكون كذلك. و«Reported» تعني أن طبيبًا أو مصممًا أبلغ عن رسالة.',
      },
      {
        id: 'search',
        say: 'للعثور على حالة واحدة، اكتب رقمها في مربع البحث.',
      },
      {
        id: 'thread',
        say: 'اضغط على محادثة لفتحها.',
      },
      {
        id: 'compare',
        say: 'قارن النص الأصلي مع «Recipient saw»، واقرأ حكم الذكاء الاصطناعي.',
        more: 'تُخفى بيانات التواصل عن الطرف الآخر، لذا يعرض «Recipient saw» النسخة المخفية.',
      },
      {
        id: 'mark',
        say: 'اضغط «Mark reviewed» على رسالة، أو «Mark all reviewed» للمحادثة كلها.',
      },
    ],
    tips: [
      'كل مخالفة تضيف إنذاراً للمصمم تلقائياً. ترى إنذاراته في ملخص المحادثة.',
      'هذه الصفحة للمراجعة فقط. لا يمكنك إرسال الرسائل أو حذفها هنا.',
      'إعادة ضبط الإنذارات غير متاحة بعد.',
    ],
    video: true,
  },

  // ── Payments and finance ───────────────────────────────────────────
  {
    id: 'admin-verify-bank-transfer-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'التحقق من تحويل بنكي',
    summary: 'عندما يدفع العميل بتحويل بنكي، تتأكد من وصول المبلغ قبل أن تُفتح ملفاته.',
    needs: ['دور Finance أو Admin أو Super admin.', 'كشف حساب شركتك البنكي.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Payments» في القائمة الجانبية واختر «Bank transfers to verify».',
      },
      {
        id: 'review',
        say: 'اضغط «Review» على تحويل.',
      },
      {
        id: 'compare',
        say: 'قارن المبلغ «Expected» ورقم UTR مع كشف حسابك البنكي.',
        more: 'UTR هو الرقم المرجعي للتحويل لدى البنك. وانظر أيضاً إلى إثبات الدفع إن رفعه العميل.',
      },
      {
        id: 'amount',
        say: 'اكتب المبلغ الذي وصلك فعلاً في «Amount received».',
      },
      {
        id: 'verify',
        say: 'إذا تطابق، اضغط «Verify»، واكتب السبب، ثم اضغط «Verify payment».',
        more: 'يسجّل هذا الدفع كمستلَم، ويتيح الملفات للعميل، ويُصدر الفاتورة.',
      },
      {
        id: 'reject',
        say: 'إذا لم يصل المبلغ، اضغط «Reject» واكتب سبباً سيقرأه العميل.',
        more: 'يرى العميل سببك ويمكنه إرسال التحويل مرة أخرى.',
      },
    ],
    tips: [
      'إذا اختلف المبلغ، يبقى «Verify» مقفلاً. حدّد «Verify anyway (audited)» فقط عندما تكون متأكداً، مثلاً بعد رسوم بنكية.',
      'لم يُرفع إثبات؟ تحقق من رقم UTR في الكشف قبل التأكيد.',
    ],
    video: true,
  },
  {
    id: 'admin-refund-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'استرداد دفعة',
    summary: 'أعِد المال عن طلب مدفوع، كاملاً أو جزئياً. يُصدر إشعار دائن لكل استرداد.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Payments» في القائمة الجانبية واختر «All payments».',
      },
      {
        id: 'refund',
        say: 'ابحث عن الدفعة واضغط «Refund».',
      },
      {
        id: 'amount',
        say: 'اكتب المبلغ المراد استرداده في «Amount».',
        more: 'يمكنك استرداد ما تبقى من الدفعة كحد أقصى. ويُملأ المبلغ المتبقي كاملاً تلقائياً.',
      },
      {
        id: 'cancel',
        say: 'حدّد «Also cancel the paid cases» إذا كان يجب إيقاف الحالات أيضاً.',
      },
      {
        id: 'confirm',
        say: 'اكتب السبب، ثم اضغط «Issue refund».',
      },
    ],
    tips: [
      'يستطيع Admin وFinance الاسترداد حتى حدّ دورهما، وهو 100 بعملة الدفعة افتراضياً. الاسترداد الأكبر يجب أن يصدره Super admin.',
      'يمكن استرداد الدفعات المستلمة فقط.',
      'الاسترداد من صفحة الحالة غير متاح بعد. استخدم «Payments» دائماً.',
    ],
    video: false,
  },
  {
    id: 'admin-invoices-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'البحث عن الفواتير وتنزيلها',
    summary:
      'تُنشأ الفواتير والإشعارات الدائنة تلقائياً عند استلام دفعة أو استردادها. هنا تجدها وتنزّلها.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Invoices» في القائمة الجانبية.',
      },
      {
        id: 'status',
        say: 'اختر «Status» لعرض الفواتير الصادرة أو المدفوعة أو الملغاة.',
      },
      {
        id: 'download',
        say: 'اضغط زر PDF في الصف لتنزيل الفاتورة.',
      },
    ],
    tips: ['تُرقَّم الفواتير لكل سنة مالية.', 'تحمل فواتير التصدير نص LUT بدلاً من IGST.'],
    video: true,
  },
  {
    id: 'admin-payment-routing-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'اختيار مزوّد الدفع الذي يستخدمه العملاء',
    summary:
      'يحدد Payment routing إن كان العميل يدفع عبر Razorpay أو Stripe أو تحويل بنكي، حسب العملة والدولة.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Payment routing» في القائمة الجانبية.',
      },
      {
        id: 'add',
        say: 'اضغط «Add rule».',
      },
      {
        id: 'rule',
        say: 'اضبط «Currency» و«Country» و«Provider» للقاعدة.',
        more: 'اترك العملة أو الدولة فارغة لتطابق أي قيمة.',
      },
      {
        id: 'order',
        say: 'استخدم السهمين للأعلى والأسفل لوضع أهم قاعدة في الأعلى.',
        more: 'تُفحص القواعد من الأعلى إلى الأسفل. وأول قاعدة تتطابق هي التي تُطبَّق.',
      },
      {
        id: 'default',
        say: 'اختر «Default provider» للمدفوعات التي لا تطابق أي قاعدة.',
      },
      {
        id: 'fallback',
        say: 'فعّل «Fall back to bank transfer» إذا أردت بديلاً عندما يتعطل مزوّد.',
      },
      {
        id: 'preview',
        say: 'راجع لوحة «Right now» لترى ما سيحصل عليه العميل.',
      },
      {
        id: 'save',
        say: 'اضغط «Save routing»، واكتب السبب، وأكّد.',
      },
    ],
    tips: ['تشمل المعاينة التغييرات التي لم تحفظها بعد، فراجعها قبل الحفظ.'],
    video: true,
  },
  {
    id: 'admin-credit-packs-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'إعداد باقات الأرصدة',
    summary:
      'تتيح باقات الأرصدة للعملاء شراء أرصدة إضافة إلى الخطة أو دونها. تُدفع الحالات بالأرصدة.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Credit packs» في القائمة الجانبية.',
      },
      {
        id: 'enable',
        say: 'فعّل «Customers can buy credit packs».',
      },
      {
        id: 'expiry',
        say: 'اضبط «Bought credits expire after (days)»، أو اتركه فارغاً لكي لا تنتهي أبداً.',
      },
      {
        id: 'add',
        say: 'اضغط «Add pack».',
      },
      {
        id: 'details',
        say: 'املأ «Code» و«Label» و«Credits»، ثم ضع علامة على «Active». الحزم الجديدة تبدأ متوقفة.',
      },
      {
        id: 'price',
        say: 'أضف سعراً لكل عملة تبيع بها.',
        more: 'الباقة التي ليس لها سعر بعملة العميل لا تظهر لذلك العميل.',
      },
      {
        id: 'save',
        say: 'اضغط «Save packs»، واكتب السبب، وأكّد.',
      },
    ],
    tips: ['يرى العملاء الباقات بترتيب هذه القائمة. استخدم الأسهم لتغييره.'],
    video: true,
  },
  {
    id: 'admin-adjust-credits-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'إضافة أرصدة عميل أو خصمها',
    summary: 'امنح العميل أرصدة إضافية، مثلاً كبادرة حسن نية، أو اخصم أرصدة أُعطيت بالخطأ.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Plans & credits» في القائمة الجانبية.',
      },
      {
        id: 'adjust',
        say: 'اضغط «Adjust credits».',
      },
      {
        id: 'customer',
        say: 'اختر العيادة في «Customer».',
      },
      {
        id: 'credits',
        say: 'اكتب العدد في «Credits». استخدم علامة السالب لخصم الأرصدة.',
      },
      {
        id: 'options',
        say: 'اضبط «Expires» إن لزم، وحدّد «Bonus credits» إذا لم يدفع العميل ثمنها.',
      },
      {
        id: 'apply',
        say: 'اكتب السبب، ثم اضغط «Apply».',
      },
    ],
    tips: ['يُسجَّل كل تغيير في سجل أرصدة العميل.'],
    video: true,
  },
  {
    id: 'admin-add-expense-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'تسجيل مصروف للشركة',
    summary: 'تابع ما تنفقه الشركة، سواء دُفع بالفعل أو ما زال معلّقاً.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Expenses» في القائمة الجانبية.',
      },
      {
        id: 'add',
        say: 'اضغط «Add expense».',
      },
      {
        id: 'status',
        say: 'اختر «Paid»، أو «Pending (not paid yet)» إذا كان مسجلاً لكنه لم يُدفع.',
      },
      {
        id: 'details',
        say: 'املأ «Date» و«Category» و«Item» و«Vendor / detail» و«Amount».',
      },
      {
        id: 'payer',
        say: 'اختر من دفع في «Paid by»، و«Payment mode».',
        more: 'للمصروف المعلّق يمكنك إضافة «Due date» بدلاً من ذلك.',
      },
      {
        id: 'receipt',
        say: 'أرفق «Receipt» وأضف أي «Notes».',
      },
      {
        id: 'reimburse',
        say: 'حدّد «Reimbursable» إذا دفع أحد الشركاء من ماله ويجب أن يُردّ له.',
      },
      {
        id: 'save',
        say: 'اضغط «Add expense» للحفظ. يظهر المصروف في «All expenses».',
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
    title: 'دفع المصروفات المعلّقة والتسوية بين الشركاء',
    summary: 'سجّل المصروفات المعلّقة كمدفوعة، واعرف أي شريك يدين لمن.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Expenses» في القائمة الجانبية.',
      },
      {
        id: 'pending',
        say: 'في «Pending payments»، اضغط «Mark as paid» على مصروف.',
      },
      {
        id: 'paid',
        say: 'املأ «Paid by» و«Payment mode» و«Paid on» والمبلغ النهائي، ثم اضغط «Mark as paid».',
      },
      {
        id: 'owes',
        say: 'مرّر إلى «Who owes whom» لترى ما دفعه كل شريك وحصته والصافي.',
        more: 'تُحسب هنا فقط المصروفات القابلة للاسترداد التي دُفعت شخصياً ولم تُسوَّ بعد.',
      },
      {
        id: 'square',
        say: 'اقرأ «To square up» لتعرف من يدفع لمن، وكم.',
      },
      {
        id: 'settle',
        say: 'بعد ردّ المال، اضغط «Mark all as reimbursed» وأكّد.',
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
    title: 'استيراد المصروفات وتصديرها وإعداد قوائمها',
    summary: 'أدخل المصروفات من جدول بيانات، ونزّلها، وعدّل القوائم المستخدمة في نموذج المصروف.',
    needs: ['دور Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Expenses» في القائمة الجانبية.',
      },
      {
        id: 'import',
        say: 'اضغط «Import CSV»، ثم اختر ملفاً أو الصق نص CSV.',
        more: 'تعرض النافذة الأعمدة التي يحتاجها الملف.',
      },
      {
        id: 'export',
        say: 'اضغط «Export CSV» لتنزيل مصروفاتك.',
      },
      {
        id: 'options',
        say: 'اضغط «Options» لتعديل الدافعين والشركاء والفئات وطرق الدفع.',
      },
      {
        id: 'shares',
        say: 'لكل شريك، اضبط نسبة حصته.',
      },
    ],
    tips: [
      'يجب أن يكون مجموع حصص الشركاء 100%.',
      'إعادة تسمية خيار تغيّر اسمه في المصروفات السابقة أيضاً.',
      'حذف مصروف يزيله نهائياً. تحقق مرتين قبل التأكيد.',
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
    title: 'إضافة نوع حالة أو تغييره',
    summary:
      'أنواع الحالات هي ما يستطيع أطباء الأسنان طلبه، مثل تاج أو جسر. لكل نوع ملفاته ونموذج وصفته وقائمة فحص الجودة الخاصة به.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Case types» في القائمة الجانبية.',
      },
      {
        id: 'new',
        say: 'اضغط «New case type»، أو «Edit» على نوع موجود.',
      },
      {
        id: 'basics',
        say: 'في «Basics»، املأ الاسم والرمز والفئة ووزن الأرصدة ومهارة المصمم.',
        more: 'وزن الأرصدة هو عدد أرصدة الخطة التي تستهلكها الوحدة الواحدة. 1.00 يساوي تاجاً واحداً. اضبط أيضاً الحد الأدنى والأقصى للوحدات، والفئات المسموحة، وهل يجب أن تكون الأسنان متجاورة، للجسور.',
      },
      {
        id: 'files',
        say: 'في «Required files»، اضغط «Add file slot» لكل ملف يجب أن يرفعه طبيب الأسنان.',
      },
      {
        id: 'rx',
        say: 'في «Rx form»، أضف الأسئلة التي يجيب عنها طبيب الأسنان. وتابع المعاينة المباشرة.',
      },
      {
        id: 'qc',
        say: 'في «QC checklist»، اضغط «Add check» لكل نقطة يجب أن يؤكدها المراجع.',
      },
      {
        id: 'translations',
        say: 'في «Translations»، أضف الأسماء بالعربية والفرنسية والروسية.',
      },
      {
        id: 'save',
        say: 'اضغط «Review & save»، واكتب السبب، ثم اضغط «Save case type».',
      },
    ],
    tips: [
      'تنطبق التغييرات على الطلبات الجديدة. تحتفظ الحالات الحالية بنموذج الوصفة الذي بدأت به.',
      'تُضبط أسعار أنواع الحالات في «Pricing».',
    ],
    video: true,
  },
  {
    id: 'admin-tiers-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'ضبط فئات التسليم',
    summary:
      'الفئات هي سرعات التسليم التي يختارها العملاء، مثل العادية أو السريعة. لكل فئة موعدها وسعتها وسعرها.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Turnaround tiers» في القائمة الجانبية.',
      },
      {
        id: 'edit',
        say: 'اضغط «Edit» على فئة، أو «New tier» لإضافة فئة.',
      },
      {
        id: 'hours',
        say: 'اضبط «Turnaround (hours)» و«Calendar».',
        more: 'يحدد التقويم متى يعمل المؤقت: طوال اليوم كل يوم، أو ساعات العمل، أو ساعات وجود الفريق.',
      },
      {
        id: 'capacity',
        say: 'اضبط «Daily capacity» وما يحدث «When full».',
        more: 'اترك السعة فارغة لعدم وضع حد. وعند الامتلاء، يمكنك عرض الموعد التالي، أو استخدام قائمة انتظار، أو إخفاء الفئة.',
      },
      {
        id: 'price',
        say: 'اضبط «Price multiplier». القيمة 1.00 تعني السعر الأساسي.',
      },
      {
        id: 'save',
        say: 'راجع «Time zone» والترجمات، واكتب السبب، ثم اضغط «Save tier».',
      },
    ],
    tips: ['تنطبق تغييرات الفئات على الحالات الجديدة فقط. تحتفظ الحالات الجارية بموعدها.'],
    video: true,
  },
  {
    id: 'admin-pricing-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'تغيير الأسعار',
    summary:
      'الأسعار محفوظة في قوائم أسعار بإصدارات. تُنشئ مسودة، وتعدّلها، وتنشرها بدءاً من تاريخ تختاره.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Pricing» في القائمة الجانبية.',
      },
      {
        id: 'draft',
        say: 'اضغط «New draft».',
      },
      {
        id: 'details',
        say: 'اختر «Price list» وتاريخ «Effective from»، واكتب السبب، ثم اضغط «Create draft».',
        more: 'تنسخ المسودة أحدث إصدار. لا يتغير شيء للعملاء حتى تنشر.',
      },
      {
        id: 'currency',
        say: 'اختر «Currency» التي تريد تعديلها.',
      },
      {
        id: 'edit',
        say: 'غيّر الأسعار لكل نوع حالة وفئة. تتلوّن الأسعار المعدّلة بالكهرماني.',
      },
      {
        id: 'save',
        say: 'اضغط «Save draft».',
      },
      {
        id: 'publish',
        say: 'اضغط «Publish»، واكتب السبب، وأكّد.',
      },
      {
        id: 'preview',
        say: 'استخدم «Price preview» لتعرف ما سيدفعه العميل.',
        more: 'اختر مؤسسة ونوع حالة ووحدات وفئة. تستخدم الحسابات نفسها المستخدمة عند الدفع.',
      },
    ],
    tips: ['تحتفظ الطلبات القديمة بالسعر الذي عُرض عليها. وتنطبق الأسعار الجديدة من تاريخ السريان.'],
    video: true,
  },
  {
    id: 'admin-plans-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'إنشاء خطة أو تغييرها',
    summary:
      'الخطط اشتراكات يشترك فيها العملاء. قد تتضمن الخطة أرصدة، أو خصماً على كل حالة، أو كليهما.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Plans & credits» في القائمة الجانبية.',
      },
      {
        id: 'new',
        say: 'اضغط «New plan»، أو «Edit plan» على خطة موجودة.',
      },
      {
        id: 'basics',
        say: 'املأ «Name» و«Code» و«Duration» و«Discount on every case (%)».',
      },
      {
        id: 'price',
        say: 'اضبط العملة الأساسية والسعر، وأضف أسعاراً لعملات أخرى.',
      },
      {
        id: 'credits',
        say: 'اضبط «Credits included» و«Overage per credit» و«Rollover periods».',
        more: '0 أرصدة يعني اشتراك خصم فقط. والزيادة هي سعر كل رصيد إضافي. اتركها فارغة لعدم وجود زيادة.',
      },
      {
        id: 'perks',
        say: 'اكتب «Perks»، ميزة في كل سطر، وأضف الترجمات.',
      },
      {
        id: 'flags',
        say: 'حدّد «Private» لخطة مخصصة لعميل واحد، وأبقِ «Active» محدداً.',
      },
      {
        id: 'save',
        say: 'اكتب السبب، ثم اضغط «Save plan».',
      },
    ],
    tips: ['الحفظ يُنشئ إصداراً جديداً من الخطة. ينتقل المشتركون الحاليون إليه عند التجديد التالي.'],
    video: true,
  },

  // ── Workflow and settings ──────────────────────────────────────────
  {
    id: 'admin-workflow-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'تغيير سير عمل الحالات',
    summary:
      'سير العمل هو قائمة الخطوات التي تمر بها كل حالة. يمكنك تفعيل الخطوات الاختيارية أو إيقافها، ونشر إصدار جديد.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Workflow» في القائمة الجانبية.',
      },
      {
        id: 'draft',
        say: 'اضغط «Edit as new draft».',
        more: 'لا يمكن تغيير الإصدار المنشور مباشرة. تعمل دائماً على مسودة.',
      },
      {
        id: 'steps',
        say: 'في «Steps»، فعّل الخطوات الاختيارية أو أوقفها.',
        more: 'الخطوات: Human intake review، متوقفة افتراضياً؛ وQuality control، مفعّلة؛ وPayment before release، مفعّلة دائماً؛ وAutomatic assignment؛ وAuto-close after download.',
      },
      {
        id: 'graph',
        say: 'في المخطط، اسحب من حالة إلى أخرى لإضافة انتقال بينهما.',
        more: 'اضغط على خط لترى من يستطيع القيام بهذا الانتقال، أو لحذفه.',
      },
      {
        id: 'validate',
        say: 'اضغط «Validate» للتأكد من خلو سير العمل من الأخطاء.',
      },
      {
        id: 'save',
        say: 'اضغط «Save draft».',
      },
      {
        id: 'publish',
        say: 'اضغط «Publish»، واكتب السبب، ثم اضغط «Publish workflow».',
      },
    ],
    tips: [
      'النشر يؤثر على الحالات الجديدة فقط. تحتفظ الحالات الجارية بالإصدار الذي بدأت به.',
      'خطوة Payment before release مفعّلة دائماً، فلا تُتاح الملفات أبداً قبل الدفع.',
    ],
    video: true,
  },
  {
    id: 'admin-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'تغيير إعداد أو مفتاح ميزة',
    summary:
      'يحتوي Config centre على كل إعداد ومفتاح ميزة. يمكنك تغيير الإعداد للجميع، أو لدولة أو خطة أو عيادة أو دور أو مستخدم فقط.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Config centre» في القائمة الجانبية.',
      },
      {
        id: 'search',
        say: 'اكتب جزءاً من اسم الإعداد في «Search settings».',
        more: 'حدّد «Flags only» لترى مفاتيح التشغيل والإيقاف فقط.',
      },
      {
        id: 'edit',
        say: 'اضغط «Edit» على الإعداد.',
      },
      {
        id: 'scope',
        say: 'اختر «Scope»: Global أو Country أو Plan أو Organization أو Role أو User.',
        more: 'النطاق يعني على من ينطبق الإعداد. لأي نطاق غير Global، املأ أيضاً «Scope id».',
      },
      {
        id: 'value',
        say: 'غيّر القيمة في النموذج.',
        more: 'بعض الإعدادات تظهر كنص JSON. راجع الأقواس بعناية.',
      },
      {
        id: 'save',
        say: 'اضغط «Save»، واكتب السبب، ثم اضغط «Save setting».',
        more: 'يسري التغيير فوراً.',
      },
      {
        id: 'reset',
        say: 'للتراجع عن تخصيص، اضغط «Reset to default».',
      },
    ],
    tips: [
      'النطاق الأدق هو الذي يُطبَّق: المستخدم، ثم المؤسسة، فالدور، فالخطة، فالدولة، وGlobal أخيراً.',
      'راجع «All overrides» لترى كل نطاق تغيّر فيه الإعداد.',
      'الإعدادات المعلّمة «Sensitive» لا يغيّرها إلا Super admin.',
    ],
    video: true,
  },
  {
    id: 'admin-modules-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'تفعيل وحدة أو إيقافها',
    summary:
      'الوحدات أجزاء كبيرة من DentaCarve، مثل طريقة دفع أو تكامل. يستطيع Super admin تفعيلها أو إيقافها.',
    needs: ['دور Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Config centre» في القائمة الجانبية ومرّر إلى «Module registry».',
      },
      {
        id: 'check',
        say: 'اقرأ اعتماديات الوحدة قبل تغييرها.',
        more: 'الوحدة التي تعتمد عليها وحدات أخرى لا يمكن إيقافها حتى تُوقف تلك الوحدات.',
      },
      {
        id: 'toggle',
        say: 'اضغط مفتاح الوحدة.',
      },
      {
        id: 'confirm',
        say: 'اكتب السبب وأكّد.',
      },
    ],
    tips: [
      'الوحدات المعلّمة «Core» مقفلة ومفعّلة دائماً.',
      'إيقاف وحدة يخفي صفحاتها وميزاتها عن الجميع. أخبر الفريق أولاً.',
    ],
    video: false,
  },
  {
    id: 'admin-ai-scan-checks-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'إعداد مسودات الذكاء الاصطناعي وفحص جودة المسوحات',
    summary:
      'تستطيع DentaCarve فحص كل مسح مرفوع وإعطاءه درجة، وتجهيز مسودة أولى بالذكاء الاصطناعي للمصممين.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «AI & scan checks» في القائمة الجانبية.',
      },
      {
        id: 'ai',
        say: 'في «AI first draft»، شغّل أو أوقف «AI prep package on». يُحفظ فور الضغط.',
        more: 'يمكنك أيضاً تشغيله تلقائياً عند الإرسال، واختياره لكل نوع حالة.',
      },
      {
        id: 'check',
        say: 'في «Scan quality check»، فعّل «Check scans after upload».',
        more: 'يحصل كل مسح على درجة من 0 إلى 100 مع مشكلات مكتوبة بلغة بسيطة، مثل الثقوب أو الدقة المنخفضة.',
      },
      {
        id: 'scores',
        say: 'اضبط «Warn below score» و«Too low below score».',
      },
      {
        id: 'block',
        say: 'فعّل «Stop submit when quality is too low» إذا أردت منع المسوحات السيئة.',
      },
      {
        id: 'save',
        say: 'اضغط «Save thresholds». تُحفظ فورًا.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-scanner-integrations-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'إدارة تكاملات الماسحات',
    summary:
      'يستطيع العملاء ربط سحابة الماسح لديهم، مثل 3Shape أو Medit، فتصل المسوحات إلى DentaCarve تلقائياً.',
    needs: ['دور Operations أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Scanner integrations» في القائمة الجانبية.',
      },
      {
        id: 'connectors',
        say: 'في «Connectors»، فعّل سحابات الماسحات التي يمكن للعملاء ربطها.',
        more: 'السحابات المعلّمة «Partner agreement needed» تبقى متوقفة للعملاء حتى تُضبط مفاتيحها.',
      },
      {
        id: 'sync',
        say: 'في «Sync options»، اختر «Hourly polling» و«Create draft orders automatically».',
        more: 'الاستطلاع يعني أن DentaCarve تبحث عن مسوحات جديدة كل ساعة. اضبط نوع الحالة وفئة التسليم الافتراضيين للمسودات، ثم اضغط «Save defaults».',
      },
      {
        id: 'connections',
        say: 'في «Connections»، اضغط «Sync» لجلب مسوحات العميل الجديدة الآن.',
      },
      {
        id: 'log',
        say: 'راجع «Sync log» لترى كل محاولة وأي إخفاق.',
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
    title: 'تعديل نصوص الإشعارات',
    summary:
      'غيّر نصوص الرسائل البريدية والإشعارات الفورية والرسائل داخل التطبيق التي ترسلها DentaCarve، بكل لغة.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Notification templates» في القائمة الجانبية.',
      },
      {
        id: 'language',
        say: 'اختر «Language»: الإنجليزية أو العربية أو الفرنسية أو الروسية.',
      },
      {
        id: 'event',
        say: 'اختر الرسالة التي تريد تغييرها من القائمة.',
        more: 'كل رسالة مرتبطة بحدث، مثل جاهزية تصميم، وتُرسل بالبريد أو كإشعار فوري أو داخل التطبيق.',
      },
      {
        id: 'switch',
        say: 'استخدم «Send this notification» لتفعيل الرسالة أو إيقافها.',
      },
      {
        id: 'text',
        say: 'عدّل «Subject» و«Body». أبقِ المتغيرات التي بين الأقواس المعقوفة كما هي.',
        more: 'تُملأ المتغيرات لكل شخص، مثل رقم الحالة. وقائمة المتغيرات المسموحة تحت النص.',
      },
      {
        id: 'preview',
        say: 'راجع «Preview».',
      },
      {
        id: 'save',
        say: 'اضغط «Save»، واكتب السبب، ثم اضغط «Save template».',
      },
    ],
    tips: [
      'ارتكبت خطأ؟ اضغط «Restore default text».',
      'لا يمكن تعديل الرسائل النصية القصيرة ورسائل رمز الدخول هنا بعد.',
    ],
    video: true,
  },
  {
    id: 'admin-whatsapp-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'إعداد رسائل WhatsApp واستقبال المسوحات',
    summary:
      'تستطيع DentaCarve إرسال تحديثات الحالات على WhatsApp واستقبال المسوحات التي يرسلها أطباء الأسنان إلى رقم WhatsApp.',
    needs: ['دور Admin أو Super admin.', 'قوالب وافقت عليها Meta لحساب WhatsApp الخاص بك.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «WhatsApp» في القائمة الجانبية.',
      },
      {
        id: 'event',
        say: 'في «Template messages»، اختر حدثاً واضغط «Add».',
      },
      {
        id: 'template',
        say: 'اكتب اسم قالب Meta ولغته، وفعّله.',
      },
      {
        id: 'save-templates',
        say: 'اضغط «Save templates»، واكتب السبب، وأكّد.',
      },
      {
        id: 'intake',
        say: 'في «Scan intake»، فعّل «Accept scans on WhatsApp».',
      },
      {
        id: 'defaults',
        say: 'اضبط نوع الحالة وفئة التسليم الافتراضيين للرسائل التي لا تذكرهما.',
        more: 'اضبط أيضاً المدة التي تنضم فيها الملفات إلى المسودة نفسها، وعدد الرسائل المسموح للمرسل الواحد في الساعة.',
      },
      {
        id: 'save-intake',
        say: 'اضغط «Save intake»، واكتب السبب، وأكّد.',
      },
    ],
    tips: [
      'إذا قالت الصفحة إن قناة WhatsApp متوقفة، فعّلها في «Config centre» أولاً.',
      'فقط أطباء الأسنان الذين لديهم رقم جوال موثّق يمكنهم إرسال المسوحات بهذه الطريقة.',
    ],
    video: true,
  },
  {
    id: 'admin-push-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'إرسال إشعار فوري لمستخدمي التطبيق',
    summary:
      'أرسل رسالة إلى هواتف المستخدمين، مثلاً للإعلان عن خدمة جديدة. أنت تختار من يستلمها ومتى.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Push notifications» في القائمة الجانبية. يُفتح تبويب «Compose».',
      },
      {
        id: 'text',
        say: 'اكتب «Title» و«Message»، وأضف صورة إن أردت.',
      },
      {
        id: 'tap',
        say: 'اختر ما يُفتح في «When tapped, open».',
      },
      {
        id: 'audience',
        say: 'اختر «Audience»: Everyone أو Customers أو Designers أو Staff أو مؤسسة واحدة أو مستخدم واحد.',
        more: 'افتح «Refine» للاستهداف حسب المنصة أو إصدار التطبيق أو اللغة أو النشاط الأخير.',
      },
      {
        id: 'test',
        say: 'اضغط «Send test to me» لتراه على هاتفك.',
      },
      {
        id: 'when',
        say: 'اختر «Send now» أو «Schedule» وحدد وقتاً.',
      },
      {
        id: 'send',
        say: 'اضغط زر الإرسال وأكّد.',
      },
    ],
    tips: [
      'لا يمكن استرجاع الإشعار بعد إرساله. ويمكن إلغاء الإشعار المجدول في «Campaigns» قبل إرساله.',
      'استخدم «Reuse» في «Campaigns» لنسخ رسالة قديمة.',
      'في «Devices»، اضغط «Prune stale» لإزالة الهواتف التي لم تعد تستلم الرسائل.',
      'يُتخطى من أوقف الإشعارات الفورية في إعداداته.',
    ],
    video: false,
  },
  {
    id: 'admin-app-releases-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'نشر تحديثات التطبيق وضبط الحد الأدنى للإصدار',
    summary: 'تحكّم في من يحصل على تحديث جديد للتطبيق، وامنع استخدام إصدارات التطبيق القديمة جداً.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «App releases» في القائمة الجانبية.',
      },
      {
        id: 'channel',
        say: 'اختر «Channel» و«Platform».',
      },
      {
        id: 'rollout',
        say: 'تحت التحديثات عبر الهواء، اضغط نسبة مئوية لإرسال التحديث لعدد أكبر من الناس.',
        more: 'OTA تعني تحديثاً للتطبيق يُرسل دون متجر التطبيقات. ابدأ بنسبة صغيرة، مثل 20%، ثم ارفعها إلى 100% إذا سار كل شيء جيداً.',
      },
      {
        id: 'problems',
        say: 'إذا حدثت مشكلة، اضغط «Pause» أو «Roll back».',
        more: '«Archive» يخفي تحديثاً قديماً من القائمة.',
      },
      {
        id: 'gate',
        say: 'تحت «Native version gate»، اضبط «Latest build» و«Minimum supported build».',
        more: 'تُمنع الإصدارات الأقدم من الحد الأدنى ويجب تحديثها من المتجر. راجع أيضاً «Store link» ورسالة التحديث.',
      },
      {
        id: 'save',
        say: 'اضغط «Save gate»، واكتب السبب، وأكّد.',
      },
    ],
    tips: [
      'ينشر المطورون التحديثات الجديدة من CI. وتظهر هنا لتنشرها أنت.',
      'ارفع الحد الأدنى للإصدار فقط عندما يجب أن تتوقف الإصدارات القديمة عن العمل.',
    ],
    video: true,
  },

  // ── People and security ────────────────────────────────────────────
  {
    id: 'admin-customers-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'البحث عن عميل أو تعليقه أو إعادة تفعيله',
    summary: 'تعرض صفحة Customers كل عيادة ومختبر. يمكنك تعليق أحدها، مثلاً بسبب فواتير غير مدفوعة.',
    needs: [
      'أي دور ضمن الفريق يمكنه عرض العملاء.',
      'دور Admin أو Super admin للتعليق أو إعادة التفعيل.',
    ],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Customers» في القائمة الجانبية.',
      },
      {
        id: 'search',
        say: 'اكتب اسم العيادة في «Search».',
        more: 'يبيّن كل صف الدولة والعملة والخطة والأرصدة والأعضاء والحالات.',
      },
      {
        id: 'suspend',
        say: 'اضغط «Suspend» على الصف.',
      },
      {
        id: 'confirm',
        say: 'اكتب السبب واضغط «Suspend» مرة أخرى.',
        more: 'يُسجَّل خروج الأعضاء ولا يمكنهم تقديم طلبات جديدة. وتستمر الحالات الجارية.',
      },
      {
        id: 'reactivate',
        say: 'للتراجع لاحقاً، اضغط «Reactivate» وأكّد.',
      },
    ],
    tips: ['إضافة أعضاء العيادة أو إزالتهم غير متاحة هنا بعد.'],
    video: true,
  },
  {
    id: 'admin-users-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'تغيير دور مستخدم أو تعليقه',
    summary: 'تعرض صفحة Users كل شخص. هنا تغيّر دور أحدهم أو تمنعه من تسجيل الدخول.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Users» في القائمة الجانبية.',
      },
      {
        id: 'find',
        say: 'اكتب اسماً في «Search». حدّد «Staff only» لترى فريق DentaCarve فقط.',
        more: 'تُخفى أرقام الهواتف وعناوين البريد جزئياً حفاظاً على الخصوصية.',
      },
      {
        id: 'badge',
        say: 'اضغط شارة الدور تحت «Memberships» لتغيير ذلك الدور.',
      },
      {
        id: 'role',
        say: 'اختر «Role» الجديد، واكتب السبب، ثم اضغط «Save role».',
        more: 'يسري التغيير من الإجراء التالي للشخص.',
      },
      {
        id: 'suspend',
        say: 'لمنع شخص، اضغط «Suspend»، واكتب السبب، وأكّد.',
        more: 'تنتهي كل جلساته فوراً. اضغط «Reactivate» لتسمح له بالعودة.',
      },
    ],
    tips: [
      'بهذه الطريقة يصبح الشخص مصمماً أو مراجع جودة أو مشرفاً. لا يوجد زر دعوة.',
      'فقط Super admin يمكنه إعطاء دور Super admin.',
      'لا يمكنك تغيير دورك أنت في الفريق.',
    ],
    video: true,
  },
  {
    id: 'admin-roles-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'تعديل الأدوار والصلاحيات',
    summary:
      'الدور مجموعة من الصلاحيات. يستطيع Super admin تغيير ما يمكن لكل دور فعله، أو إنشاء دور جديد.',
    needs: ['دور Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Roles & permissions» في القائمة الجانبية.',
      },
      {
        id: 'pick',
        say: 'اختر دوراً من القائمة، أو اضغط «New role».',
      },
      {
        id: 'details',
        say: 'لدور جديد، املأ «Name» و«Scope» و«Description».',
        more: 'يحدد النطاق لمن الدور: لمؤسسة عميل، أو لفريق منصة DentaCarve.',
      },
      {
        id: 'permissions',
        say: 'حدّد الصلاحيات التي يحتاجها الدور. وهي مجمّعة حسب الوحدة.',
      },
      {
        id: 'save',
        say: 'اضغط «Save role»، واكتب السبب، وأكّد.',
      },
    ],
    tips: [
      'يحصل كل من لديه الدور على الصلاحيات الجديدة عند إجرائه التالي.',
      'أعطِ كل دور ما يحتاجه فقط. حذف صلاحية قد يعطّل العمل اليومي للناس.',
    ],
    video: false,
  },

  // ── Reports and audit ──────────────────────────────────────────────
  {
    id: 'admin-reports-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'تشغيل تقرير وتنزيله',
    summary: 'تعرض التقارير الإيرادات والحالات والمواعيد وعمل المصممين وأرصدة العملاء لأي فترة.',
    needs: ['دور Operations أو Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Reports» في القائمة الجانبية.',
      },
      {
        id: 'report',
        say: 'اختر «Report»، مثل الإيرادات أو أداء SLA أو إنتاجية المصممين.',
      },
      {
        id: 'period',
        say: 'اضبط تاريخي «From» و«To»، و«Group by» أسبوعاً أو شهراً.',
      },
      {
        id: 'run',
        say: 'اضغط «Run» لترى التقرير على الشاشة.',
      },
      {
        id: 'download',
        say: 'اضغط «CSV» أو «PDF» لتنزيله.',
      },
      {
        id: 'background',
        say: 'لفترة طويلة، اضغط «Run in background». نرسل لك بريداً عندما يجهز.',
        more: 'تظهر تقارير الخلفية المكتملة أيضاً في «Recent runs». وتنتهي صلاحية روابط التنزيل بعد وقت قصير.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-analytics-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'قراءة تحليلات الموقع والتطبيق',
    summary: 'تبيّن التحليلات كيف يجد الناس DentaCarve وكم منهم يسجّل ويطلب ويدفع.',
    needs: ['دور Operations أو Finance أو Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Analytics» في القائمة الجانبية.',
      },
      {
        id: 'period',
        say: 'اختر فترة و«Platform».',
      },
      {
        id: 'totals',
        say: 'اقرأ المجاميع: «Visitors» و«Sessions» و«Sign-ups» و«Paid orders» و«Revenue».',
      },
      {
        id: 'funnel',
        say: 'راجع «Conversion funnel» لترى أين يتوقف الناس.',
        more: 'يمتد من الزوار إلى الحسابات الجديدة، فالطلبات الأولى، فالتصاميم المعتمدة، فالطلبات المدفوعة.',
      },
      {
        id: 'sources',
        say: 'مرّر إلى «Daily trend» و«Acquisition» وأهم الصفحات والأزرار والأحداث.',
        more: 'يبيّن Acquisition من أين جاء الزوار. والـ CTA زر يدعو الناس إلى فعل شيء، مثل «Sign up».',
      },
      {
        id: 'explore',
        say: 'في «Events explorer»، صفّ الأحداث واضغط «Export CSV» لتنزيلها.',
      },
    ],
    tips: ['تشمل أعداد الزوار فقط من قبلوا ملفات تعريف الارتباط الخاصة بالتحليلات.'],
    video: true,
  },
  {
    id: 'admin-audit-log-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'معرفة من غيّر ماذا في سجل التدقيق',
    summary: 'يسجّل Audit log كل تغيير في اللوحة: من قام به، ومتى، والسبب الذي كتبه.',
    needs: ['دور Admin أو Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'اضغط «Audit log» في القائمة الجانبية.',
      },
      {
        id: 'filter',
        say: 'صفّ حسب «Entity» أو «Action» أو معرّف المستخدم أو تاريخي «From» و«To».',
        more: 'Entity هو نوع الشيء الذي تغيّر، مثل Setting أو Case.',
      },
      {
        id: 'expand',
        say: 'اضغط «Show before and after» على صف لترى ما تغيّر بالضبط.',
        more: 'ترى أيضاً معرّف الطلب، الذي يساعد المطورين على إيجاد السجلات المطابقة.',
      },
      {
        id: 'more',
        say: 'اضغط «Load more» لترى الإدخالات الأقدم.',
      },
    ],
    tips: ['لا يمكن تعديل الإدخالات أو حذفها أبداً.'],
    video: true,
  },
];
