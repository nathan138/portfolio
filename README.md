# Portfolio — Nathan Klieber

![Aperçu du portfolio : « Portfolio, by Nathan Klieber » à gauche, le puits d'écrans vu d'en haut à droite](public/og-image.jpg)

Un portfolio en 3D. En scrollant, on descend dans un puits tapissé d'écrans courbes ; sur chacun tourne un de mes
projets. Au fond, un personnage regarde le mur : on clique sur un écran pour voir le projet de près.

**En ligne :** bientôt (Azure Static Web Apps).

## Projets présentés

| Projet | Type | Technos |
|---|---|---|
| Euroleague | Application web (projet de groupe) | Angular 17, Spring Boot, PostgreSQL |
| Nestive | Site vitrine 3D | Three.js, GSAP + ScrollTrigger, Lenis |
| Mousse & Boulon | Jeu vidéo 2D coopératif | Unity 6, C# |
| Notes de frais sous chaos | Workflow agentique IA, résilient aux pannes (projet de groupe) | Python, Semantic Kernel, Qwen (OpenRouter), Pydantic, SQLite, Streamlit |
| f.carrelage | Refonte du site d'un carreleur (démo, 3 langues) | React, TypeScript, Tailwind, React Three Fiber, Node/Express, SQLite, Docker, Caddy |
| Le Géant enchaîné | Scène 3D construite par scripts, rendu réaliste par génération d'image | Blender, Python, génération d'image |

## Comment c'est fait

- **Three.js** : le puits (10 anneaux de 10 écrans) est généré par le code. Un shader dessine les écrans (coins
  arrondis, barre de navigateur, contour lumineux, brume de profondeur) et y lit les vidéos des projets.
- **Caméra pilotée par le scroll** (Lenis) : une courbe entre 5 étapes, une caméra « à l'épaule » pendant la
  descente, et la navigation au clavier.
- **Personnage** : un corps MHR (Meta) habillé par un script Blender (`tools/perso_mhr.py`), puis animé
  entièrement dans le code (marche, regard, pans du manteau en ressort), sans fichier d'animation.
- **Effets** (`postprocessing`) : grain, halo des écrans, flou de profondeur au fond, flou de vitesse au scroll.
  Ils sont téléchargés seulement sur ordinateur.
- **Fluidité** : la qualité se règle toute seule (pixels, ombres, effets) pour garder 60 images/s.
- Textes animés lettre par lettre avec GSAP SplitText ; outillage **Vite**.

## Navigation

- **Descendre** : molette ou glisser ; au clavier, ↓ / ↑, Espace, Page suivante / précédente, Début et Fin
  (une étape par appui).
- **Au fond** : clic sur un écran pour ouvrir la fiche du projet. Dans la fiche, ← / → passe d'un projet à l'autre
  et Échap la referme.

## Lancer en local

```bash
npm install
npm run dev                      # http://localhost:5173
npm run build && npm run preview # le site compilé, avec les en-têtes de sécurité du site en ligne
```

Ajouter un projet :
1. `npm run record -- https://mon-site.fr mon-projet` (ou déposer un enregistrement dans `assets-src/videos/`) ;
2. `npm run videos` (crée la vidéo du mur, la version HD et le poster) ;
3. ajouter le projet dans `src/content/projects.js`, avec le même slug.

Les textes (titre, légendes, contact) sont dans `src/content/site.js`.

## Mise en ligne (Azure Static Web Apps)

Le workflow `.github/workflows/deploy.yml` compile le site à chaque push sur `main`. Il le déploie dès que le jeton
Azure est enregistré dans GitHub :

1. Portail Azure → créer une **Static Web App**, plan **Free**, source de déploiement **Other**.
2. Dans la ressource : **Manage deployment token** → copier le jeton.
3. Sur GitHub : **Settings → Secrets and variables → Actions → New repository secret**, nom
   `AZURE_STATIC_WEB_APPS_API_TOKEN`, valeur = le jeton.
4. **Actions → Build et déploiement → Run workflow** (ou un simple push sur `main`).
5. Une fois l'adresse connue, ajouter `og:url` et `og:image` (adresse complète de `/og-image.jpg`) dans
   `index.html`, pour l'aperçu des liens partagés.

La configuration du site en ligne (en-têtes de sécurité, cache, types de fichiers) est dans
`public/staticwebapp.config.json`.

## Sécurité

- Site 100 % statique : pas de serveur, pas de base de données, pas de formulaire, aucun service tiers (polices et
  bibliothèques hébergées avec le site).
- En-têtes : Content-Security-Policy stricte (scripts du site uniquement), anti-iframe (`frame-ancestors 'none'`,
  `X-Frame-Options`), `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy`.
- Aucun secret dans le dépôt : le jeton de déploiement Azure vit uniquement dans les secrets GitHub.
- Workflow en lecture seule, actions épinglées sur un commit précis, `npm ci --ignore-scripts`. Pas de déclencheur
  `pull_request`, donc rien ne peut être déployé depuis un fork.
- L'adresse e-mail n'est écrite nulle part en entier : elle est assemblée dans le navigateur.

## Crédits

- Personnage : modèle **MHR** de Meta, licence Apache-2.0 (copie dans `public/models/perso-mhr.LICENSE.txt`),
  habillé et animé pour ce site.
- Police **Instrument Serif** (SIL Open Font License 1.1, via Fontsource).
- **three.js** (MIT), **postprocessing** (Zlib), **GSAP** (licence standard sans frais), **Lenis** (MIT).
