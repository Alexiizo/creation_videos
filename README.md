# L'Atelier

De l'idée d'app aux ventes : trouver des idées d'apps que les gens paient, les faire construire par Claude, puis les
faire vendre (vidéos animées virales avec une mascotte, démarchage conforme, lancement, pilotage). Un outil web
**local** : il tourne sur ta machine, dans ton navigateur.

- Le quoi et le pourquoi : [`docs/VISION.md`](docs/VISION.md)
- Où on en est et la suite : [`docs/FEUILLE-DE-ROUTE.md`](docs/FEUILLE-DE-ROUTE.md) (bloc « Reprise »)
- Les règles pour Claude : [`CLAUDE.md`](CLAUDE.md)

## Installer sur une nouvelle machine (Linux, Windows ou macOS)
1. **Node.js 22.12 ou plus récent** (nodejs.org) et **git**.
2. **Claude Code**, connecté à ton compte (lance `claude` une fois dans un terminal). Sans lui, tout marche sauf le
   panneau Claude de l'Atelier. S'il n'est pas trouvé tout seul, mets son chemin dans `ATELIER_CLAUDE` (fichier `.env`).
3. Dans un terminal :
   ```bash
   git clone https://github.com/Alexiizo/creation_videos.git
   cd creation_videos
   npm install
   npm run setup        # télécharge le navigateur de rendu (Chromium) puis vérifie tout
   ```
4. **Les clés** : copie `.env.example` en `.env` et mets ta clé ElevenLabs dans `ELEVENLABS_API_KEY` (pour les voix).
   `.env` ne va jamais dans git : il faut le recréer sur chaque machine.
5. `npm start` : l'Atelier s'ouvre dans le navigateur (http://127.0.0.1:5173).

`npm run doctor` dit à tout moment ce qui manque et comment le corriger.

## Ce qui ne voyage pas d'une machine à l'autre
Seul ce qui est **commité et poussé** voyage. Restent sur la machine : `.env` (les clés), `workspace/.atelier/` (état de
l'outil, conversations avec Claude, travaux), les voix, les rendus et les planches (ils se refont en un clic), et la
mémoire locale de Claude — c'est pourquoi tout ce qui compte est écrit dans `CLAUDE.md` et `docs/`.

## Les commandes
| Commande | À quoi ça sert |
|---|---|
| `npm start` | l'Atelier (se relance seul quand le code change) |
| `npm run doctor` | diagnostic de la machine |
| `npm run check` | types + lint + tests |
| `npm run render -- stills <vidéo>` | planche d'images d'une vidéo |
| `npm run render -- sheet <mascotte>` | planches de la mascotte (expressions, gestes, effets) |
| `npm run render -- video <vidéo>` | le MP4 1080×1920 |
| `npm run voice -- <vidéo>` | les voix ElevenLabs (payant) |
