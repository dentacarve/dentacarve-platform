import type { Messages } from '../../types';

export const chat: Messages['chat'] = {
  title: 'Équipe de conception',
  subtitle: '{{ref}} · uniquement au sujet de ce cas',
  caseFallback: 'Cas',
  attachedImage: 'Image jointe',
  blocked: 'Les coordonnées ne sont pas autorisées dans la discussion. Message non distribué.',
  someHidden: 'Certaines informations masquées',
  tooLargeTitle: 'Fichier trop volumineux',
  tooLargeBody: 'Les images doivent faire 10 Mo au maximum.',
  notDelivered: 'Non distribué',
  sendError: 'Envoi impossible',
  pleaseRetry: 'Veuillez réessayer.',
  contactTitle: 'Coordonnées',
  edit: 'Modifier',
  sendAnyway: 'Envoyer quand même',
  unavailable: 'Discussion indisponible',
  checkConnection: 'Vérifiez votre connexion et réessayez.',
  retry: 'Réessayer',
  emptyPresent:
    'Aucun message pour l’instant. Posez vos questions sur les limites, les contacts, la teinte ou tout autre point de ce cas.',
  emptyWaiting:
    'Un prothésiste rejoindra la discussion dès que le cas sera attribué. Vous pouvez déjà laisser un message.',
  removeA11y: 'Retirer {{name}}',
  attachImage: 'Joindre une image',
  voiceNote: 'Note vocale',
  placeholder: 'Écrivez au sujet du cas…',
  message: 'Message',
  send: 'Envoyer',
  closed: 'Ce cas est clôturé ; la discussion est en lecture seule.',
  warnBreach:
    'Les coordonnées ne sont pas autorisées dans la discussion. Restez centré sur le cas. Ce message ne sera pas distribué.',
  warnHidden:
    'Les coordonnées, liens et offres hors plateforme sont masqués. Restez centré sur le cas.',
};
