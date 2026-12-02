// Textes et réglages du site : c'est ici qu'on change le nom, les légendes, le contact.
// Sécurité : le titre et les légendes sont insérés tels quels en HTML (innerHTML dans ui.js, pour garder les <em>).
// N'y mettre que du texte écrit ici à la main, jamais un contenu venu de l'extérieur (URL, formulaire, API) :
// du HTML étranger inséré ainsi pourrait exécuter du code dans la page (faille XSS).
export const SITE = {
  brand: 'Nathan Klieber',

  // adresse en deux morceaux : jamais écrite en entier dans le code ni dans le site compilé
  // (les robots qui ramassent les e-mails cherchent « nom@domaine »). Le lien mailto est assemblé dans ui.js.
  contact: { label: 'Me contacter', user: 'nathan.klieber', domain: 'hotmail.fr' },

  // grand titre de l'accueil (étape 01), affiché à gauche du puits (en haut sur téléphone)
  hero: {
    title: 'Portfolio',            // ex. 'Portfolio projets'
    by: 'by Nathan Klieber',
    subtitle: 'Mes projets tournent sur les écrans de ce puits. Descends les voir.',
  },

  // légendes en bas à gauche pour les étapes 02 à 05 (même ordre que STAGES dans camera-rig.js)
  captions: [
    { title: 'Un mur de projets <em>vivants</em>.', text: 'Sur les écrans, mes projets tournent en boucle.' },
    { title: 'Ça tourne, <em>sans fin</em>.', text: 'Scrolle plus vite : les anneaux accélèrent.' },
    { title: 'Il t’attend, <em>tout en bas</em>.', text: 'Encore un peu : il fait les cent pas au fond du puits.' },
    { title: 'Attrape un <em>écran</em>.', text: 'Clique un de mes projets pour le voir de près. Une question, une opportunité ? Écris-moi.', cta: true },
  ],

  screenEdge: '#4f6dff', // couleur du contour électrique des écrans

  // personnage du fond : n'importe quel modèle .glb (mis automatiquement à la bonne taille, posé au sol)
  character: { src: '/models/perso-mhr.glb', height: 1.8, rotationY: 0 }, // ancien perso : '/models/perso.glb'
};
