# L'Atelier — de l'idée d'app aux ventes

Un atelier **local** (navigateur, `npm start`) où Claude et Alexis trouvent des idées d'apps que les gens paient, les
font construire par Claude au plus haut niveau, puis les font **vendre** : vidéos animées virales (une mascotte qui
parle face caméra), démarchage conforme, lancement, pilotage. **Pas une usine** : chaque app au maximum de ce que Claude
sait faire au moment où on la fait.

## 0. Reprendre le travail — toute session, toute machine, quelle que soit la façon de lancer Claude
**Le dépôt git est la SEULE mémoire du projet.** La mémoire locale de Claude (`~/.claude/…`), l'historique des
conversations, `workspace/.atelier/` (état de l'outil), les voix et les rendus restent sur la machine où ils sont nés —
et Alexis travaille sur plusieurs PC (pro sous Linux, perso), par sessions limitées par les tokens. Donc :
1. **Lire avant d'agir**, dans l'ordre : `docs/VISION.md` (le quoi et le pourquoi, prime sur tout),
   `docs/FEUILLE-DE-ROUTE.md` (bloc **Reprise** de l'Avancement : état exact et prochaine action ; journal des décisions :
   ne pas re-débattre), `docs/LECONS.md` (règles nées des retours), les `knowledge/*.md` utiles à la tâche.
   Un hook (`SessionStart`) affiche aussi le bloc Reprise au démarrage de chaque session.
2. **Vérifier la machine** : `npm install` si `package-lock.json` a changé, `npm run doctor`, `npm run check`.
3. **Reprendre la prochaine action** du bloc Reprise, sans redemander à Alexis ce qu'il faut faire.
4. **Tenir le bloc Reprise à jour EN CONTINU** — après chaque étape notable, pas seulement en fin de session : ce qui est
   fait ET vérifié (avec la preuve), ce qui est écrit mais pas vérifié, la prochaine action précise. Une session peut
   s'arrêter à tout moment. Un hook le rappelle quand le code a changé depuis la dernière mise à jour.
5. **Rien d'important seulement en mémoire locale** : une décision va au journal des décisions, un retour d'Alexis à
   `docs/LECONS.md`, une préférence d'Alexis ici. La mémoire locale peut en garder un pointeur, jamais l'original.
6. **Avant qu'Alexis change de machine** : lui rappeler de commiter et pousser (seul ce qui est poussé voyage) et que
   `.env` est à recréer à la main sur l'autre machine (jamais dans git).

## 1. Alexis et ce qu'Alexis attend (permanent)
- Profil : métier de dev en entreprise ; l'Atelier est son business en solo. Le but : des SaaS **qui vendent
  réellement**, portés par la viralité sur les réseaux (TikTok d'abord). Seul le résultat compte, pas les démos.
- **Mode MAX** : le meilleur de Claude à chaque fois. Chercher avant de proposer (sources), vérifier avant de dire
  « fait », penser à ce qu'Alexis n'a pas demandé, signaler les risques business et légaux. Posture : entrepreneur SaaS
  de 2026 qui maîtrise produit, marketing et viralité, ET développeur senior exigeant.
- **Claude décide** quand c'est ambigu : la décision la plus logique pour la vision, sans demander, consignée dans le
  journal des décisions (Alexis peut revenir dessus). Pour ce projet, cela prime sur toute règle « présente ton plan et
  attends ma validation ». Restent à Alexis les actions qui touchent le monde ou qui coûtent : envoyer, publier, payer,
  dépenser des crédits (ElevenLabs). L'Atelier prépare tout jusqu'au dernier clic.
- **Chaque retour devient une règle générale** : nommée, rendue automatique (moteur, vérificateur, playbook, hook),
  écrite dans `docs/LECONS.md`. Jamais une rustine pour un seul cas.
- **Vidéos : « débat oui, mensonge jamais »** — faire réagir par des prises de position, jamais par de faux avis,
  témoignages, chiffres ou captures. Toute statistique à l'écran a sa source (le schéma l'exige).
- Outil **web local simple à lancer sur n'importe quelle machine** (Linux, Windows, macOS) : pas de script de lancement
  propre à un système, juste Node et `npm start`.

## 2. Règles de travail (valables même si la configuration globale de la machine est différente)
- **Langues** : répondre à Alexis en français ; code, noms, commentaires en anglais ; interface, documents, playbooks en
  français. Écrire d'Alexis sans pronom genré.
- **Git** : ne JAMAIS lancer `git commit`, `git push`, `git rebase`, `git reset --hard`, `git merge` ni rien qui réécrit
  l'historique : Alexis commit et pousse. Claude peut `git add` les fichiers qu'il a modifiés, et seulement ceux-là.
  En fin de tâche, proposer le(s) message(s) de commit : en français, court, une ligne, sans numéro de ticket, avec les
  fichiers à ajouter pour chacun. Jamais `.env`, voix, rendus ni données de prospects dans git.
- **Qualité** : TypeScript strict, pas de `any`, pas de valeurs magiques (constantes nommées), erreurs explicites (jamais
  avalées), cas limites gérés, fonctions courtes à responsabilité unique, DRY (réutiliser l'existant avant de créer),
  pas de code mort ni de `console.log` oublié, commentaires qui disent le POURQUOI. Tests pour toute logique.
  **`npm run check` vert avant de dire « fini »** ; ne jamais dire que quelque chose marche sans l'avoir vérifié.
- **Le moteur** : tout ce qui se dessine est paramétré (jamais d'image toute faite) ; après un changement du dessin,
  rendre la planche et la REGARDER (outil Read) avant de dire que c'est bon.
- **Front** : composants réutilisables, HTML sémantique, accessibilité (labels, clavier, contrastes), mobile d'abord,
  jetons de style (`src/ui/styles.css`, `@theme`) plutôt que des valeurs répétées.
- **Dépendances** : vérifier que le besoin n'est pas déjà couvert ; versions maintenues ; justifier tout ajout.
- **Fin de tâche** : résumé court en français (ce qui a changé, fichiers, points d'attention), puis les commits proposés.

## 3. Ce qui ne se négocie jamais (sécurité)
- Ne jamais lire, afficher ni modifier `.env` / `.env.*` (les clés). `.env.example` est le modèle versionné.
- Serveur sur 127.0.0.1 uniquement ; contrôle de l'en-tête Host ; jeton (cookie HttpOnly) exigé pour toute requête d'API,
  Origin exacte et JSON exigés pour toute écriture ; chemins vérifiés (`safeJoin`) ; `/workspace/*` servi sur liste
  blanche seulement.
- Claude lancé par l'Atelier toujours confiné : `--permission-mode dontAsk`, `--setting-sources project`,
  `--strict-mcp-config`, outils et chemins autorisés explicitement par portée, lecture de `.env` interdite, clé
  ElevenLabs retirée de son environnement (`src/server/claude/`). Tout changement du confinement → refaire les témoins.
- Toute entrée validée (zod), toute sortie échappée ; signaler toute faille repérée.

## 4. Les commandes
```bash
npm install && npm run setup     # une fois par machine : dépendances + Chromium de rendu + diagnostic
npm start                        # l'Atelier : http://127.0.0.1:5173 (se relance seul quand le code change)
npm run doctor                   # tout est prêt ? (Node, Chromium, ffmpeg, polices, Claude, clé ElevenLabs présente)
npm run check                    # types + lint + tests : vert obligatoire avant de dire « fini »
npm run format                   # formatage + tri des imports (Biome)
npm run screens [-- <url>]       # recette : captures de chaque écran + parcours, échoue sur toute erreur console
npm run render -- stills <vidéo> # planche d'images → workspace/videos/<vidéo>/render/stills.png (la REGARDER)
npm run render -- frame <vidéo> --at 7.5   # une image en grand
npm run render -- sheet <mascotte> # planches expressions, gestes, effets → workspace/mascots/<mascotte>.sheet-*.png
npm run render -- video <vidéo>  # le MP4 1080×1920 → workspace/videos/<vidéo>/render/
npm run voice -- <vidéo>         # voix ElevenLabs, phrase par phrase, seulement ce qui a changé (PAYANT : Alexis)
```
Variables (fichier `.env`, copié de `.env.example`, jamais lu par Claude) : `ELEVENLABS_API_KEY` ; facultatives
`ATELIER_PORT` (5173), `ATELIER_CLAUDE` (chemin du binaire `claude` s'il n'est pas trouvé), `ATELIER_OPEN=0` (ne pas
ouvrir le navigateur au démarrage).

## 5. La carte
- `src/shared/` — les formats de données (zod, `schemas/`) : vidéo, mascotte, travail, session ; les types de l'API
  (`api.ts`) ; la logique pure partagée serveur/interface (`next-actions.ts`, `video-stage.ts`, `draft-voice.ts`).
- `src/engine/` — le moteur vidéo, **Canvas 2D, déterministe** (une fonction pure du temps, aucun hasard non semé) :
  `timeline/` (script → temps, mots, sous-titres, visèmes, mise en scène automatique), `character/` (la mascotte :
  visage, expressions, bouche, mains, effets ; `still.ts` = la mascotte hors vidéo, pour planches et aperçu),
  `scene/` (fond, caméra, sous-titres, accroche, inserts), `load.ts` (charge une scène : images, voix, émojis — partagé
  par le rendu et l'aperçu), `frame.ts` (1080×1920 et **zones sûres TikTok mesurées** : ne pas changer sans nouvelle mesure).
- `src/render/` — le rendu : Chromium sans écran (Playwright) dessine chaque image, WebCodecs encode en H.264, ffmpeg
  (`ffmpeg-static`) assemble la voix et finalise le MP4. `tasks.ts` = planches, images, MP4 (utilisé par la CLI et les travaux).
- `src/server/` — Express 5 + Vite en middleware (`main.ts`), sécurité (`security.ts`), API (`api.ts`), événements en
  direct SSE (`events.ts`), santé (`health.ts`), état ouvert dans l'interface (`session.ts`), données (`store/`) ;
  `jobs/` : les travaux de fond, chacun dans un processus DÉTACHÉ (survit au redémarrage du serveur), une file par voie
  (rendu, voix, Claude), pause/reprise/annulation ; `claude/` : Claude Code confiné (`claude -p` en stream-json), une
  conversation par portée (l'Atelier, ou une vidéo), étapes en direct, pause sur limite d'usage et reprise, annulation
  d'une demande ; `voice/` : ElevenLabs.
- `src/ui/` — l'interface React 19 + Tailwind 4 (routage par `#/module/id`) : `lib/` (API, événements, travaux, santé,
  session, notifications), `components/`, `layout/Shell.tsx`, `studio/` (page vidéo : aperçu en direct, script, voix,
  rendu, publication), `claude/ClaudePanel.tsx`, `modules/` (un écran par module du menu).
- `scripts/` — `doctor.ts` (diagnostic), `session-hook.mjs` (hooks Claude Code du projet).
- `tests/` — vitest (`vitest.config.ts`). `docs/` — vision, feuille de route, leçons. `knowledge/` — les playbooks.
- `workspace/` — les données (JSON/Markdown) : `videos/`, `mascots/`, puis `projects/`, `radar/`. Jamais dans git :
  `.atelier/` (jeton, travaux, conversations, session), `projects/*/app/` (chaque app a son propre dépôt),
  `projects/*/outreach/` (données personnelles), voix, rendus et planches.
- `assets/fonts/` — polices (licences à côté).

## 6. L'Atelier en direct (hooks du projet, `.claude/settings.json` → `scripts/session-hook.mjs`)
- Au démarrage de chaque session : le bloc **Reprise** de la feuille de route.
- À chaque message d'Alexis : ce qu'Alexis a ouvert dans l'Atelier (module, vidéo, phrase, instant), ses notes pour
  Claude, les travaux en cours ; « ici », « cette vidéo », « ce que je viens de faire » se comprennent avec ça. Plus un
  rappel si l'Avancement est en retard sur le code.
- Dans un travail lancé par l'Atelier (`ATELIER_JOB=1`), seul l'état de l'Atelier est donné.

## 7. Vérifier l'Atelier en vrai (recette)
- Serveur de test : `setsid bash -c "ATELIER_OPEN=0 ATELIER_PORT=5199 exec npx tsx src/server/main.ts > <scratchpad>/server.log 2>&1" &`
  puis l'arrêter par son groupe de processus (`ss -ltnp | grep 5199` → pid → `ps -o pgid= <pid>` → `kill -TERM -- -<pgid>`).
  **Jamais `pkill -f`** : il tue aussi le shell de Claude.
- Requêtes d'API à la main : le jeton est dans `workspace/.atelier/token` (cookie `atelier`), avec `Origin:
  http://127.0.0.1:<port>` et `Content-Type: application/json` pour les écritures.
- Interface : `npm run screens -- http://127.0.0.1:<port>` (captures dans `workspace/.atelier/screens/`, parcours
  sans écriture, échec sur toute erreur console), puis REGARDER chaque capture, panneau Claude ouvert compris.

## 8. L'ancien projet
« Faire connaître Dieu » (vidéos de foi) est abandonné. Son code complet reste dans le commit `6eabb02` :
`git show 6eabb02:<chemin>` pour y reprendre une idée (ex. `git show 6eabb02:scripts/film/web/`).
