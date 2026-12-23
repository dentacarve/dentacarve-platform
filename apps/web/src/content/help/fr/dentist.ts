/**
 * French — machine-assisted translation of en/dentist.ts; needs native review.
 * Help centre (French) for dentists and clinics: the phone app and the website.
 * Labels match apps/mobile/src/i18n/locales/fr and apps/web/src/lib/i18n/messages/fr.
 * Ids and step ids are copied exactly from en/dentist.ts.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'dentist', title: 'Premiers pas', order: 1 },
  { id: 'sending-cases', audience: 'dentist', title: 'Envoyer des cas', order: 2 },
  {
    id: 'working-with-designer',
    audience: 'dentist',
    title: 'Travailler avec votre designer',
    order: 3,
  },
  {
    id: 'approve-pay-download',
    audience: 'dentist',
    title: 'Vérifier, valider, payer et télécharger',
    order: 4,
  },
  { id: 'billing-plans', audience: 'dentist', title: 'Facturation, forfaits et crédits', order: 5 },
  { id: 'account-team', audience: 'dentist', title: 'Votre compte et votre équipe', order: 6 },
  {
    id: 'scanners-whatsapp',
    audience: 'dentist',
    title: 'Scanners et WhatsApp',
    order: 7,
  },
];

export const articles: HelpArticle[] = [
  /* ───────────────────────────── Getting started ───────────────────────────── */
  {
    id: 'dentist-how-it-works-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Comment fonctionne DentaCarve',
    summary:
      'DentaCarve transforme votre empreinte intra-orale en fichier prêt à imprimer ou à usiner. Vous voyez la conception d’abord et vous ne payez qu’après l’avoir validée.',
    steps: [
      {
        id: 'upload',
        say: 'Importez les scans de votre scanner et dites ce qu’il vous faut, par exemple une couronne sur la 36.',
        more: 'Un scan est le fichier 3D exporté par votre scanner intra-oral, souvent en STL, PLY ou OBJ. Vous pouvez aussi envoyer un ZIP.',
      },
      {
        id: 'design',
        say: 'Un designer prend votre cas et réalise la conception, en général en 2 à 10 heures.',
        more: 'Un laboratoire classique met souvent 2 à 3 jours. Vous choisissez le délai : Standard, Express ou Urgent.',
      },
      {
        id: 'chat',
        say: 'Discutez du cas avec votre designer à tout moment, de jour comme de nuit.',
        more: 'La discussion se trouve dans chaque cas : chaque message reste avec le bon dossier patient.',
      },
      {
        id: 'preview',
        say: 'Quand nous vous prévenons, ouvrez l’aperçu 3D protégé et vérifiez la conception.',
        more: 'Vous pouvez le tourner, zoomer et regarder les limites et les contacts. L’aperçu porte un filigrane et ne peut pas être imprimé.',
      },
      {
        id: 'decide',
        say: 'Validez la conception, ou demandez des modifications : le designer envoie une nouvelle version.',
      },
      {
        id: 'pay',
        say: 'Payez le cas en ligne ou par virement, ou utilisez les crédits de votre forfait.',
        more: 'En Inde, vous pouvez payer par UPI, carte ou net banking. Dans les autres pays, vous payez par carte. Le virement bancaire fonctionne partout.',
      },
      {
        id: 'download',
        say: 'Téléchargez les fichiers finaux et envoyez-les à votre imprimante ou à votre usineuse.',
        more: 'Les fichiers finaux sont les STL complets que votre imprimante ou usineuse peut fabriquer. Ils se débloquent dès que le paiement est validé.',
      },
    ],
    tips: [
      'Vous utilisez un seul compte dans l’application et sur le site web. Vos cas sont les mêmes des deux côtés.',
      'Vous ne payez jamais avant d’avoir vu la conception.',
      'La responsabilité clinique de la restauration reste la vôtre, en tant que dentiste prescripteur.',
    ],
    video: true,
  },
  {
    id: 'dentist-sign-in-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Se connecter sur le site web',
    summary:
      'DentaCarve n’utilise pas de mot de passe. Vous vous connectez avec un code à usage unique envoyé sur votre mobile ou par e-mail.',
    needs: ['Le numéro de mobile ou l’e-mail que votre cabinet utilise avec DentaCarve.'],
    steps: [
      {
        id: 'open',
        say: 'Allez sur dentacarve.com et cliquez sur « Se connecter ».',
      },
      {
        id: 'method',
        say: 'Choisissez « Téléphone » ou « E-mail ».',
        more: 'Prenez celui que vous avez donné à l’inscription. Les deux mènent au même compte.',
      },
      {
        id: 'identifier',
        say: 'Saisissez votre numéro de mobile ou votre e-mail, puis cliquez sur « Recevoir le code ».',
        more: 'Pour un numéro de mobile, vérifiez d’abord l’indicatif pays à gauche (par exemple +91 pour l’Inde).',
      },
      {
        id: 'code',
        say: 'Saisissez le code à 6 chiffres que nous vous avons envoyé.',
        more: 'Le code arrive par SMS ou par e-mail en moins d’une minute. Pas de code ? Attendez la fin du minuteur, puis cliquez sur « Renvoyer le code ».',
      },
      {
        id: 'verify',
        say: 'Le code est vérifié dès le dernier chiffre saisi, et votre tableau de bord s’ouvre.',
        more: 'S’il ne s’ouvre pas tout seul, cliquez sur « Vérifier et se connecter ».',
      },
    ],
    tips: [
      'À la première connexion, nous posons quelques questions pour configurer votre cabinet. Cela prend moins d’une minute.',
      'Erreur de numéro ? Cliquez sur « Utiliser un autre numéro » et recommencez.',
      'Trop de codes erronés bloquent la connexion pendant quelques minutes. Attendez, puis réessayez.',
    ],
    video: true,
  },
  {
    id: 'dentist-sign-in-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Se connecter dans l’application',
    summary:
      'L’application n’utilise pas de mot de passe. Vous vous connectez avec un code à 6 chiffres envoyé sur votre mobile ou par e-mail.',
    needs: [
      'L’application DentaCarve installée sur votre téléphone.',
      'Le numéro de mobile ou l’e-mail que votre cabinet utilise avec DentaCarve.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez l’application DentaCarve. Vous voyez « Connectez-vous pour valider vos cas où que vous soyez ».',
      },
      {
        id: 'country',
        say: 'Touchez l’indicatif à côté de « Numéro de mobile » et choisissez votre pays.',
        more: 'Vous préférez l’e-mail ? Touchez « Utiliser plutôt l’e-mail » et saisissez votre e-mail.',
      },
      {
        id: 'number',
        say: 'Saisissez votre numéro de mobile et touchez « Envoyer le code ».',
      },
      {
        id: 'code',
        say: 'Sous « Saisissez le code », tapez le code à 6 chiffres reçu par SMS ou e-mail.',
        more: 'Pas de code après le minuteur ? Touchez « Renvoyer ». Mauvais numéro ? Touchez « Modifier ».',
      },
      {
        id: 'verify',
        say: 'Touchez « Vérifier et se connecter ». Vos cas s’ouvrent.',
      },
    ],
    tips: [
      'Nouveau sur DentaCarve ? Connectez-vous avec votre numéro : l’application vous aide à configurer votre cabinet.',
      'Vous rejoignez un cabinet existant ? Demandez d’abord une invitation au propriétaire ou à l’administrateur. Vous sautez alors la configuration.',
      'Trop de codes erronés bloquent la connexion pendant quelques minutes. Attendez, puis réessayez.',
      'Vous pouvez changer la langue de l’application avec le bouton de langue sur l’écran de connexion.',
    ],
    video: true,
  },
  {
    id: 'dentist-skip-login-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Découvrir l’application avant de vous connecter',
    summary:
      'Vous pouvez ouvrir l’application et lire comment fonctionne DentaCarve avant de vous connecter. Connectez-vous quand vous êtes prêt à envoyer un cas.',
    steps: [
      {
        id: 'skip',
        say: 'Sur l’écran de connexion, touchez « Plus tard ».',
      },
      {
        id: 'home',
        say: 'Faites défiler l’onglet Accueil : fonctionnement, types de cas, tarifs et questions fréquentes.',
      },
      {
        id: 'tabs',
        say: 'Touchez un autre onglet, comme « Cas », pour voir à quoi il sert.',
        more: 'Sans connexion, ces onglets affichent seulement un court message, par exemple « Retrouvez ici tous vos cas ».',
      },
      {
        id: 'sign-in',
        say: 'Quand vous êtes prêt, touchez « Se connecter ».',
      },
    ],
    tips: [
      'Seul l’onglet Accueil fonctionne entièrement avant la connexion.',
      'Vous devez être connecté pour envoyer un cas, valider une conception ou payer.',
    ],
    video: true,
  },
  {
    id: 'dentist-set-up-practice-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Configurer votre cabinet dans l’application',
    summary:
      'À la première connexion, vous indiquez votre nom et votre cabinet. Cela définit vos factures et votre devise de facturation.',
    needs: ['Vous vous connectez pour la première fois, sans invitation d’un cabinet.'],
    steps: [
      {
        id: 'name',
        say: 'Sous « Configurez votre cabinet », saisissez votre nom dans « Votre nom ».',
      },
      {
        id: 'type',
        say: 'Sous « Vous êtes », touchez « Cabinet », « Laboratoire » ou « Praticien indépendant ».',
      },
      {
        id: 'practice',
        say: 'Saisissez le nom de votre cabinet ou de votre laboratoire.',
        more: 'Ce nom est imprimé sur vos factures.',
      },
      {
        id: 'country',
        say: 'Vérifiez le « Pays ». Il définit la devise dans laquelle vous payez.',
        more: 'Par exemple, l’Inde est facturée en roupies. Choisissez bien : cette devise sert pour tous vos cas.',
      },
      {
        id: 'terms',
        say: 'Cochez la case pour accepter les conditions d’utilisation et la politique de confidentialité.',
        more: 'Dans l’application, cette case confirme aussi que vos patients acceptent le partage de leurs scans pour la conception.',
      },
      {
        id: 'start',
        say: 'Touchez « Commencer à commander ». Vous pouvez envoyer votre premier cas.',
      },
    ],
    tips: [
      'Les nouveautés produit par e-mail sont facultatives. Vous pouvez laisser cette case vide.',
      'Si un cabinet vous a invité, vous sautez cet écran et rejoignez son cabinet.',
    ],
    video: true,
  },
  {
    id: 'dentist-set-up-practice-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Configurer votre cabinet sur le site web',
    summary:
      'À la première connexion, vous indiquez votre nom et votre cabinet. Cela définit vos factures et votre devise de facturation.',
    needs: ['Vous vous connectez pour la première fois, sans invitation d’un cabinet.'],
    steps: [
      {
        id: 'name',
        say: 'Sous « Configurer votre cabinet », saisissez votre nom dans « Votre nom ».',
      },
      {
        id: 'type',
        say: 'Sous « Vous êtes », cliquez sur « Cabinet », « Laboratoire » ou « Praticien indépendant ».',
      },
      {
        id: 'practice',
        say: 'Saisissez le nom de votre cabinet.',
        more: 'Ce nom apparaît sur vos factures.',
      },
      {
        id: 'country',
        say: 'Choisissez votre « Pays ». Il définit la devise dans laquelle vous payez.',
      },
      {
        id: 'terms',
        say: 'Cochez « J’accepte les conditions d’utilisation et la politique de confidentialité ».',
      },
      {
        id: 'start',
        say: 'Cliquez sur « Commencer à commander ». Votre tableau de bord s’ouvre.',
      },
    ],
    tips: [
      'Les nouveautés produit par e-mail sont facultatives.',
      'Invité par un cabinet ? Vous sautez cette page et rejoignez son cabinet.',
    ],
    video: true,
  },
  {
    id: 'dentist-language-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Changer la langue de l’application',
    summary:
      'L’application existe en anglais, arabe, français et russe. Choisissez la langue que vous lisez le mieux.',
    steps: [
      {
        id: 'account',
        say: 'Touchez l’onglet « Compte ».',
      },
      {
        id: 'language',
        say: 'Faites défiler jusqu’à « Langue ».',
      },
      {
        id: 'pick',
        say: 'Choisissez English, العربية, Français ou Русский. Les textes changent aussitôt.',
      },
      {
        id: 'restart',
        say: 'Si vous passez à l’arabe ou le quittez, touchez « OK », puis fermez complètement l’application et rouvrez-la.',
        more: 'L’arabe se lit de droite à gauche. Les écrans s’inversent à la prochaine ouverture de l’application.',
      },
    ],
    tips: [
      'Vous pouvez aussi changer la langue avec le bouton de langue sur l’écran de connexion.',
      'Les types de cas et les statuts changent aussi de langue. Vos propres notes restent telles que vous les avez écrites.',
    ],
    video: true,
  },
  {
    id: 'dentist-language-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Changer la langue du site web',
    summary:
      'Le site existe en anglais, arabe, français et russe. Votre choix sert aussi pour l’application et vos notifications.',
    steps: [
      {
        id: 'account',
        say: 'Cliquez sur « Compte » dans le menu de gauche.',
      },
      {
        id: 'language',
        say: 'Trouvez « Langue » dans le bloc « Profil ».',
        more: 'Le menu des langues se trouve aussi dans le menu latéral : vous pouvez la changer depuis n’importe quelle page.',
      },
      {
        id: 'pick',
        say: 'Choisissez votre langue. Vous voyez « Langue mise à jour ».',
      },
    ],
    tips: [
      'Une fois connecté, la langue choisie sert aussi pour l’application, vos e-mails et vos messages.',
      'Les pages en arabe se lisent de droite à gauche.',
    ],
    video: true,
  },
  {
    id: 'dentist-home-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'L’onglet Accueil de l’application',
    summary:
      'L’onglet Accueil est votre point de départ. Il montre les boutons principaux et explique le fonctionnement de DentaCarve.',
    steps: [
      {
        id: 'tabs',
        say: 'Regardez les onglets en bas : Accueil, Cas, Nouveau, Alertes et Compte.',
      },
      {
        id: 'send',
        say: 'Touchez « Envoyer un cas » pour lancer une nouvelle commande.',
      },
      {
        id: 'cases',
        say: 'Touchez « Voir mes cas » pour afficher vos cas.',
      },
      {
        id: 'how',
        say: 'Faites défiler jusqu’à « Comment ça marche » pour voir les quatre étapes, du scan au fichier prêt.',
      },
      {
        id: 'scroll',
        say: 'Faites défiler pour voir les types de cas, les délais, les tarifs et les questions fréquentes.',
      },
    ],
    tips: [
      'Un chiffre rouge sur l’onglet Alertes indique le nombre de nouvelles alertes.',
      'Les prix sont affichés dans votre devise de facturation.',
    ],
    video: true,
  },
  {
    id: 'dentist-home-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Votre tableau de bord sur le site web',
    summary:
      'Le tableau de bord montre ce qui vous attend aujourd’hui : conceptions à valider, fichiers à envoyer et cas à payer.',
    steps: [
      {
        id: 'tiles',
        say: 'Regardez les quatre blocs en haut : « Cas en cours », « En attente de votre validation », délai et crédits.',
        more: '« Délai moyen ce mois-ci » est le temps moyen entre le scan et l’aperçu. « Crédits restants » montre les crédits de votre forfait.',
      },
      {
        id: 'attention',
        say: 'Sous « Requiert votre attention », cliquez sur le bouton d’un cas qui vous attend.',
        more: 'Le bouton dit quoi faire : « Examiner et valider », « Importer des fichiers », « Payer et débloquer » ou « Voir le statut ».',
      },
      {
        id: 'recent',
        say: 'Regardez « Cas récents » et cliquez sur « Tout voir » pour afficher tous vos cas.',
      },
      {
        id: 'activity',
        say: 'Consultez « Activité récente » pour les dernières nouvelles, ou cliquez sur « Toutes les alertes ».',
      },
    ],
    tips: [
      'Rien à faire ? Vous voyez « Rien ne vous attend pour le moment ». Nous vous prévenons quand un aperçu est prêt.',
      'Le menu de gauche mène à Nouvelle commande, Cas, Scanners connectés, Facturation et forfait, Alertes et Compte.',
    ],
    video: true,
  },

  /* ───────────────────────────── Sending cases ───────────────────────────── */
  {
    id: 'dentist-new-order-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Envoyer un nouveau cas depuis l’application',
    summary:
      'Envoyez vos scans et votre prescription à un designer en trois étapes courtes : import, détails du cas, vérification.',
    needs: [
      'Les fichiers de scan exportés de votre scanner, enregistrés sur votre téléphone ou dans Fichiers, Drive ou AirDrop.',
      'Tous les rôles sauf Facturation peuvent envoyer un cas.',
    ],
    steps: [
      {
        id: 'new',
        say: 'Touchez l’onglet « Nouveau ».',
      },
      {
        id: 'add-scan',
        say: 'Sous « Fichier de scan », touchez « Ajouter » et choisissez vos fichiers de scan.',
        more: 'Les scans peuvent être en STL, PLY, OBJ ou ZIP, jusqu’à 150 Mo chacun, 5 fichiers maximum. Le STL est le fichier 3D exporté par la plupart des scanners.',
      },
      {
        id: 'add-other',
        say: 'Si vous avez des photos ou un PDF, ajoutez-les sous « Autres pièces jointes ».',
        more: 'PDF, JPG ou PNG, jusqu’à 50 Mo chacun, 10 fichiers maximum. C’est facultatif.',
      },
      {
        id: 'comment',
        say: 'Écrivez ce que le designer doit savoir dans « Commentaire pour le designer ».',
        more: 'Par exemple les limites, les contacts ou la teinte. C’est facultatif.',
      },
      {
        id: 'voice',
        say: 'Ou touchez « Enregistrer une note vocale », parlez, puis touchez « Arrêter l’enregistrement ».',
        more: 'Une note vocale dure jusqu’à 2 minutes. C’est facultatif.',
      },
      {
        id: 'continue-1',
        say: 'Attendez le résultat du « Contrôle des scans », puis touchez « Continuer ».',
      },
      {
        id: 'type',
        say: 'Sous « Que devons-nous concevoir ? », touchez le type de cas, par exemple Couronne.',
      },
      {
        id: 'teeth',
        say: 'Sous « Dents », touchez chaque dent sur le schéma.',
        more: 'Le schéma utilise la numérotation FDI, à deux chiffres, par exemple 36. Touchez « Effacer » pour recommencer. Les dents d’un bridge doivent se suivre.',
      },
      {
        id: 'rx',
        say: 'Remplissez la « Prescription » : teinte, matériau et mode de fabrication.',
        more: 'Les champs avec une étoile sont obligatoires. Les cas sur implant demandent aussi le système d’implant et le scan body.',
      },
      {
        id: 'ref',
        say: 'Saisissez votre numéro de dossier dans « Référence patient ». Jamais le nom du patient.',
      },
      {
        id: 'turnaround',
        say: 'Sous « Délai », choisissez Standard, Express ou Urgent, puis touchez « Continuer ».',
        more: 'Standard prend environ 24 heures, Express environ 8 heures et Urgent 2 à 3 heures. Chacun affiche son prix et son échéance.',
      },
      {
        id: 'review',
        say: 'Vérifiez le résumé dans « Vérifier et envoyer ».',
        more: 'Vous voyez « Votre forfait couvre ce cas » si vos crédits suffisent, sinon le total à payer après validation de la conception.',
      },
      {
        id: 'submit',
        say: 'Touchez « Envoyer la commande ». Vous voyez « Commande envoyée ».',
      },
      {
        id: 'track',
        say: 'Touchez « Suivre le cas » pour le suivre.',
      },
    ],
    tips: [
      'Vous ne payez rien maintenant. Vous payez seulement après avoir validé la conception.',
      'Commande fermée par erreur ? Votre brouillon et vos fichiers sont gardés. Ouvrez le cas depuis l’onglet Cas pour la terminer.',
      'Le délai Urgent a des places limitées. S’il est complet, choisissez Express.',
      'Les set-ups d’aligneurs et les smile designs ne demandent pas de choisir des dents.',
    ],
    video: true,
  },
  {
    id: 'dentist-new-order-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Envoyer un nouveau cas depuis le site web',
    summary:
      'Envoyez vos scans et votre prescription à un designer en trois étapes : import, détails et vérification. Vous pouvez envoyer plusieurs cas dans une seule commande.',
    needs: [
      'Les fichiers de scan exportés de votre scanner, enregistrés sur votre ordinateur.',
      'Tous les rôles sauf Facturation peuvent envoyer un cas.',
    ],
    steps: [
      {
        id: 'new',
        say: 'Cliquez sur « Nouvelle commande » dans le menu de gauche.',
      },
      {
        id: 'drag',
        say: 'Glissez vos fichiers de scan dans la zone « Glissez les empreintes ici ou parcourez ».',
        more: 'Les scans peuvent être en STL, PLY, OBJ ou ZIP, jusqu’à 150 Mo chacun, 5 fichiers maximum. Les gros fichiers s’envoient par morceaux et reprennent si Internet coupe.',
      },
      {
        id: 'other',
        say: 'Ajoutez des photos ou un PDF sous « Autres pièces jointes » si vous en avez.',
        more: 'PDF, JPG ou PNG, jusqu’à 50 Mo chacun, 10 fichiers maximum. Facultatif.',
      },
      {
        id: 'comment',
        say: 'Écrivez vos remarques dans « Commentaire pour le designer ».',
      },
      {
        id: 'voice',
        say: 'Pour dicter vos notes, cliquez sur « Enregistrer », ou sur « Joindre un audio » pour ajouter un fichier son.',
        more: 'Jusqu’à 2 minutes et 20 Mo. Facultatif.',
      },
      {
        id: 'continue-1',
        say: 'Attendez le contrôle des scans, puis cliquez sur « Continuer ».',
      },
      {
        id: 'type',
        say: 'Sous « Que devons-nous concevoir ? », choisissez le type de cas.',
      },
      {
        id: 'teeth',
        say: 'Cliquez sur chaque dent du schéma sous « Sélectionnez les dents ».',
        more: 'Le schéma utilise la numérotation FDI, à deux chiffres, par exemple 36.',
      },
      {
        id: 'rx',
        say: 'Remplissez la « Prescription » : teinte, matériau, mode de fabrication et remarques.',
      },
      {
        id: 'ref',
        say: 'Saisissez votre numéro de dossier dans « Référence patient ». Jamais le nom du patient.',
      },
      {
        id: 'turnaround',
        say: 'Choisissez le délai : Standard, Express ou Urgent. Puis cliquez sur « Continuer ».',
        more: 'Le récapitulatif à droite montre le prix et l’échéance si vous envoyez maintenant.',
      },
      {
        id: 'another',
        say: 'Pour un autre patient dans la même commande, cliquez sur « Ajouter un autre cas à cette commande ».',
        more: 'Facultatif. Chaque cas a ses propres scans, détails et prix.',
      },
      {
        id: 'submit',
        say: 'Vérifiez tout dans « Vérifier et soumettre », puis cliquez sur « Soumettre la commande ».',
      },
      {
        id: 'done',
        say: 'Vous voyez « Commande envoyée ». Cliquez sur « Suivre ce cas » pour le suivre.',
      },
    ],
    tips: [
      'Vous ne payez rien maintenant. Vous payez seulement après avoir validé la conception.',
      'Les noms de fichiers sont anonymisés à l’envoi : les noms de patients y sont supprimés.',
      'Pendant l’envoi, vous pouvez mettre en pause, reprendre, relancer ou retirer un fichier.',
      'Les prix sont fixés au moment de l’envoi.',
      'Vous avez quitté la page ? Votre brouillon est gardé. Ouvrez-le depuis Cas et cliquez sur « Reprendre la commande ».',
    ],
    video: true,
  },
  {
    id: 'dentist-scan-check-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Comprendre le contrôle des scans dans l’application',
    summary:
      'Après l’import, nous vérifions le scan : trous, zones manquantes et manque de détail. Cela évite des retards plus tard.',
    needs: ['Au moins un fichier de scan ajouté à une nouvelle commande.'],
    steps: [
      {
        id: 'wait',
        say: 'Après l’import, attendez quelques secondes pendant « Vérification de vos scans… ».',
      },
      {
        id: 'read',
        say: 'Lisez le résultat sur la carte « Contrôle des scans ».',
        more: '« Conforme » : tout va bien. « Avertissements à vérifier » : vous pouvez envoyer, mais le designer peut demander un nouveau scan. « Nouveau scan nécessaire » : un nouveau scan est fortement conseillé. Vous pouvez en général envoyer, sauf si les réglages de votre cabinet l’interdisent jusqu’à un meilleur scan.',
      },
      {
        id: 'time',
        say: 'Regardez le « Temps de conception estimé » pour votre cas.',
      },
      {
        id: 'again',
        say: 'Si vous avez remplacé un fichier, touchez « Vérifier à nouveau ».',
      },
    ],
    tips: [
      'Si le résultat est « Nouveau scan nécessaire », rescannez le patient ou exportez un meilleur fichier, puis importez-le.',
      'Certains types de fichiers, comme le ZIP, sont vérifiés par notre équipe.',
    ],
    video: true,
  },
  {
    id: 'dentist-scan-check-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Comprendre le contrôle des scans sur le site web',
    summary:
      'Après l’import, nous vérifions le scan : trous, zones manquantes et manque de détail, avant qu’un designer commence.',
    needs: ['Au moins un fichier de scan ajouté à une nouvelle commande.'],
    steps: [
      {
        id: 'wait',
        say: 'Après l’import, attendez quelques secondes l’encadré « Contrôle des empreintes ».',
      },
      {
        id: 'read',
        say: 'Le résultat : « Empreintes conformes », « Empreintes à vérifier » ou « Nouveau scan nécessaire ».',
        more: '« Empreintes à vérifier » : vous pouvez envoyer, mais un nouveau scan peut être demandé. « Nouveau scan nécessaire » : un nouveau scan est fortement conseillé. Vous pouvez en général envoyer, sauf si les réglages de votre cabinet l’interdisent jusqu’à un meilleur scan.',
      },
      {
        id: 'issues',
        say: 'Lisez les problèmes listés sous chaque fichier.',
      },
      {
        id: 'again',
        say: 'Après avoir corrigé ou remplacé un fichier, cliquez sur « Revérifier ».',
      },
    ],
    tips: [
      'L’encadré montre aussi le temps de conception estimé.',
      'Un fichier que nous ne pouvons pas vérifier automatiquement est vérifié par notre équipe.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-list-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Voir tous vos cas dans l’application',
    summary: 'L’onglet Cas affiche tous vos cas et indique ceux qui vous attendent.',
    steps: [
      {
        id: 'open',
        say: 'Touchez l’onglet « Cas ».',
      },
      {
        id: 'stats',
        say: 'Regardez les chiffres en haut : En cours, En conception, Action requise et Terminés.',
      },
      {
        id: 'filter',
        say: 'Touchez « En cours », « Action requise » ou « Terminés » pour filtrer la liste.',
      },
      {
        id: 'callout',
        say: 'Les cas qui vous attendent affichent « Examiner » sur leur carte. Touchez-le pour vérifier le design.',
      },
      {
        id: 'open-case',
        say: 'Touchez un cas pour l’ouvrir.',
      },
      {
        id: 'refresh',
        say: 'Tirez la liste vers le bas pour l’actualiser.',
      },
    ],
    tips: [
      'Chaque cas affiche son statut, comme « En conception » ou « Aperçu prêt », et un compteur « Échéance dans ».',
      '« Délai suspendu » veut dire que nous attendons quelque chose de votre part.',
      'La pastille du forfait en haut montre vos crédits restants, ou « Paiement à l’unité ».',
    ],
    video: true,
  },
  {
    id: 'dentist-case-list-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Trouver un cas sur le site web',
    summary:
      'La page Cas liste tous vos cas. Utilisez les onglets, la recherche et les filtres pour en trouver un vite.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Cas » dans le menu de gauche.',
      },
      {
        id: 'tabs',
        say: 'Cliquez sur un onglet : « En cours », « À valider », « Terminés » ou « Tous ».',
      },
      {
        id: 'search',
        say: 'Tapez un n° de cas, une référence patient ou un numéro de dent dans la recherche.',
        more: 'La référence patient doit être exacte. Le numéro de dent suit la FDI, par exemple 16.',
      },
      {
        id: 'filter',
        say: 'Utilisez les filtres pour afficher un seul type de cas ou un seul délai.',
      },
      {
        id: 'open-case',
        say: 'Cliquez sur un cas pour l’ouvrir.',
      },
    ],
    tips: [
      'La colonne « Échéance » indique le temps restant avant la conception. « En retard » veut dire que le délai est dépassé.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-detail-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Ouvrir un cas dans l’application',
    summary:
      'La page du cas montre tout sur un cas : statut, détails, scans, conceptions et fichiers.',
    needs: ['Un cas que vous avez envoyé.'],
    steps: [
      {
        id: 'open',
        say: 'Dans l’onglet « Cas », touchez le cas.',
      },
      {
        id: 'banner',
        say: 'Lisez l’encadré coloré en haut. Il vous dit quoi faire ensuite.',
        more: 'Par exemple « La version 1 est prête » avec « Voir la conception », ou « Approuvé — réglez pour débloquer les fichiers » avec un bouton de paiement.',
      },
      {
        id: 'facts',
        say: 'Vérifiez les détails : délai, échéance, dents, prix, fichiers et référence patient.',
      },
      {
        id: 'status',
        say: 'Faites défiler jusqu’à « Statut » pour voir chaque étape du cas avec son heure.',
      },
      {
        id: 'drafts',
        say: 'Sous « Versions de la conception », touchez « Voir en 3D » pour ouvrir une version envoyée.',
      },
      {
        id: 'chat',
        say: 'Touchez « Discuter avec le prothésiste » pour écrire au sujet de ce cas.',
      },
    ],
    tips: [
      'Une commande non envoyée affiche « Brouillon — pas encore envoyé ». Touchez « Envoyer la commande » pour l’envoyer.',
      '« Vos empreintes » liste les fichiers que vous avez importés.',
      'L’annulation d’un cas se fait sur le site web.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-detail-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Ouvrir un cas sur le site web',
    summary:
      'La page du cas montre tout sur un cas : statut, prescription, scans, conceptions, notes, discussion et fichiers finaux.',
    needs: ['Un cas que vous avez envoyé.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Cas », puis sur le cas.',
      },
      {
        id: 'banner',
        say: 'Lisez l’encadré en haut. Il vous dit quoi faire ensuite.',
        more: 'Par exemple « La version 1 est prête » avec « Voir la conception », ou « Validé — payez pour débloquer les fichiers » avec un bouton de paiement.',
      },
      {
        id: 'summary',
        say: 'Vérifiez le « Résumé » : délai, échéance, dents, prix et fichiers.',
      },
      {
        id: 'drafts',
        say: 'Sous « Versions de conception », cliquez sur « Voir en 3D » ou « Télécharger le HTML ».',
      },
      {
        id: 'notes',
        say: 'Dans « Notes », écrivez un message à l’équipe de conception et cliquez sur « Envoyer ».',
      },
      {
        id: 'chat',
        say: 'Utilisez « Discuter avec votre concepteur » sur la même page pour parler du cas.',
      },
    ],
    tips: [
      'Une commande non envoyée affiche « Reprendre la commande ». Cliquez dessus pour la terminer et l’envoyer.',
      'N’écrivez jamais le nom du patient. Utilisez le n° de cas.',
    ],
    video: true,
  },
  {
    id: 'dentist-info-needed-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title:
      'Répondre à une question ou envoyer des fichiers quand un cas indique « Informations requises »',
    summary:
      'Parfois, le concepteur a une question, ou l’équipe a besoin d’un meilleur scan. Le délai est suspendu jusqu’à votre réponse, puis le cas revient au même concepteur.',
    needs: ['Un cas avec le statut « Informations requises ».'],
    steps: [
      {
        id: 'open',
        say: 'Sur votre tableau de bord, cliquez sur « Importer des fichiers » à côté du cas.',
        more: 'Ou ouvrez le cas depuis Cas. Vous voyez l’encadré « Informations requises ».',
      },
      {
        id: 'read',
        say: 'Lisez la question en haut de l’encadré « Informations requises ».',
      },
      {
        id: 'answer',
        say: 'Écrivez votre réponse sous « Votre réponse ».',
        more: 'Votre réponse arrive dans le chat du cas : le concepteur la voit tout de suite.',
      },
      {
        id: 'upload',
        say: 'Si des fichiers sont demandés, ajoutez-les dans les zones ci-dessous.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer la réponse ».',
        more: 'Avec seulement des fichiers, le bouton indique « Envoyer pour vérification ». Sans rien, il indique « Renvoyer sans nouveaux fichiers ».',
      },
    ],
    tips: [
      'Le délai est suspendu tant que le cas indique « Informations requises ». Il reprend dès votre envoi.',
      'Vous pouvez aussi le faire dans l’application mobile : ouvrez le cas et utilisez la carte « Informations requises ».',
    ],
    video: true,
  },
  {
    id: 'dentist-cancel-case-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Annuler un cas',
    summary:
      'Arrêtez un cas dont vous n’avez plus besoin. L’équipe de conception arrête d’y travailler.',
    needs: ['Le rôle Propriétaire, Administrateur ou Dentiste.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas sur le site web.',
      },
      {
        id: 'cancel',
        say: 'Cliquez sur « Annuler ce cas ».',
      },
      {
        id: 'reason',
        say: 'Indiquez la raison de l’annulation, si vous le souhaitez.',
      },
      {
        id: 'confirm',
        say: 'Cliquez sur « Annuler le cas » pour confirmer.',
      },
    ],
    tips: [
      'Un cas déjà en conception peut quand même être facturé selon les conditions de votre forfait.',
      'Une annulation est définitive. Envoyez une nouvelle commande si vous avez besoin du travail plus tard.',
    ],
    video: true,
  },

  /* ─────────────────────── Working with your designer ─────────────────────── */
  {
    id: 'dentist-chat-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Discuter avec votre designer dans l’application',
    summary:
      'Chaque cas a sa propre discussion avec l’équipe de conception. Posez vos questions ou expliquez ce que vous voulez, à tout moment.',
    needs: ['Un cas que vous avez envoyé.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas et touchez « Discuter avec le prothésiste ».',
      },
      {
        id: 'type',
        say: 'Écrivez votre message dans « Écrivez au sujet du cas… ».',
      },
      {
        id: 'image',
        say: 'Pour montrer quelque chose, touchez « Joindre une image » et choisissez une photo.',
        more: 'Les images peuvent faire jusqu’à 10 Mo.',
      },
      {
        id: 'voice',
        say: 'Ou enregistrez une note vocale au lieu d’écrire.',
      },
      {
        id: 'send',
        say: 'Touchez « Envoyer ».',
      },
    ],
    tips: [
      'Vous pouvez écrire avant qu’un designer arrive. Il lira votre message quand le cas lui sera attribué.',
      'Numéros de téléphone, e-mails et liens sont interdits. Un message avec des coordonnées n’est pas transmis.',
      'Quand un cas est clos, la discussion passe en lecture seule.',
      'Si un message est grossier ou déplacé, touchez « Signaler » en dessous. L’équipe DentaCarve l’examine.',
    ],
    video: true,
  },
  {
    id: 'dentist-chat-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Discuter avec votre designer sur le site web',
    summary:
      'Chaque cas a sa propre discussion avec l’équipe de conception. Posez vos questions ou expliquez ce que vous voulez, à tout moment.',
    needs: ['Un cas que vous avez envoyé.'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas et trouvez « Discuter avec votre concepteur ».',
      },
      {
        id: 'type',
        say: 'Écrivez votre message dans « Écrivez au sujet du cas… ».',
      },
      {
        id: 'image',
        say: 'Pour montrer quelque chose, cliquez sur « Joindre une image » et choisissez une image.',
        more: 'Les images peuvent faire jusqu’à 10 Mo.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer ».',
      },
    ],
    tips: [
      'Numéros de téléphone, e-mails et liens sont masqués. Un message avec des coordonnées n’est pas transmis.',
      'Gardez chaque discussion pour son propre cas. Elle est enregistrée avec le cas.',
      'Les notes vocales dans la discussion sont disponibles dans l’application.',
      'Si un message est grossier ou déplacé, cliquez sur « Signaler » en dessous. L’équipe DentaCarve l’examine.',
    ],
    video: true,
  },
  {
    id: 'dentist-alerts-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Lire vos alertes dans l’application',
    summary:
      'Les alertes vous préviennent quand un aperçu est prêt, quand il nous manque quelque chose et quand un paiement est validé.',
    steps: [
      {
        id: 'open',
        say: 'Touchez l’onglet « Alertes ». Le chiffre indique les alertes non lues.',
      },
      {
        id: 'tap',
        say: 'Touchez une alerte pour ouvrir son cas.',
      },
      {
        id: 'read-all',
        say: 'Touchez « Tout marquer comme lu » pour effacer le chiffre.',
      },
    ],
    tips: [
      'Toucher une notification push sur votre téléphone ouvre aussi le bon cas.',
      'Activez ou coupez les notifications push dans Compte, « Préférences de notification ».',
    ],
    video: true,
  },
  {
    id: 'dentist-alerts-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Lire vos alertes sur le site web',
    summary:
      'Les alertes regroupent les aperçus, les paiements et les demandes de l’équipe de conception au même endroit.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Alertes » dans le menu de gauche.',
      },
      {
        id: 'filter',
        say: 'Cliquez sur « Toutes » ou « Non lues ».',
      },
      {
        id: 'open-alert',
        say: 'Cliquez sur une alerte pour ouvrir son cas.',
      },
      {
        id: 'read-all',
        say: 'Cliquez sur « Tout marquer comme lu » quand vous avez fini.',
      },
    ],
    tips: [
      'La page montre les 100 dernières alertes. Les plus anciennes se trouvent dans chaque cas.',
    ],
    video: true,
  },
  {
    id: 'dentist-notification-settings-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Choisir comment être prévenu (application)',
    summary: 'Choisissez push, e-mail ou WhatsApp pour les nouvelles de vos cas.',
    steps: [
      {
        id: 'account',
        say: 'Touchez l’onglet « Compte ».',
      },
      {
        id: 'prefs',
        say: 'Touchez « Préférences de notification ».',
      },
      {
        id: 'toggle',
        say: 'Activez ou coupez « Notifications push », « E-mail » ou WhatsApp.',
        more: 'Les messages WhatsApp arrivent sur votre numéro de mobile vérifié.',
      },
    ],
    tips: [
      'Les messages de sécurité, comme les codes de connexion, sont toujours envoyés.',
      'Gardez le push activé pour savoir tout de suite quand une conception est prête.',
    ],
    video: true,
  },
  {
    id: 'dentist-notification-settings-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Choisir comment être prévenu (site web)',
    summary: 'Choisissez push, e-mail ou WhatsApp pour les nouvelles de vos cas.',
    steps: [
      {
        id: 'account',
        say: 'Cliquez sur « Compte » dans le menu de gauche.',
      },
      {
        id: 'section',
        say: 'Faites défiler jusqu’à « Notifications ».',
      },
      {
        id: 'toggle',
        say: 'Activez ou coupez « Notifications push » ou « E-mail ». WhatsApp est indiqué « bientôt disponible » sur le site pour l’instant.',
      },
    ],
    tips: [
      'Pour recevoir les messages WhatsApp dès maintenant, activez-les dans l’application mobile.',
      'Les avis sur le compte et les avis juridiques sont toujours envoyés par e-mail.',
      'La page Alertes reçoit toujours toutes les nouvelles.',
    ],
    video: true,
  },

  /* ─────────────────── Check, approve, pay and download ─────────────────── */
  {
    id: 'dentist-review-3d-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Vérifier la conception 3D dans l’application',
    summary:
      'Regardez la conception sous tous les angles avant de la valider. L’aperçu est protégé et ne peut pas être imprimé.',
    needs: ['Un cas avec le statut « Aperçu prêt ».'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas et touchez « Voir la conception ».',
      },
      {
        id: 'rotate',
        say: 'Glissez pour tourner le modèle. Pincez pour zoomer.',
      },
      {
        id: 'mode',
        say: 'Touchez « Plein », « Limite » ou « Maillage » pour changer la vue.',
        more: '« Limite » fait bien ressortir les bords. « Maillage » montre la surface comme un filet de petits triangles.',
      },
      {
        id: 'html',
        say: 'Pour voir la vue 3D du designer, touchez « Ouvrir la vue 3D (HTML) ».',
        more: 'C’est le fichier 3D du logiciel du designer (exocad). Vous pouvez l’enregistrer ou le partager.',
      },
      {
        id: 'decide',
        say: 'Quand vous avez fini, touchez « Approuver » ou « Demander des modifications » en bas.',
      },
    ],
    tips: [
      'L’aperçu indique « APERÇU UNIQUEMENT ». Les fichiers imprimables se débloquent après validation et paiement.',
      'Vérifiez les limites, les contacts avec les dents voisines et l’occlusion.',
    ],
    video: true,
  },
  {
    id: 'dentist-review-3d-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Vérifier la conception 3D sur le site web',
    summary:
      'Regardez la conception sous tous les angles sur grand écran avant de la valider. L’aperçu est protégé et ne peut pas être imprimé.',
    needs: ['Un cas avec le statut « Aperçu prêt ».'],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas et cliquez sur « Voir la conception ».',
        more: 'Ou cliquez sur « Examiner et valider » dans votre tableau de bord.',
      },
      {
        id: 'rotate',
        say: 'Faites glisser le modèle pour le tourner. Utilisez la molette pour zoomer.',
      },
      {
        id: 'mode',
        say: 'Sous « Mode d’affichage », choisissez « Plein », « Limite » ou « Maillage ».',
      },
      {
        id: 'reset',
        say: 'Cliquez sur « Réinitialiser la vue » pour remettre le modèle au départ.',
      },
      {
        id: 'version',
        say: 'Utilisez « Version de la conception » pour comparer avec une version plus ancienne.',
      },
      {
        id: 'html',
        say: 'Cliquez sur « Voir en 3D » pour le fichier 3D complet, ou « Télécharger le HTML » pour l’enregistrer.',
        more: 'Le fichier HTML s’ouvre dans votre navigateur ou dans exocad.',
      },
    ],
    tips: [
      'L’aperçu porte un filigrane et l’intrados est masqué. Les fichiers STL imprimables se débloquent après validation et paiement.',
      'Le panneau latéral montre le matériau, la teinte et la limite de votre prescription.',
    ],
    video: true,
  },
  {
    id: 'dentist-request-changes-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Demander des modifications dans l’application',
    summary:
      'La conception ne vous convient pas ? Dites au designer quoi corriger. Il vous envoie une nouvelle version à vérifier.',
    needs: [
      'Un cas avec le statut « Aperçu prêt ».',
      'Le rôle Propriétaire, Administrateur ou Dentiste.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Dans l’aperçu 3D, touchez « Demander des modifications ».',
      },
      {
        id: 'what',
        say: 'Sous « À corriger », touchez chaque problème, comme « Limite » ou « Contacts ».',
        more: 'Choix : Limite, Contacts, Occlusion, Épaisseur minimale, Anatomie / esthétique, Non conforme à la prescription.',
      },
      {
        id: 'comment',
        say: 'Expliquez quoi changer dans « Commentaire ».',
      },
      {
        id: 'photos',
        say: 'Touchez « Ajouter des photos » pour montrer le problème, si cela aide.',
        more: 'Les photos peuvent faire jusqu’à 25 Mo chacune.',
      },
      {
        id: 'voice',
        say: 'Vous pouvez aussi enregistrer une note vocale.',
      },
      {
        id: 'send',
        say: 'Touchez « Envoyer au prothésiste ».',
      },
    ],
    tips: [
      'Le designer reçoit votre demande tout de suite.',
      'Les retouches gardent l’échéance d’origine.',
      'Chaque demande et chaque nouvelle version apparaissent sous « Versions de la conception » dans le cas.',
    ],
    video: true,
  },
  {
    id: 'dentist-request-changes-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Demander des modifications sur le site web',
    summary:
      'Marquez l’endroit exact sur le modèle avec un repère et dites au designer quoi corriger. Il envoie une nouvelle version.',
    needs: [
      'Un cas avec le statut « Aperçu prêt ».',
      'Le rôle Propriétaire, Administrateur ou Dentiste.',
    ],
    steps: [
      {
        id: 'pin',
        say: 'Sur la page d’examen, cliquez sur « Ajouter un repère », puis sur l’endroit du modèle.',
        more: 'Facultatif. Vous pouvez ajouter plusieurs repères.',
      },
      {
        id: 'pin-text',
        say: 'Écrivez ce qu’il faut changer dans « Commentaire du repère 1 ».',
      },
      {
        id: 'request',
        say: 'Cliquez sur « Demander des modifications ».',
      },
      {
        id: 'what',
        say: 'Sous « Points à reprendre », cochez chaque problème, comme « Limite » ou « Occlusion ».',
      },
      {
        id: 'comment',
        say: 'Expliquez la modification dans « Commentaire ».',
        more: 'Les repères sans texte reprennent ce commentaire.',
      },
      {
        id: 'extras',
        say: 'Ajoutez des photos ou une note vocale si cela aide.',
        more: 'Les photos peuvent faire jusqu’à 25 Mo chacune.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer au concepteur ».',
      },
    ],
    tips: [
      'L’occlusion, c’est la façon dont les dents se rencontrent quand le patient mord.',
      'Les retouches gardent l’échéance d’origine.',
    ],
    video: true,
  },
  {
    id: 'dentist-approve-pay-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Valider la conception et payer dans l’application',
    summary:
      'Validez la conception qui vous plaît, puis payez pour débloquer les fichiers finaux. Si votre forfait couvre le cas, il n’y a rien à payer.',
    needs: [
      'Un cas avec le statut « Aperçu prêt ».',
      'Le rôle Propriétaire ou Dentiste pour valider. Propriétaire, Dentiste ou Facturation pour payer.',
    ],
    steps: [
      {
        id: 'approve',
        say: 'Dans l’aperçu 3D, touchez le bouton de validation, par exemple « Approuver » avec le prix.',
        more: 'Si votre forfait paie, le bouton affiche « Approuver · crédits » avec le nombre de crédits.',
      },
      {
        id: 'credits',
        say: 'Si vous voyez « Couvert par vos crédits », c’est terminé. Touchez « Voir les fichiers ».',
      },
      {
        id: 'method',
        say: 'Sinon, sous « Payer avec », choisissez « Payer en ligne » ou « Virement bancaire ».',
        more: 'Paiement en ligne : UPI, carte ou net banking en Inde via Razorpay, ou carte via Stripe dans les autres pays.',
      },
      {
        id: 'pay',
        say: 'Touchez le bouton de paiement et terminez le paiement sur la page sécurisée.',
        more: 'DentaCarve ne voit jamais les données de votre carte.',
      },
      {
        id: 'done',
        say: 'Attendez « Paiement reçu ». Vos fichiers sont maintenant débloqués.',
      },
    ],
    tips: [
      'Valider accepte cette version comme définitive. La responsabilité clinique reste celle du dentiste prescripteur.',
      'Un paiement a échoué ? Aucun argent n’a été pris. Réessayez ou choisissez un autre moyen.',
      'Touchez « Reçu de paiement (PDF) » pour enregistrer votre reçu.',
      'Le virement bancaire a son propre guide.',
    ],
    video: true,
  },
  {
    id: 'dentist-approve-pay-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Valider la conception et payer sur le site web',
    summary:
      'Validez la conception qui vous plaît, puis payez pour débloquer les fichiers finaux. Si votre forfait couvre le cas, il n’y a rien à payer.',
    needs: [
      'Un cas avec le statut « Aperçu prêt ».',
      'Le rôle Propriétaire ou Dentiste pour valider. Propriétaire, Dentiste ou Facturation pour payer.',
    ],
    steps: [
      {
        id: 'approve',
        say: 'Cliquez sur « Valider et payer », ou sur « Valider la conception » si votre forfait couvre le cas.',
      },
      {
        id: 'credits',
        say: 'Si vous voyez « Couvert par les crédits de votre formule », c’est fini. Cliquez sur « Voir les fichiers ».',
      },
      {
        id: 'method',
        say: 'Sinon, sous « Payer avec », choisissez « Payer en ligne » ou « Virement bancaire ».',
        more: 'En Inde, Razorpay accepte UPI, cartes et net banking. Dans les autres pays, Stripe accepte les cartes.',
      },
      {
        id: 'pay',
        say: 'Cliquez sur le bouton de paiement et terminez sur la page de paiement sécurisée.',
      },
      {
        id: 'done',
        say: 'Vous voyez « Paiement reçu ». Cliquez sur « Télécharger les fichiers ».',
      },
      {
        id: 'receipt',
        say: 'Cliquez sur « Reçu de paiement (PDF) » pour enregistrer votre reçu.',
      },
    ],
    tips: [
      'Valider accepte cette version comme définitive. La responsabilité clinique reste celle du dentiste prescripteur.',
      'Les prix incluent les taxes. Votre facture est envoyée par e-mail après le paiement.',
      'Si un paiement n’a pas abouti, aucun argent n’a été pris. Cliquez sur « Réessayer ».',
      'Déjà validé ? Ouvrez le cas et cliquez sur le bouton « Payer » dans l’encadré du haut.',
    ],
    video: true,
  },
  {
    id: 'dentist-bank-transfer-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Payer par virement bancaire dans l’application',
    summary:
      'Payez depuis votre compte bancaire par NEFT, RTGS ou IMPS. Vos fichiers se débloquent quand notre service financier a rapproché le virement.',
    needs: ['Un cas validé en attente de paiement.', 'L’accès à votre application bancaire.'],
    steps: [
      {
        id: 'choose',
        say: 'Sur l’écran de paiement, choisissez « Virement bancaire » et touchez « Afficher les coordonnées bancaires ».',
      },
      {
        id: 'copy',
        say: 'Copiez le titulaire, le numéro de compte et la banque, ou l’identifiant UPI.',
      },
      {
        id: 'transfer',
        say: 'Dans votre application bancaire, virez le montant exact indiqué sous « Virez exactement ».',
      },
      {
        id: 'remarks',
        say: 'Indiquez la référence de paiement dans le libellé du virement.',
        more: 'Cela aide le service financier à associer votre argent au bon cas.',
      },
      {
        id: 'utr',
        say: 'De retour dans DentaCarve, saisissez la « Référence bancaire (UTR) » de votre application bancaire.',
        more: 'L’UTR est le numéro de virement donné par votre banque : 12 chiffres pour IMPS ou UPI, 16 caractères ou plus pour NEFT ou RTGS.',
      },
      {
        id: 'proof',
        say: 'Touchez « Joindre un justificatif » pour ajouter une capture du virement, si vous en avez une.',
        more: 'JPG, PNG ou PDF, jusqu’à 10 Mo. Facultatif.',
      },
      {
        id: 'submit',
        say: 'Touchez « Envoyer la référence ». Vous voyez « Vérification de votre virement ».',
      },
    ],
    tips: [
      'Le service financier vérifie les virements sous un jour ouvré. Nous vous prévenons quand les fichiers se débloquent.',
      'Ne payez pas deux fois pendant la vérification du virement.',
      'Chaque UTR ne peut servir qu’une seule fois.',
    ],
    video: false,
  },
  {
    id: 'dentist-bank-transfer-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Payer par virement bancaire sur le site web',
    summary:
      'Payez depuis votre compte bancaire par NEFT, RTGS ou IMPS. Vos fichiers se débloquent quand notre service financier a rapproché le virement.',
    needs: ['Un cas validé en attente de paiement.', 'L’accès à votre compte bancaire.'],
    steps: [
      {
        id: 'choose',
        say: 'Choisissez « Virement bancaire », puis cliquez sur « Afficher les coordonnées bancaires ».',
      },
      {
        id: 'copy',
        say: 'Copiez les coordonnées bancaires avec les boutons de copie.',
      },
      {
        id: 'transfer',
        say: 'Dans votre banque, virez le montant exact avec la référence de paiement dans le libellé.',
      },
      {
        id: 'utr',
        say: 'Saisissez la « Référence bancaire (UTR) » donnée par votre banque.',
      },
      {
        id: 'proof',
        say: 'Cliquez sur « Joindre un justificatif (facultatif) » pour ajouter une capture ou un PDF du virement.',
        more: 'JPG, PNG ou PDF, jusqu’à 10 Mo.',
      },
      {
        id: 'submit',
        say: 'Cliquez sur « Envoyer la référence ».',
      },
    ],
    tips: [
      'Le service financier vérifie les virements sous un jour ouvré. Merci de ne pas payer une seconde fois.',
      'Vous trouvez l’UTR dans votre application bancaire, dans le détail du virement.',
      'Le cas affiche « Paiement en vérification » jusqu’au rapprochement du virement.',
    ],
    video: false,
  },
  {
    id: 'dentist-download-files-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Télécharger les fichiers finaux dans l’application',
    summary:
      'Après paiement, téléchargez les fichiers prêts à imprimer ou à usiner et envoyez-les à votre imprimante, usineuse ou laboratoire.',
    needs: [
      'Un cas payé, ou couvert par les crédits du forfait.',
      'Tous les rôles sauf Membre et Facturation.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas.',
      },
      {
        id: 'card',
        say: 'Faites défiler jusqu’à la carte « Fichiers finaux ».',
      },
      {
        id: 'tap',
        say: 'Touchez un fichier pour le télécharger.',
      },
      {
        id: 'share',
        say: 'Choisissez où l’envoyer dans le menu de partage : Fichiers, e-mail ou l’app de votre imprimante.',
      },
    ],
    tips: [
      'Les liens de téléchargement durent peu de temps. Si l’un ne marche plus, rouvrez le cas.',
      'Chaque téléchargement est enregistré pour la sécurité.',
    ],
    video: true,
  },
  {
    id: 'dentist-download-files-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Télécharger les fichiers finaux sur le site web',
    summary:
      'Après paiement, téléchargez les fichiers prêts à imprimer ou à usiner pour votre imprimante ou votre usineuse.',
    needs: [
      'Un cas payé, ou couvert par les crédits du forfait.',
      'Tous les rôles sauf Membre et Facturation.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas et faites défiler jusqu’à « Fichiers finaux ».',
      },
      {
        id: 'all',
        say: 'Cliquez sur « Tout télécharger » pour obtenir tous les fichiers.',
      },
      {
        id: 'one',
        say: 'Ou cliquez sur un fichier pour ne télécharger que celui-ci.',
      },
      {
        id: 'open-cam',
        say: 'Ouvrez les fichiers dans le logiciel de votre imprimante ou de votre usineuse.',
      },
    ],
    tips: [
      'Les liens de téléchargement durent peu de temps. Si l’un expire, actualisez la page.',
      'Chaque téléchargement est enregistré.',
    ],
    video: true,
  },

  /* ─────────────────────── Billing, plans and credits ─────────────────────── */
  {
    id: 'dentist-invoices-statements-app',
    audience: 'dentist',
    platform: 'app',
    section: 'billing-plans',
    title: 'Obtenir factures et relevés mensuels dans l’application',
    summary:
      'Chaque cas et chaque forfait payés ont une facture. Un relevé mensuel résume vos cas, vos dépenses et vos crédits.',
    steps: [
      {
        id: 'account',
        say: 'Touchez l’onglet « Compte ».',
      },
      {
        id: 'invoices',
        say: 'Touchez « Factures et reçus ».',
      },
      {
        id: 'open-invoice',
        say: 'Touchez une facture pour l’ouvrir en PDF, puis touchez « Partager le PDF ».',
      },
      {
        id: 'statements',
        say: 'Revenez en arrière et touchez « Relevés mensuels ».',
      },
      {
        id: 'month',
        say: 'Choisissez un mois et touchez « Télécharger le PDF ».',
      },
    ],
    tips: [
      'Une facture est émise dès qu’un paiement est validé.',
      'Un relevé est un résumé, pas une facture fiscale.',
    ],
    video: true,
  },
  {
    id: 'dentist-invoices-statements-web',
    audience: 'dentist',
    platform: 'web',
    section: 'billing-plans',
    title: 'Obtenir factures et relevés mensuels sur le site web',
    summary:
      'Téléchargez une facture pour chaque paiement, et un relevé mensuel de vos cas, dépenses et crédits.',
    steps: [
      {
        id: 'billing',
        say: 'Cliquez sur « Facturation et forfait » dans le menu de gauche.',
      },
      {
        id: 'invoices',
        say: 'Faites défiler jusqu’à « Factures » et cliquez sur « PDF » à côté d’une facture.',
      },
      {
        id: 'statements',
        say: 'Cliquez sur « Relevés mensuels ».',
      },
      {
        id: 'month',
        say: 'Choisissez un mois et cliquez sur « Télécharger le PDF ».',
      },
    ],
    tips: [
      'Les heures des relevés sont en UTC, l’heure de référence mondiale.',
      'Les rôles Propriétaire et Facturation voient la facturation.',
    ],
    video: true,
  },
  {
    id: 'dentist-plans-credits-app',
    audience: 'dentist',
    platform: 'app',
    section: 'billing-plans',
    title: 'Forfaits et crédits dans l’application',
    summary:
      'Payez à l’unité, ou économisez avec un forfait. Un abonnement membre donne une remise sur chaque cas. Un forfait de crédits vous donne des crédits prépayés chaque mois.',
    needs: ['Le rôle Propriétaire ou Facturation.'],
    steps: [
      {
        id: 'open',
        say: 'Touchez l’onglet « Compte », puis « Forfait et crédits ».',
      },
      {
        id: 'balance',
        say: 'Vérifiez votre « Solde de crédits » en haut.',
      },
      {
        id: 'membership',
        say: 'Sous « Abonnements membres », voyez la remise sur chaque cas.',
      },
      {
        id: 'plans',
        say: 'Sous « Forfaits de crédits », comparez les forfaits et touchez « Passer à … » sur celui que vous voulez.',
        more: 'Les forfaits sont Clinic Starter, Clinic Pro, Lab 100 et Lab 300. Les prix sont dans votre devise.',
      },
      {
        id: 'confirm',
        say: 'Confirmez, puis terminez le paiement.',
      },
      {
        id: 'buy',
        say: 'Pour recharger, touchez « Acheter » sous « Acheter des crédits ».',
      },
      {
        id: 'history',
        say: 'Faites défiler jusqu’à « Historique des crédits » pour voir les crédits ajoutés et utilisés.',
      },
    ],
    tips: [
      'Les crédits sont utilisés quand vous validez une conception. Un cas entièrement couvert par des crédits ne demande aucun paiement.',
      'Un passage à un forfait supérieur commence tout de suite. Vous payez la différence au prorata, c’est-à-dire seulement pour les jours restants.',
      'Un passage à un forfait inférieur commence à la fin de la période en cours.',
      'Touchez « Résilier le forfait » pour arrêter le renouvellement. Vous gardez le forfait et les crédits jusqu’à la fin de la période.',
    ],
    video: true,
  },
  {
    id: 'dentist-plans-credits-web',
    audience: 'dentist',
    platform: 'web',
    section: 'billing-plans',
    title: 'Forfaits et crédits sur le site web',
    summary:
      'Payez à l’unité, ou prépayez des crédits mensuels pour un prix par cas plus bas. Tout se gère sur la page Facturation et forfait.',
    needs: ['Le rôle Propriétaire ou Facturation.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Facturation et forfait » dans le menu de gauche.',
      },
      {
        id: 'current',
        say: 'Regardez « Forfait actuel » pour voir vos crédits utilisés et la date de renouvellement.',
      },
      {
        id: 'plans',
        say: 'Sous « Forfaits », cliquez sur « Choisir ce forfait » ou « Passer à ce forfait ».',
      },
      {
        id: 'confirm',
        say: 'Lisez le prix et les crédits, puis cliquez sur « Souscrire » ou « Passer à ce forfait » pour confirmer.',
      },
      {
        id: 'buy',
        say: 'Pour recharger, cliquez sur « Acheter » sous « Acheter des crédits ».',
        more: 'Vous pouvez acheter des crédits avec ou sans forfait. Ils sont ajoutés dès que le paiement est validé.',
      },
      {
        id: 'ledger',
        say: 'Faites défiler jusqu’à « Historique des crédits » pour voir chaque crédit ajouté, utilisé ou expiré.',
      },
    ],
    tips: [
      'Un forfait supérieur commence tout de suite (vous payez seulement les jours restants). Un forfait inférieur commence à la fin de la période.',
      'Cliquez sur « Résilier le forfait » pour arrêter le renouvellement. Vous gardez le forfait jusqu’à la fin de la période.',
      'Les cartes enregistrées et le paiement automatique ne sont pas encore disponibles.',
    ],
    video: true,
  },

  /* ───────────────────────── Your account and team ───────────────────────── */
  {
    id: 'dentist-account-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Votre compte dans l’application',
    summary:
      'L’onglet Compte regroupe votre cabinet, vos scanners, la facturation, les notifications, la langue, la confidentialité et l’aide.',
    steps: [
      {
        id: 'open',
        say: 'Touchez l’onglet « Compte ».',
      },
      {
        id: 'org',
        say: 'Regardez « Organisation » pour le nom de votre cabinet et votre devise de facturation.',
      },
      {
        id: 'signin',
        say: 'Regardez « Méthodes de connexion » pour voir le téléphone et l’e-mail utilisés.',
        more: 'Pour les modifier, passez par Compte sur le site web.',
      },
      {
        id: 'help',
        say: 'Sous « Mentions légales et assistance », touchez « Aide et assistance » si vous avez besoin de nous.',
      },
      {
        id: 'signout',
        say: 'Faites défiler tout en bas et touchez « Se déconnecter » pour quitter.',
      },
    ],
    tips: [
      'Le bas de la page indique la « Version » de l’application. Donnez ce numéro au support en cas de problème.',
      'Vous pouvez vous reconnecter avec un nouveau code à tout moment.',
    ],
    video: true,
  },
  {
    id: 'dentist-account-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Modifier votre profil sur le site web',
    summary: 'Changez votre nom, votre pays et votre langue. Votre nom apparaît sur les factures.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Compte » dans le menu de gauche.',
      },
      {
        id: 'name',
        say: 'Dans « Profil », modifiez « Votre nom ».',
      },
      {
        id: 'country',
        say: 'Vérifiez votre « Pays ».',
      },
      {
        id: 'save',
        say: 'Cliquez sur « Enregistrer le profil ». Vous voyez « Profil enregistré ».',
      },
    ],
    tips: ['Votre nom est visible par l’équipe de conception et sur les factures.'],
    video: true,
  },
  {
    id: 'dentist-sign-in-methods-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Changer de téléphone ou d’e-mail, et se déconnecter partout',
    summary:
      'Changez le numéro ou l’e-mail de connexion. Déconnectez tous les appareils si un téléphone est perdu.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Compte », puis trouvez « Méthodes de connexion ».',
      },
      {
        id: 'change',
        say: 'Cliquez sur « Modifier » à côté du téléphone ou de l’e-mail, ou sur « Ajouter » s’il manque.',
      },
      {
        id: 'new',
        say: 'Saisissez le nouveau numéro ou e-mail et cliquez sur « Envoyer les codes ».',
      },
      {
        id: 'codes',
        say: 'Saisissez les deux codes, puis cliquez sur « Vérifier et enregistrer ».',
        more: 'Un code arrive sur le nouveau numéro ou e-mail, l’autre sur votre identifiant actuel. Cela prouve que c’est bien vous.',
      },
      {
        id: 'signout-all',
        say: 'Pour tout déconnecter, cliquez sur « Se déconnecter de tous les appareils », puis « Se déconnecter partout ».',
        more: 'Vous êtes déconnecté de ce navigateur, de l’application et de tous les autres appareils.',
      },
    ],
    tips: ['Un numéro ou un e-mail déjà utilisé par un autre compte ne peut pas être ajouté.'],
    video: true,
  },
  {
    id: 'dentist-team-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Inviter votre équipe et choisir les rôles',
    summary:
      'Ajoutez des dentistes, des assistants et du personnel de facturation à votre cabinet. Chaque rôle donne des droits différents.',
    needs: ['Le rôle Propriétaire ou Administrateur.'],
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Compte » et faites défiler jusqu’à « Équipe ».',
      },
      {
        id: 'invite',
        say: 'Cliquez sur « Inviter ».',
      },
      {
        id: 'contact',
        say: 'Sous « Inviter par », choisissez téléphone ou e-mail et saisissez-le.',
      },
      {
        id: 'role',
        say: 'Choisissez un « Rôle » pour cette personne.',
        more: 'Propriétaire : tout. Administrateur : gère l’équipe et les commandes, mais ne peut ni valider ni payer. Dentiste / approbateur : commande, valide et paie. Membre : commande et importe seulement. Facturation : paie et voit les factures.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer l’invitation ».',
      },
      {
        id: 'change-role',
        say: 'Pour changer un rôle plus tard, choisissez-en un nouveau dans le menu à côté de la personne.',
      },
      {
        id: 'pending',
        say: 'Sous « Invitations en attente », cliquez sur « Révoquer » pour annuler une invitation.',
      },
    ],
    tips: [
      'La personne se connecte avec ce téléphone ou cet e-mail et rejoint votre cabinet.',
      'Cliquez sur l’icône de corbeille pour retirer quelqu’un. Son accès est coupé tout de suite. Ses anciens cas restent.',
      'Seuls les Propriétaires et Administrateurs voient la liste de l’équipe.',
      'Seuls les rôles Propriétaire et Facturation peuvent acheter des forfaits.',
    ],
    video: true,
  },
  {
    id: 'dentist-export-data-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Télécharger une copie de vos données (application)',
    summary:
      'Obtenez un fichier ZIP avec votre profil, vos cas, vos factures et vos consentements.',
    steps: [
      {
        id: 'open',
        say: 'Touchez « Compte », puis trouvez « Confidentialité et données ».',
      },
      {
        id: 'download',
        say: 'Touchez « Télécharger mes données ».',
      },
      {
        id: 'wait',
        say: 'Patientez pendant « Préparation de votre export… ».',
        more: 'Cela prend en général quelques minutes. Vous pouvez quitter l’écran.',
      },
      {
        id: 'ready',
        say: 'Quand vous voyez « Votre export est prêt », touchez-le pour le télécharger.',
      },
    ],
    tips: [
      'Dans « Confidentialité et données », vous pouvez aussi activer ou couper « Statistiques d’utilisation » et « Nouveautés et offres ».',
    ],
    video: true,
  },
  {
    id: 'dentist-export-data-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Télécharger une copie de vos données (site web)',
    summary: 'Obtenez un fichier ZIP avec une copie de vos données personnelles.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Compte » et faites défiler jusqu’à « Vos données ».',
      },
      {
        id: 'export',
        say: 'Cliquez sur « Exporter mes données ».',
      },
      {
        id: 'wait',
        say: 'Attendez l’export. Cela prend en général moins d’une minute.',
      },
      {
        id: 'download',
        say: 'Cliquez sur « Télécharger le ZIP ».',
      },
    ],
    tips: [
      'Le téléchargement expire après un certain temps. S’il a expiré, lancez un nouvel export.',
    ],
    video: true,
  },
  {
    id: 'dentist-delete-account-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Supprimer votre compte (application)',
    summary:
      'Demandez l’effacement de votre compte et de vos données personnelles. Vous avez un délai de grâce pour changer d’avis.',
    needs: [
      'Si vous êtes le dernier propriétaire d’un cabinet avec d’autres membres ou des cas en cours, nommez d’abord un autre propriétaire, sur le site web.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Touchez « Compte », puis « Confidentialité et données », puis « Supprimer le compte ».',
      },
      {
        id: 'read',
        say: 'Lisez « Ce qui va se passer ».',
      },
      {
        id: 'reason',
        say: 'Indiquez pourquoi vous partez, si vous le souhaitez.',
      },
      {
        id: 'tick',
        say: 'Cochez la case qui commence par « Je comprends ».',
      },
      {
        id: 'delete',
        say: 'Touchez « Supprimer mon compte », puis confirmez.',
      },
    ],
    tips: [
      'Vous êtes déconnecté tout de suite. Votre compte est effacé après le délai de grâce.',
      'Vous changez d’avis ? Connectez-vous avant la fin du délai et touchez « Annuler la demande de suppression ».',
      'Les factures fiscales et les traces de paiement sont gardées aussi longtemps que la loi l’exige.',
      'Les crédits de forfait non utilisés ne sont pas remboursés.',
      'Vous pouvez aussi demander la suppression sur le site web, à l’adresse dentacarve.com/delete-account.',
    ],
    video: false,
  },
  {
    id: 'dentist-delete-account-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Supprimer votre compte (site web)',
    summary:
      'Demandez l’effacement de votre identifiant et de vos données personnelles. Vous avez un délai de grâce pour changer d’avis.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Compte » et faites défiler jusqu’à « Supprimer mon compte ».',
      },
      {
        id: 'owner',
        say: 'Si on vous le demande, choisissez un collègue sous « Désigner cette personne comme propriétaire ».',
        more: 'C’est nécessaire si vous êtes le dernier propriétaire d’un cabinet qui a d’autres membres.',
      },
      {
        id: 'delete',
        say: 'Cliquez sur « Supprimer le compte ».',
      },
      {
        id: 'confirm',
        say: 'Indiquez une raison si vous le souhaitez, puis confirmez.',
      },
    ],
    tips: [
      'La suppression a lieu après un délai de grâce. Connectez-vous avant et cliquez sur « Conserver mon compte » pour l’annuler.',
      'Les dossiers de cas que votre cabinet doit garder selon la loi sont anonymisés, pas supprimés.',
    ],
    video: false,
  },

  /* ─────────────────────────── Scanners and WhatsApp ─────────────────────────── */
  {
    id: 'dentist-scanners-app',
    audience: 'dentist',
    platform: 'app',
    section: 'scanners-whatsapp',
    title: 'Importer des scans depuis un lien (application)',
    summary:
      'Importez des scans directement depuis un lien de téléchargement, sans les enregistrer d’abord sur votre téléphone.',
    steps: [
      {
        id: 'open',
        say: 'Touchez « Compte », puis « Scanners connectés ».',
      },
      {
        id: 'paste',
        say: 'Sous « Coller un lien de téléchargement », collez le lien de votre scan et touchez « Importer ».',
        more: 'Le lien doit commencer par https:// et mener à un fichier STL, PLY, OBJ ou ZIP, par exemple sur Dropbox, Drive ou le portail de votre scanner.',
      },
      {
        id: 'imported',
        say: 'Retrouvez le scan sous « Scans importés ».',
      },
      {
        id: 'teeth',
        say: 'Saisissez les numéros de dents, par exemple 16, ou 11, 21.',
      },
      {
        id: 'order',
        say: 'Touchez « Créer la commande ». Un brouillon de cas s’ouvre pour que vous le terminiez.',
      },
    ],
    tips: [
      'Les connexions directes aux marques de scanners comme 3Shape, Medit, iTero et Dexis affichent « Bientôt disponible » jusqu’à leur activation pour DentaCarve.',
      'Touchez « Ignorer » pour masquer un scan dont vous n’avez pas besoin.',
      'Touchez « Synchroniser » sur un scanner connecté pour chercher de nouveaux scans.',
    ],
    video: true,
  },
  {
    id: 'dentist-scanners-web',
    audience: 'dentist',
    platform: 'web',
    section: 'scanners-whatsapp',
    title: 'Importer des scans depuis un lien (site web)',
    summary:
      'Importez des scans depuis un lien de partage et transformez-les en commande en un clic.',
    steps: [
      {
        id: 'open',
        say: 'Cliquez sur « Scanners connectés » dans le menu de gauche.',
      },
      {
        id: 'link',
        say: 'Sous « Importer depuis un lien », collez le lien de téléchargement et cliquez sur « Importer ».',
        more: 'Les liens Dexis ou Carestream, les pages de partage Medit, Dropbox ou Google Drive fonctionnent. Le fichier doit être en STL, PLY, OBJ ou ZIP.',
      },
      {
        id: 'imported',
        say: 'Retrouvez le scan sous « Empreintes importées ».',
      },
      {
        id: 'teeth',
        say: 'Saisissez les numéros de dents dans « Dents (FDI) », par exemple 36.',
      },
      {
        id: 'order',
        say: 'Cliquez sur « Créer une commande ». Un brouillon de commande est créé pour que vous le terminiez.',
      },
    ],
    tips: [
      'Les connexions directes sous « Ajouter un scanner » affichent « Bientôt disponible » jusqu’à leur activation pour DentaCarve.',
      'Quand un scanner est connecté, cliquez sur « Synchroniser » pour récupérer les nouveaux scans, ou « Déconnecter » pour arrêter.',
      'La déconnexion garde les scans et les commandes que vous avez déjà.',
    ],
    video: true,
  },
  {
    id: 'dentist-whatsapp',
    audience: 'dentist',
    platform: 'app',
    section: 'scanners-whatsapp',
    title: 'Envoyer un cas par WhatsApp',
    summary:
      'Envoyez vos scans au numéro WhatsApp de DentaCarve. Nous créons un brouillon de cas que vous terminez dans l’application ou sur le site web.',
    needs: [
      'Un compte DentaCarve avec un numéro de mobile vérifié.',
      'WhatsApp sur ce même numéro.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Ouvrez WhatsApp et démarrez une discussion avec le numéro WhatsApp de DentaCarve.',
      },
      {
        id: 'files',
        say: 'Envoyez vos fichiers de scan comme documents, pas comme photos.',
        more: 'L’envoi en document garde le fichier 3D complet.',
      },
      {
        id: 'note',
        say: 'Ajoutez une courte note, par exemple « couronne 36 ».',
      },
      {
        id: 'clinic',
        say: 'Si vous faites partie de plusieurs cabinets, répondez avec le cabinet à utiliser.',
      },
      {
        id: 'reply',
        say: 'Attendez la réponse avec le numéro de votre brouillon et un lien.',
      },
      {
        id: 'finish',
        say: 'Ouvrez le lien pour vérifier les détails et envoyer la commande.',
      },
    ],
    tips: [
      'Le cas affiche « Reçu via WhatsApp » dans votre liste de cas.',
      'Le brouillon n’est envoyé à aucun designer tant que vous ne l’avez pas envoyé.',
    ],
    video: false,
  },
];
