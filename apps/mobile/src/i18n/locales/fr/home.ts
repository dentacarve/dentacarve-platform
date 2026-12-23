import type { Messages } from '../../types';

export const home: Messages['home'] = {
  signIn: 'Se connecter',
  kicker: 'Conception de couronnes, bridges et implants',
  heroTitle: 'Un scan en entrée. Un fichier prêt à imprimer en sortie. En quelques heures.',
  heroBody:
    'Envoyez un scan depuis n’importe quel scanner. Un designer vous renvoie une conception prête à imprimer que vous vérifiez en 3D, validez, payez et téléchargez, le tout dans une seule application.',
  sendCase: 'Envoyer un cas',
  signInToSend: 'Se connecter pour envoyer un cas',
  goToCases: 'Voir mes cas',
  seeHow: 'Voir comment ça marche',
  whyKicker: 'Pourquoi {{brand}}',
  whyTitle: 'Plus rapide qu’un laboratoire, plus simple que la CAO',
  howKicker: 'Comment ça marche',
  howTitle: 'Du scan au fichier prêt à imprimer',
  typesKicker: 'Ce que nous concevons',
  typesTitle: 'Types de cas',
  tiersKicker: 'Délai',
  tiersTitle: 'Choisissez votre délai',
  tiersSub: 'Le délai démarre lorsque vos scans et votre prescription sont complets.',
  allDay: 'Jour et nuit, 24 h/24 et 7 j/7',
  limited: 'Créneaux quotidiens limités',
  pricedNote: 'Prix catalogue par cas. Les forfaits avec crédits prépayés coûtent moins cher.',
  unpricedNote: 'Les prix s’affichent lors de l’envoi d’un cas.',
  faqKicker: 'Questions',
  faqTitle: 'Bon à savoir',
  ctaNext: 'Prêt pour le prochain cas ?',
  ctaGuest: 'Validez avant de payer quoi que ce soit.',
  ctaBody: 'Envoyez un scan, un designer s’y met immédiatement.',
  fromPrice: 'à partir de {{price}}',
  usp: {
    app: {
      title: 'Une seule application',
      body: 'Envoyez un scan, vérifiez l’aperçu 3D, payez et téléchargez le fichier prêt à imprimer.',
    },
    chat: {
      title: 'Échangez avec votre designer',
      body: 'Messagerie bidirectionnelle sur chaque cas. Demandez une modification, obtenez une réponse rapide.',
    },
    clock: {
      title: 'Ouvert 24 h/24, 7 j/7',
      body: 'Inutile d’attendre la disponibilité d’un laboratoire ou d’un designer. Envoyez un cas à tout moment.',
    },
    zap: {
      title: 'Retour en 2 à 10 heures',
      body: 'Au lieu des 2 à 3 jours habituels. Choisissez la rapidité adaptée à chaque cas.',
    },
    shield: {
      title: 'Payez seulement après validation',
      body: 'L’aperçu est en lecture seule. Rien n’est facturé avant que vous ne validiez la conception.',
    },
    scan: {
      title: 'Compatible avec tous les scanners',
      body: 'STL, PLY ou OBJ issus de tout scanner intra-oral ou de laboratoire.',
    },
  },
  steps: {
    upload: {
      title: 'Envoyez votre scan',
      body: 'Déposez les fichiers de votre scanner et ajoutez une courte note.',
    },
    design: {
      title: 'Un designer se met au travail',
      body: 'Échangez avec lui sur le cas pendant la conception.',
    },
    preview: {
      title: 'Vérifiez l’aperçu 3D',
      body: 'Validez-le ou demandez des modifications par commentaire ou message vocal.',
    },
    pay: {
      title: 'Payez et téléchargez',
      body: 'Récupérez le fichier prêt à imprimer et envoyez-le à votre imprimante ou usineuse.',
    },
  },
  faq: {
    scanners: {
      q: 'Quels scanners sont pris en charge ?',
      a: 'Tout scanner exportant en STL, PLY ou OBJ, soit la quasi-totalité des scanners intra-oraux et de laboratoire.',
    },
    pay: {
      q: 'Quand dois-je payer ?',
      a: 'Uniquement après validation de l’aperçu 3D. Payez au cas, ou utilisez les crédits d’un forfait.',
    },
    changes: {
      q: 'Et si la conception doit être modifiée ?',
      a: 'Demandez des modifications depuis l’aperçu ou échangez avec votre designer. Les retouches sont incluses dans le cas.',
    },
    clock: {
      q: 'Quand le délai commence-t-il ?',
      a: 'Lorsque vos scans et votre prescription sont complets. S’il nous manque un élément, le délai est suspendu jusqu’à sa réception.',
    },
    data: {
      q: 'Les données de mes patients sont-elles protégées ?',
      a: 'Les fichiers sont stockés chiffrés, et l’aperçu reste en lecture seule jusqu’à validation et paiement.',
    },
  },
  tiers: {
    STANDARD: 'Standard',
    EXPRESS: 'Express',
    RUSH: 'Urgent',
  },
  caseTypes: {
    crowns: 'Couronnes',
    bridges: 'Bridges',
    implantCrowns: 'Couronnes sur implant',
    inlays: 'Inlays et onlays',
    veneers: 'Facettes',
    nightGuards: 'Gouttières de nuit',
  },
  gate: {
    casesTitle: 'Retrouvez ici tous vos cas',
    casesBody:
      'Connectez-vous pour suivre chaque cas, valider les aperçus 3D et télécharger les fichiers prêts à imprimer.',
    newTitle: 'Connectez-vous pour envoyer un cas',
    newBody:
      'Envoyez un scan depuis n’importe quel scanner, un designer s’y met immédiatement. Vous ne payez qu’après validation.',
    alertsTitle: 'Ne manquez aucune mise à jour',
    alertsBody:
      'Connectez-vous pour être alerté lorsqu’une conception est prête, qu’un designer vous écrit ou qu’un fichier est disponible.',
    accountTitle: 'Votre cabinet, votre forfait',
    accountBody:
      'Connectez-vous pour gérer votre cabinet, votre forfait et vos crédits, vos factures et vos notifications.',
    welcome: 'Bienvenue sur {{brand}}',
    signIn: 'Se connecter',
    backHome: 'Retour à l’accueil',
    quick: 'Moins d’une minute avec votre numéro de mobile ou votre e-mail.',
  },
};
