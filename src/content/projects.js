// Tes projets : un objet = un projet affiché sur les écrans du puits.
//
// Pour ajouter un projet :
//   1. npm run record -- https://ton-site.fr mon-projet   (ou dépose un enregistrement dans assets-src/videos/)
//   2. npm run videos                                     (crée public/videos/mon-projet.mp4, -hd.mp4, .webp)
//   3. ajoute un objet ci-dessous avec le même slug
//
// Sans vidéo, l'écran affiche le titre du projet en attendant.
// Tant qu'il y a moins de MIN_SCREENS projets, des faux sites de démo complètent le mur.
export const PROJECTS = [
  {
    slug: 'euroleague',                // nom des fichiers vidéo (public/videos/euroleague*.mp4)
    title: 'Euroleague',               // nom affiché
    kind: 'Application web',           // catégorie
    year: 2026,
    description: 'Une mini-EuroLeague de basket : 5 clubs, 70 joueurs, calendrier, classements, feuilles de match '
      + 'et statistiques, avec la simulation des journées à venir. Projet de groupe : front Angular 17, '
      + 'API Spring Boot + PostgreSQL.',
    // url: 'https://…',               // lien « Voir le projet » (masqué tant qu'il n'y en a pas)
    accent: '#f96a00',                 // couleur de l'écran d'attente si la vidéo manque (optionnel)
  },
  {
    slug: 'nestive',
    title: 'Nestive',
    kind: 'Site vitrine 3D',
    year: 2026,
    description: 'Le site d\'une marque imaginaire de maison connectée, pensé comme un film : en scrollant, on passe '
      + '24 heures dans la maison, du matin jusqu\'à l\'aube, pendant que la caméra tourne autour d\'une maison 3D '
      + 'entièrement générée par le code. Three.js, GSAP + ScrollTrigger, Lenis.',
    accent: '#ff8a3d',
  },
  {
    slug: 'mousse-et-boulon',
    title: 'Mousse & Boulon',
    kind: 'Jeu vidéo 2D',
    year: 2026,
    description: 'Un jeu de plateforme-puzzle coopératif, à deux sur le même écran : Mousse, un esprit végétal que '
      + 'l\'huile étouffe, et Boulon, un petit robot que l\'eau fait rouiller. Aucun ne peut finir un niveau seul. '
      + 'Six niveaux, chrono et classement ; pixel art et sons entièrement générés par le code. Unity 6, C#.',
    accent: '#8ccf4d',
  },
];

export const MIN_SCREENS = 9;
