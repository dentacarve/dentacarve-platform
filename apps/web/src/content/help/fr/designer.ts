/**
 * French — machine-assisted translation of en/designer.ts; needs native review.
 * Designers work on the website only; there is no designer phone app.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'designer', title: 'Premiers pas', order: 1 },
  { id: 'your-queue', audience: 'designer', title: 'Votre file', order: 2 },
  { id: 'designing-a-case', audience: 'designer', title: 'Concevoir un cas', order: 3 },
  { id: 'uploading-and-qc', audience: 'designer', title: 'Dépôt et contrôle qualité', order: 4 },
  { id: 'revisions-and-chat', audience: 'designer', title: 'Révisions et chat', order: 5 },
  { id: 'qc-reviewers', audience: 'designer', title: 'Pour les contrôleurs qualité', order: 6 },
  { id: 'earnings', audience: 'designer', title: 'Gains', order: 7 },
];

export const articles: HelpArticle[] = [
  // ───────────────────────────── getting-started
  {
    id: 'designer-how-it-works-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'Le parcours d’un cas pour vous',
    summary:
      'Voici la vie d’un cas de votre côté : vous le prenez, le concevez dans exocad, le déposez, le QC le vérifie et le praticien l’approuve. Tout se fait sur le site DentaCarve.',
    steps: [
      {
        id: 'arrive',
        say: 'Un nouveau cas arrive dans « Ma file ». Il vous est attribué, ou vous le prenez vous-même.',
        more: 'Les cas sont attribués selon les compétences et la charge. Vous pouvez aussi cliquer sur « Prendre le cas suivant » ou « Prendre ».',
      },
      {
        id: 'open',
        say: 'Ouvrez le cas. Le statut passe à « En conception » et le délai commence.',
        more: 'Ce délai s’appelle le SLA. Il indique le temps restant pour ce cas.',
      },
      {
        id: 'brief',
        say: 'Lisez la demande : commentaire du praticien, notes vocales, prescription et schéma dentaire.',
        more: 'Vous voyez seulement le numéro de cas. Le nom du patient et les coordonnées du cabinet sont toujours masqués.',
      },
      {
        id: 'design',
        say: 'Téléchargez les scans et concevez le cas dans exocad sur votre ordinateur.',
      },
      {
        id: 'upload',
        say: 'Déposez le ZIP exocad, cochez l’autocontrôle et cliquez sur « Envoyer au contrôle ».',
      },
      {
        id: 'qc',
        say: 'Une deuxième personne vérifie votre design. C’est le QC, le contrôle qualité.',
        more: 'Si le QC trouve un problème, le cas revient dans « Renvoyés par le contrôle ». Corrigez-le et renvoyez-le.',
      },
      {
        id: 'doctor',
        say: 'Le praticien examine la version. Il l’approuve ou demande des modifications.',
        more: 'Les modifications reviennent dans « Révisions en attente ». Vous pouvez aussi échanger avec le praticien sur le cas.',
      },
      {
        id: 'paid',
        say: 'Le praticien approuve et paie. Les fichiers finaux sont transmis et vous êtes rémunéré.',
      },
    ],
    tips: [
      'Les designers utilisent uniquement le site web. Il n’y a pas d’application mobile pour les designers.',
      'Les contrôleurs qualité voient seulement la page « Contrôle qualité ». Ils ne conçoivent pas de cas.',
      'Les administrateurs fixent vos compétences, vos horaires et votre limite de cas. Vous les voyez sans pouvoir les modifier.',
    ],
    video: true,
  },
  {
    id: 'designer-sign-in-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'Se connecter à l’espace designer',
    summary:
      'DentaCarve n’utilise pas de mot de passe. Vous vous connectez avec un code à usage unique envoyé sur votre mobile ou par e-mail.',
    needs: [
      'Le numéro de mobile ou l’e-mail ajouté pour vous par votre administrateur DentaCarve.',
    ],
    steps: [
      { id: 'open', say: 'Allez sur dentacarve.com et cliquez sur « Se connecter ».' },
      {
        id: 'method',
        say: 'Choisissez « Téléphone » ou « E-mail ».',
        more: 'Utilisez celui que votre administrateur a ajouté. Les deux mènent au même compte.',
      },
      {
        id: 'identifier',
        say: 'Saisissez votre « Numéro de mobile » ou votre « E-mail », puis cliquez sur « Recevoir le code ».',
        more: 'Pour un numéro de mobile, vérifiez d’abord l’indicatif du pays à gauche.',
      },
      {
        id: 'code',
        say: 'Tapez le code à 6 chiffres sous « Saisissez le code ».',
        more: 'Le code arrive par SMS ou par e-mail en moins d’une minute. Pas de code ? Attendez la fin du compteur, puis cliquez sur « Renvoyer le code ».',
      },
      {
        id: 'verify',
        say: 'Cliquez sur « Vérifier et se connecter ». Votre espace s’ouvre.',
        more: 'Les designers arrivent sur « Ma file ». Les contrôleurs qualité arrivent sur « Contrôle qualité ».',
      },
    ],
    tips: [
      'Erreur de saisie ? Cliquez sur « Utiliser une autre adresse e-mail » ou « Utiliser un autre numéro » et recommencez.',
      'Trop de codes erronés bloquent la connexion quelques minutes. Patientez, puis réessayez.',
      'Les indépendants peuvent avoir une date de fin d’accès. Après cette date, la connexion ne marche plus. Demandez une prolongation à votre administrateur.',
    ],
    video: true,
  },
  {
    id: 'designer-language-and-sign-out-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'Changer de langue et se déconnecter',
    summary:
      'L’espace existe en anglais, arabe, français et russe. Déconnectez-vous quand vous avez fini.',
    steps: [
      {
        id: 'language',
        say: 'En bas du menu de gauche, ouvrez « Langue ».',
      },
      {
        id: 'pick',
        say: 'Choisissez votre langue. La page change aussitôt de langue.',
      },
      {
        id: 'avatar',
        say: 'Pour vous déconnecter, cliquez sur votre nom en haut à droite.',
      },
      { id: 'signout', say: 'Cliquez sur « Se déconnecter ».' },
    ],
    tips: [
      'La langue change seulement les écrans. Les fichiers et les messages du praticien restent dans leur langue d’origine.',
      'Sur un ordinateur partagé, déconnectez-vous toujours à la fin.',
    ],
    video: true,
  },

  // ───────────────────────────── your-queue
  {
    id: 'designer-queue-overview-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Comprendre « Ma file »',
    summary:
      '« Ma file » montre vos cas en cours et les cas que vous pouvez prendre. Le cas le plus urgent est toujours en haut.',
    steps: [
      {
        id: 'shift',
        say: 'Regardez l’indicateur en haut. Il affiche « En service » ou « Hors service ».',
        more: 'Vos horaires sont fixés par les administrateurs. Hors service, vous ne pouvez pas prendre de nouveaux cas.',
      },
      {
        id: 'cards',
        say: 'Lisez les trois cartes : « Capacité actuelle », « Dans ma file » et « À risque ».',
        more: '« Capacité actuelle » montre vos cas actifs par rapport à votre limite, par exemple 2 / 3 cas. « À risque » compte les cas avec moins de 25 % du délai restant.',
      },
      {
        id: 'filters',
        say: 'Utilisez les filtres « Délai », « Type de cas » et « Statut » au-dessus de la « File ».',
        more: 'Le statut peut être « Les miens + non attribués », « Attribués à moi » ou « Non attribués (selon mes compétences) ».',
      },
      {
        id: 'columns',
        say: 'Lisez chaque ligne : numéro de cas, type, éléments, délai, « Échéance » et statut.',
        more: 'Le délai est la vitesse payée par le praticien. « Échéance » est le temps restant sur le SLA.',
      },
      {
        id: 'open',
        say: 'Cliquez sur « Ouvrir » pour travailler sur votre cas, ou « Prendre » pour un cas libre.',
      },
      {
        id: 'lists',
        say: 'Faites défiler pour voir « Révisions en attente » et « Renvoyés par le contrôle ».',
        more: '« Révisions en attente » : modifications demandées par le praticien. « Renvoyés par le contrôle » : reprise interne après le contrôle qualité.',
      },
    ],
    tips: [
      'La file est triée par temps restant. À égalité, les cas urgents passent en premier.',
      'La page se met à jour toute seule toutes les 30 secondes.',
      'Par défaut, votre limite est de 3 cas actifs à la fois. Les administrateurs peuvent la changer.',
      'Indicateurs SLA : « Dans les temps », « À risque », « Dépassé » (en retard) et « En pause » (en attente d’informations).',
    ],
    video: true,
  },
  {
    id: 'designer-get-next-case-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Prendre le cas suivant',
    summary: 'Un clic vous donne le cas le plus urgent qui correspond à vos compétences.',
    needs: ['Vous êtes « En service » et sous votre limite de cas.'],
    steps: [
      { id: 'queue', say: 'Ouvrez « Ma file ».' },
      { id: 'next', say: 'Cliquez sur « Prendre le cas suivant ».' },
      {
        id: 'assigned',
        say: 'Le message « Cas suivant attribué » s’affiche et le cas s’ouvre.',
        more: 'Le cas est maintenant à vous et son statut passe à « En conception ».',
      },
    ],
    tips: [
      '« Aucun cas disponible » : aucun cas de la file ne correspond à vos compétences pour le moment. Réessayez plus tard.',
      '« Vous ne pouvez pas prendre de cas pour l’instant » : vous êtes à votre limite ou hors service.',
      '« L’auto-attribution est désactivée » : les opérations attribuent les cas. Demandez-leur un cas.',
    ],
    video: true,
  },
  {
    id: 'designer-claim-case-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Prendre un cas dans la file',
    summary: 'Vous pouvez choisir un cas libre précis qui correspond à vos compétences.',
    needs: ['Vous êtes « En service » et sous votre limite de cas.'],
    steps: [
      { id: 'queue', say: 'Ouvrez « Ma file ».' },
      {
        id: 'filter',
        say: 'Dans le filtre « Statut », choisissez « Non attribués (selon mes compétences) ».',
      },
      { id: 'claim', say: 'Cliquez sur « Prendre » sur le cas voulu.' },
      {
        id: 'done',
        say: 'Le cas s’ouvre tout seul. Il est maintenant à vous.',
      },
    ],
    tips: [
      'Des cas vous arrivent aussi sans clic : attribution automatique selon compétences et charge, ou par les opérations. Vous recevez alors une notification « Nouveau cas ».',
      '« Déjà pris » : un autre designer l’a pris avant vous.',
      '« Hors compétences / capacité » : le cas demande une compétence que vous n’avez pas, ou vous êtes complet.',
    ],
    video: true,
  },

  // ───────────────────────────── designing-a-case
  {
    id: 'designer-workbench-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Le poste de travail du cas',
    summary:
      'Le poste de travail est la page d’un cas. Tout ce qu’il faut pour concevoir, déposer et envoyer le cas s’y trouve.',
    steps: [
      {
        id: 'open',
        say: 'Dans « Ma file », cliquez sur « Ouvrir » sur un cas.',
        more: 'Ouvrir un cas attribué lance la conception. Le statut passe à « En conception ».',
      },
      {
        id: 'privacy',
        say: 'Lisez le bandeau vert : l’identité du patient est masquée et l’accès aux fichiers est enregistré.',
        more: 'Vous voyez seulement le numéro de cas. N’essayez jamais de savoir qui est le patient ou le cabinet.',
      },
      {
        id: 'sla',
        say: 'Regardez l’indicateur SLA en haut. Il montre le temps restant.',
      },
      {
        id: 'timer',
        say: 'Utilisez « Pause » et « Reprendre » sur le « Temps de travail » pendant vos pauses.',
        more: 'Le temps de travail compte vos propres minutes. Il n’arrête pas le délai SLA.',
      },
      {
        id: 'columns',
        say: 'La demande est à gauche, la vue 3D et les notes au milieu, le dépôt à droite.',
      },
      {
        id: 'bottom',
        say: 'Faites défiler pour voir « Historique des versions » et « Échanger avec le praticien ».',
      },
    ],
    tips: [
      'Seul l’indicateur SLA compte pour votre échéance. Mettre le temps de travail en pause ne vous donne pas plus de temps.',
    ],
    video: true,
  },
  {
    id: 'designer-read-brief-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Lire la demande du cas',
    summary: 'La demande explique ce que veut le praticien. Lisez-la en entier avant de commencer.',
    steps: [
      {
        id: 'assignment',
        say: 'Regardez la carte d’attribution. Elle montre « Échéance dans » et « Votre charge ».',
      },
      {
        id: 'comment',
        say: 'Sous « Transmis par le praticien », lisez le « Commentaire du praticien ».',
      },
      {
        id: 'voice',
        say: 'Sous « Notes vocales », cliquez sur « Écouter » pour chaque note.',
      },
      {
        id: 'scans',
        say: 'Sous « Scans », cliquez sur le bouton de téléchargement à côté de chaque fichier.',
        more: 'Ouvrez les scans dans exocad sur votre ordinateur. « Autres pièces jointes » peut contenir des photos ou des radios.',
      },
      {
        id: 'rx',
        say: 'Lisez la carte « Prescription ». Elle indique le matériau, la teinte et les autres choix.',
        more: 'La prescription (Rx) contient les instructions du praticien pour cette restauration.',
      },
      {
        id: 'teeth',
        say: 'Vérifiez le « Schéma dentaire ». Les dents choisies utilisent la numérotation FDI.',
        more: 'Les numéros FDI ont deux chiffres : par exemple, 11 est l’incisive centrale supérieure droite et 36 la première molaire inférieure gauche.',
      },
      {
        id: 'ai',
        say: 'Lisez la carte « Pré-contrôle IA ». Elle est préparée pour vous. Cliquez sur « Régénérer » seulement si les scans ont changé.',
        more: 'Il donne le temps de conception estimé et prévient si les scans ne ressemblent pas au type de cas commandé.',
      },
    ],
    tips: [
      'Le nom du patient et les coordonnées du cabinet ne sont jamais montrés aux designers.',
      'Un point pas clair ? Posez la question dans « Échanger avec le praticien » avant de commencer, pas après.',
    ],
    video: true,
  },
  {
    id: 'designer-scan-viewer-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Voir les scans dans la visionneuse 3D',
    summary: 'Vous pouvez vérifier les scans dans le navigateur avant d’ouvrir exocad.',
    steps: [
      {
        id: 'layers',
        say: 'Dans la vue 3D, affichez « Arcade préparée », « Arcade antagoniste » ou « Enregistrement d’occlusion ».',
      },
      {
        id: 'views',
        say: 'Cliquez sur « Occlusale », « Vestibulaire » ou « Linguale » pour changer de vue.',
      },
      {
        id: 'move',
        say: 'Faites glisser pour tourner le modèle. Utilisez la molette pour zoomer.',
      },
      {
        id: 'pins',
        say: 'Lisez les repères numérotés. Chacun est une note placée par le praticien sur le modèle.',
      },
      {
        id: 'ai-switch',
        say: 'Si vous êtes parti de l’ébauche IA, activez « J’ai utilisé l’ébauche IA comme point de départ ».',
        more: 'Ce choix est enregistré avec votre version. Soyez honnête : cela nous aide à améliorer l’IA.',
      },
    ],
    tips: [
      'La visionneuse affiche les scans STL. Les autres formats sont seulement à télécharger.',
      'Après le dépôt d’une version, le design apparaît aussi comme calque, par exemple « Design v1 ».',
    ],
    video: true,
  },
  {
    id: 'designer-notes-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Ajouter des notes à un cas',
    summary:
      'Les notes gardent une trace sur le cas. Les notes internes restent dans l’équipe. Les notes client vont au cabinet via les opérations.',
    steps: [
      { id: 'find', say: 'Trouvez la carte « Notes » sous la visionneuse 3D.' },
      { id: 'write', say: 'Cliquez dans « Écrire une note… » et tapez votre note.' },
      {
        id: 'visibility',
        say: 'Choisissez « Interne (équipe uniquement) » ou « Visible par le client ».',
      },
      { id: 'add', say: 'Cliquez sur « Ajouter la note ».' },
      {
        id: 'tabs',
        say: 'Utilisez les onglets « Internes » et « Client » pour relire les notes.',
      },
    ],
    tips: [
      'Pour une question rapide au praticien, utilisez plutôt « Échanger avec le praticien ».',
      'Ne mettez jamais de coordonnées dans une note client.',
    ],
    video: true,
  },
  {
    id: 'designer-self-check-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Faire l’autocontrôle',
    summary:
      'L’autocontrôle est votre liste qualité pour ce type de cas. Cochez chaque point obligatoire avant d’envoyer au contrôle.',
    steps: [
      {
        id: 'find',
        say: 'Trouvez la carte « Autocontrôle » à droite. Elle montre combien de points sont faits.',
      },
      {
        id: 'check',
        say: 'Vérifiez votre design dans exocad point par point.',
        more: 'Par exemple : la limite suit la préparation, les contacts proximaux sont présents, l’occlusion est vérifiée avec l’antagoniste, l’épaisseur minimale est respectée, et les fichiers sont nommés et complets.',
      },
      {
        id: 'tick',
        say: 'Cochez un point seulement quand il est vraiment fait.',
        more: 'Les points marqués « (facultatif) » ne sont pas obligatoires pour l’envoi.',
      },
    ],
    tips: [
      'Le QC utilise une liste proche. Si vous cochez un point non fait, le QC refusera la version.',
      'Vos coches sont envoyées avec la version pour que le QC les voie.',
    ],
    video: true,
  },

  // ───────────────────────────── uploading-and-qc
  {
    id: 'designer-exocad-file-names-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Nommer et exporter les fichiers exocad',
    summary:
      'Le dépôt lit les noms des fichiers exocad pour savoir quelle pièce est la couronne, le MPU ou le socle. Le plus simple : déposer le ZIP tel qu’exporté par exocad.',
    steps: [
      {
        id: 'zip',
        say: 'Dans exocad, exportez le cas terminé en un seul ZIP. Ne renommez pas les fichiers.',
        more: 'Le dépôt ouvre le ZIP dans votre navigateur et trouve chaque pièce pour vous.',
      },
      {
        id: 'crown',
        say: 'Gardez « crown_cad » dans le nom de la couronne, par exemple « case -21-crown_cad.stl ».',
        more: 'Le nombre à deux chiffres est le numéro FDI de la dent. Les noms avec crown, coping, bridge, inlay, onlay ou veneer comptent comme restauration.',
      },
      {
        id: 'die',
        say: 'Gardez « modeldie » dans le nom du MPU, par exemple « case -21-modeldie.stl ».',
      },
      {
        id: 'base',
        say: 'Gardez « modelbase » dans le nom du socle, par exemple « case -11-21-modelbase.stl ».',
      },
      {
        id: 'extras',
        say: 'Ajoutez le fichier « .constructionInfo » et l’aperçu exocad « .html ».',
        more: 'Le constructionInfo nous indique les dents. Le HTML permet au praticien de voir le design dans un navigateur.',
      },
      {
        id: 'check',
        say: 'Vérifiez les étiquettes « Couronne », « MPU », « Socle du modèle », « Aperçu HTML exocad », « constructionInfo ».',
      },
    ],
    tips: [
      'Types acceptés : ZIP, STL, PLY, OBJ, 3MF, HTML, constructionInfo et XML.',
      'Les fichiers sont renommés au dépôt avec le numéro de cas, les dents et la pièce, par exemple DF-10020_21_crown.stl. Une version suivante ajoute _2, _3.',
      'Les dents des noms de couronne et du constructionInfo sont comparées au cas. Si elles ne correspondent pas, un avertissement s’affiche.',
      'Chaque version doit contenir au moins un fichier de couronne ou de restauration.',
      'Limites : 1 Go par fichier et 3 Go par cas.',
    ],
    video: true,
  },
  {
    id: 'designer-upload-design-bundle-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Déposer votre design',
    summary:
      'Déposez votre export exocad en un seul ZIP ou en fichiers séparés. Chaque pièce est étiquetée et envoyée à part.',
    needs: ['Votre design exocad terminé, idéalement le ZIP exporté par exocad.'],
    steps: [
      {
        id: 'find',
        say: 'Trouvez la carte « Déposer cette version » à droite du poste de travail.',
      },
      {
        id: 'drop',
        say: 'Faites glisser le ZIP exocad dans la zone, ou cliquez sur « Choisir des fichiers ».',
      },
      {
        id: 'labels',
        say: 'Vérifiez que chaque fichier a la bonne étiquette, comme « Couronne » ou « Socle du modèle ».',
        more: 'Le ZIP est ouvert dans votre navigateur. Le ZIP lui-même est aussi gardé comme « ZIP du design ».',
      },
      {
        id: 'progress',
        say: 'Attendez qu’une coche verte apparaisse sur chaque ligne.',
        more: 'Une ligne en échec a un bouton « Réessayer ». Utilisez « Retirer » pour enlever un mauvais fichier.',
      },
      {
        id: 'teeth',
        say: 'Lisez la vérification des dents. Elle doit dire que les dents correspondent au cas.',
        more: 'S’il manque des dents ou s’il y en a en trop, vérifiez votre export avant l’envoi.',
      },
      {
        id: 'note',
        say: 'Si vous voulez, écrivez une « Note pour cette version ». Le praticien la verra.',
      },
    ],
    tips: [
      'Ajoutez le HTML exocad pour que le praticien puisse voir le design dans un navigateur.',
      'Les fichiers de fabrication restent verrouillés pour le praticien jusqu’à son approbation et son paiement.',
      'Limites : 1 Go par fichier et 3 Go par cas.',
    ],
    video: true,
  },
  {
    id: 'designer-send-to-qc-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Envoyer votre design au contrôle qualité',
    summary:
      'Quand le design est déposé et vérifié, envoyez-le au QC. Une deuxième personne vérifie chaque design avant le praticien.',
    needs: [
      'Tous les points obligatoires de l’autocontrôle sont cochés.',
      'Au moins un fichier de couronne ou de restauration est déposé.',
      'Tous les envois sont terminés.',
    ],
    steps: [
      {
        id: 'read',
        say: 'Lisez la ligne sous « Envoyer au contrôle ». Elle liste ce qui manque encore.',
        more: 'Par exemple : cocher tous les points obligatoires, déposer un fichier de couronne ou attendre la fin des envois.',
      },
      {
        id: 'ready',
        say: 'Quand elle indique « Prêt : le contrôle qualité le vérifie ensuite », cliquez sur « Envoyer au contrôle ».',
      },
      {
        id: 'sent',
        say: 'Le message « Envoyé au contrôle » s’affiche. Le cas passe au contrôle qualité.',
      },
    ],
    tips: [
      'Principe des quatre yeux : le QC est toujours fait par une autre personne. Vous ne contrôlez jamais votre propre design.',
      'Si le QC valide, un aperçu est créé et le praticien reçoit la version.',
      'Si le QC refuse, le cas revient dans « Renvoyés par le contrôle ».',
    ],
    video: true,
  },
  {
    id: 'designer-approval-and-release-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Suivre l’approbation du praticien',
    summary:
      'Après le QC, le praticien examine votre version. Le poste de travail montre où en est la version et quand les fichiers finaux sont transmis.',
    steps: [
      {
        id: 'open',
        say: 'Ouvrez le cas depuis votre notification ou depuis « Ma file ».',
        more: 'Les cas approuvés et payés quittent « Ma file ». Vous pouvez toujours les ouvrir depuis la notification ou le lien du cas.',
      },
      {
        id: 'approval',
        say: 'Lisez la carte « Approbation du praticien ».',
        more: 'Elle indique « Pas encore envoyé au praticien », « En relecture chez le praticien », « Modifications demandées par le praticien » ou « Approuvé par le praticien ».',
      },
      {
        id: 'final',
        say: 'Lisez la carte « Fichiers finaux ». Elle montre si les fichiers sont verrouillés ou transmis.',
        more: '« verrouillée jusqu’au paiement » : le praticien a approuvé mais n’a pas payé. « transmise au praticien » : il peut télécharger les fichiers.',
      },
      {
        id: 'history',
        say: 'Ouvrez « Historique des versions » pour voir chaque version et la réponse du praticien.',
      },
    ],
    tips: ['Vous gagnez sur un cas quand le praticien l’approuve. Voir « Mes revenus ».'],
    video: true,
  },

  // ───────────────────────────── revisions-and-chat
  {
    id: 'designer-ask-clarification-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Demander une précision',
    summary:
      'Si vous ne pouvez pas concevoir le cas sans plus d’informations, posez une question au praticien. Le cas est mis en attente, le délai s’arrête, et il vous revient quand il répond.',
    steps: [
      {
        id: 'open',
        say: 'Sur le poste de travail, cliquez sur « Demander une précision ».',
      },
      {
        id: 'type',
        say: 'Sous « De quoi avez-vous besoin de la part du client ? », écrivez votre question clairement.',
        more: 'Par exemple : le scan antagoniste manque, ou la limite sur la dent 21 n’est pas visible.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer la question ». Le cas est en attente et le délai SLA s’arrête.',
      },
      {
        id: 'hold',
        say: '« En attente du praticien » s’affiche en haut. Le cas reste dans votre file.',
        more: 'Quand le praticien répond, le cas vous revient en conception et le délai repart. Sa réponse est dans le chat.',
      },
      {
        id: 'resume',
        say: 'Vous avez déjà la réponse, par exemple dans le chat ? Cliquez sur « Reprendre la conception ».',
      },
    ],
    tips: [
      'Le cas vous revient toujours, pas à un autre concepteur.',
      'Pour une petite question, utilisez « Échanger avec le praticien ». C’est plus rapide, mais le délai continue.',
    ],
    video: true,
  },
  {
    id: 'designer-chat-with-doctor-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Échanger avec le praticien',
    summary:
      'Chaque cas a un chat avec le praticien. Utilisez-le seulement pour ce cas. Les noms et coordonnées ne sont jamais partagés.',
    steps: [
      {
        id: 'find',
        say: 'Descendez jusqu’à « Échanger avec le praticien », en bas du poste de travail.',
      },
      {
        id: 'write',
        say: 'Cliquez dans « Écrivez au sujet du cas… » et tapez votre message.',
      },
      {
        id: 'image',
        say: 'Pour ajouter une image, cliquez sur « Joindre une image ».',
        more: 'Vous pouvez ajouter jusqu’à 4 images de 10 Mo maximum chacune.',
      },
      { id: 'send', say: 'Cliquez sur « Envoyer » ou appuyez sur Entrée.' },
      {
        id: 'ai',
        say: 'Sous un message du praticien, cliquez sur « Clarifier » ou « Traduire » si besoin.',
        more: '« Clarifier » transforme le message en liste de points. « Traduire » l’affiche dans votre langue. Ils n’apparaissent que si les administrateurs les activent.',
      },
    ],
    tips: [
      'Les numéros de téléphone, e-mails et liens sont masqués automatiquement.',
      'Un message avec des coordonnées n’est pas envoyé. Un avertissement rouge s’affiche avant l’envoi.',
      'Chaque message avec des coordonnées ajoute un avertissement à votre compte. Au bout de 3, les administrateurs sont alertés.',
      'Les administrateurs peuvent lire tous les messages. Les messages ne peuvent pas être supprimés.',
      'Quand un cas est clôturé, le chat est en lecture seule.',
    ],
    video: true,
  },
  {
    id: 'designer-handle-revision-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Faire les modifications demandées par le praticien',
    summary:
      'Quand le praticien demande des modifications, le cas revient comme révision. Vous faites une nouvelle version et la renvoyez au QC.',
    steps: [
      {
        id: 'list',
        say: 'Dans « Ma file », trouvez le cas sous « Révisions en attente » et cliquez sur « Ouvrir ».',
      },
      {
        id: 'approval',
        say: 'La carte « Approbation du praticien » indique « Modifications demandées par le praticien ».',
      },
      {
        id: 'requests',
        say: 'Lisez la carte « Demandes de modification » : commentaire, pièces jointes et repères.',
        more: 'Les repères apparaissent aussi en numéros sur le modèle 3D. La carte indique l’échéance de la révision.',
      },
      {
        id: 'fix',
        say: 'Modifiez le design dans exocad.',
      },
      {
        id: 'upload',
        say: 'Déposez les nouveaux fichiers sous « Déposer cette version ».',
      },
      {
        id: 'check',
        say: 'Cochez à nouveau l’autocontrôle.',
      },
      {
        id: 'send',
        say: 'Cliquez sur « Envoyer au contrôle ». La nouvelle version passe au QC avant le praticien.',
      },
    ],
    tips: [
      'Chaque révision a son propre délai : la moitié du délai initial.',
      'Les anciennes versions restent dans « Historique des versions ». Le praticien voit toujours la plus récente.',
      'Si une modification n’est pas claire, demandez dans « Échanger avec le praticien » avant de commencer.',
    ],
    video: true,
  },
  {
    id: 'designer-fix-qc-return-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Corriger un design renvoyé par le QC',
    summary:
      'Si le QC refuse votre version, le cas revient vers vous. C’est une reprise interne. Le praticien ne la voit pas comme une révision.',
    steps: [
      {
        id: 'list',
        say: 'Dans « Ma file », trouvez le cas sous « Renvoyés par le contrôle » et cliquez sur « Corriger ».',
      },
      {
        id: 'reasons',
        say: 'Lisez la note interne qui commence par « QC failed ». Elle liste les motifs et la note du contrôleur.',
        more: 'Motifs possibles : limite, épaisseur, points de contact, occlusion, erreur de maillage, non-conformité à la prescription, nommage des fichiers.',
      },
      { id: 'fix', say: 'Corrigez le design dans exocad.' },
      {
        id: 'upload',
        say: 'Déposez les fichiers corrigés sous « Déposer cette version ».',
      },
      {
        id: 'send',
        say: 'Cochez l’autocontrôle et cliquez à nouveau sur « Envoyer au contrôle ».',
      },
    ],
    tips: [
      'Vous devez déposer de nouveaux fichiers. La version refusée ne peut pas être renvoyée.',
      'Le délai SLA continue pendant la reprise : corrigez vite.',
    ],
    video: true,
  },

  // ───────────────────────────── qc-reviewers
  {
    id: 'designer-qc-queue-web',
    audience: 'designer',
    platform: 'web',
    section: 'qc-reviewers',
    title: 'La file du contrôle qualité',
    summary:
      'Les contrôleurs vérifient les designs avant le praticien. Votre file liste chaque version en attente de contrôle.',
    steps: [
      {
        id: 'open',
        say: 'Connectez-vous. La page « Contrôle qualité » s’ouvre.',
      },
      {
        id: 'list',
        say: 'Regardez la liste « En attente de contrôle ».',
      },
      {
        id: 'review',
        say: 'Cliquez sur « Contrôler » sur un cas pour commencer.',
      },
    ],
    tips: [
      'Principe des quatre yeux : vous ne contrôlez jamais un cas que vous avez conçu. Laissez-le à un autre contrôleur.',
      'L’identité du patient est masquée. Vous voyez seulement le numéro de cas.',
      'Si un autre contrôleur a déjà pris un cas, vous ne pouvez pas le contrôler.',
    ],
    video: true,
  },
  {
    id: 'designer-qc-review-web',
    audience: 'designer',
    platform: 'web',
    section: 'qc-reviewers',
    title: 'Valider ou refuser un design',
    summary:
      'Vérifiez la version avec la liste de contrôle et la prescription. Validez-la pour l’envoyer au praticien, ou refusez-la avec des motifs clairs pour le designer.',
    steps: [
      {
        id: 'rx',
        say: 'Lisez la carte « Prescription » pour savoir ce que le praticien a commandé.',
      },
      {
        id: 'history',
        say: 'Lisez « Contrôles précédents » pour voir les anciens résultats du QC sur ce cas.',
      },
      {
        id: 'checklist',
        say: 'Lisez la prescription et l’auto-contrôle du concepteur. Dans la « Liste de contrôle », cochez chaque point conforme.',
        more: 'Les points obligatoires non cochés deviennent des motifs de refus.',
      },
      {
        id: 'pass',
        say: 'Si tous les points obligatoires sont conformes, cliquez sur « Valider ».',
        more: 'Le message « Contrôle validé : l’aperçu est en cours de génération » s’affiche. Le praticien reçoit ensuite la version.',
      },
      {
        id: 'reasons',
        say: 'Pour refuser, regardez sous « Décision ». Les points obligatoires non cochés sont déjà choisis comme motifs. Cliquez sur tout autre motif qui s’applique.',
        more: 'Motifs : Limite, Épaisseur, Points de contact, Occlusion, Erreur de maillage, Non-conformité à la prescription, Nommage des fichiers.',
      },
      {
        id: 'note',
        say: 'Écrivez une « Note pour le designer » claire, puis cliquez sur « Refuser ».',
        more: 'Le message « Renvoyé au designer » s’affiche. La note est interne : le praticien ne la voit jamais.',
      },
    ],
    tips: [
      'Un refus demande au moins un motif et une note de 5 caractères ou plus.',
      'Vous pouvez valider seulement si tous les points obligatoires sont cochés.',
      'Soyez précis : indiquez la dent et ce qu’il faut changer.',
    ],
    video: true,
  },

  // ───────────────────────────── earnings
  {
    id: 'designer-earnings-web',
    audience: 'designer',
    platform: 'web',
    section: 'earnings',
    title: 'Voir vos gains',
    summary:
      '« Mes gains » montre ce que vous avez gagné par cas, ce qui attend d’être versé et ce qui est déjà payé.',
    steps: [
      { id: 'open', say: 'Dans le menu de gauche, cliquez sur « Mes revenus ».' },
      {
        id: 'cards',
        say: 'Lisez les cartes : « En attente », « Validés » et « Payés ».',
        more: '« En attente » s’ajoute quand le praticien approuve votre design. « Validés » part au prochain versement. « Payés » est déjà sur votre compte.',
      },
      {
        id: 'ledger',
        say: 'Dans le « Registre », utilisez le filtre « Statut » pour voir un seul type de ligne.',
        more: 'Chaque ligne montre la date, le cas, les crédits et le montant. Les ajustements et annulations apparaissent aussi ici.',
      },
      {
        id: 'month',
        say: 'Sous « Relevé mensuel », choisissez un mois.',
      },
      {
        id: 'pdf',
        say: 'Cliquez sur « PDF » pour télécharger le relevé.',
      },
    ],
    tips: [
      'Les administrateurs marquent les versements comme payés. Si un versement manque, demandez à votre administrateur.',
      'Les relevés suivent les mois calendaires en heure UTC.',
      'Les contrôleurs qualité n’ont pas de page de gains.',
    ],
    video: true,
  },
];
