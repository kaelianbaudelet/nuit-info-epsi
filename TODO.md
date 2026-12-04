# Contexte
Nous participons à la Nuit de l'Info 2026 (hackathon d'une nuit, ~10 h de dev, équipe de plusieurs devs).
Sujet : é Le musée des réussites de l'Humanité (2006 → 2046) é. Nous revenons d'un voyage en 2046 et
créons un musée pour exposer les inventions, découvertes et innovations de ces 40 ans. Le musée doit
être ouvert et ACCESSIBLE au plus grand nombre (critère du jury).

# Objectif
Un site web : une visite 3D d'un grand musée, à la première personne, avec un rendu de JEU VIDÉO
stylisé (pas photoréaliste). Le joueur se déplace librement dans plusieurs salles reliées entre elles,
voit des œuvres encadrées au mur et des objets sur des présentoirs, et peut s'approcher d'une œuvre
pour lire sa fiche. Le visiteur doit avoir la sensation d'être dans un vrai musée.

- Le backend permet le stockage des oeuvres dynamique (et accueilera plus tard un multijours, stockage d'un score et autres.)

# Stack imposée
- Monorepo pnpm workspaces Turbo Repo, TypeScript strict partout.
  - apps/web : React + Vite + three.js via @react-three/fiber et @react-three/drei ou meilleur lib 3d si existant
  - apps/api : NestJS + Zod (zod ets natif dans nestJS) pour valider les entrées et les sorties (ORM Prisma)
  - packages/shared : schémas Zod + types partagés entre le front et le back (source unique de vérité)
- Collisions : @react-three/rapier (corps statiques pour les murs, capsule pour le joueur), ou des
  collisions AABB maison si plus simple.
- Pas de modèles 3D lourds : toute la géométrie est faite de primitives (box, plane, cylinder). (mais doit avoir sufisament de poligones et etre agreable visuellement)
  Par exemple Textures CC0 légères (parquet, plâtre) venant de ambientCG ou Poly Haven, 1K maximum.

# Direction artistique (très important)
- Murs : plâtre blanc cassé ou gris très clair, plinthe sombre en bas, corniche simple en haut.
  Chaque salle a un mur d'accent coloré selon son thème.
- Sol : parquet en bois clair (texture répétée, légèrement brillante).
- Plafond blanc avec des rails de spots.
- Éclairage : une lumière ambiante douce + une lumière hémisphérique, et UN SPOT DIRIGÉ SUR CHAQUE
  ŒUVRE (c'est ce qui donne l'effet musée). Ombres douces limitées pour garder les performances.
- Cadres : moulure dorée ou noire autour de la toile, avec un cartel (petite plaque) à côté :
  titre, année, auteur.
- Présentoirs : socle blanc avec une vitrine en verre (matériau transparent), un objet low-poly
  dedans qui tourne lentement.
- Cordons de sécurité (petits poteaux et corde) devant les œuvres phares. (pas toutes)
- Bancs au centre des grandes salles.

# Plan du musée
1. Hall d'entrée (point de départ) : une grande porte ouverte derrière le joueur donne sur un FOND
   NOIR TOTAL (le vide = l'extérieur / le voyage dans le temps). Panneau de bienvenue au mur
   (« Musée des réussites de l'Humanité 2006 – 2046 »), comptoir d'accueil, plan du musée.
2. Grand hall central qui dessert les salles thématiques par des embrasures de portes, chacune
   surmontée de son nom :
   - Santé & Médecine
   - Espace & Astronomie
   - Énergie & Climat
   - Numérique & IA
   - Société & Solidarité
   - Le Futur (2026 – 2046), plus sombre et néon, pour les inventions « vues dans le futur »
3. Chaque salle : de 4 à 8 cadres et de 1 à 3 présentoirs. Les salles sont de tailles différentes
   et certaines sont reliées entre elles, pour que la visite ne soit pas linéaire.
4. Depuis les grandes salles, on doit APERCEVOIR les œuvres des autres salles par les ouvertures
   (perspective, profondeur).

TOUT le plan est généré à partir de données (rooms + exhibits en JSON servis par l'API) : on ajoute
une salle ou une œuvre sans toucher au code 3D.

# Contrôles et interaction
- Desktop : WASD / ZQSD (détecter AZERTY ou proposer les deux), souris pour regarder
  (PointerLockControls), Shift pour courir.
- Écran d'accueil « Cliquer pour entrer » qui active le pointer lock. Échap rend la souris et ouvre
  un menu pause.
- Hauteur des yeux à environ 1,65 m, léger balancement de la tête en marchant (désactivable).
- Le joueur ne traverse pas les murs.
- Quand on regarde une œuvre à moins de 2,5 m : un indicateur « E – Examiner » s'affiche. E ouvre
  un panneau 2D par-dessus la scène (HTML, pas en 3D) avec l'image en grand, le titre, l'année,
  l'inventeur / l'équipe, la description et « Pourquoi c'est important ».
- HUD : point de visée au centre, nom de la salle qui s'affiche en fondu à chaque entrée,
  mini-carte en haut à droite avec la position du joueur.

# Accessibilité (obligatoire, c'est jugé)
- accessible au clavier et au lecteur d'écran
- Respect de prefers-reduced-motion (pas de balancement de tête, pas de rotation automatique).
- Textes alternatifs sur toutes les images, contrastes AA, taille de texte réglable dans les fiches.
- Paramètres : sensibilité de la souris, inversion de l'axe Y, qualité graphique (basse / haute).

# Modèle de données (packages/shared, schémas Zod)
- Room : id, slug, name, theme, accentColor, position {x,z}, size {w,d,h},
  doors[{ wall: 'N'|'S'|'E'|'W', offset, width, to: roomId }]
- Exhibit : id, roomId, kind: 'frame'|'pedestal', title, year, author, description, whyItMatters,
  imageUrl, imageAlt, wall: 'N'|'S'|'E'|'W' (pour les cadres), offset, heightOnWall,
  size {w,h}, featured: boolean
- Exporter les types TypeScript avec z.infer, et les utiliser à la fois côté API et côté front.

# API NestJS
- GET /api/rooms → Room[]
- GET /api/rooms/:slug → Room avec ses exhibits
- GET /api/exhibits?roomId= → Exhibit[]
- GET /api/exhibits/:id → Exhibit
- Données dans des fichiers JSON (seed) validés par Zod au démarrage. Pas de base de données pour
  la V1.
- CORS configuré pour le front Vite. Swagger exposé sur /api/docs.

# Contenu
- Préparer au moins 30 œuvres réalistes, réparties dans les salles, sur des réussites réelles de
  2006 à 2026 (exemples : iPhone 2007, découverte du boson de Higgs 2012, CRISPR-Cas9 2012, première
  image d'un trou noir 2019, vaccins à ARNm 2020, télescope James Webb 2021, AlphaFold, ChatGPT 2022,
  fusion nucléaire NIF 2022…), plus des inventions imaginaires crédibles pour 2026-2046 dans la
  salle « Le Futur ».
- En attendant les vraies images : générer les toiles en CanvasTexture (fond coloré + titre + année
  + pictogramme), pour que tout s'affiche sans asset externe. Images définitives : seulement du
  domaine public ou sous licence libre, avec le crédit dans la fiche.

# Performances
- 60 fps minimum sur un portable milieu de gamme. Instancing pour les éléments répétés (spots, cadres,
  poteaux), textures compressées, suspense/lazy loading des textures d'œuvres par salle, qualité
  basse = pas d'ombres.

# Architecture front attendue
- components/scene : Museum (génère les salles depuis les données), Room, Wall (avec découpe des
  portes), Floor, Ceiling, Frame, Pedestal, Bench, Lighting
- components/player : Player (capsule + contrôles), useInteraction (raycast vers les œuvres)
- components/ui : StartScreen, HUD, Minimap, ExhibitPanel, PauseMenu, Settings
- pages/accessible : visite 2D
- state : Zustand (salle courante, œuvre ouverte, paramètres)
- data : client API typé avec les schémas partagés + TanStack Query

# Ordre de livraison (avancer étape par étape, chaque étape doit tourner avant la suivante)
1. Monorepo + schémas partagés + API qui renvoie les données seed.
2. Une salle en dur : sol en parquet, murs, plafond, lumière, déplacement à la première personne
   avec collisions.
3. Génération des salles et des portes à partir des données, hall d'entrée avec fond noir.
4. Cadres et présentoirs placés depuis les données, avec spots et cartels.
5. Interaction « E – Examiner » + panneau de fiche.
6. HUD, nom de salle, mini-carte, menu pause, paramètres.
7. Mode visite 2D accessible.
8. Finitions : ambiance, brouillard, bancs, cordons, son d'ambiance léger (optionnel).

# Contraintes
- Code propre, typé, composants courts, aucune dépendance inutile.
- Donne-moi les commandes pour lancer le projet en local (pnpm dev lance le front et l'API) et un
  README court.
- Prévoir dès le début que le site sera étendu plus tard avec des mini-jeux (par exemple un
  casse-briques dans une salle) et un serveur MCP qui réutilise l'API : garder l'API et les données
  bien séparées de l'affichage.
- Prevois un docker-compose pour tout.
- Prevois aussi que des elements pourrosn etre détruits (pas pour toute de suiet mais le moteur de rendu dois prévoir qu'on peu casser des objets pour plus tard)

Realise pour le moment un truc focntionnel tres simple pas besoin d'un truc ultra poussé, je veux un truc ultra fonctionnel surtout.