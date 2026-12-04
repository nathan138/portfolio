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
    description: 'Le site d\'une marque imaginaire de maison connectée, pensé comme un film : en scrollant, on passe '
      + '24 heures dans la maison, du matin jusqu\'à l\'aube, pendant que la caméra tourne autour d\'une maison 3D '
      + 'entièrement générée par le code. Three.js, GSAP + ScrollTrigger, Lenis.',
    accent: '#ff8a3d',
  },
  {
    slug: 'mousse-et-boulon',
    title: 'Mousse & Boulon',
    kind: 'Jeu vidéo 2D',
    description: 'Un jeu de plateforme-puzzle coopératif, à deux sur le même écran : Mousse, un esprit végétal que '
      + 'l\'huile étouffe, et Boulon, un petit robot que l\'eau fait rouiller. Aucun ne peut finir un niveau seul. '
      + 'Six niveaux, chrono et classement ; pixel art et sons entièrement générés par le code. Unity 6, C#.',
    accent: '#8ccf4d',
  },
  {
    slug: 'notes-de-frais',            // vidéo : présentation en motion design (Remotion)
    title: 'Notes de frais sous chaos',
    kind: 'Workflow agentique IA',
    description: 'Un pipeline où un LLM lit des notes de frais écrites en texte libre, puis déclenche un virement et '
      + 'un e-mail. Il survit aux crashs, aux doubles livraisons et aux pannes réseau sans jamais payer deux fois : '
      + 'sur 347 pannes injectées, 0 effet en double avec ses protections, 94 sans. Projet de groupe en IA générative : '
      + 'Python, Semantic Kernel (Qwen), Pydantic, SQLite. La vidéo est une présentation du projet en motion design.',
    accent: '#f5c04a',
  },
  {
    slug: 'fcarrelage',
    title: 'f.carrelage',
    kind: 'Refonte de site vitrine',
    description: 'La refonte complète du site d\'un carreleur lausannois, qui n\'avait que deux pages en tableaux, '
      + 'sans photos ni version mobile. En ouverture, une pièce 3D générée par le code où des lames de grès se posent '
      + 'une à une dans la lumière du soir ; puis réalisations, services, méthode, zone d\'intervention, avis, et un '
      + 'devis avec envoi de photos et anti-spam invisible, en français, anglais et allemand. React, TypeScript, '
      + 'Tailwind, React Three Fiber ; API Node/Express + SQLite, Docker et Caddy. Démo : coordonnées et avis fictifs.',
    accent: '#c4562f',
  },
  {
    slug: 'donjon',                    // vidéo : la maquette grise bascule dans le rendu réaliste (génération d'image)
    title: 'Le Géant enchaîné',
    kind: 'Scène 3D réaliste',
    description: 'Un géant de pierre de 45 m, enchaîné dans un temple khmer en ruine. Toute la scène est construite '
      + 'dans Blender par des scripts Python, et le géant part d\'un corps humain changé en pierre. La vidéo traverse '
      + 'la maquette grise, puis bascule dans le rendu réaliste, obtenu par génération d\'image.',
    accent: '#5fa89a',
  },
];

export const MIN_SCREENS = 9;
