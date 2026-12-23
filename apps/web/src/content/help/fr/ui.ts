/**
 * French — machine-assisted translation of en/ui.ts; needs native review.
 */
import type { HelpUi } from '../types';

export const ui: HelpUi = {
  centreTitle: 'Centre d’aide DentaCarve',
  centreLead:
    'Des guides pas à pas et de courtes vidéos pour chaque partie de DentaCarve : l’application mobile, le site web, l’espace designer et la console d’administration.',
  audience: {
    dentist: {
      title: 'Pour les dentistes et les cabinets',
      lead: 'Envoyez un cas, échangez avec votre designer, vérifiez le design 3D, validez, payez et téléchargez vos fichiers prêts à imprimer.',
    },
    designer: {
      title: 'Pour les designers et le contrôle qualité',
      lead: 'Prenez des cas, lisez la demande, déposez votre design exocad, passez le contrôle qualité et suivez vos gains.',
    },
    admin: {
      title: 'Pour les administrateurs',
      lead: 'Pilotez la plateforme : cas, designers, paiements, prix, forfaits, réglages, notifications et rapports.',
    },
  },
  platform: { app: 'Application mobile', web: 'Site web' },
  needs: 'Avant de commencer',
  steps: 'Étapes',
  tips: 'Bon à savoir',
  watch: 'Voir la vidéo',
  printable: 'Guide imprimable (PDF)',
  videoKicker: 'Tutoriel DentaCarve',
  videoOutro: 'C’est tout. Retrouvez d’autres guides et vidéos dans le centre d’aide DentaCarve.',
  stepOf: 'Étape {{n}} sur {{total}}',
};
