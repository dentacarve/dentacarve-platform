import { SITE } from '@/lib/site';
import type { Messages } from '../types';

export const marketing: Messages['marketing'] = {
  meta: {
    home: {
      title: `${SITE.name} : conception CAO dentaire externalisée pour laboratoires et cabinets`,
      description:
        'Conception CAO dentaire à distance pour laboratoires et cabinets. Envoyez une empreinte optique, validez un aperçu 3D protégé, puis téléchargez un fichier prêt à imprimer ou à usiner.',
    },
    services: {
      title: 'Services de conception CAO dentaire',
      description:
        'Couronnes, bridges, couronnes sur implant, piliers, guides chirurgicaux, gouttières, prothèses amovibles, set-ups d’aligneurs et smile design, conçus à distance à partir de vos empreintes.',
    },
    howItWorks: {
      title: 'Comment fonctionne la conception dentaire externalisée',
      description:
        'Déposez vos empreintes, un concepteur réalise la conception, vous la contrôlez dans un aperçu 3D protégé, validez et payez, puis téléchargez des fichiers prêts à imprimer ou à usiner.',
    },
    pricing: {
      title: 'Tarifs et délais de livraison',
      description:
        'Tarifs publics par type de conception en roupies et en dollars, délais Standard, Express et Urgent, et forfaits de crédits prépayés pour cabinets et laboratoires.',
    },
    labs: {
      title: 'Conception CAO externalisée pour laboratoires dentaires',
      description:
        'Conception CAO en renfort ou externalisée pour laboratoires : envoyez les empreintes de n’importe quel scanner, recevez les fichiers dans le délai choisi et prépayez avec un forfait.',
    },
    clinics: {
      title: 'Conception de couronnes et d’appareils pour les cabinets équipés',
      description:
        'Pour les cabinets équipés d’une imprimante ou d’une usineuse : envoyez une empreinte, validez la conception en 3D et téléchargez un fichier prêt pour votre machine.',
    },
    scanners: {
      title: 'Scanners compatibles et formats de fichiers',
      description:
        'Envoyez des fichiers STL, PLY, OBJ ou DICOM depuis 3Shape TRIOS, Medit, iTero, DEXIS et autres, par dépôt ou lien de partage. Ce qui est intégré aujourd’hui, et ce qui ne l’est pas.',
    },
    security: {
      title: 'Sécurité et confidentialité des données patients',
      description:
        'Comment les empreintes et données liées aux patients sont protégées : stockage privé, liens de téléchargement éphémères, chiffrement, journaux d’accès, conservation et vos droits.',
    },
    faq: {
      title: 'Questions fréquentes',
      description:
        'Réponses sur les scanners et formats, les délais, les retouches, le paiement après validation, les données patients et la responsabilité clinique en conception dentaire externalisée.',
    },
    contact: {
      title: 'Nous contacter',
      description: `Une question sur la conception dentaire externalisée, les tarifs ou un compte laboratoire ? Écrivez à l’équipe ${SITE.name}, ou créez un compte et envoyez votre premier cas.`,
    },
    guides: {
      title: 'Guides de la conception CAO dentaire externalisée',
      description:
        'Guides pratiques pour cabinets et laboratoires : exporter les empreintes de votre scanner intra-oral, rédiger une prescription de conception et contrôler un fichier.',
    },
    privacy: {
      title: 'Politique de confidentialité',
      description: `Comment ${SITE.name} collecte, utilise et conserve les données personnelles et liées aux patients, et comment exercer vos droits. Version provisoire en cours de revue juridique.`,
    },
    terms: {
      title: 'Conditions d’utilisation',
      description: `Les conditions d’utilisation de ${SITE.name} pour les cabinets, laboratoires et praticiens : validation des conceptions, paiement et responsabilités. Version provisoire en cours de revue juridique.`,
    },
    deleteAccount: {
      title: 'Supprimer votre compte',
      description: `Comment supprimer votre compte ${SITE.name}, le délai de grâce et les données supprimées ou conservées, avec ou sans l’application.`,
    },
  },
  blocks: {
    tierCopy: {
      STANDARD: 'Idéal pour les couronnes, bridges et gouttières du quotidien.',
      EXPRESS: 'Pour les cas à récupérer dans la journée.',
      RUSH: 'Pour le patient encore au fauteuil. Créneaux quotidiens limités, aux heures ouvrées.',
    },
    promisedWithin: 'Livré sous {hours}.',
    tierNames: { STANDARD: 'Standard', EXPRESS: 'Express', RUSH: 'Urgent' },
    hoursShort: '{hours} h',
    hoursLong: '{hours} heures',
    fromPrice: 'À partir de {prices} {basis}',
    basis: { PER_UNIT: 'par dent', PER_ARCH: 'par arcade', PER_CASE: 'par cas' },
    seePricing: 'Voir les tarifs',
    details: 'En savoir plus',
    guideMeta: 'Guide · {minutes} min de lecture',
    offlinePrices:
      'Les tarifs en direct sont momentanément indisponibles. Connectez-vous pour voir votre devis ; le prix est toujours affiché avant l’envoi d’un cas.',
  },
  home: {
    eyebrow: '{category} pour laboratoires et cabinets dentaires',
    category: 'Conception CAO dentaire à distance',
    title:
      'Conception CAO dentaire externalisée. Votre empreinte en entrée, un fichier prêt à imprimer en sortie.',
    lead: 'Envoyez une empreinte optique depuis n’importe quel scanner. Nos concepteurs réalisent votre couronne, bridge, implant, guide ou appareil ; vous la contrôlez dans un aperçu 3D protégé, puis vous validez, payez et téléchargez.',
    proof: [
      'Vous ne payez qu’après avoir validé la conception',
      'Tout scanner exportant en STL, PLY ou OBJ',
      'Des fichiers pour votre imprimante, votre usineuse ou votre laboratoire',
    ],
    rush: 'Urgent',
    backIn: 'Retour en {hours}',
    crownCard: 'Couronne · dent 16',
    previewReady: 'Aperçu prêt',
    servicesEyebrow: 'Ce que nous concevons',
    servicesTitle: 'Des services de conception pour chaque cas de votre plan de travail',
    servicesIntro:
      'Chaque type de conception a sa page : ce qu’il faut envoyer et ce que vous recevez. Les prix affichés sont les tarifs publics en vigueur ; vous voyez toujours le devis avant d’envoyer.',
    howEyebrow: 'Fonctionnement',
    howTitle: 'De l’empreinte au fichier prêt à imprimer, en cinq étapes',
    howMore: 'En savoir plus sur la revue et la validation',
    turnaroundEyebrow: 'Délais',
    turnaroundTitle: 'Choisissez votre délai, cas par cas',
    turnaroundBody:
      'Le chronomètre démarre lorsque vos empreintes et votre prescription sont complètes. S’il nous manque un élément, il est suspendu jusqu’à sa réception.',
    tierPrices: 'Tarifs de chaque délai',
    whoEyebrow: 'Pour qui',
    whoTitle: 'Pensé pour les laboratoires et les cabinets équipés',
    labsTitle: 'Laboratoires dentaires',
    labsBody:
      'Du renfort ou de la conception externalisée quand la file dépasse la capacité de votre équipe CAO. Forfaits de crédits avec file prioritaire et concepteurs dédiés pour les volumes importants.',
    clinicsTitle: 'Cabinets avec imprimante ou usineuse',
    clinicsBody:
      'Envoyez une empreinte, validez la conception sur votre téléphone ou votre ordinateur et imprimez-la sur votre propre machine. Aucune licence CAO nécessaire.',
    guidesEyebrow: 'Guides',
    guidesTitle: 'Guides pratiques de la conception externalisée',
    questions: 'Questions',
    allQuestions: 'Toutes les questions',
  },
  steps: [
    {
      id: 'upload',
      name: 'Déposez vos empreintes',
      text: 'Exportez les empreintes de votre scanner intra-oral ou de laboratoire en STL, PLY ou OBJ (et DICOM pour les guides), ou collez un lien de partage. Ajoutez la prescription et choisissez un délai. Vous voyez le devis avant d’envoyer.',
    },
    {
      id: 'design',
      name: 'Un concepteur la réalise',
      text: 'Chaque empreinte fait l’objet d’un contrôle qualité automatique, puis un concepteur spécialisé dans ce type de travail la réalise selon votre prescription. S’il manque un élément, il vous le demande et le chronomètre est suspendu jusqu’à votre réponse.',
    },
    {
      id: 'preview',
      name: 'Contrôlez l’aperçu 3D',
      text: 'Ouvrez un aperçu 3D protégé, en lecture seule, dans votre navigateur ou l’application. Faites pivoter, zoomez, vérifiez les limites, les contacts et l’occlusion. Placez un commentaire sur le modèle pour demander une modification.',
    },
    {
      id: 'approve',
      name: 'Validez et payez',
      text: 'Lorsque la conception vous convient, validez-la. Le paiement intervient à la validation, au cas ou en crédits de votre forfait. Rien n’est transmis avant.',
    },
    {
      id: 'download',
      name: 'Téléchargez et fabriquez',
      text: 'Téléchargez les fichiers prêts à imprimer ou à usiner et envoyez-les à votre imprimante, votre usineuse ou votre laboratoire. Nous livrons uniquement des fichiers de conception ; la fabrication reste entre vos mains.',
    },
  ],
  howItWorks: {
    howToName: 'Comment faire réaliser une conception CAO dentaire à distance',
    eyebrow: 'Fonctionnement',
    title: 'Comment fonctionne la conception dentaire externalisée',
    lead: 'Vous déposez vos empreintes, un concepteur réalise la conception, vous la contrôlez dans un aperçu 3D protégé, vous validez et payez, puis vous téléchargez les fichiers pour votre imprimante, votre usineuse ou votre laboratoire.',
    stepsTitle: 'Cinq étapes, de l’empreinte au fichier',
    previewEyebrow: 'L’aperçu 3D',
    previewTitle: 'Contrôlez vraiment la conception avant de payer',
    previewIntro:
      'Beaucoup de services de conception envoient encore des captures d’écran. Vous disposez d’une vue 3D interactive de la conception sur votre propre empreinte, dans le navigateur.',
    previewFacts: [
      {
        h: 'Lecture seule jusqu’à validation',
        b: 'L’aperçu est filigrané et l’intrados est masqué : la conception ne peut pas être utilisée avant d’être validée et payée.',
      },
      {
        h: 'Commentez sur le modèle',
        b: 'Placez un repère là où vous souhaitez une modification et décrivez-la. Le concepteur voit exactement l’endroit concerné.',
      },
      {
        h: 'En déplacement',
        b: 'Aperçus, validations et alertes de paiement fonctionnent aussi sur votre téléphone.',
      },
    ],
    nextTitle: 'Avant d’envoyer votre premier cas',
    nextExport: 'Exporter un STL depuis votre scanner intra-oral',
    nextChecklist: 'Check-list de prescription couronne et bridge',
    nextScanners: 'Scanners compatibles et formats de fichiers',
    nextPricing: 'Tarifs et délais',
  },
  pricing: {
    eyebrow: 'Tarifs',
    title: 'Tarifs et délais de livraison',
    lead: 'Payez au cas après validation de la conception, ou prépayez avec un forfait de crédits. Les prix ci-dessous sont les tarifs publics en vigueur, en roupies indiennes et en dollars américains.',
    comparePlans: 'Comparer les forfaits',
    perDesignTitle: 'Prix par conception',
    perDesignBody:
      'Un prix par type de conception et par délai. Vous voyez le devis exact avant d’envoyer, et vous ne payez qu’après avoir validé la conception.',
    tableCaption: 'Tarif public par type de conception et par délai, en INR et en USD',
    designType: 'Type de conception',
    planCredits: 'Crédits forfait',
    priceForUnits: 'Prix pour {units} éléments (minimum), {basis}',
    priceBasis: 'Prix {basis}',
    notOffered: 'Non proposé',
    listNote:
      'Tarifs publics hors taxes. Le devis affiché à la création d’un cas est le prix que vous payez ; votre forfait ou vos conditions de compte peuvent le modifier.',
    turnaroundEyebrow: 'Délais',
    turnaroundTitle: 'Standard, Express ou Urgent, cas par cas',
    turnaroundIntro:
      'Le chronomètre démarre lorsque vos empreintes et votre prescription sont complètes, et il est suspendu pendant que nous attendons votre réponse. Le délai Urgent dispose de créneaux quotidiens limités, aux heures ouvrées.',
    plansEyebrow: 'Forfaits',
    plansTitle: 'Prépayez avec un forfait de crédits',
    plansBody:
      'Les forfaits sont des lots mensuels de crédits prépayés. Chaque type de conception consomme le nombre de crédits indiqué dans le tableau ci-dessus, et les crédits ne sont débités qu’à la validation d’une conception.',
    audience: {
      CLINIC_STARTER: 'Cabinet individuel équipé d’une imprimante',
      CLINIC_PRO: 'Cabinet très actif ou petit groupe',
      LAB_100: 'Petit laboratoire',
      LAB_300: 'Laboratoire à volume régulier',
    },
    creditsAMonth: 'crédits par mois',
    period: { month: 'mois', year: 'an', months: '{months} mois' },
    plansIndicative:
      'Les prix des forfaits en direct sont momentanément indisponibles ; ceux-ci sont indicatifs. Votre prix s’affiche une fois connecté.',
    faqTitle: 'Questions sur les tarifs',
  },
  faq: {
    files: {
      title: 'Empreintes et fichiers',
      items: [
        {
          q: 'Quels scanners et types de fichiers acceptez-vous ?',
          a: 'Tout scanner intra-oral ou de laboratoire exportant en STL, PLY ou OBJ, ainsi que les archives ZIP de ces fichiers, et le CBCT au format DICOM pour les guides chirurgicaux. Les fichiers volumineux sont envoyés par morceaux et l’envoi reprend en cas de coupure. Vous pouvez aussi coller un lien de partage ou de téléchargement.',
        },
        {
          q: 'Êtes-vous connectés directement à 3Shape, Medit ou iTero ?',
          a: 'Pas encore. Les connexions directes aux clouds des scanners nécessitent des accords de partenariat, toujours en cours. Aujourd’hui, vous exportez les fichiers, ou collez un lien de partage, et les joignez au cas.',
        },
        {
          q: 'Quel fichier est-ce que je reçois ?',
          a: 'Des fichiers de conception au format ouvert, en STL par défaut, prêts pour votre imprimante, votre usineuse ou votre logiciel FAO. Nous ne fabriquons rien : impression, usinage et finition restent chez vous ou votre laboratoire.',
        },
      ],
    },
    turnaround: {
      title: 'Délais et retouches',
      items: [
        {
          q: 'Quand le délai commence-t-il à courir ?',
          a: 'Lorsque les empreintes et la prescription sont complètes. Si le concepteur a besoin d’un élément, le chronomètre est suspendu jusqu’à votre réponse.',
        },
        {
          q: 'Et si la conception doit être modifiée ?',
          a: 'Placez des repères sur l’aperçu 3D et décrivez la modification. Une retouche dispose de son propre délai, plus court.',
        },
        {
          q: 'Le délai Urgent est-il disponible pour tous les types de conception ?',
          a: 'Non. Le délai Urgent dispose de créneaux quotidiens limités, aux heures ouvrées, et les conceptions plus longues comme les prothèses amovibles et les set-ups d’aligneurs ne sont proposées qu’en Standard et Express. Le formulaire n’affiche que les délais disponibles pour chaque conception.',
        },
      ],
    },
    payment: {
      title: 'Tarifs et paiement',
      items: [
        {
          q: 'Quand dois-je payer ?',
          a: 'Après avoir validé la conception. D’ici là, vous voyez un aperçu filigrané en lecture seule et les fichiers ne sont pas transmis. Les crédits de forfait sont eux aussi débités à la validation.',
        },
        {
          q: 'Comment fonctionnent les forfaits ?',
          a: 'Les forfaits sont des lots mensuels de crédits prépayés. Chaque type de conception consomme un nombre fixe de crédits, débités uniquement à la validation. Vous pouvez aussi payer au cas, sans forfait.',
        },
        {
          q: 'Le prix affiché sur le site est-il celui que je paie ?',
          a: 'Le site affiche les tarifs publics. Le devis présenté à la création d’un cas est le prix facturé pour ce cas ; il peut différer du tarif public selon votre forfait ou vos conditions de compte.',
        },
      ],
    },
    data: {
      title: 'Données patients et responsabilité',
      items: [
        {
          q: 'Comment les données patients sont-elles protégées ?',
          a: 'Utilisez votre propre référence patient plutôt qu’un nom. Les noms de fichiers sont anonymisés à l’envoi, les fichiers sont conservés dans un stockage privé derrière des liens éphémères, les références patients sont chiffrées et chaque accès est journalisé.',
        },
        {
          q: 'Qui porte la responsabilité clinique ?',
          a: `Le praticien prescripteur. ${SITE.name} fournit des services de conception selon votre prescription ; vous examinez et validez chaque conception avant sa transmission.`,
        },
        {
          q: 'Où se trouve l’équipe de conception ?',
          a: `Notre équipe de conception travaille depuis l’Inde. Les fichiers transitent par le stockage privé de la plateforme, et chaque membre de l’équipe ne voit que les cas qui lui sont attribués.`,
        },
      ],
    },
  },
};
