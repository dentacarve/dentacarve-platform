import type { Messages } from '../../types';

export const app: Messages['app'] = {
  splashFoot: 'Conception dentaire CAO à distance',
  offline: 'Vous êtes hors ligne — données enregistrées affichées',
  update: {
    requiredTitle: 'Mise à jour requise',
    requiredBody:
      'Cette version de {{brand}} n’est plus prise en charge. Mettez à jour pour continuer à envoyer des cas et télécharger des fichiers.',
    safe: 'Vos cas, fichiers et paiements sont en sécurité — vous les retrouverez après la mise à jour.',
    safeVersion:
      'Vos cas, fichiers et paiements sont en sécurité — vous les retrouverez après la mise à jour vers la version {{version}}.',
    updateNow: 'Mettre à jour',
    continueDev: 'Continuer quand même (version de dév.)',
    available: '{{brand}} {{version}} est disponible',
    availableGeneric: 'Une nouvelle version est disponible',
    availableBody: 'Mettez à jour pour profiter des derniers correctifs et fonctionnalités.',
    update: 'Mettre à jour',
    dismiss: 'Ignorer',
  },
  consent: {
    title: 'Nous aider à améliorer l’application ?',
    body: 'Autorisez les statistiques d’utilisation : les écrans consultés et les étapes où une commande se bloque. Nous n’enregistrons que des identifiants et des compteurs, jamais de données patient, de noms, de numéros de téléphone ni de fichiers. Aucune publicité ni aucun suivi entre applications. Modifiable à tout moment dans Compte → Confidentialité et données.',
    allow: 'Autoriser les statistiques',
    notNow: 'Pas maintenant',
  },
};
