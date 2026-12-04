# Personnage du visiteur (`visiteur.glb`)

- Personnage : modèle généré avec MeshyAI, riggé et animé avec Mixamo (Adobe), fourni par l'équipe
  (`personnageavecanim.fbx`).
- Animations Mixamo utilisées : Walking, Running, Idle_7 (repos), Idle_3 / Idle_4 / Idle_6 (idles animés),
  Regular_Jump (saut), Run_and_Leap (saut en courant, mis sur place). Licence Mixamo : utilisation libre dans une application, pas de redistribution
  des fichiers seuls.
- Conversion : `tools/import-character.mjs` (FBX → GLB, animations sur place uniquement, tête dans un
  matériau à part caché à la première personne, encolure refermée, texture en JPEG 2K).

# Tux, la mascotte (`tux.glb`)

- Manchot fourni par l'équipe (`manchot.fbx`, déjà riggé et animé).
- Animations gardées : Walking, Running, Idle_7 (repos), Idle_3 / Idle_6 (idles animés), Wave_for_Help_4.
- Conversion : `tools/import-npc.mjs` (FBX → GLB, clips choisis, texture en JPEG 1K).

# Visiteurs (`bots/*.glb`)

- 8 personnages cartoon générés avec MeshyAI et riggés, fournis par l'équipe (`Downloads/bots/Meshy_AI_cartoon_*`) :
  flannel, sporty, utility_vest, winter, artist_overall, casual_skirt, skater, streetwear.
- Animations : celles du visiteur (Walking, Running, Idle_7, Idle_3 / Idle_4 / Idle_6, Mixamo), reciblées sur
  le squelette Meshy.
- Conversion : `tools/import-bot-skin.mjs <dossier_meshy> apps/web/public/models/bots/<nom>.glb` (reciblage os par
  os, texture couleur en JPEG 1K, cartes normal/rugosité ignorées).
