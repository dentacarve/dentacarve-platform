import type { Messages } from '../types';

export const site: Messages['site'] = {
  services: {
    eyebrow: 'Services',
    title: 'Services de conception CAO dentaire',
    lead: 'Conception à distance pour la prothèse fixe, l’implantologie, l’amovible, la chirurgie guidée, l’orthodontie et l’esthétique. Vous envoyez les empreintes et la prescription ; nous vous renvoyons des fichiers de conception pour votre imprimante, votre usineuse ou votre laboratoire.',
    seeAllPrices: 'Voir tous les tarifs',
    chooseTitle: 'Choisissez un type de conception',
    chooseIntro:
      'Chaque conception se vérifie dans un aperçu 3D protégé avant validation et paiement. Vous ne savez pas quoi envoyer ? Commencez par le {link}.',
    stlGuide: 'guide d’export STL',
    notTitle: 'Ce que nous ne faisons pas',
    notItems: [
      'Nous n’imprimons, n’usinons et n’expédions aucune restauration ni aucun appareil.',
      'Nous ne posons pas de diagnostic et ne prescrivons pas : le praticien traitant définit le plan.',
      'Nous ne pouvons pas concevoir à partir de radiographies 2D seules : il faut des empreintes 3D.',
      'Certains types de conception ne sont pas proposés dans tous les pays.',
    ],
  },
  serviceDetail: {
    eyebrow: 'Service de conception',
    allPrices: 'Tous les tarifs',
    scopeTitle: 'Ce que nous concevons',
    included: 'Inclus',
    whatToSend: 'À envoyer',
    whatYouGet: 'Ce que vous recevez',
    priceTitle: 'Tarif et délai',
    tableCaption: 'Tarifs catalogue par niveau de délai',
    design: 'Conception',
    unitsMin: '{units} unités (minimum)',
    notOffered: 'Non proposé',
    offline:
      'Les tarifs en direct sont indisponibles pour le moment. Le devis s’affiche toujours avant l’envoi d’un cas.',
    listNote:
      'Tarifs catalogue hors taxes. Le devis affiché lors de l’envoi est le prix payé ; les forfaits et conditions de compte peuvent le réduire.',
    plansLink: 'Forfaits et crédits',
    notesTitle: 'Bon à savoir',
    faqTitle: 'Questions : {service}',
    relatedTitle: 'À voir aussi',
    guides: 'Guides',
    scanners: 'Scanners et formats de fichiers compatibles',
    otherServices: 'Autres services',
    allServices: 'Tous les services',
  },
  audience: {
    whyTitle: 'Pourquoi cela vous convient',
    fitTitle: 'Idéal si',
    designTypes: 'Types de conception',
    plansTitle: 'Des forfaits adaptés à votre volume',
    plansIntro: 'Ou payez au cas, sans forfait. {link}.',
    compareAll: 'Comparer tous les forfaits',
    creditsAMonth: '{credits} crédits par mois',
    questions: 'Questions',
  },
  clinics: {
    eyebrow: 'Pour les cabinets',
    title: 'Conception de couronnes et d’appareils pour les cabinets équipés',
    lead: 'Vous avez une imprimante ou une usineuse, mais pas de concepteur CAO. Envoyez l’empreinte depuis n’importe quel scanner, validez la conception sur ordinateur ou téléphone, puis fabriquez-la sur votre propre machine.',
    reasons: [
      {
        h: 'Ni licence CAO ni formation',
        b: 'Vous vérifiez la conception dans un aperçu 3D dans le navigateur. Aucun logiciel de conception à acheter ni à apprendre.',
      },
      {
        h: 'Tout scanner, toute imprimante',
        b: 'Envoyez du STL, PLY ou OBJ depuis n’importe quel scanner intra-oral. Le fichier renvoyé fonctionne sur toute imprimante ou usineuse lisant les formats ouverts.',
      },
      {
        h: 'Paiement après validation',
        b: 'Rien n’est facturé et rien n’est livré tant que vous n’avez pas validé la conception.',
      },
    ],
    fit: [
      'Vous disposez d’une imprimante 3D ou d’une usineuse au cabinet.',
      'Vous travaillez en empreinte optique et voulez vos couronnes, gouttières ou orthèses le jour même ou le lendemain.',
      'Vous préférez valider vous-même la conception avant fabrication.',
    ],
    faqs: [
      {
        q: 'Nous n’avons ni imprimante ni usineuse. Pouvez-vous nous aider ?',
        a: 'Pas seuls : nous livrons des fichiers de conception, pas des restaurations. Il vous faut une imprimante, une usineuse ou un laboratoire qui fabrique à partir de votre fichier.',
      },
      {
        q: 'Puis-je valider les conceptions sur mon téléphone ?',
        a: 'Oui. Aperçus, validations et alertes de paiement fonctionnent dans le portail web sur mobile, et les applications mobiles arrivent bientôt.',
      },
      {
        q: 'Qui est responsable de la restauration ?',
        a: 'Vous, en tant que praticien prescripteur. Vous vérifiez et validez chaque conception avant sa livraison.',
      },
    ],
  },
  labs: {
    eyebrow: 'Pour les laboratoires',
    title: 'Conception CAO externalisée pour les laboratoires dentaires',
    lead: 'Quand les empreintes arrivent plus vite que votre équipe CAO ne peut les traiter, confiez-nous le surplus. Les fichiers reviennent en formats ouverts, dans le délai choisi, prêts pour vos imprimantes et usineuses.',
    reasons: [
      {
        h: 'De la capacité sans recruter',
        b: 'Faites appel à nous pour les pics d’activité, les nuits et week-ends, ou les types de conception que votre équipe ne réalise pas en interne.',
      },
      {
        h: 'Vos machines, vos matériaux',
        b: 'Nous livrons des fichiers indépendants des machines. Imbrication, supports, parcours d’usinage et finition restent dans votre flux de travail.',
      },
      {
        h: 'Vérification avant livraison',
        b: 'Contrôlez chaque conception dans l’aperçu 3D, demandez des retouches par commentaire épinglé, et ne la libérez que lorsqu’elle est juste.',
      },
    ],
    fit: [
      'Vous recevez des empreintes optiques des cabinets et concevez en interne aujourd’hui.',
      'Votre file de conception connaît des pics, ou il vous manque un concepteur pour l’implantaire, les guides ou les prothèses amovibles.',
      'Vous voulez un coût mensuel prévisible grâce aux crédits prépayés.',
    ],
    faqs: [
      {
        q: 'Pouvez-vous suivre les paramètres de conception de notre laboratoire ?',
        a: 'Indiquez vos préférences dans la prescription de chaque cas. Avec le forfait laboratoire supérieur, vos paramètres sont conservés pour vos concepteurs.',
      },
      {
        q: 'Expédiez-vous les restaurations à nos cabinets ?',
        a: 'Non. Nous livrons uniquement des fichiers de conception. Vous fabriquez, finissez et expédiez comme aujourd’hui.',
      },
      {
        q: 'Comment envoyer les empreintes reçues dans notre portail scanner ?',
        a: 'Exportez-les en STL, PLY ou OBJ, ou collez le lien de partage, et joignez-les au cas. Les connexions directes aux portails ne sont pas encore disponibles.',
      },
    ],
  },
  scanners: {
    eyebrow: 'Compatibilité',
    title: 'Scanners et formats de fichiers compatibles',
    lead: 'Si votre scanner exporte un format ouvert, il fonctionne avec {brand}. Voici précisément comment envoyer vos empreintes depuis les scanners courants aujourd’hui, et quelles connexions directes sont encore en préparation.',
    scannersTitle: 'Scanners : comment envoyer aujourd’hui',
    scannersCaption: 'Comment envoyer des empreintes depuis les scanners courants',
    colScanner: 'Scanner',
    colToday: 'Envoi aujourd’hui',
    colDirect: 'Connexion cloud directe',
    rows: [
      {
        name: '3Shape TRIOS',
        today:
          'Exportez les empreintes en STL ou PLY et envoyez-les, ou collez un lien de téléchargement.',
        direct: 'Pas encore. Une connexion au cloud 3Shape nécessite un accord de partenariat.',
      },
      {
        name: 'Medit',
        today:
          'Exportez en STL, PLY ou OBJ depuis Medit Link et envoyez, ou collez un lien de partage Medit Link.',
        direct:
          'Pas encore. Une connexion Medit Link nécessite l’approbation d’intégration de Medit.',
      },
      {
        name: 'iTero',
        today:
          'Exportez la commande en STL ou PLY depuis le logiciel iTero ou MyiTero et envoyez-la.',
        direct:
          'Pas encore. Les connexions laboratoire iTero nécessitent un enregistrement auprès d’Align.',
      },
      {
        name: 'DEXIS et Carestream',
        today:
          'Exportez en STL ou PLY et envoyez, ou collez le lien de téléchargement du partage cloud.',
        direct: 'Aucune connexion publique n’est disponible.',
      },
      {
        name: 'Tout autre scanner intra-oral ou de laboratoire',
        today:
          'S’il exporte en STL, PLY ou OBJ, nous pouvons l’utiliser. Envoyez les fichiers ou collez un lien.',
        direct: 'Inutile.',
      },
    ],
    trademark:
      'Les noms des scanners sont des marques de leurs propriétaires. Leur mention n’implique ni partenariat ni recommandation.',
    formatsTitle: 'Formats de fichiers acceptés',
    formatsIntro:
      'Les fichiers volumineux sont envoyés par morceaux et reprennent si la connexion est interrompue. Les étapes d’export détaillées se trouvent dans {link}.',
    exportGuide: 'comment exporter un STL depuis votre scanner intra-oral',
    formatsCaption: 'Formats de fichiers d’entrée acceptés',
    colFormat: 'Format',
    colUse: 'Utilisation',
    colNotes: 'Remarques',
    formats: [
      {
        f: 'STL',
        use: 'Arcade préparée, arcade antagoniste, occlusion et arcade complète',
        note: 'Géométrie seule ; le choix sûr par défaut',
      },
      {
        f: 'PLY',
        use: 'Les mêmes empreintes, en couleur',
        note: 'La couleur facilite la lecture des limites',
      },
      {
        f: 'OBJ',
        use: 'Les mêmes empreintes, avec texture',
        note: 'Gardez les fichiers de texture avec l’OBJ',
      },
      {
        f: 'ZIP',
        use: 'Plusieurs empreintes d’un même cas en un fichier',
        note: 'Pratique pour les exports en plusieurs fichiers',
      },
      {
        f: 'DICOM (.dcm, dossier ou ZIP)',
        use: 'CBCT pour les guides chirurgicaux',
        note: 'Anonymisé avant la conception',
      },
      {
        f: 'JPG, PNG, HEIC',
        use: 'Photos pour facettes, design du sourire et prothèses amovibles',
        note: 'Facultatives pour la plupart des conceptions',
      },
      {
        f: 'PDF',
        use: 'Prescriptions, radiographies ou notes en pièces jointes',
        note: 'Facultatif',
      },
    ],
    outputTitle: 'Ce que vous recevez',
    outputBody:
      'Des fichiers de conception en formats ouverts (STL par défaut ; PLY, OBJ ou 3MF si utile), compatibles avec toute imprimante, usineuse ou logiciel FAO qui les lit. Les radiographies 2D seules ne suffisent pas : il nous faut des empreintes 3D. Voir {link}.',
    fileGuide: 'ce que contient un fichier de conception CAO dentaire',
  },
  security: {
    eyebrow: 'Confiance',
    title: 'Sécurité et confidentialité des données patients',
    lead: 'Les empreintes et prescriptions sont des données de santé. Voici comment {brand} les protège, combien de temps nous les conservons et ce qui reste à faire.',
    controlsTitle: 'Comment nous protégeons vos données',
    controls: [
      {
        h: 'Stockage privé des fichiers',
        b: 'Empreintes, aperçus et fichiers de conception sont stockés en privé. Chaque envoi et téléchargement passe par un lien signé à durée limitée, et chaque téléchargement est journalisé.',
      },
      {
        h: 'Références patient chiffrées',
        b: 'Nous demandons votre propre référence patient, pas un nom. La référence et les notes de prescription sont chiffrées champ par champ, et tout accès est journalisé.',
      },
      {
        h: 'Fichiers anonymisés',
        b: 'Les noms des fichiers envoyés sont anonymisés, et les données CBCT (DICOM) le sont avant d’être partagées avec l’équipe de conception.',
      },
      {
        h: 'Accès au strict nécessaire',
        b: 'Chaque cabinet ou laboratoire ne voit que ses propres cas, ce que des tests automatisés vérifient. Les concepteurs ne voient que les cas qui leur sont attribués.',
      },
      {
        h: 'Connexion sans mot de passe',
        b: 'La connexion se fait par codes à usage unique envoyés par SMS ou e-mail, avec limitation des tentatives et verrouillage. Les sessions expirent et peuvent être révoquées.',
      },
      {
        h: 'Piste d’audit',
        b: 'Les actions sensibles sont inscrites dans un journal d’audit non modifiable, et les consentements sont conservés sous forme d’historique non modifiable.',
      },
      {
        h: 'Chiffrement en transit',
        b: 'Tout le trafic passe par TLS, avec des en-têtes de sécurité stricts sur l’API.',
      },
      {
        h: 'Paiements',
        b: 'Les données de carte sont saisies chez notre prestataire de paiement et n’atteignent jamais nos serveurs.',
      },
    ],
    retentionTitle: 'Durée de conservation des fichiers',
    retentionBody:
      'Par défaut, les empreintes d’origine et les aperçus sont supprimés 90 jours après la clôture d’un cas, et les fichiers de conception finaux après 365 jours : conservez votre propre copie. Les factures et le journal d’audit sont conservés pendant les durées légales. Ces durées peuvent évoluer avec la finalisation de nos politiques ; la {link} précisera les durées applicables.',
    privacyPolicy: 'politique de confidentialité',
    rightsTitle: 'Vos droits et les données de vos patients',
    rightsControl:
      'Les cabinets et laboratoires gardent la maîtrise des données patients ; nous les traitons selon vos instructions pour produire les conceptions commandées.',
    rightsExport:
      'Vous pouvez exporter vous-même les données de votre compte, et supprimer votre compte depuis l’application, le portail web ou la {link}.',
    deletionPage: 'page de suppression de compte',
    rightsLaw:
      'Nous nous conformons progressivement au Digital Personal Data Protection Act indien et au RGPD de l’UE et du Royaume-Uni.',
    notYetTitle: 'Ce que nous ne proposons pas encore',
    notYet: [
      'Nous ne détenons à ce jour aucune certification de sécurité (comme ISO 27001 ou SOC 2).',
      'Nous ne signons pas encore de Business Associate Agreements HIPAA. Contactez-nous avant d’envoyer des empreintes comportant des identifiants de patients américains.',
      'Notre politique de confidentialité et nos conditions sont des projets en attente de validation juridique.',
    ],
    question: 'Une question de sécurité ou de confidentialité ?',
  },
  faqPage: {
    eyebrow: 'FAQ',
    title: 'Questions fréquentes',
    cantFind: 'Vous ne trouvez pas votre réponse ? {link}.',
    contactUs: 'Contactez-nous',
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Contactez-nous',
    lead: 'Une question sur un type de conception, les tarifs pour votre laboratoire ou l’envoi de votre premier cas ? Écrivez-nous. Merci de ne pas envoyer d’empreintes ni de noms de patients par e-mail.',
    waysTitle: 'Comment nous joindre',
    support: 'Ventes et assistance',
    supportBody: 'Tarifs, comptes laboratoire, questions de conception.',
    privacy: 'Confidentialité',
    privacyBody: 'Demandes relatives aux données et questions. Voir aussi {link}.',
    securityLink: 'sécurité et confidentialité',
    sendTitle: 'Envoyer un cas',
    sendBody:
      'Le moyen le plus rapide de juger la qualité : un vrai cas. Vous ne payez que si vous le validez.',
  },
  guides: {
    eyebrow: 'Guides',
    title: 'Guides de la conception CAO dentaire externalisée',
    lead: 'Des notes courtes et pratiques pour les cabinets et laboratoires qui externalisent : quoi scanner, comment exporter, que noter sur la prescription et comment vérifier le fichier reçu.',
    allTitle: 'Tous les guides',
    published: 'Publié le {date}',
    updated: 'Mis à jour le {date}',
    onThisPage: 'Sur cette page',
    relatedServices: 'Services associés',
    pricing: 'Tarifs',
    moreGuides: 'Autres guides',
    englishOnly: 'Ce guide est pour l’instant disponible uniquement en anglais.',
  },
  legal: {
    draftDated: 'Projet du {date}',
    updated: 'Mis à jour le {date}',
    draftNote:
      'PROJET — texte provisoire en cours de relecture. Ne constitue pas un conseil juridique et n’est pas encore en vigueur.',
    englishReference:
      'Ce document est actuellement publié en anglais ; la version anglaise fait foi.',
    privacyTitle: 'Politique de confidentialité',
    termsTitle: 'Conditions d’utilisation',
  },
  deleteAccount: {
    title: 'Supprimer votre compte {brand}',
    intro:
      'Vous pouvez supprimer à tout moment votre compte {brand} et les données personnelles associées — dans l’application iPhone ou Android, dans le portail web, ou directement sur cette page.',
    howTitle: 'Comment supprimer votre compte',
    step1:
      'Connectez-vous à {brand} (application, portail web ou formulaire ci-dessous) avec le code à usage unique envoyé sur votre téléphone ou par e-mail.',
    step2:
      'Ouvrez {account} et choisissez {delete}, ou utilisez le bouton ci-dessous une fois connecté.',
    account: 'Compte',
    deleteMyAccount: 'Supprimer mon compte',
    step3: 'Confirmez. Nous vous déconnectons de tous vos appareils.',
    days: {
      zero: '{count} jour',
      one: '{count} jour',
      two: '{count} jours',
      few: '{count} jours',
      many: '{count} jours',
      other: '{count} jours',
    },
    graceTitle: '{days} pour changer d’avis',
    graceBody:
      'La suppression a lieu {days} après votre demande. D’ici là, vous pouvez vous reconnecter et choisir {keep} pour annuler. Passé ce délai, votre compte est anonymisé automatiquement et ne peut plus être restauré.',
    keepMyAccount: 'Conserver mon compte',
    lastOwner:
      'Si vous êtes le dernier propriétaire d’un cabinet qui compte encore des membres, vous transférez d’abord le cabinet à l’un d’eux (nous vous le demandons lors de la demande), afin que leurs cas et factures ne restent pas orphelins.',
    deletedTitle: 'Ce qui est supprimé',
    deleted: [
      'Votre nom, vos numéros de téléphone et adresses e-mail (vos moyens de connexion).',
      'Votre profil, vos préférences et vos choix marketing.',
      'Les sessions et appareils connectés, les jetons de notification et votre boîte de notifications.',
      'Les exports de données personnelles que vous avez téléchargés.',
    ],
    keptTitle: 'Ce que nous conservons, et pourquoi',
    keptInvoicesLabel: 'Factures et historique de paiement',
    keptInvoices:
      'la législation fiscale et comptable nous impose de les conserver (en Inde, généralement jusqu’à 8 ans). Elles contiennent les coordonnées de facturation du cabinet, pas vos identifiants de connexion.',
    keptLogsLabel:
      'Journaux d’audit et d’accès aux données patients, et historique de vos consentements',
    keptLogs:
      'conservés pour la sécurité et la conformité réglementaire, liés uniquement à un identifiant de compte anonymisé.',
    keptCasesLabel: 'Les cas commandés par votre cabinet',
    keptCases:
      'appartiennent au cabinet, pas à vous personnellement. Ils restent au cabinet sous un identifiant anonymisé. Les empreintes d’origine sont supprimées {scans} et les fichiers de conception livrés {outputs} après la clôture du cas.',
    keptNever: 'Les données conservées ne servent jamais à vous contacter.',
    doItTitle: 'Supprimer maintenant',
    done: 'La suppression est programmée et vous avez été déconnecté. Reconnectez-vous dans un délai de {days} si vous changez d’avis.',
    signInHeading: 'Connectez-vous pour supprimer votre compte',
    signInIntro:
      'Nous envoyons un code à usage unique au téléphone ou à l’e-mail de votre compte. Sans mot de passe.',
    questions: 'Des questions sur vos données ?',
    writeTo: 'Écrivez à {email}.',
    seePolicy: 'Consultez notre {link}.',
    privacyPolicy: 'politique de confidentialité',
    signedInAs: 'Connecté en tant que {name}.',
    signedIn: 'Connecté.',
    notYou: 'Ce n’est pas vous ? Se déconnecter',
  },
  notFound: {
    metaTitle: 'Page introuvable',
    home: 'Accueil',
    eyebrow: 'Erreur 404',
    title: 'Cette page est introuvable',
    body: 'Elle a peut-être été déplacée, ou le lien est mal saisi. Ces pages sont un bon point de départ :',
    links: {
      services: 'Services de conception',
      pricing: 'Tarifs et délais',
      howItWorks: 'Comment ça marche',
      scanners: 'Scanners et formats de fichiers',
      faq: 'FAQ',
      contact: 'Contact',
    },
    guides: 'Guides',
    goHome: 'Retour à l’accueil',
  },
};
