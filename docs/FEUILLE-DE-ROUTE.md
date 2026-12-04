# Feuille de route de l'Atelier

> À relire au début de chaque session (section **Avancement** : où on en est, la prochaine tâche).
> À mettre à jour en fin de session : ce qui est FAIT et VÉRIFIÉ, ce qui reste, la prochaine action précise.
> Une phase n'est « faite » que si ses critères d'acceptation sont prouvés (commande lancée, image regardée, chiffre mesuré).

## Les phases

| Phase | Ce qu'Alexis verra | Critères d'acceptation (prouvés) |
|---|---|---|
| **P0 — Fondations** | L'Atelier s'ouvre dans le navigateur avec `npm start`, sur n'importe quelle machine qui a Node ≥ 22 ; la santé de l'outil ; Claude qui travaille sous ses yeux | `npm install && npm start` sans autre installation ; `npm run check` (types + lint + tests) vert ; l'interface charge sans erreur console ; un travail de Claude affiche ses étapes en direct ; relancer le serveur ne coupe pas un travail en cours ; serveur fermé à tout sauf 127.0.0.1, jeton exigé pour toute écriture |
| **P1 — Moteur vidéo facecam v1** | Une mascotte animée qui parle face caméra : expressions, gestes, lèvres sur la voix, sous-titres viraux mot à mot, coupes et zooms, inserts (texte, capture de l'app, liste, chiffre, conversation, commentaire), accroche écrite, fin « lien en bio » ; MP4 1080×1920 prêt pour TikTok | une vidéo de démo de bout en bout ; images regardées en grand ; contrôles automatiques (zones sûres TikTok, visage jamais masqué, contraste, longueur des sous-titres) ; deux rendus identiques (déterminisme) ; temps de rendu mesuré sur le PC d'Alexis |
| **P2 — Radar** | « Chercher des opportunités » (thème libre ou non) → des fiches notées avec leurs preuves cliquables ; garder, écarter, en faire un projet | protocole de `knowledge/radar.md` suivi ; note recalculée par l'outil (jamais celle du modèle) ; chaque preuve a une URL ; fiche invalide = réparée automatiquement par Claude |
| **P3 — Projet & construction** | Le dossier produit écrit par Claude ; le kit de construction (CLAUDE.md de l'app + phases) ; « Lancer la phase » : Claude construit dans le dossier de l'app, l'Atelier vérifie | dossier complet et cohérent ; chaque phase a des critères vérifiables et des commandes de vérification ; Claude confiné au dossier de l'app (témoin) ; vérifications (build, tests, captures) affichées |
| **P4 — Studio complet** | Claude écrit les scripts (playbook viral), propose 3 accroches, Alexis retouche dans l'éditeur ; voix ; rendu ; kit de publication (légende, hashtags, commentaire épinglé, couverture) ; calendrier | une vidéo d'un vrai projet publiée ; < 10 min du temps d'Alexis mesurées |
| **P5 — Mascottes** | Éditeur visuel, planche d'expressions et de gestes, voix dédiée ; la mascotte exportée pour l'app | planche regardée ; la même mascotte identique d'une vidéo à l'autre |
| **P6 — Prospection** | Campagnes : client idéal, prospects trouvés et qualifiés par Claude, messages personnalisés, envoi dans les plafonds, réponses lues, opposition respectée | conformité CNIL contrôlée par l'outil (lien d'opposition, identité, liste d'opposition, durée de conservation) ; relecture des premiers messages ; aucune adresse envoyée deux fois par erreur (témoin) |
| **P7 — Pilotage** | Les chiffres de chaque app et de chaque vidéo, l'entonnoir, l'attribution ; la revue hebdo de Claude | chiffres saisis ou lus sur capture ; revue qui produit des règles gardées d'un clic |
| **P8 — Formats & publication** | Écran partagé, diaporama, sketch à deux, réponse à un commentaire ; publication automatique Shorts → Reels → TikTok (après audit) | chaque format rendu et regardé ; publication réelle sur un compte de test |
| **P9 — Qualité continue** | Atlas des expressions et gestes, non-régression visuelle, banc de performance | toute modification du moteur comparée à la référence |

## Avancement

<!-- reprise:debut -->
**Mis à jour le 04/12/2026 (fin de la session 1).** **P0 — Fondations : fait et vérifié sur le PC pro** (reste la preuve
sur une machine neuve : le PC perso d'Alexis). P1 (moteur facecam) fait, sauf la voix réelle et les contrôles automatiques.

**Fait et vérifié** (commandes lancées, images regardées) :
- Moteur facecam P1 (détail plus bas) ; planches de Nova re-rendues et regardées après la mise en commun du dessin hors
  vidéo (`src/engine/character/still.ts`).
- Serveur (`src/server/`) : 127.0.0.1, Host (421), jeton cookie (401), Origin (403), JSON (415), slug invalide (400),
  traversée de chemin et `.atelier/token` (404), `/@fs/.env*` refusé par Vite (403), MP4 servi par plages (206).
- Travaux de fond détachés : un MP4 a fini seul **serveur arrêté** (« 28,2 s de vidéo, rendue en 58,0 s ») ; arrêt en
  0,18 s sans Chromium orphelin ; relance OK.
- Claude dans l'Atelier (modèle haiku) : étapes en direct, 409 pendant qu'il travaille, conversation qui continue,
  arrêt → pause → reprise ; témoins du confinement (écriture hors portée, `Read .env*`, `cat`/`head`/`grep` refusés).
- **Interface** (`src/ui/`), captures Playwright REGARDÉES, **zéro erreur console** : Pilotage (prochaine action),
  Studio (liste, page vidéo avec aperçu animé), Mascottes (liste dessinée, page Nova avec aperçu en direct), Savoir,
  Réglages, Radar, panneau Claude (Ctrl+K), mobile. Parcours testés : une demande proposée arrive dans le panneau avec
  le focus ; modifier la couleur de la tenue redessine Nova et fait apparaître la barre d'enregistrement ; « Annuler »
  l'abandonne. Recette rejouable : `npm run screens` (CLAUDE.md §7).
- `npm run check` vert (types, lint, 32 tests) ; `npm run doctor` OK ; `npm start` OK ; hooks Reprise et rappel OK.

**Prochaine action, dans l'ordre :**
1. Sur le PC perso (Alexis) : `git pull`, `npm install && npm run setup`, `.env`, `npm start` → noter ici ce qui
   coince (P0 sur machine neuve ; Windows jamais essayé : détection de `claude`, arrêt des travaux par `taskkill`).
2. Finir P1 — **le vérificateur automatique** : à chaque planche (`stills`) et avant chaque MP4, contrôler zones sûres
   TikTok, visage jamais masqué par un insert, contraste du texte, longueur des sous-titres ; afficher les problèmes
   dans le Studio (onglet Script, sur la phrase concernée) et les donner à Claude. Puis le test de déterminisme du MP4
   (deux rendus identiques) et le rendu par segments en parallèle.
3. Écrire les playbooks `knowledge/*.md`, en commençant par `viral.md` (scripts, accroches, formats qui font réagir,
   sources 2026) et `mascottes.md`, puis radar, construction, offre, lancement, prospection, pilotage, conformité.
4. P2 — Radar.

**À faire par Alexis** : commiter et pousser (voir les commits proposés en fin de session) ; sur chaque machine,
`npm install && npm run setup`, puis créer `.env` à partir de `.env.example` (clé ElevenLabs) ; choisir la voix de Nova
(un voiceId ElevenLabs, page Mascottes) quand on voudra la première vraie voix.
<!-- reprise:fin -->

### Détail — P1, moteur facecam (fait et vérifié le 04/12/2026)
Images regardées, MP4 extrait et regardé, `npm run check` vert :
- mascotte paramétrée (`src/engine/character/`) : 20 expressions, 15 gestes, 9 effets, 6 actions du visage, lèvres
  (visèmes FR/EN), clignements, regard ; planches : `npm run render -- sheet nova` ;
- scène (`src/engine/scene/`) : décor peint puis flouté (3 pièces × 3 moments, dégradé, image), caméra (coupes,
  rebond, zooms sur les mots forts, secousses, caméra à l'épaule), sous-titres mot à mot, accroche écrite, inserts
  (carte, image téléphone/navigateur, liste, chiffre + source, conversation, vrai commentaire, comparatif, appel à
  l'action « lien en bio »), émojis, flash, vignettage ;
- rendu (`src/render/`) : planche d'images (`stills`), image seule (`frame`), MP4 (`video`) : WebCodecs H.264 → x264
  High, BT.709, faststart, couverture `cover.png`. **Mesuré : 28,2 s de vidéo rendues en 55 s** sur le PC pro d'Alexis ;
- vidéo de démonstration `workspace/videos/demo` (mascotte `nova`).
- Reste pour finir P1 : voix ElevenLabs réelle (module `src/server/voice/` écrit ; payant : à lancer par Alexis),
  contrôles automatiques, test de déterminisme du MP4, rendu plus rapide (segments en parallèle).

## Journal des décisions
| Date | Décision | Pourquoi |
|---|---|---|
| 04/12/2026 | Le projet « Faire connaître Dieu » est abandonné ; son code reste dans le commit `6eabb02` (récupérable avec `git show 6eabb02:<chemin>`) et sort de l'arbre de travail | Alexis repart sur un nouveau projet ; garder 30 000 lignes hors sujet dans l'arbre égarerait chaque session |
| 04/12/2026 | Un seul environnement : **Node ≥ 22 + TypeScript strict** (serveur, interface, moteur, rendu). Plus de Python | « Simple à lancer sur n'importe quelle machine » : une seule installation (Node), `npm install` apporte tout (Chromium de rendu, ffmpeg via `ffmpeg-static`) ; le moteur tourne déjà dans un navigateur |
| 04/12/2026 | Serveur **Express 5 + Vite en middleware** ; interface **React 19 + Tailwind 4** ; validation **zod** ; tests **vitest** ; lint **Biome** | standards 2026, typés, maintenables par Claude d'une session à l'autre ; Vite recharge l'interface quand Claude modifie le code ; zod refuse toute donnée mal formée écrite par Claude |
| 04/12/2026 | Données en **fichiers JSON / Markdown** dans `workspace/` (pas de base de données) | lisibles et modifiables par Claude, versionnables, sauvegardables par simple copie ; volume faible |
| 04/12/2026 | Moteur vidéo réécrit en **Canvas 2D** (au lieu du SVG de l'ancien moteur), toujours déterministe | une seule surface de dessin = aperçu fluide dans l'Atelier ET encodage direct dans le navigateur (WebCodecs) au lieu de captures d'écran coûteuses ; le style facecam demande un visage très expressif plutôt que des scènes en pied |
| 04/12/2026 | L'IA de l'Atelier passe par **Claude Code en ligne de commande** (`claude -p`, forfait d'Alexis), toujours **confiné** (mode `dontAsk`, outils et chemins autorisés explicitement, `.env` interdit) | pas de coût d'API ; technique éprouvée dans l'ancien atelier (témoins de confinement) |
| 04/12/2026 | Code, noms, commentaires **en anglais** ; interface, documents et playbooks **en français** ; messages de commit proposés **en français** (pas de numéro de ticket sur ce projet personnel) | règle globale d'Alexis pour le code ; Alexis lit et décide en français ; règle de commit de l'ancien projet conservée |
| 04/12/2026 | Chaque app construite vit dans `workspace/projects/<slug>/app/`, **son propre dépôt git**, ignoré par celui de l'Atelier | une app = un produit déployé à part ; l'historique de l'outil reste propre |
| 04/12/2026 | Les prospects (données personnelles) ne vont **jamais** dans git (`workspace/projects/*/outreach/` ignoré) | RGPD : minimisation et maîtrise des copies |
| 04/12/2026 | **Le dépôt est la seule mémoire du projet** : `CLAUDE.md` autonome (attentes d'Alexis et règles de travail recopiées, valables même sans la configuration globale de la machine), bloc **Reprise** dans l'Avancement, hook `SessionStart` qui l'affiche, rappel automatique quand l'Avancement est en retard sur le code | Alexis change de PC et perd la session et la mémoire locale de Claude ; seul ce qui est poussé dans git voyage, et Claude doit savoir quoi faire quelle que soit la façon dont il est lancé (terminal, VS Code, bureau, web) |
| 04/12/2026 | Chaque travail de fond tourne dans un **processus détaché** (`src/server/jobs/worker.ts`), état dans un fichier JSON par travail, battement toutes les 10 s, une file par voie (rendu, voix, Claude) | le serveur se relance seul quand le code change (`tsx watch`) : un rendu ou un travail de Claude ne doit jamais être coupé ; un fichier par travail se relit après redémarrage |
| 04/12/2026 | Sécurité du serveur : **127.0.0.1 + contrôle du Host + jeton persistant en cookie HttpOnly SameSite=Strict + Origin exacte + JSON obligatoire** pour écrire ; `/workspace/*` sur liste blanche | un site web ouvert dans le même navigateur ne doit pouvoir ni lire ni écrire dans l'Atelier (CSRF, DNS rebinding) ; le jeton survit aux redémarrages, donc l'onglet ouvert continue de marcher |
| 04/12/2026 | Claude lancé par l'Atelier avec `--setting-sources project --strict-mcp-config`, environnement nettoyé (variables de la session Claude parente, clé ElevenLabs) et `ATELIER_JOB=1` | ne dépendre que de la configuration du projet (identique sur toutes les machines), aucun serveur MCP inattendu, aucun secret visible ; les hooks savent qu'il s'agit d'un travail |
| 04/12/2026 | Le chargement d'une scène (`src/engine/load.ts`) et la mascotte hors vidéo (`src/engine/character/still.ts`) sont **partagés** par le rendu et l'interface | l'aperçu dans l'Atelier, les planches et le MP4 montrent exactement la même chose |
| 04/12/2026 | Le serveur **écoute avant de créer Vite** et s'arrête (code 1) si le port est pris ; le navigateur s'ouvre **une fois par lancement** de `npm start`, pas à chaque relance automatique (`ATELIER_OPEN=0` pour ne jamais l'ouvrir) | un port pris laissait un serveur fantôme ; un onglet par modification du code serait insupportable |
| 04/12/2026 | La « prochaine action » du Pilotage est une **fonction pure partagée et testée** (`src/shared/next-actions.ts`) : ce qui bloque d'abord (outil, mascotte, fichier invalide), puis l'étape suivante de chaque vidéo | « chaque écran dit la prochaine action » (vision §3.9) ; testable sans interface ; même définition de l'état d'une vidéo partout (`video-stage.ts`) |
| 04/12/2026 | Interface : police **Inter variable avec axe optique**, servie localement (`@fontsource-variable/inter`, OFL) | même rendu sur toutes les machines (sous Linux le texte tombait en DejaVu, à côté des titres en Inter Display) ; l'axe optique donne des formes de titre en grand et de lecture en petit sans deuxième famille |
| 04/12/2026 | Mises en page **par requêtes de conteneur** (`@container` sur la zone principale et les cartes), pas par la largeur de la fenêtre | avec le panneau Claude ouvert, la place réelle est bien plus petite que la fenêtre : la page vidéo s'écrasait (menus tronqués) — vu sur capture |
| 04/12/2026 | Un **éditeur de fichier générique** (`src/ui/lib/editor.ts`) pour la vidéo et la mascotte : brouillon, validation zod, enregistrement refusé si le fichier a changé (409), conflit affiché, rechargement en direct | Claude modifie les mêmes fichiers qu'Alexis : jamais d'écrasement silencieux ; une seule logique pour tous les fichiers éditables à venir (projets, fiches radar) |
| 04/12/2026 | Une demande à Claude qui n'a **rien changé** ne propose pas « Annuler cette demande » (sa copie est supprimée) | proposer d'annuler ce qui n'a pas eu lieu inquiète pour rien |
