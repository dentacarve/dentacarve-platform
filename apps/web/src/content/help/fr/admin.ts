/**
 * French — machine-assisted translation of en/admin.ts; needs native review.
 * The admin console (/admin) is English only, so on-screen labels stay in
 * English inside « … ». Same ids and step ids in every language.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'admin', title: 'Premiers pas', order: 1 },
  { id: 'cases-and-designers', audience: 'admin', title: 'Cas et designers', order: 2 },
  { id: 'payments-and-finance', audience: 'admin', title: 'Paiements et finances', order: 3 },
  { id: 'catalogue-and-pricing', audience: 'admin', title: 'Catalogue et prix', order: 4 },
  { id: 'workflow-and-settings', audience: 'admin', title: 'Workflow et réglages', order: 5 },
  {
    id: 'notifications-and-app',
    audience: 'admin',
    title: 'Notifications et application',
    order: 6,
  },
  { id: 'people-and-security', audience: 'admin', title: 'Utilisateurs et sécurité', order: 7 },
  { id: 'reports-and-audit', audience: 'admin', title: 'Rapports et audit', order: 8 },
];

export const articles: HelpArticle[] = [
  // ── Getting started ────────────────────────────────────────────────
  {
    id: 'admin-getting-around-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Se connecter et s’orienter dans la console d’administration',
    summary:
      'La console d’administration permet à l’équipe DentaCarve de gérer la plateforme. Vous voyez seulement les pages autorisées par votre rôle, et chaque modification est enregistrée avec votre motif.',
    needs: ['Un rôle d’équipe DentaCarve : Super admin, Admin, Operations ou Finance.'],
    steps: [
      {
        id: 'sign-in',
        say: 'Allez sur dentacarve.com, cliquez sur « Se connecter » et entrez le code à usage unique reçu.',
        more: 'Il n’y a pas de mot de passe. L’équipe se connecte comme les clients, avec un code envoyé sur le mobile ou par e-mail.',
      },
      {
        id: 'open',
        say: 'Ouvrez dentacarve.com/admin. La page « Overview » s’ouvre.',
        more: 'Sans rôle d’équipe, vous êtes renvoyé vers votre page d’accueil habituelle.',
      },
      {
        id: 'sidebar',
        say: 'Regardez la barre latérale : Operations, Finance, Configuration, People et Governance.',
        more: 'Operations : Overview, Monitoring, Cases, Designers, Chats. Finance : Payments, Invoices, Payment routing, Credit packs, Reports, Expenses, Analytics. Configuration : Config centre, Case types, Turnaround tiers, Pricing, Workflow, Plans & credits, Notification templates, WhatsApp, Scanner integrations, AI & scan checks, App releases, Push notifications. People : Customers, Users, Roles & permissions. Governance : Audit log.',
      },
      {
        id: 'roles',
        say: 'Vérifiez les pages que vous voyez. Elles dépendent de votre rôle.',
        more: 'Super admin voit tout, y compris les modules, les rôles et les réglages sensibles. Admin voit tout le reste. Operations gère les cas, l’attribution, les designers, les chats, les clients, les scanners, le monitoring et les rapports. Finance gère les paiements, remboursements, factures, crédits, rapports et dépenses. Les contrôleurs qualité n’utilisent pas la console : ils travaillent dans l’espace designer.',
      },
      {
        id: 'reason',
        say: 'Pour enregistrer, écrivez le motif dans « Reason (saved to the audit log) », puis confirmez.',
        more: 'Le motif doit faire au moins 5 caractères. Chaque modification, son auteur et son motif vont dans le « Audit log ».',
      },
    ],
    tips: [
      'Une page « Forbidden » est hors de votre rôle. Demandez l’accès à un super admin si besoin.',
      'La console d’administration est toujours en anglais, quelle que soit la langue choisie ailleurs.',
      'Écrivez des motifs clairs pour vos collègues, par exemple « Le client a demandé l’annulation par téléphone ».',
    ],
    video: true,
  },
  {
    id: 'admin-overview-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Lire le tableau de bord Overview',
    summary:
      'L’Overview montre l’état de l’activité en temps réel : cas ouverts, échéances à risque, chiffre d’affaires et virements bancaires à vérifier.',
    needs: ['N’importe quel rôle d’équipe.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Overview » dans la barre latérale.',
      },
      {
        id: 'window',
        say: 'Choisissez une période « Window » de 7, 14 ou 30 jours.',
        more: 'La période change la carte du chiffre d’affaires et les graphiques.',
      },
      {
        id: 'cards',
        say: 'Lisez les cartes « Open cases », « SLA at risk », « Revenue » et « Bank transfers to verify ».',
        more: 'Le SLA est le délai d’un cas. « SLA at risk » compte les cas proches de l’échéance, et montre aussi ceux déjà en retard ou en pause.',
      },
      {
        id: 'queue',
        say: 'Cliquez sur « Open queue » sur la carte des virements pour voir les paiements en attente.',
      },
      {
        id: 'charts',
        say: 'Descendez vers « Revenue per day », « Cases by status », « SLA health » et « Designer utilisation ».',
        more: 'Le chiffre d’affaires est affiché par devise, jamais additionné entre devises. « Designer utilisation » montre les cas actifs de chaque designer par rapport à sa limite. Cliquez sur « Manage » pour ouvrir la page Designers.',
      },
    ],
    tips: ['La page se met à jour toute seule toutes les 60 secondes.'],
    video: true,
  },
  {
    id: 'admin-monitoring-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Vérifier l’état du système dans Monitoring',
    summary:
      'Monitoring montre si DentaCarve fonctionne bien : l’API, la base de données, les erreurs et les tâches de fond. Utilisez-le quand quelque chose semble lent ou cassé.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Monitoring » dans la barre latérale.',
      },
      {
        id: 'health',
        say: 'Lisez les cartes du haut : « API », « Database », « Errors · 24 h » et « Job queue ».',
      },
      {
        id: 'errors',
        say: 'Dans « Errors, grouped », choisissez une « Source » : api, web, mobile ou worker.',
        more: 'Une même erreur au même endroit forme un seul groupe : vous voyez sa fréquence.',
      },
      {
        id: 'jobs',
        say: 'Dans « Background jobs », trouvez une tâche en échec et cliquez sur son bouton de relance.',
        more: 'Les tâches de fond tournent en arrière-plan, par exemple pour créer des aperçus ou envoyer des e-mails.',
      },
      {
        id: 'retry',
        say: 'Dans « Retry this job », écrivez un motif et cliquez sur « Retry ».',
        more: 'La tâche est relancée avec les mêmes données.',
      },
      {
        id: 'latency',
        say: 'Descendez vers « Latency by route » pour voir les pages ou appels lents.',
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
    title: 'Trouver un cas',
    summary:
      'La page Cases liste tous les cas de tous les cabinets. Utilisez les filtres pour en trouver un vite.',
    needs: ['Rôle Operations, Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Cases » dans la barre latérale. La liste « All cases » s’ouvre.',
      },
      {
        id: 'search',
        say: 'Tapez le numéro de cas dans « Search », par exemple DC-24790.',
      },
      {
        id: 'filters',
        say: 'Affinez la liste avec « Status », « Case type », « Tier » et « SLA ».',
        more: 'Le tier est la vitesse de livraison choisie par le client. La page garde vos filtres pour la prochaine fois.',
      },
      {
        id: 'open-case',
        say: 'Cliquez sur « Open » sur une ligne pour voir le cas complet.',
      },
    ],
    tips: ['Aucun résultat ? Retirez un filtre à la fois pour voir plus de cas.'],
    video: true,
  },
  {
    id: 'admin-read-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Lire la page d’un cas',
    summary:
      'La page d’un cas montre tout : son statut, la prescription, les dents, les versions du design, les fichiers et l’historique.',
    needs: ['Rôle Operations, Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez un cas depuis la liste « Cases ».',
      },
      {
        id: 'badges',
        say: 'Lisez les badges en haut : statut, tier, crédits, prix et échéance SLA.',
      },
      {
        id: 'payment',
        say: 'Si un bandeau de paiement non terminé s’affiche, cliquez sur « Open payments » pour le suivre.',
      },
      {
        id: 'rx',
        say: 'Vérifiez « Rx » et « Teeth » pour voir ce que le dentiste a commandé.',
        more: 'Rx signifie la prescription : les instructions du dentiste pour le design.',
      },
      {
        id: 'versions',
        say: 'Regardez « Design versions », « Files » et « Activity » pour suivre le travail.',
        more: '« Activity » est l’historique des statuts, avec l’heure de chaque changement.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-reassign-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Confier un cas à un autre designer',
    summary: 'Transférez un cas à un autre designer, par exemple en cas d’absence ou de surcharge.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas depuis la liste « Cases ».',
      },
      {
        id: 'reassign',
        say: 'Cliquez sur « Reassign » en haut de la page.',
      },
      {
        id: 'designer',
        say: 'Choisissez la nouvelle personne dans « Designer ».',
        more: 'Chaque nom montre ses cas actifs par rapport à sa limite, et « off shift » s’il ne travaille pas en ce moment.',
      },
      {
        id: 'reason',
        say: 'Écrivez un motif, puis cliquez sur « Reassign ».',
        more: 'Le nouveau designer est prévenu. L’ancien perd l’accès au cas.',
      },
    ],
    tips: [
      'Seules les personnes avec le rôle Designer ou Freelancer apparaissent dans la liste.',
      'Choisissez quelqu’un en service et disponible pour ne pas dépasser l’échéance.',
    ],
    video: true,
  },
  {
    id: 'admin-force-transition-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Changer le statut d’un cas à la main',
    summary:
      'Force transition fait passer vous-même un cas au statut suivant quand le flux normal est bloqué. À utiliser avec prudence.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas depuis la liste « Cases ».',
      },
      {
        id: 'force',
        say: 'Cliquez sur « Force transition » en haut de la page.',
      },
      {
        id: 'move-to',
        say: 'Choisissez le nouveau statut dans « Move to ».',
        more: 'Vous voyez seulement les statuts permis par le workflow depuis le statut actuel.',
      },
      {
        id: 'confirm',
        say: 'Écrivez un motif clair, puis cliquez sur « Force transition ».',
        more: 'Le nouveau statut s’affiche aussitôt dans les badges et dans « Activity ».',
      },
    ],
    tips: [
      'Le workflow refuse toujours les passages non définis, même pour les administrateurs.',
      'Certains passages demandent une permission précise. En cas d’erreur, demandez à une personne qui a le bon rôle.',
    ],
    video: true,
  },
  {
    id: 'admin-release-case-from-intake-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Libérer un cas de la vérification d’admission',
    summary:
      'Un cas en « Intake review » attend qu’une personne le vérifie. Libérez-le pour que les designers puissent le prendre.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'filter',
        say: 'Ouvrez « Cases » et réglez « Status » sur « Intake review ».',
      },
      {
        id: 'open',
        say: 'Cliquez sur « Open » sur le cas à libérer.',
      },
      {
        id: 'check',
        say: 'Vérifiez « Rx », « Teeth » et « Files » pour être sûr que la commande est complète.',
      },
      {
        id: 'force',
        say: 'Cliquez sur « Force transition ».',
      },
      {
        id: 'move-to',
        say: 'Dans « Move to », choisissez « Ready for assignment ».',
        more: 'Vous pouvez aussi choisir « On hold » s’il manque quelque chose, ou « Cancelled ».',
      },
      {
        id: 'confirm',
        say: 'Écrivez un motif, puis cliquez sur « Force transition ». Les designers peuvent prendre le cas.',
      },
    ],
    tips: [
      'La vérification humaine à l’admission est désactivée par défaut dans « Workflow » : les nouveaux cas vont directement aux designers. Vous voyez ce statut seulement si quelqu’un l’a activée.',
    ],
    video: true,
  },
  {
    id: 'admin-designer-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Régler les compétences, horaires et capacité d’un designer',
    summary:
      'Les compétences décident quels cas un designer peut prendre. Les horaires et la capacité décident quand et combien.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Designers » dans la barre latérale. La liste « Design team » s’ouvre.',
      },
      {
        id: 'edit',
        say: 'Cliquez sur « Edit » sur la ligne du designer.',
      },
      {
        id: 'skills',
        say: 'Dans « Skills », tapez les types de cas qu’il conçoit, séparés par des virgules, par exemple CROWN_BRIDGE, IMPLANT.',
      },
      {
        id: 'shift',
        say: 'Réglez « Shift start », « Shift end » et « Time zone ».',
      },
      {
        id: 'capacity',
        say: 'Réglez « Max active cases » et « Cases per day ».',
        more: 'Ces limites évitent qu’une personne reçoive trop de cas à la fois.',
      },
      {
        id: 'pay',
        say: 'Réglez « Rate per credit » et cochez « Freelancer » s’il est indépendant.',
      },
      {
        id: 'active',
        say: 'Laissez « Active (receives cases) » coché, sauf s’il ne doit plus recevoir de cas.',
      },
      {
        id: 'save',
        say: 'Écrivez un motif, puis cliquez sur « Save ».',
      },
    ],
    tips: [
      'Les changements valent pour les nouvelles attributions. Les cas déjà attribués restent au designer.',
      'Décochez « Active (receives cases) » pendant un congé, au lieu de retirer le rôle.',
    ],
    video: true,
  },
  {
    id: 'admin-add-designer-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Ajouter un nouveau designer',
    summary:
      'Une personne devient designer quand elle reçoit le rôle Designer ou Freelancer. Ensuite, vous réglez ses compétences et ses horaires.',
    needs: [
      'Rôle Admin ou Super admin.',
      'La personne s’est déjà connectée une fois à DentaCarve et fait déjà partie de l’équipe DentaCarve Platform.',
    ],
    steps: [
      {
        id: 'users',
        say: 'Cliquez sur « Users » dans la barre latérale.',
      },
      {
        id: 'search',
        say: 'Tapez le nom de la personne dans « Search ».',
      },
      {
        id: 'badge',
        say: 'Sous « Memberships », cliquez sur le badge de rôle à côté de « DentaCarve Platform ».',
      },
      {
        id: 'role',
        say: 'Dans « Role », choisissez « Designer » ou « Freelance designer ».',
      },
      {
        id: 'save-role',
        say: 'Écrivez un motif, puis cliquez sur « Save role ».',
        more: 'Le nouveau rôle s’applique dès la prochaine action de la personne. Pas besoin de se reconnecter.',
      },
      {
        id: 'designers',
        say: 'Cliquez ensuite sur « Designers » dans la barre latérale et trouvez la personne.',
      },
      {
        id: 'edit',
        say: 'Cliquez sur « Edit », réglez compétences, horaires et capacité, puis cliquez sur « Save ».',
        more: 'Voir « Régler les compétences, horaires et capacité d’un designer » pour chaque champ.',
      },
    ],
    tips: [
      'Il n’y a pas encore de bouton d’invitation. La personne doit d’abord se connecter une fois.',
      'Les rôles d’équipe se donnent seulement sur l’équipe DentaCarve Platform, pas sur un cabinet. Si la personne n’a qu’un cabinet sous « Memberships », la console ne peut pas encore l’ajouter à l’équipe.',
      'Le rôle de contrôleur qualité se donne de la même façon.',
    ],
    video: true,
  },
  {
    id: 'admin-chats-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Relire les chats entre designers et dentistes',
    summary:
      'Chaque chat entre un designer et un dentiste est conservé. DentaCarve signale les messages qui partagent des coordonnées ou proposent du travail hors plateforme.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Chats » dans la barre latérale.',
      },
      {
        id: 'filter',
        say: 'Choisissez un « Filter » : « Breach (red) », « Warnings », « Reported », « Unreviewed » ou « All ».',
        more: 'Une infraction (breach) : des coordonnées ou une offre hors plateforme. Un avertissement : quelque chose qui pourrait en être une. « Reported » : un dentiste ou un designer a signalé un message.',
      },
      {
        id: 'search',
        say: 'Pour trouver un cas, tapez sa référence dans la recherche.',
      },
      {
        id: 'thread',
        say: 'Cliquez sur un chat pour l’ouvrir.',
      },
      {
        id: 'compare',
        say: 'Comparez le texte d’origine avec « Recipient saw » et lisez l’avis de l’IA.',
        more: 'Les coordonnées sont masquées pour l’autre personne : « Recipient saw » montre la version masquée.',
      },
      {
        id: 'mark',
        say: 'Cliquez sur « Mark reviewed » sur un message, ou « Mark all reviewed » pour tout le chat.',
      },
    ],
    tips: [
      'Chaque infraction ajoute automatiquement un avertissement au designer. Vous les voyez dans le résumé du chat.',
      'Cette page sert seulement à relire. Vous ne pouvez ni envoyer ni supprimer de messages ici.',
      'La remise à zéro des avertissements n’est pas encore disponible.',
    ],
    video: true,
  },

  // ── Payments and finance ───────────────────────────────────────────
  {
    id: 'admin-verify-bank-transfer-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Vérifier un virement bancaire',
    summary:
      'Quand un client paie par virement, vous vérifiez que l’argent est arrivé avant que ses fichiers ne se débloquent.',
    needs: ['Rôle Finance, Admin ou Super admin.', 'Le relevé bancaire de l’entreprise.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Payments » dans la barre latérale, puis sur « Bank transfers to verify ».',
      },
      {
        id: 'review',
        say: 'Cliquez sur « Review » sur un virement.',
      },
      {
        id: 'compare',
        say: 'Comparez le montant « Expected » et l’UTR avec votre relevé bancaire.',
        more: 'L’UTR est la référence bancaire du virement. Regardez aussi la preuve de paiement si le client en a déposé une.',
      },
      {
        id: 'amount',
        say: 'Tapez le montant vraiment reçu dans « Amount received ».',
      },
      {
        id: 'verify',
        say: 'Si tout correspond, cliquez sur « Verify », écrivez un motif et cliquez sur « Verify payment ».',
        more: 'Le paiement est marqué comme reçu, les fichiers sont transmis au client et la facture est émise.',
      },
      {
        id: 'reject',
        say: 'Si l’argent n’est pas arrivé, cliquez sur « Reject » et écrivez un motif pour le client.',
        more: 'Le client voit votre motif et peut renvoyer le virement.',
      },
    ],
    tips: [
      'Si le montant diffère, « Verify » reste bloqué. Cochez « Verify anyway (audited) » seulement si vous êtes sûr, par exemple après des frais bancaires.',
      'Pas de preuve déposée ? Vérifiez l’UTR sur le relevé avant de valider.',
    ],
    video: true,
  },
  {
    id: 'admin-refund-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Rembourser un paiement',
    summary:
      'Rendez l’argent d’une commande payée, en totalité ou en partie. Un avoir est émis pour chaque remboursement.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Payments » dans la barre latérale, puis sur « All payments ».',
      },
      {
        id: 'refund',
        say: 'Trouvez le paiement et cliquez sur « Refund ».',
      },
      {
        id: 'amount',
        say: 'Tapez le montant à rembourser dans « Amount ».',
        more: 'Vous pouvez rembourser jusqu’au reste du paiement. Le montant restant total est déjà rempli.',
      },
      {
        id: 'cancel',
        say: 'Cochez « Also cancel the paid cases » si les cas doivent aussi s’arrêter.',
      },
      {
        id: 'confirm',
        say: 'Écrivez un motif, puis cliquez sur « Issue refund ».',
      },
    ],
    tips: [
      'Admin et Finance peuvent rembourser jusqu’à la limite de leur rôle, par défaut 100 dans la devise du paiement. Au-delà, un super admin doit le faire.',
      'Seuls les paiements déjà reçus peuvent être remboursés.',
      'Le remboursement depuis la page du cas n’est pas encore disponible. Passez toujours par « Payments ».',
    ],
    video: false,
  },
  {
    id: 'admin-invoices-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Trouver et télécharger les factures',
    summary:
      'Les factures et avoirs sont créés automatiquement quand un paiement est reçu ou remboursé. Ici, vous les trouvez et les téléchargez.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Invoices » dans la barre latérale.',
      },
      {
        id: 'status',
        say: 'Choisissez un « Status » pour voir les factures émises, payées ou annulées.',
      },
      {
        id: 'download',
        say: 'Cliquez sur le bouton PDF d’une ligne pour la télécharger.',
      },
    ],
    tips: [
      'Les factures sont numérotées par exercice comptable.',
      'Les factures export portent la mention LUT au lieu de l’IGST.',
    ],
    video: true,
  },
  {
    id: 'admin-payment-routing-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Choisir le prestataire de paiement des clients',
    summary:
      'Le routage des paiements décide si un client paie avec Razorpay, Stripe ou par virement, selon la devise et le pays.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Payment routing » dans la barre latérale.',
      },
      {
        id: 'add',
        say: 'Cliquez sur « Add rule ».',
      },
      {
        id: 'rule',
        say: 'Réglez « Currency », « Country » et « Provider » pour la règle.',
        more: 'Laissez la devise ou le pays vide pour tout accepter.',
      },
      {
        id: 'order',
        say: 'Avec les flèches haut et bas, placez la règle la plus importante en premier.',
        more: 'Les règles sont lues de haut en bas. La première qui correspond gagne.',
      },
      {
        id: 'default',
        say: 'Choisissez le « Default provider » pour les paiements sans règle.',
      },
      {
        id: 'fallback',
        say: 'Activez « Fall back to bank transfer » pour avoir un secours si un prestataire est en panne.',
      },
      {
        id: 'preview',
        say: 'Regardez le panneau « Right now » pour voir ce qu’un client obtiendrait.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save routing », écrivez un motif et confirmez.',
      },
    ],
    tips: ['L’aperçu inclut vos changements non enregistrés : vérifiez-le avant d’enregistrer.'],
    video: true,
  },
  {
    id: 'admin-credit-packs-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Configurer les packs de crédits',
    summary:
      'Les packs de crédits permettent aux clients d’acheter des crédits en plus d’un forfait, ou sans forfait. Les crédits paient les cas.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Credit packs » dans la barre latérale.',
      },
      {
        id: 'enable',
        say: 'Activez « Customers can buy credit packs ».',
      },
      {
        id: 'expiry',
        say: 'Réglez « Bought credits expire after (days) », ou laissez vide pour qu’ils n’expirent jamais.',
      },
      {
        id: 'add',
        say: 'Cliquez sur « Add pack ».',
      },
      {
        id: 'details',
        say: 'Renseignez « Code », « Label » et « Credits », puis cochez « Active ». Un nouveau pack est désactivé au départ.',
      },
      {
        id: 'price',
        say: 'Ajoutez un prix pour chaque devise de vente.',
        more: 'Un pack sans prix dans la devise du client ne lui est pas proposé.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save packs », écrivez un motif et confirmez.',
      },
    ],
    tips: [
      'Les clients voient les packs dans l’ordre de cette liste. Changez-le avec les flèches.',
    ],
    video: true,
  },
  {
    id: 'admin-adjust-credits-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Ajouter ou retirer des crédits à un client',
    summary:
      'Offrez des crédits à un client, par exemple en geste commercial, ou retirez des crédits donnés par erreur.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Plans & credits » dans la barre latérale.',
      },
      {
        id: 'adjust',
        say: 'Cliquez sur « Adjust credits ».',
      },
      {
        id: 'customer',
        say: 'Choisissez le cabinet dans « Customer ».',
      },
      {
        id: 'credits',
        say: 'Tapez le nombre dans « Credits ». Mettez un signe moins pour retirer des crédits.',
      },
      {
        id: 'options',
        say: 'Réglez « Expires » si besoin, et cochez « Bonus credits » si le client ne les a pas payés.',
      },
      {
        id: 'apply',
        say: 'Écrivez un motif, puis cliquez sur « Apply ».',
      },
    ],
    tips: ['Chaque changement est inscrit dans l’historique de crédits du client.'],
    video: true,
  },
  {
    id: 'admin-add-expense-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Enregistrer une dépense de l’entreprise',
    summary: 'Suivez les dépenses de l’entreprise, qu’elles soient déjà payées ou encore à payer.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Expenses » dans la barre latérale.',
      },
      {
        id: 'add',
        say: 'Cliquez sur « Add expense ».',
      },
      {
        id: 'status',
        say: 'Choisissez « Paid », ou « Pending (not paid yet) » si elle est engagée mais pas payée.',
      },
      {
        id: 'details',
        say: 'Remplissez « Date », « Category », « Item », « Vendor / detail » et « Amount ».',
      },
      {
        id: 'payer',
        say: 'Indiquez qui a payé dans « Paid by », et le « Payment mode ».',
        more: 'Pour une dépense à payer, vous pouvez plutôt ajouter une « Due date ».',
      },
      {
        id: 'receipt',
        say: 'Joignez le « Receipt » et ajoutez des « Notes » si besoin.',
      },
      {
        id: 'reimburse',
        say: 'Cochez « Reimbursable » si un associé a payé lui-même et doit être remboursé.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Add expense » pour enregistrer. Elle apparaît dans « All expenses ».',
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
    title: 'Payer les dépenses en attente et équilibrer entre associés',
    summary:
      'Marquez les dépenses en attente comme payées, et voyez quel associé doit de l’argent à qui.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Expenses » dans la barre latérale.',
      },
      {
        id: 'pending',
        say: 'Dans « Pending payments », cliquez sur « Mark as paid » sur une dépense.',
      },
      {
        id: 'paid',
        say: 'Remplissez « Paid by », « Payment mode », « Paid on » et le montant final, puis « Mark as paid ».',
      },
      {
        id: 'owes',
        say: 'Descendez vers « Who owes whom » : montant payé, part et solde de chaque associé.',
        more: 'Seules les dépenses remboursables, payées personnellement et pas encore réglées comptent ici.',
      },
      {
        id: 'square',
        say: 'Lisez « To square up » pour voir qui doit payer qui, et combien.',
      },
      {
        id: 'settle',
        say: 'Une fois l’argent rendu, cliquez sur « Mark all as reimbursed » et confirmez.',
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
    title: 'Importer, exporter et configurer les listes de dépenses',
    summary:
      'Importez des dépenses depuis un tableur, téléchargez-les et modifiez les listes du formulaire de dépense.',
    needs: ['Rôle Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Expenses » dans la barre latérale.',
      },
      {
        id: 'import',
        say: 'Cliquez sur « Import CSV », puis choisissez un fichier ou collez le texte CSV.',
        more: 'La fenêtre liste les colonnes nécessaires.',
      },
      {
        id: 'export',
        say: 'Cliquez sur « Export CSV » pour télécharger vos dépenses.',
      },
      {
        id: 'options',
        say: 'Cliquez sur « Options » pour modifier payeurs et associés, catégories et modes de paiement.',
      },
      {
        id: 'shares',
        say: 'Pour chaque associé, réglez son pourcentage de part.',
      },
    ],
    tips: [
      'Les parts des associés doivent faire 100 % au total.',
      'Renommer une option la renomme aussi sur les anciennes dépenses.',
      'Supprimer une dépense l’efface définitivement. Vérifiez bien avant de confirmer.',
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
    title: 'Ajouter ou modifier un type de cas',
    summary:
      'Les types de cas sont ce que les dentistes peuvent commander, comme une couronne ou un bridge. Chacun a ses fichiers, son formulaire de prescription et sa liste de contrôle.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Case types » dans la barre latérale.',
      },
      {
        id: 'new',
        say: 'Cliquez sur « New case type », ou sur « Edit » sur un type existant.',
      },
      {
        id: 'basics',
        say: 'Dans « Basics », remplissez nom, code, catégorie, poids en crédits et compétence designer.',
        more: 'Le poids en crédits est le nombre de crédits utilisés par élément. 1.00 vaut une couronne. Réglez aussi le nombre minimum et maximum d’éléments, les tiers permis et, pour les bridges, si les dents doivent se suivre.',
      },
      {
        id: 'files',
        say: 'Dans « Required files », cliquez sur « Add file slot » pour chaque fichier à déposer.',
      },
      {
        id: 'rx',
        say: 'Dans « Rx form », ajoutez les questions du dentiste. Regardez l’aperçu en direct.',
      },
      {
        id: 'qc',
        say: 'Dans « QC checklist », cliquez sur « Add check » pour chaque point à vérifier.',
      },
      {
        id: 'translations',
        say: 'Dans « Translations », ajoutez les noms en arabe, français et russe.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Review & save », écrivez un motif et cliquez sur « Save case type ».',
      },
    ],
    tips: [
      'Les changements valent pour les nouvelles commandes. Les cas existants gardent leur formulaire de prescription.',
      'Les prix des types de cas se règlent dans « Pricing ».',
    ],
    video: true,
  },
  {
    id: 'admin-tiers-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Régler les délais de livraison',
    summary:
      'Les tiers sont les vitesses de livraison choisies par les clients, comme standard ou express. Chacun a son échéance, sa capacité et son prix.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Turnaround tiers » dans la barre latérale.',
      },
      {
        id: 'edit',
        say: 'Cliquez sur « Edit » sur un tier, ou sur « New tier » pour en ajouter un.',
      },
      {
        id: 'hours',
        say: 'Réglez « Turnaround (hours) » et le « Calendar ».',
        more: 'Le calendrier dit quand le délai court : jour et nuit, heures ouvrées ou heures avec équipe.',
      },
      {
        id: 'capacity',
        say: 'Réglez « Daily capacity » et ce qui se passe « When full ».',
        more: 'Laissez la capacité vide pour aucune limite. Une fois plein, vous pouvez proposer le créneau suivant, une liste d’attente ou masquer le tier.',
      },
      {
        id: 'price',
        say: 'Réglez le « Price multiplier ». 1.00 correspond au prix de base.',
      },
      {
        id: 'save',
        say: 'Vérifiez « Time zone » et les traductions, écrivez un motif et cliquez sur « Save tier ».',
      },
    ],
    tips: [
      'Les changements de tier valent seulement pour les nouveaux cas. Les cas en cours gardent leur échéance.',
    ],
    video: true,
  },
  {
    id: 'admin-pricing-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Modifier les prix',
    summary:
      'Les prix sont dans des grilles versionnées. Vous créez un brouillon, le modifiez et le publiez à partir d’une date choisie.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Pricing » dans la barre latérale.',
      },
      {
        id: 'draft',
        say: 'Cliquez sur « New draft ».',
      },
      {
        id: 'details',
        say: 'Choisissez « Price list » et la date « Effective from », écrivez un motif, puis « Create draft ».',
        more: 'Le brouillon copie la dernière version. Rien ne change pour les clients avant la publication.',
      },
      {
        id: 'currency',
        say: 'Choisissez la « Currency » à modifier.',
      },
      {
        id: 'edit',
        say: 'Changez les prix par type de cas et par tier. Les prix modifiés passent en orange.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save draft ».',
      },
      {
        id: 'publish',
        say: 'Cliquez sur « Publish », écrivez un motif et confirmez.',
      },
      {
        id: 'preview',
        say: 'Utilisez « Price preview » pour vérifier ce qu’un client paiera.',
        more: 'Choisissez une organisation, un type de cas, des éléments et un tier. Le calcul est le même qu’au paiement.',
      },
    ],
    tips: [
      'Les anciennes commandes gardent leur prix. Les nouveaux prix valent à partir de la date d’effet.',
    ],
    video: true,
  },
  {
    id: 'admin-plans-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Créer ou modifier un forfait',
    summary:
      'Les forfaits sont des abonnements pour les clients. Un forfait peut inclure des crédits, une remise sur chaque cas, ou les deux.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Plans & credits » dans la barre latérale.',
      },
      {
        id: 'new',
        say: 'Cliquez sur « New plan », ou sur « Edit plan » sur un forfait existant.',
      },
      {
        id: 'basics',
        say: 'Remplissez « Name », « Code », « Duration » et « Discount on every case (%) ».',
      },
      {
        id: 'price',
        say: 'Réglez la devise principale et le prix, et ajoutez des prix pour les autres devises.',
      },
      {
        id: 'credits',
        say: 'Réglez « Credits included », « Overage per credit » et « Rollover periods ».',
        more: '0 crédit donne un abonnement avec remise seule. Le dépassement est le prix de chaque crédit en plus. Laissez vide pour aucun dépassement.',
      },
      {
        id: 'perks',
        say: 'Tapez les « Perks », un par ligne, et ajoutez les traductions.',
      },
      {
        id: 'flags',
        say: 'Cochez « Private » pour un forfait réservé à un client, et laissez « Active » coché.',
      },
      {
        id: 'save',
        say: 'Écrivez un motif, puis cliquez sur « Save plan ».',
      },
    ],
    tips: [
      'Enregistrer crée une nouvelle version du forfait. Les abonnés actuels y passent à leur prochain renouvellement.',
    ],
    video: true,
  },

  // ── Workflow and settings ──────────────────────────────────────────
  {
    id: 'admin-workflow-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Modifier le workflow des cas',
    summary:
      'Le workflow est la suite d’étapes de chaque cas. Vous pouvez activer ou désactiver les étapes facultatives, et publier une nouvelle version.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Workflow » dans la barre latérale.',
      },
      {
        id: 'draft',
        say: 'Cliquez sur « Edit as new draft ».',
        more: 'La version publiée ne se modifie pas directement. Vous travaillez toujours sur un brouillon.',
      },
      {
        id: 'steps',
        say: 'Dans « Steps », activez ou désactivez les étapes facultatives.',
        more: 'Étapes : vérification humaine à l’admission (désactivée par défaut), contrôle qualité (activé), paiement avant transmission (toujours activé), attribution automatique et clôture auto après téléchargement.',
      },
      {
        id: 'graph',
        say: 'Dans le graphe, faites glisser d’un statut à un autre pour ajouter un passage.',
        more: 'Cliquez sur une ligne pour voir qui peut faire ce passage, ou pour le supprimer.',
      },
      {
        id: 'validate',
        say: 'Cliquez sur « Validate » pour vérifier que le workflow n’a pas d’erreur.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save draft ».',
      },
      {
        id: 'publish',
        say: 'Cliquez sur « Publish », écrivez un motif et cliquez sur « Publish workflow ».',
      },
    ],
    tips: [
      'La publication touche seulement les nouveaux cas. Les cas en cours gardent leur version.',
      'Le paiement avant transmission est toujours activé : les fichiers ne partent jamais avant le paiement.',
    ],
    video: true,
  },
  {
    id: 'admin-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Modifier un réglage ou un feature flag',
    summary:
      'Le Config centre contient tous les réglages et interrupteurs de fonctions. Vous pouvez changer un réglage pour tous, ou pour un pays, forfait, cabinet, rôle ou utilisateur.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Config centre » dans la barre latérale.',
      },
      {
        id: 'search',
        say: 'Tapez une partie du nom du réglage dans « Search settings ».',
        more: 'Cochez « Flags only » pour voir seulement les interrupteurs.',
      },
      {
        id: 'edit',
        say: 'Cliquez sur « Edit » sur le réglage.',
      },
      {
        id: 'scope',
        say: 'Choisissez le « Scope » : Global, Country, Plan, Organization, Role ou User.',
        more: 'Le scope indique à qui le réglage s’applique. Pour tout sauf Global, remplissez aussi « Scope id ».',
      },
      {
        id: 'value',
        say: 'Changez la valeur dans le formulaire.',
        more: 'Certains réglages s’affichent en texte JSON. Vérifiez bien les accolades et crochets.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save », écrivez un motif et cliquez sur « Save setting ».',
        more: 'Le changement s’applique aussitôt.',
      },
      {
        id: 'reset',
        say: 'Pour annuler une surcharge, cliquez sur « Reset to default ».',
      },
    ],
    tips: [
      'Le scope le plus précis gagne : utilisateur, puis organisation, rôle, forfait, pays, et global en dernier.',
      'Regardez « All overrides » pour voir tous les scopes où le réglage est modifié.',
      'Les réglages marqués « Sensitive » ne peuvent être changés que par un super admin.',
    ],
    video: true,
  },
  {
    id: 'admin-modules-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Activer ou désactiver un module',
    summary:
      'Les modules sont de grandes parties de DentaCarve, comme un moyen de paiement ou une intégration. Un super admin peut les activer ou les désactiver.',
    needs: ['Rôle Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Config centre » dans la barre latérale et descendez vers « Module registry ».',
      },
      {
        id: 'check',
        say: 'Lisez les dépendances du module avant de le changer.',
        more: 'Un module dont d’autres dépendent ne peut pas être désactivé tant qu’ils sont actifs.',
      },
      {
        id: 'toggle',
        say: 'Cliquez sur l’interrupteur du module.',
      },
      {
        id: 'confirm',
        say: 'Écrivez un motif et confirmez.',
      },
    ],
    tips: [
      'Les modules marqués « Core » sont verrouillés et toujours actifs.',
      'Désactiver un module masque ses pages et fonctions pour tout le monde. Prévenez l’équipe avant.',
    ],
    video: false,
  },
  {
    id: 'admin-ai-scan-checks-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Configurer les ébauches IA et le contrôle des scans',
    summary:
      'DentaCarve peut vérifier chaque scan déposé et lui donner une note, et préparer une première ébauche IA pour les designers.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « AI & scan checks » dans la barre latérale.',
      },
      {
        id: 'ai',
        say: 'Dans « AI first draft », activez ou coupez « AI prep package on ». C’est enregistré dès le clic.',
        more: 'Vous pouvez aussi la lancer automatiquement à l’envoi, et la choisir par type de cas.',
      },
      {
        id: 'check',
        say: 'Dans « Scan quality check », activez « Check scans after upload ».',
        more: 'Chaque scan reçoit une note de 0 à 100 avec des problèmes expliqués simplement, comme des trous ou une faible résolution.',
      },
      {
        id: 'scores',
        say: 'Réglez « Warn below score » et « Too low below score ».',
      },
      {
        id: 'block',
        say: 'Activez « Stop submit when quality is too low » pour bloquer les mauvais scans.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save thresholds ». Les seuils sont enregistrés aussitôt.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-scanner-integrations-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Gérer les intégrations de scanners',
    summary:
      'Les clients peuvent connecter le cloud de leur scanner, comme 3Shape ou Medit, pour que les scans arrivent seuls dans DentaCarve.',
    needs: ['Rôle Operations, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Scanner integrations » dans la barre latérale.',
      },
      {
        id: 'connectors',
        say: 'Dans « Connectors », activez les clouds de scanners que les clients peuvent connecter.',
        more: 'Les clouds marqués « Partner agreement needed » restent fermés aux clients tant que leurs clés ne sont pas configurées.',
      },
      {
        id: 'sync',
        say: 'Dans « Sync options », choisissez « Hourly polling » et « Create draft orders automatically ».',
        more: 'Le polling : DentaCarve cherche de nouveaux scans toutes les heures. Réglez le type de cas et le délai par défaut des brouillons, puis cliquez sur « Save defaults ».',
      },
      {
        id: 'connections',
        say: 'Dans « Connections », cliquez sur « Sync » pour récupérer tout de suite les scans d’un client.',
      },
      {
        id: 'log',
        say: 'Consultez le « Sync log » pour voir chaque tentative et les échecs.',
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
    title: 'Modifier les messages de notification',
    summary:
      'Changez le texte des e-mails, notifications push et messages dans l’application envoyés par DentaCarve, dans chaque langue.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Notification templates » dans la barre latérale.',
      },
      {
        id: 'language',
        say: 'Choisissez la « Language » : anglais, arabe, français ou russe.',
      },
      {
        id: 'event',
        say: 'Choisissez dans la liste le message à modifier.',
        more: 'Chaque message est lié à un événement, comme un design prêt, et part par e-mail, push ou dans l’application.',
      },
      {
        id: 'switch',
        say: 'Utilisez « Send this notification » pour activer ou désactiver le message.',
      },
      {
        id: 'text',
        say: 'Modifiez « Subject » et « Body ». Gardez les variables entre accolades.',
        more: 'Les variables sont remplies pour chaque personne, comme la référence du cas. La liste des variables permises est sous le corps du message.',
      },
      {
        id: 'preview',
        say: 'Vérifiez la « Preview ».',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save », écrivez un motif et cliquez sur « Save template ».',
      },
    ],
    tips: [
      'Une erreur ? Cliquez sur « Restore default text ».',
      'Les SMS et les messages de code de connexion ne sont pas encore modifiables ici.',
    ],
    video: true,
  },
  {
    id: 'admin-whatsapp-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Configurer les messages WhatsApp et la réception de scans',
    summary:
      'DentaCarve peut envoyer le suivi des cas sur WhatsApp et accepter les scans envoyés par les dentistes au numéro WhatsApp.',
    needs: [
      'Rôle Admin ou Super admin.',
      'Des modèles approuvés par Meta pour votre compte WhatsApp.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « WhatsApp » dans la barre latérale.',
      },
      {
        id: 'event',
        say: 'Dans « Template messages », choisissez un événement et cliquez sur « Add ».',
      },
      {
        id: 'template',
        say: 'Tapez le nom et la langue du modèle Meta, puis activez-le.',
      },
      {
        id: 'save-templates',
        say: 'Cliquez sur « Save templates », écrivez un motif et confirmez.',
      },
      {
        id: 'intake',
        say: 'Dans « Scan intake », activez « Accept scans on WhatsApp ».',
      },
      {
        id: 'defaults',
        say: 'Réglez le type de cas et le délai par défaut pour les messages qui n’en donnent pas.',
        more: 'Réglez aussi combien de temps les fichiers rejoignent le même brouillon, et combien de messages un expéditeur peut envoyer par heure.',
      },
      {
        id: 'save-intake',
        say: 'Cliquez sur « Save intake », écrivez un motif et confirmez.',
      },
    ],
    tips: [
      'Si la page indique que le canal WhatsApp est désactivé, activez-le d’abord dans le « Config centre ».',
      'Seuls les dentistes avec un numéro de mobile vérifié peuvent envoyer des scans ainsi.',
    ],
    video: true,
  },
  {
    id: 'admin-push-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Envoyer une notification push aux utilisateurs de l’application',
    summary:
      'Envoyez un message sur les téléphones, par exemple pour annoncer un nouveau service. Vous choisissez qui le reçoit et quand.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Push notifications » dans la barre latérale. L’onglet « Compose » s’ouvre.',
      },
      {
        id: 'text',
        say: 'Tapez « Title » et « Message », et ajoutez une image si vous voulez.',
      },
      {
        id: 'tap',
        say: 'Choisissez ce qui s’ouvre dans « When tapped, open ».',
      },
      {
        id: 'audience',
        say: 'Choisissez l’« Audience » : tous, clients, designers, équipe, une organisation ou un utilisateur.',
        more: 'Ouvrez « Refine » pour cibler par plateforme, version de l’application, langue ou activité récente.',
      },
      {
        id: 'test',
        say: 'Cliquez sur « Send test to me » pour le voir sur votre propre téléphone.',
      },
      {
        id: 'when',
        say: 'Choisissez « Send now » ou « Schedule » et une heure.',
      },
      {
        id: 'send',
        say: 'Cliquez sur le bouton d’envoi et confirmez.',
      },
    ],
    tips: [
      'Une notification envoyée ne peut pas être rappelée. Une notification programmée peut être annulée dans « Campaigns » avant son envoi.',
      'Utilisez « Reuse » dans « Campaigns » pour copier un ancien message.',
      'Dans « Devices », cliquez sur « Prune stale » pour retirer les téléphones qui ne reçoivent plus de messages.',
      'Les personnes qui ont désactivé les notifications push dans leurs réglages sont ignorées.',
    ],
    video: false,
  },
  {
    id: 'admin-app-releases-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Déployer les mises à jour et fixer la version minimale',
    summary:
      'Contrôlez qui reçoit une nouvelle mise à jour de l’application, et empêchez l’usage de très vieilles versions.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « App releases » dans la barre latérale.',
      },
      {
        id: 'channel',
        say: 'Choisissez le « Channel » et la « Platform ».',
      },
      {
        id: 'rollout',
        say: 'Sous les mises à jour OTA, cliquez sur un pourcentage pour élargir la diffusion.',
        more: 'OTA : une mise à jour envoyée sans passer par le store. Commencez petit, par exemple 20 %, puis montez à 100 % si tout va bien.',
      },
      {
        id: 'problems',
        say: 'En cas de problème, cliquez sur « Pause » ou « Roll back ».',
        more: '« Archive » masque une ancienne mise à jour de la liste.',
      },
      {
        id: 'gate',
        say: 'Sous « Native version gate », réglez « Latest build » et « Minimum supported build ».',
        more: 'Les builds plus anciens que le minimum sont bloqués et doivent être mis à jour depuis le store. Vérifiez aussi le « Store link » et le message de mise à jour.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save gate », écrivez un motif et confirmez.',
      },
    ],
    tips: [
      'Les nouvelles mises à jour sont publiées par les développeurs depuis la CI. Elles apparaissent ici pour que vous les déployiez.',
      'Augmentez le build minimum seulement quand les anciennes versions doivent cesser de fonctionner.',
    ],
    video: true,
  },

  // ── People and security ────────────────────────────────────────────
  {
    id: 'admin-customers-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Trouver, suspendre ou réactiver un client',
    summary:
      'La page Customers liste tous les cabinets et laboratoires. Vous pouvez en suspendre un, par exemple pour des factures impayées.',
    needs: [
      'Tout rôle d’équipe peut voir les clients.',
      'Rôle Admin ou Super admin pour suspendre ou réactiver.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Customers » dans la barre latérale.',
      },
      {
        id: 'search',
        say: 'Tapez le nom du cabinet dans « Search ».',
        more: 'Chaque ligne montre le pays, la devise, le forfait, les crédits, les membres et les cas.',
      },
      {
        id: 'suspend',
        say: 'Cliquez sur « Suspend » sur la ligne.',
      },
      {
        id: 'confirm',
        say: 'Écrivez un motif et cliquez à nouveau sur « Suspend ».',
        more: 'Les membres sont déconnectés et ne peuvent plus commander. Les cas en cours continuent.',
      },
      {
        id: 'reactivate',
        say: 'Pour annuler plus tard, cliquez sur « Reactivate » et confirmez.',
      },
    ],
    tips: ['L’ajout ou le retrait de membres d’un cabinet n’est pas encore disponible ici.'],
    video: true,
  },
  {
    id: 'admin-users-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Changer le rôle d’un utilisateur ou le suspendre',
    summary:
      'La page Users liste toutes les personnes. Ici, vous changez le rôle de quelqu’un ou l’empêchez de se connecter.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Users » dans la barre latérale.',
      },
      {
        id: 'find',
        say: 'Tapez un nom dans « Search ». Cochez « Staff only » pour voir seulement l’équipe DentaCarve.',
        more: 'Les numéros et e-mails sont en partie masqués pour la confidentialité.',
      },
      {
        id: 'badge',
        say: 'Cliquez sur le badge de rôle sous « Memberships » pour changer ce rôle.',
      },
      {
        id: 'role',
        say: 'Choisissez le nouveau « Role », écrivez un motif et cliquez sur « Save role ».',
        more: 'Le changement s’applique dès la prochaine action de la personne.',
      },
      {
        id: 'suspend',
        say: 'Pour bloquer quelqu’un, cliquez sur « Suspend », écrivez un motif et confirmez.',
        more: 'Toutes ses sessions se ferment aussitôt. Cliquez sur « Reactivate » pour le réautoriser.',
      },
    ],
    tips: [
      'C’est ainsi qu’une personne devient designer, contrôleur qualité ou administrateur. Il n’y a pas de bouton d’invitation.',
      'Seul un super admin peut donner le rôle Super admin.',
      'Vous ne pouvez pas changer votre propre rôle d’équipe.',
    ],
    video: true,
  },
  {
    id: 'admin-roles-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Modifier les rôles et permissions',
    summary:
      'Un rôle est un ensemble de permissions. Un super admin peut changer ce que chaque rôle peut faire, ou créer un nouveau rôle.',
    needs: ['Rôle Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Roles & permissions » dans la barre latérale.',
      },
      {
        id: 'pick',
        say: 'Choisissez un rôle dans la liste, ou cliquez sur « New role ».',
      },
      {
        id: 'details',
        say: 'Pour un nouveau rôle, remplissez « Name », « Scope » et « Description ».',
        more: 'Le scope indique pour qui est le rôle : une organisation cliente, ou l’équipe de la plateforme DentaCarve.',
      },
      {
        id: 'permissions',
        say: 'Cochez les permissions utiles au rôle. Elles sont groupées par module.',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Save role », écrivez un motif et confirmez.',
      },
    ],
    tips: [
      'Chaque personne qui a ce rôle reçoit les nouvelles permissions à sa prochaine action.',
      'Donnez à chaque rôle seulement le nécessaire. Retirer une permission peut bloquer le travail quotidien.',
    ],
    video: false,
  },

  // ── Reports and audit ──────────────────────────────────────────────
  {
    id: 'admin-reports-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Lancer et télécharger un rapport',
    summary:
      'Les rapports montrent le chiffre d’affaires, les cas, les échéances, le travail des designers et les soldes clients sur toute période.',
    needs: ['Rôle Operations, Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Reports » dans la barre latérale.',
      },
      {
        id: 'report',
        say: 'Choisissez un « Report », comme le chiffre d’affaires, le respect du SLA ou la productivité.',
      },
      {
        id: 'period',
        say: 'Réglez les dates « From » et « To », et « Group by » semaine ou mois.',
      },
      {
        id: 'run',
        say: 'Cliquez sur « Run » pour voir le rapport à l’écran.',
      },
      {
        id: 'download',
        say: 'Cliquez sur « CSV » ou « PDF » pour le télécharger.',
      },
      {
        id: 'background',
        say: 'Pour une longue période, cliquez sur « Run in background ». Vous recevez un e-mail quand c’est prêt.',
        more: 'Les rapports terminés apparaissent aussi dans « Recent runs ». Les liens de téléchargement expirent vite.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-analytics-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Lire les statistiques du site et de l’application',
    summary:
      'Analytics montre comment les gens trouvent DentaCarve, et combien s’inscrivent, commandent et paient.',
    needs: ['Rôle Operations, Finance, Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Analytics » dans la barre latérale.',
      },
      {
        id: 'period',
        say: 'Choisissez une période et une « Platform ».',
      },
      {
        id: 'totals',
        say: 'Lisez les totaux : « Visitors », « Sessions », « Sign-ups », « Paid orders » et « Revenue ».',
      },
      {
        id: 'funnel',
        say: 'Regardez le « Conversion funnel » pour voir où les gens abandonnent.',
        more: 'Il va des visiteurs aux nouveaux comptes, premières commandes, designs approuvés et commandes payées.',
      },
      {
        id: 'sources',
        say: 'Descendez vers « Daily trend », « Acquisition » et les meilleures pages, CTA et événements.',
        more: 'L’acquisition montre d’où viennent les visiteurs. Un CTA est un bouton qui invite à agir, comme « Sign up ».',
      },
      {
        id: 'explore',
        say: 'Dans « Events explorer », filtrez les événements et cliquez sur « Export CSV » pour les télécharger.',
      },
    ],
    tips: [
      'Les visiteurs comptés sont seulement ceux qui ont accepté les cookies de statistiques.',
    ],
    video: true,
  },
  {
    id: 'admin-audit-log-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Voir qui a changé quoi dans le journal d’audit',
    summary:
      'Le journal d’audit enregistre chaque changement dans la console : qui l’a fait, quand, et avec quel motif.',
    needs: ['Rôle Admin ou Super admin.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Audit log » dans la barre latérale.',
      },
      {
        id: 'filter',
        say: 'Filtrez par « Entity », « Action », identifiant utilisateur ou dates « From » et « To ».',
        more: 'L’entité est le type d’élément modifié, comme Setting ou Case.',
      },
      {
        id: 'expand',
        say: 'Cliquez sur « Show before and after » sur une ligne pour voir exactement ce qui a changé.',
        more: 'Vous voyez aussi l’identifiant de requête, qui aide les développeurs à retrouver les logs.',
      },
      {
        id: 'more',
        say: 'Cliquez sur « Load more » pour voir les entrées plus anciennes.',
      },
    ],
    tips: ['Les entrées ne peuvent jamais être modifiées ni supprimées.'],
    video: true,
  },
];
