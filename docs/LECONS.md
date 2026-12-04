# Leçons apprises

> Chaque retour (d'Alexis, ou d'une image regardée) devient une **règle générale**, rendue automatique dans le moteur
> ou l'outil quand c'est possible. Une ligne par leçon : la règle, puis où elle vit.

## Méthode de travail
- **Le dépôt est la seule mémoire** : tout ce qu'une session suivante doit savoir (état, prochaine action, décisions,
  attentes d'Alexis) est écrit dans le dépôt, jamais seulement dans la mémoire locale de Claude ni dans la conversation —
  Alexis change de machine et les sessions s'arrêtent sans prévenir. → `CLAUDE.md` §0, bloc Reprise de
  `docs/FEUILLE-DE-ROUTE.md`, hook `SessionStart` (`scripts/session-hook.mjs`)
- **L'Avancement se met à jour en continu**, après chaque étape notable, en séparant « fait et vérifié » de « écrit mais
  pas vérifié ». → rappel automatique du hook `UserPromptSubmit` quand le code a changé depuis
- **Les règles d'Alexis vivent dans `CLAUDE.md` du projet**, pas seulement dans la configuration globale de la machine :
  elles s'appliquent partout où Claude est lancé (terminal, VS Code, bureau, web). → `CLAUDE.md` §1–3

## Interface de l'Atelier
- **La mise en page suit la place réelle, pas la fenêtre** : requêtes de conteneur (`@container`), car le panneau
  Claude prend 400 px. Toujours regarder chaque écran AVEC le panneau ouvert. → `layout/Shell.tsx`, `studio/`, `mascots/`
- **On ne propose que ce qui a un effet** : pas d'« Annuler cette demande » si Claude n'a rien modifié, pas de « Faire
  modifier par Claude » sur un document qu'il n'a pas le droit d'écrire (droits lus de `claude/scope.ts`). → `run.ts`, `Knowledge.tsx`
- **Une police servie par le projet**, jamais celle du système : sinon l'Atelier change d'allure d'une machine à l'autre.

## Moteur vidéo — le visage
- **Un œil presque fermé est dessiné fermé** : sous une ouverture visible de 0,42 demi-hauteur, arc « ^ » si l'humeur est
  joyeuse, « > < » si les paupières sont serrées, trait détendu sinon. Une fente fait peur. → `character/face.ts`
- **Le choc et la peur rétrécissent tout l'iris** (taille = pupille^1,4), l'émerveillement l'agrandit. → `face.ts`
- **La bouche ouverte prend la forme de l'émotion** : « D » quand on sourit, « D » renversé quand on est triste, « O »
  quand elle s'arrondit ; dents serrées (deux rangées) pour la colère et la grimace. → `face.ts`, `expressions.ts` (`teeth`)
- **Sourcils effilés** (épais côté nez, fins vers l'extérieur) : plus expressifs qu'un trait uniforme. → `face.ts`
- **~14 clignements par minute**, pas plus : un œil fermé cache l'expression. → `character/pose.ts`

## Moteur vidéo — mains et corps
- **Mains de dessin animé** : ~0,73 rayon de tête du poignet au bout des doigts, doigts séparés par des traits, poing et
  pouce lisibles. → `character/hands.ts`
- **En facecam, le coude est en bas, hors du cadre** : seul l'avant-bras monte dans l'image. Jamais de cinématique
  inverse qui fait croiser les bras sur le torse. → `hands.ts`

## Moteur vidéo — cadrage et texte
- **Gros visage** : de 40 % de la largeur (plan large) à 75 % (très gros plan). → `scene/camera.ts`
- **Le menton ne descend jamais sous y = 1220** ; les sous-titres sont dessous (centre y = 1330), dans la colonne qui
  évite les boutons TikTok. Testé pour chaque plan. → `frame.ts`, `camera.ts`, `tests/camera.test.ts`
- **Sous un insert, la mascotte est aussi grande que possible** entre le bas de l'insert et la limite du menton (cadrage
  calculé sur la hauteur réelle de l'insert, jamais une réserve fixe). → `camera.ts`, `scene/layout.ts`
- **Un insert grandit avec son contenu** (liste qui se révèle, conversation) : jamais une carte vide qui attend. → `overlays.ts`
- **La ponctuation ouvrante va avec le mot qui suit** (« vu », “mot”, (aparté)) ; la fermante avec le mot d'avant. → `timeline/text.ts`
- **Le mot dit grossit un peu (×1,07) et l'espace entre mots est large (0,36 em)** : le mot actif ne mange jamais son voisin. → `captions.ts`
- **L'accroche écrite est entière dès la toute première image** (c'est l'image vue en scrollant et la couverture par défaut). → `scene/hook.ts`

## Rendu
- **Les émojis viennent d'une police embarquée** (Noto Color Emoji, OFL) et sont chargés avant de dessiner : rendu
  identique sur toutes les machines. → `engine/fonts.ts`, `render/browser.ts`
- **Chromium encode en BT.709 sans le dire** (mesuré sur une couleur connue) : le MP4 le déclare explicitement. → `render/video.ts`
- **Toujours vérifier le MP4 lui-même** (images extraites avec ffmpeg), pas seulement l'aperçu.
