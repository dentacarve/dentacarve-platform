import type { ServiceTranslations } from './types';

const OUTPUTS = [
  'Des fichiers de conception en formats ouverts (STL par défaut ; PLY, OBJ ou 3MF sur demande) prêts pour votre imprimante, votre usineuse ou votre logiciel FAO',
  'Un aperçu 3D protégé, en lecture seule, à vérifier avant toute livraison',
  'Des fichiers nommés avec la référence du cas, les numéros de dents et la version',
];

/** French copy for the service pages, keyed by slug. */
export const services: ServiceTranslations = {
  'crown-and-bridge-design': {
    name: 'Conception de couronnes et bridges',
    shortName: 'Couronnes et bridges',
    title: 'Conception de couronnes et bridges (CAO externalisée)',
    description:
      'Conception CAO externalisée de couronnes et bridges à partir de votre empreinte optique. Vérifiez l’aperçu 3D, validez, puis téléchargez un STL prêt à imprimer ou usiner.',
    serviceType: 'Conception CAO de couronnes et bridges dentaires',
    intro:
      'Envoyez l’arcade préparée, l’arcade antagoniste et l’enregistrement de l’occlusion avec votre prescription. Un concepteur réalise des couronnes et bridges anatomiques ou en pleine forme selon vos limites, vos contacts et votre occlusion, et vous validez le résultat dans un aperçu 3D avant de payer.',
    scope: [
      'Couronnes unitaires, antérieures et postérieures, pleine forme ou anatomiques',
      'Bridges de trois éléments ou plus sur dents contiguës',
      'Espace pour le ciment, contacts et réglages occlusaux selon votre prescription',
    ],
    inputs: [
      'Empreinte de l’arcade préparée (STL, PLY ou OBJ, ou un ZIP de ces fichiers)',
      'Empreinte de l’arcade antagoniste',
      'Enregistrement de l’occlusion',
      'Prescription : numéros de dents, matériau, teinte et toute remarque sur les limites ou les contacts',
    ],
    outputs: OUTPUTS,
    notes: [
      'Nous livrons uniquement des fichiers de conception. Impression, usinage, finition et pose restent à votre cabinet ou laboratoire.',
      'Le praticien prescripteur reste cliniquement responsable et valide chaque conception avant livraison.',
    ],
    faqs: [
      {
        q: 'Pouvez-vous tenir compte de mon matériau et de mon espace pour le ciment ?',
        a: 'Oui. Indiquez le matériau et toute préférence d’espace pour le ciment ou d’épaisseur minimale dans la prescription. S’il manque une information, le concepteur vous la demande avant de commencer, et le délai est suspendu jusqu’à votre réponse.',
      },
      {
        q: 'Comment un bridge est-il facturé ?',
        a: 'Les bridges sont facturés par élément, avec un minimum de trois éléments contigus. La page tarifs indique le prix catalogue en vigueur d’un bridge de trois éléments pour chaque délai.',
      },
    ],
  },
  'inlay-onlay-and-veneer-design': {
    name: 'Conception d’inlays, onlays et facettes',
    shortName: 'Inlays, onlays et facettes',
    title: 'Conception d’inlays, onlays et facettes',
    description:
      'Conception CAO à distance d’inlays, d’onlays et de facettes à partir de vos empreintes optiques et photos. Validez l’aperçu 3D, puis téléchargez des fichiers prêts à imprimer ou usiner.',
    serviceType: 'Conception CAO d’inlays, onlays et facettes',
    intro:
      'Les restaurations partielles et esthétiques exigent des limites précises et, pour les facettes, une attention particulière au sourire. Envoyez les empreintes avec votre prescription, ajoutez des photos pour les facettes, et validez la conception dans un aperçu 3D.',
    scope: [
      'Inlays et onlays sur dents préparées',
      'Facettes, unitaires ou en séries, guidées par vos photos et indications de teinte',
    ],
    inputs: [
      'Empreintes de l’arcade préparée, de l’antagoniste et de l’occlusion',
      'Prescription avec numéros de dents, matériau et teinte',
      'Pour les facettes : photos du sourire facultatives mais utiles',
    ],
    outputs: OUTPUTS,
    notes: [
      'Nous livrons uniquement des fichiers de conception ; vous ou votre laboratoire fabriquez et posez la restauration.',
      'Le praticien prescripteur valide chaque conception avant livraison.',
    ],
    faqs: [
      {
        q: 'Avez-vous besoin de photos pour les facettes ?',
        a: 'Elles sont facultatives, mais une photo du sourire complet et une photo avec écarteur facilitent nettement le respect du milieu, de la longueur et de la forme souhaités.',
      },
    ],
  },
  'implant-crown-and-custom-abutment-design': {
    name: 'Conception de couronnes sur implant et piliers personnalisés',
    shortName: 'Couronnes sur implant et piliers',
    title: 'Conception de couronnes sur implant et piliers personnalisés',
    description:
      'Conception de couronnes transvissées sur Ti-base standard, et de piliers personnalisés avec couronne, à partir d’empreintes avec scanbody. Validez, puis téléchargez.',
    serviceType: 'Conception CAO de couronnes sur implant et piliers personnalisés',
    intro:
      'Scannez l’arcade avec le scanbody en place et indiquez-nous le système implantaire et la Ti-base. Nous concevons une couronne transvissée sur Ti-base standard, ou un pilier personnalisé avec sa couronne, et vous validez l’ensemble dans un aperçu 3D.',
    scope: [
      'Couronnes implanto-portées transvissées sur bases titane standard',
      'Pilier personnalisé et couronne',
    ],
    inputs: [
      'Empreinte de l’arcade avec le scanbody en place',
      'Empreintes de l’antagoniste et de l’occlusion',
      'Prescription précisant le système implantaire, la plateforme et la Ti-base',
    ],
    outputs: OUTPUTS,
    notes: [
      'Les piliers personnalisés peuvent être des dispositifs médicaux réglementés dans certains pays. Leur disponibilité dépend de la localisation de votre cabinet ; le formulaire de cas ne propose que ce qui vous est accessible.',
      'Nous livrons uniquement des fichiers de conception. Fabrication et approvisionnement des composants restent à vous ou à votre laboratoire.',
    ],
    faqs: [
      {
        q: 'Quels systèmes implantaires prenez-vous en charge ?',
        a: 'Indiquez le système, la plateforme et la Ti-base dans la prescription. Si nous n’avons pas de bibliothèque correspondante, nous vous prévenons avant tout travail.',
      },
    ],
  },
  'surgical-guide-design': {
    name: 'Conception de guides chirurgicaux et planification implantaire',
    shortName: 'Guides chirurgicaux',
    title: 'Conception de guides chirurgicaux et planification implantaire',
    description:
      'Conception de guides chirurgicaux implantaires, planification comprise, à partir de votre CBCT (DICOM) et de vos empreintes. Vérifiez plan et guide en 3D, puis téléchargez.',
    serviceType: 'Conception de guides chirurgicaux et planification implantaire',
    intro:
      'Envoyez le CBCT sous forme de dossier DICOM ou de ZIP avec les empreintes d’arcade. Nous les fusionnons, proposons des positions implantaires pour votre validation, puis concevons un guide imprimable une fois le plan accepté.',
    scope: [
      'Planification de la position des implants à partir du CBCT et des empreintes de surface, soumise à votre validation',
      'Conception de guide chirurgical imprimable à appui dentaire',
    ],
    inputs: [
      'CBCT en dossier DICOM ou en ZIP',
      'Empreinte(s) d’arcade',
      'Prescription avec sites implantaires, système prévu et détails des douilles ou de la trousse de forage',
    ],
    outputs: OUTPUTS,
    notes: [
      'Les données DICOM sont anonymisées avant d’être partagées avec l’équipe de conception.',
      'Le chirurgien vérifie le plan et en est responsable. Nous livrons uniquement des fichiers de conception.',
    ],
    faqs: [
      {
        q: 'La planification est-elle incluse ?',
        a: 'Oui. La conception du guide inclut une proposition de plan implantaire que vous vérifiez et validez avant la finalisation du guide.',
      },
    ],
  },
  'night-guard-and-splint-design': {
    name: 'Conception de gouttières et orthèses occlusales',
    shortName: 'Gouttières et orthèses',
    title: 'Conception de gouttières nocturnes et orthèses occlusales',
    description:
      'Conception externalisée de gouttières nocturnes et d’orthèses occlusales à partir des empreintes d’arcade et d’occlusion, facturée par arcade. Aperçu 3D, validation, fichier imprimable.',
    serviceType: 'Conception CAO de gouttières nocturnes et orthèses occlusales',
    intro:
      'Gouttières et orthèses comptent parmi les appareils les plus imprimés au cabinet. Envoyez les deux arcades et l’occlusion, indiquez l’épaisseur et le recouvrement souhaités, et téléchargez un fichier imprimable après validation.',
    scope: [
      'Gouttières rigides et orthèses occlusales, maxillaires ou mandibulaires',
      'Épaisseur, recouvrement et contacts selon votre prescription',
    ],
    inputs: [
      'Empreintes des arcades (maxillaire et mandibulaire)',
      'Enregistrement de l’occlusion, idéalement à l’ouverture souhaitée',
      'Prescription précisant l’arcade, l’épaisseur et vos préférences',
    ],
    outputs: OUTPUTS,
    notes: [
      'Nous livrons le fichier de conception ; impression et finition restent à votre charge.',
    ],
    faqs: [
      {
        q: 'La gouttière est-elle facturée par arcade ?',
        a: 'Oui. Gouttières et orthèses sont facturées par arcade. Consultez la page tarifs pour le prix catalogue en vigueur selon le délai.',
      },
    ],
  },
  'denture-design': {
    name: 'Conception numérique de prothèses complètes',
    shortName: 'Prothèses complètes',
    title: 'Conception numérique de prothèses complètes',
    description:
      'Conception numérique de prothèses complètes par arcade à partir de vos empreintes et de l’enregistrement de l’occlusion. Vérifiez le montage en 3D, validez, téléchargez.',
    serviceType: 'Conception CAO de prothèses complètes numériques',
    intro:
      'Envoyez les empreintes des arcades édentées avec l’enregistrement de l’occlusion et d’éventuelles photos. Nous concevons la base et le montage des dents par arcade, et vous vérifiez le montage en 3D avant livraison.',
    scope: ['Prothèses complètes, conçues par arcade'],
    inputs: [
      'Empreintes des arcades',
      'Enregistrement de l’occlusion',
      'Photos (facultatives) et prescription précisant forme et teinte des dents',
    ],
    outputs: OUTPUTS,
    notes: [
      'La conception de prothèses complètes est proposée uniquement en délai Standard et Express.',
      'Nous livrons uniquement des fichiers de conception.',
    ],
    faqs: [
      {
        q: 'Puis-je commander une prothèse complète en Rush ?',
        a: 'Non. Les prothèses complètes demandent plus de temps de conception ; elles sont proposées uniquement en Standard et Express.',
      },
    ],
  },
  'clear-aligner-setup': {
    name: 'Setup et séquençage d’aligneurs transparents',
    shortName: 'Setups d’aligneurs',
    title: 'Setup et séquençage d’aligneurs transparents',
    description:
      'Setup et séquençage de traitement par aligneurs à partir de vos empreintes d’arcade, facturé par cas. Vérifiez les déplacements prévus en 3D, validez, téléchargez les modèles.',
    serviceType: 'Setup et séquençage de traitement par aligneurs transparents',
    intro:
      'Envoyez les deux arcades, l’occlusion et des photos avec vos objectifs de traitement. Nous réalisons un setup et des modèles séquencés pour votre validation. Rien n’est livré avant votre accord.',
    scope: ['Setup des déplacements dentaires et séquençage en modèles imprimables'],
    inputs: [
      'Empreintes des arcades maxillaire et mandibulaire et de l’occlusion',
      'Photos (facultatives) et prescription décrivant les objectifs de traitement',
    ],
    outputs: [
      'Modèles séquencés sous forme de fichiers pour imprimer les moules d’aligneurs',
      'Un aperçu 3D protégé, en lecture seule, du plan',
    ],
    notes: [
      'Le praticien traitant fixe les objectifs et valide le plan ; nous ne posons pas de diagnostic.',
      'Proposé uniquement en délai Standard et Express.',
    ],
    faqs: [
      {
        q: 'Posez-vous un diagnostic ou prescrivez-vous le traitement ?',
        a: 'Non. Vous fixez les objectifs ; nous concevons un setup en conséquence, soumis à votre vérification et à votre validation.',
      },
    ],
  },
  'smile-design': {
    name: 'Design numérique du sourire et mock-up',
    shortName: 'Design du sourire',
    title: 'Design numérique du sourire et mock-up',
    description:
      'Design numérique du sourire et mock-up imprimable à partir de votre empreinte et de photos du sourire. Vérifiez-le en 3D avec votre plan de traitement, puis téléchargez.',
    serviceType: 'Design numérique du sourire et mock-up',
    intro:
      'Envoyez une empreinte d’arcade et des photos du sourire. Nous concevons un mock-up de type wax-up à imprimer pour un essai en bouche ou pour planifier facettes et couronnes.',
    scope: ['Design du sourire de type wax-up diagnostique pour un mock-up imprimable'],
    inputs: [
      'Empreinte(s) d’arcade',
      'Photos du sourire (obligatoires)',
      'Prescription décrivant les objectifs esthétiques',
    ],
    outputs: OUTPUTS,
    notes: ['Nous livrons uniquement des fichiers de conception.'],
    faqs: [
      {
        q: 'De quelles photos avez-vous besoin ?',
        a: 'Au minimum un portrait souriant et une vue de face avec écarteur. Des angles supplémentaires aident à s’accorder au visage.',
      },
    ],
  },
};
