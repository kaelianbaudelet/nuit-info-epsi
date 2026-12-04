<p align="center">
  <img src="docs/banniere.png" alt="Logos de l'EPSI, l'école d'ingénierie informatique, et de la Nuit de l'Info 2026, 20e édition" width="100%">
</p>

<p align="center">
  <img src="docs/logo.png" alt="Le musée des réussites de l'Humanité, 2006 – 2046" width="360">
</p>

<p align="center">
  <strong>2006 → 2046</strong> · Une visite en 3D à la première personne, directement dans le navigateur.<br>
  Projet réalisé en une nuit pour la <strong>Nuit de l'Info 2026</strong>.
</p>

<p align="center">
  <a href="https://projet-nuit-info.kaelian.dev/"><strong>Jouer maintenant : projet-nuit-info.kaelian.dev</strong></a>
</p>

<p align="center">
  <img src="docs/screenshots/01-menu.jpg" alt="Menu principal du jeu, devant le grand hall du musée en 3D" width="860">
</p>

---

## Sommaire

- [Le projet en bref](#le-projet-en-bref)
- [Fonctionnalités principales](#fonctionnalités-principales)
  - [Visiter le musée et examiner les œuvres](#visiter-le-musée-et-examiner-les-œuvres)
  - [Tux, la mascotte](#tux-la-mascotte)
  - [Le mode défoulement (Destruction du musée)](#le-mode-défoulement-destruction-du-musée)
  - [Comptes et classement](#comptes-et-classement)
  - [Un secret dans le musée](#un-secret-dans-le-musée)
- [Nos rendus](#nos-rendus)
- [Comment nous avons travaillé](#comment-nous-avons-travaillé)
- [L'équipe](#léquipe)
- [Crédits et outils](#crédits-et-outils)
- [Accessibilité](#accessibilité)
- [Commandes](#commandes)
- [Lancer le projet](#lancer-le-projet)
- [Architecture technique](#architecture-technique)

## Le projet en bref

Pour la Nuit de l'Info 2026, parmi les trois sujets proposés, nous avons choisi le **sujet du musée** : « Le musée des réussites de l'Humanité ». Nous y avons ajouté **cinq défis** (détaillés plus bas).

Notre idée était de **mêler le sujet sérieux au côté amusant du défi Casse-site**. Le visiteur commence par une vraie visite : il découvre plus de 50 avancées qui ont marqué l'Humanité, des vaccins aux fusées réutilisables, et il lit leur histoire. Mais en parlant plusieurs fois à Tux, il finit par apprendre qu'il se trouve dans un musée fictif… Tux lui propose alors de s'amuser un peu en relevant un défi : casser un maximum d'œuvres et obtenir le meilleur score en 60 secondes.

Tout est parti d'un délire d'équipe : « et si on pouvait détruire le musée, avec plein de petits secrets cachés partout ? ».

## Fonctionnalités principales

### Visiter le musée et examiner les œuvres

- **Un vrai musée en 3D**, à parcourir à la première personne, dans un style cartoon et cel-shading. Il compte plusieurs salles à thème (santé, espace, numérique, environnement, le Futur…) avec leurs bancs, leurs plantes, leurs projecteurs et un mur de couleur par salle.
- **Plus de 50 œuvres** : de vraies réussites de 2006 à 2026, puis des inventions imaginées pour 2026–2046 dans la salle « Le Futur ». Chaque photo est une image libre de droits venant de Wikimedia Commons, avec son crédit.
- **Fiche détaillée de chaque œuvre.** On s'approche, on vise l'œuvre, puis **E – Examiner** ouvre sa fiche : date, description, pourquoi c'est important, image en grand et crédit.
- **Des visiteurs vivants** se promènent, s'arrêtent devant les œuvres et discutent avec vous. Chacun a son caractère et plus de 25 répliques. Écoutez-les bien : certains ont remarqué quelque chose d'étrange…

<table>
  <tr>
    <td><img src="docs/screenshots/04-hall.jpg" alt="Le grand hall du musée, avec ses portes vers les salles à thème"></td>
    <td><img src="docs/screenshots/05-espace.jpg" alt="La salle Espace et Astronomie, mur d'accent bleu, tableaux éclairés et présentoir"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/06-energie.jpg" alt="La salle Énergie et Climat, mur d'accent orange"></td>
    <td><img src="docs/screenshots/07-numerique.jpg" alt="La salle Numérique et IA, mur d'accent bleu canard"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/08-futur.jpg" alt="La salle Le Futur, plus sombre, avec néons violets et présentoirs vitrés"></td>
    <td><img src="docs/screenshots/09-fiche.jpg" alt="Fiche détaillée du télescope spatial James Webb : image, date, description, bouton pour demander une anecdote à Tux"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/10-visiteur.jpg" alt="Margaux, une visiteuse, discute avec le joueur dans une bulle de dialogue" width="49%"></td>
  </tr>
</table>

### Tux, la mascotte

- Tux, le célèbre manchot de Linux, vous accueille dans le hall. Il se tourne vers vous quand vous approchez et **vient vous chercher** pour vous parler.
- **Demander une anecdote à Tux** : après une **première conversation** avec lui, un nouveau bouton apparaît sur chaque fiche d'œuvre. Tux y raconte une anecdote sur l'œuvre.
- C'est aussi Tux qui **déverrouille le mode défoulement**.

<table>
  <tr>
    <td><img src="docs/screenshots/02-tux.jpg" alt="Tux, le manchot mascotte, attend le visiteur dans le grand hall"></td>
    <td><img src="docs/screenshots/03-tux-dialogue.jpg" alt="Conversation avec Tux dans une boîte de dialogue"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/21-tux-anecdote.jpg" alt="Tux est venu jusqu'au visiteur pour raconter une anecdote sur le smartphone tactile" width="49%"></td>
  </tr>
</table>

### Le mode défoulement (Destruction du musée)

Le mode défoulement se débloque **après une première conversation avec Tux** : il est proposé **à partir de la deuxième conversation**. Tux vous confie alors son bazooka :

- **60 secondes** pour détruire un maximum d'œuvres (100 points) et d'objets du décor (40 points) au bazooka ;
- des **combos** : un missile qui casse plusieurs choses d'un coup multiplie les points (×1,5, ×2, ×2,5…) ;
- des tableaux qui volent en éclats aux couleurs de leurs pixels, de la fumée, des débris qui rebondissent, des impacts sur les murs et des « +100 » qui s'envolent ;
- en fin de partie, un **récapitulatif** (score, statistiques, meilleur combo) et votre **place au classement général**. Le musée est ensuite remis à neuf ;
- pour les parties suivantes, Tux vous propose directement de « vous défouler à nouveau ».

Par choix éthique, les visiteurs **quittent le musée pendant la partie** : on casse des œuvres, jamais des gens. Ils reviennent ensuite.

<table>
  <tr>
    <td><img src="docs/screenshots/11-regles.jpg" alt="Fenêtre des règles du mini-jeu Destruction du musée, avec les boutons Commencer et Plus tard"></td>
    <td><img src="docs/screenshots/12-destruction.jpg" alt="Un tableau vole en éclats sous un tir de bazooka, +100 points, chrono et score en haut de l'écran"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/13-explosion.jpg" alt="Explosion et débris au moment de l'impact sur une œuvre"></td>
    <td><img src="docs/screenshots/22-combo.jpg" alt="Un seul missile casse deux objets : bandeau COMBO ×1,5, 2 cassés, +210 points"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/14-fin.jpg" alt="Récapitulatif de fin de partie : score total, statistiques et classement général" width="49%"></td>
  </tr>
</table>

### Comptes et classement

À l'entrée, vous créez votre compte (pseudo et mot de passe, e-mail facultatif). Vos scores y sont enregistrés et un **classement général** est accessible depuis le menu principal.

<table>
  <tr>
    <td><img src="docs/screenshots/15-connexion.jpg" alt="Écran de connexion : onglets Connexion et Créer un compte, champs pseudo ou e-mail et mot de passe"></td>
    <td><img src="docs/screenshots/17-classement.jpg" alt="Le classement général dans le menu principal"></td>
  </tr>
</table>

### Un secret dans le musée

Une œuvre **n'a rien à faire là**. Elle ne colle ni à l'époque ni au thème du musée. C'est justement l'objet de l'un de nos défis, **Bug dans la matrice** : glisser dans le musée une anomalie volontaire, à découvrir par le joueur. Les visiteurs en parlent à demi-mot… Saurez-vous la retrouver ? Indice : elle est quelque part sur cette image.

<p align="center">
  <img src="docs/screenshots/20-secret.jpg" alt="Une salle du musée avec plusieurs tableaux éclairés sur ses murs : l'un d'eux n'a rien à faire là" width="860">
</p>

## Nos rendus

### Le sujet

Parmi les [trois sujets obligatoires proposés](https://www.nuitdelinfo.com/defis/01a23cfd-1416-712c-9e3a-658213c312ef), nous avons choisi **Le musée des réussites de l'Humanité** ([lire le sujet en PDF](https://www.nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-1-Musee-2026.pdf)).

### Les défis relevés

| Défi | Ce que nous avons fait |
| --- | --- |
| **[Bug dans la matrice](https://www.nuitdelinfo.com/defis/01a1d3ab-7a58-72c4-8e3b-b460b18865f6)** | Une œuvre qui n'entre pas dans l'air du temps du musée s'est glissée parmi les autres. Les visiteurs s'en étonnent et donnent des indices pour la retrouver. |
| **[Casse-site](https://www.nuitdelinfo.com/defis/01a21886-6d95-7ee9-972f-0a2a1b2b027d)** | La destruction du musée : un mini-jeu de 60 secondes au bazooka, avec combos, effets d'explosion et remise à neuf du musée. |
| **[Dédale emagresal of ze night](https://www.nuitdelinfo.com/defis/01a1d3ab-7a58-7ab0-8e3b-b460bc3352e1)** | Un système de score et un classement général, avec création de compte obligatoire à l'entrée. |
| **[Faire revenir une mascotte d'antan](https://www.nuitdelinfo.com/defis/01a21535-bf5f-7f01-a633-6e0c4f96e38a)** | Tux, le pingouin de Linux, revient en mascotte 3D animée. Il accueille, discute, se déplace et raconte des anecdotes. |
| **[Le pingouin prend la page !](https://www.nuitdelinfo.com/defis/01a23610-d89d-7a23-9c3b-57ec4a00a326)** | Tux est au cœur du site : c'est en lui parlant qu'on débloque les anecdotes et qu'on accède au mini-jeu. |

## Comment nous avons travaillé

1. **Le choix du sujet.** Nous nous sommes d'abord posés en équipe pour choisir le sujet.
2. **L'exploration des défis.** Chacun a ensuite parcouru de son côté les défis possibles.
3. **Le brainstorm.** Comment traiter le sujet sérieusement tout en gardant une bonne part de fun ? Nous avons retenu les meilleures idées (visite en 3D, mini-jeu, histoire avec la mascotte…) et choisi nos défis au même moment.
4. **La répartition des tâches.** Selon ce que chacun aime faire :
   - **Kaelian** : la partie 3D et le développement du jeu ;
   - **Thomas** : un coup de main sur l'organisation du projet ;
   - **Léo** : toutes les musiques et tous les effets sonores ;
   - **Rémi** : les histoires, les dialogues, et le bon déroulement du projet en équipe ;
   - la création des modèles 3D et l'hébergement web ont aussi été répartis dans l'équipe.

### Comment nous l'avons vécu

Nous avons réalisé ce projet avec beaucoup d'amusement et de dépassement de soi. Chacun a travaillé sur ce qu'il aime : la musique, la 3D, l'écriture ou la gestion d'équipe, et tout le monde y a pris du plaisir.

Nous n'avons pas eu le temps de tout intégrer. Plusieurs idées rigolotes sont revenues tout au long de la nuit sans pouvoir être réalisées : un plot twist, un screamer, d'autres easter eggs, une photo de l'équipe cachée dans le musée… Mais nous avons réussi à produire l'ensemble de ce que nous souhaitions.

## L'équipe

| | Rôle |
| --- | --- |
| **Rémi** | Histoires et dialogues, gestion du projet |
| **Kaelian** | 3D et développement |
| **Thomas** | Aide à l'organisation du projet |
| **Léo** | Musiques et effets sonores |

## Crédits et outils

- **Sons et musiques : 100 % faits maison, sans IA.** Léo a composé et réalisé tous les sons du jeu : la musique du menu, la musique principale de la visite, la musique du mini-jeu et les effets sonores. La musique est **dynamique** : elle change selon la situation. La musique du menu accompagne les menus et la pause, la musique principale accompagne la visite, et dès que le mode défoulement démarre, elle bascule sur la musique du mini-jeu, puis revient à la visite à la fin de la partie. Chaque changement se fait avec une transition façon DJ (fondu enchaîné et balayage de filtre).
- **Modèles 3D des personnages** (le visiteur, les 8 promeneurs et Tux) : générés avec **Meshy AI**, puis riggés et animés avec Mixamo. Le reste du musée (murs, cadres, bancs, plantes, lampes…) est construit à la main en code, à partir de formes simples.
- **Images des œuvres** : photos libres de droits (domaine public, CC0, CC BY, CC BY-SA) issues de **Wikimedia Commons**. L'auteur et la licence sont affichés sur chaque fiche.
- **Développement** : ce projet a été réalisé **avec l'aide de Claude** (Anthropic), assistant de programmation.

## Accessibilité

L'accessibilité faisait partie de nos priorités :

- jeu et menus **entièrement jouables au clavier** (ZQSD ou WASD, flèches, Entrée, Échap) ;
- **lecteurs d'écran** : annonces de la salle et de l'œuvre visée, dialogues lus, textes alternatifs sur toutes les images ;
- **contrastes AA**, taille du texte des fiches réglable ;
- respect de **`prefers-reduced-motion`** : pas de balancement de caméra, pas de tremblement, texte des dialogues affiché d'un coup ;
- réglages : sensibilité de la souris, inversion de l'axe Y, qualité graphique, volumes de la musique et des effets, réduction des animations, taille du texte.

<table>
  <tr>
    <td><img src="docs/screenshots/16-parametres.jpg" alt="Menu Paramètres : sensibilité de la souris, inversion de l'axe, volumes, qualité graphique, balancement de la tête, réduction des animations, taille du texte des fiches"></td>
    <td><img src="docs/screenshots/18-commandes.jpg" alt="Menu Commandes listant les touches du jeu"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/19-pause.jpg" alt="Menu pause : Reprendre, Paramètres, Commandes, Menu principal" width="49%"></td>
  </tr>
</table>

## Commandes

| Action | Touche |
| --- | --- |
| Se déplacer | ZQSD (AZERTY) ou WASD (QWERTY), flèches |
| Courir / sauter | Maj / Espace |
| Examiner une œuvre, parler | **E** (ou clic) |
| Tirer (mini-jeu) | Clic gauche ou **F** |
| Pause et paramètres | Échap |

---

## Lancer le projet

En ligne, rien à installer : **https://projet-nuit-info.kaelian.dev/**

### Avec Docker

```bash
docker compose up -d --build    # tout sur http://localhost:8090 (WEB_PORT=xxxx pour changer)
```

Les comptes et les scores sont conservés dans le volume Docker `musee-db`.

### En développement

Prérequis : Node 22+, pnpm.

```bash
pnpm install
pnpm dev          # front sur http://localhost:5173, API sur http://localhost:3333/api
```

La documentation de l'API (Swagger) est sur http://localhost:3333/api/docs.

## Architecture technique

Le projet est un **monorepo TypeScript** (mode `strict` partout, modules ESM) avec trois paquets : le front, l'API et des schémas partagés.

```
apps/web         front React + scène 3D (react-three-fiber)
apps/api         API NestJS (contenu du musée, comptes, scores)
packages/shared  schémas Zod et types communs aux deux
tools/           scripts de conversion des modèles 3D (FBX vers GLB)
```

### Stack et bibliothèques

| Domaine | Technologies |
| --- | --- |
| **Monorepo** | pnpm workspaces, Turborepo, TypeScript 5.9 |
| **Front** | React 19, Vite 8 |
| **3D** | three.js 0.187, @react-three/fiber 9 |
| **État et données** | Zustand 5 (état du jeu), TanStack Query 5 (appels à l'API) |
| **API** | NestJS 12 (Express), Swagger (@nestjs/swagger) pour la documentation |
| **Validation** | Zod 4 : les mêmes schémas valident les entrées et les sorties de l'API et typent le front |
| **Base de données** | SQLite via `node:sqlite`, le module intégré à Node 22 (aucun ORM, aucune dépendance) |
| **Sécurité des comptes** | mots de passe hachés avec scrypt et sel (`node:crypto`), comparaison à temps constant, session dans un cookie HttpOnly |
| **Son** | Web Audio API (boucles sans blanc, transitions façon DJ) |
| **Modèles 3D** | Meshy AI (personnages), Mixamo (rig et animations), glTF-Transform (conversion et optimisation des GLB) |
| **Déploiement** | Docker (build multi-étapes), docker compose, Nginx (sert le front et relaie `/api` vers l'API) |

Volontairement, nous avons gardé très peu de dépendances : pas de moteur physique, pas de bibliothèque d'interface, pas de police externe.

### Choix techniques

- **Musée piloté par les données** : salles, portes, œuvres et dialogues sont décrits dans des fichiers JSON (`apps/api/data/`), validés par Zod au démarrage de l'API. Toute la scène 3D est générée à partir de ces données : ajouter une salle ou une œuvre ne demande aucune ligne de code 3D.
- **Schémas partagés** : `packages/shared` est la source unique de vérité. Le front et l'API importent les mêmes types, et l'API refuse de démarrer si les données sont invalides.
- **Rendu cel-shading maison** : matériaux toon à 4 paliers de lumière, contours encrés (`OutlineEffect` de three.js), décors construits en code à partir de formes simples (boîtes, cylindres, tours et extrusions).
- **Performances** : éléments répétés en instanciation (projecteurs, débris, impacts), nombre de lumières constant, images des œuvres chargées seulement pour la salle courante et ses voisines.
- **Collisions et navigation maison** : boîtes englobantes pour les collisions, grille et algorithme A* pour que les visiteurs se déplacent entre les œuvres en s'évitant.
- **Destruction** : chaque œuvre et chaque objet reste un objet indépendant ; au moment de l'impact, il est découpé en éclats qui prennent la couleur des pixels du tableau.
- **Comptes et scores** : API REST (`/api/auth/*`, `/api/scores`, `/api/scores/leaderboard`), documentée par Swagger sur `/api/docs`.
