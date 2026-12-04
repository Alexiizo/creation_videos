# Démarrer (15 minutes, une seule fois)

## 1. Installer
- **Mac / Linux** : ouvre un terminal dans ce dossier, puis `./installer.sh`
- **Windows** : clic droit sur `installer.ps1` → « Exécuter avec PowerShell »
  (ou `powershell -ExecutionPolicy Bypass -File installer.ps1`). Si l'installateur vient d'installer Node,
  Python ou ffmpeg, ferme PowerShell, rouvre-le et relance-le une fois.

L'installateur met en place : ffmpeg, Node, Python (numpy, scipy, pillow), le moteur de rendu (Playwright +
Chromium), la charte du projet, ton `.env`, et
un dépôt git. À la fin il lance `python vf.py docteur` : tout doit être ✓ (les « · » sont optionnels).

## 2. Ta clé ElevenLabs (pour la voix automatique)
1. elevenlabs.io → ton profil → **API Keys** → crée une clé.
2. Ouvre `.env` et remplace `ta_cle_ici` par ta clé. **Ne la partage jamais, ne la commite jamais** (déjà dans
   `.gitignore`).
3. Dans ElevenLabs, ajoute « Guillaume – Narrator » à **Mes voix** (Voice Library → Add to my voices).

## 3. Lancer Claude Code
```bash
claude
```
Claude Code lit `CLAUDE.md` et charge le skill `videos-foi` tout seul. Essaie :
- « Fais une nouvelle vidéo sur … » → il écrit le script, le fait vérifier ; elle apparaît dans l'atelier.
- Pendant que l'atelier est ouvert : « plan 7, le père est trop petit et la lumière trop froide » → il corrige,
  la page se met à jour toute seule.
- « Génère la voix » → un mp3 par plan ; « refais la voix du plan 12, plus doux » → une seule phrase.
- « Fais le rendu » → `videos/<nom>/rendu/video.mp4`.

## 4. L'atelier (tout l'outil, à la souris)
Double-clic sur **« Ouvrir l'atelier »** (ou `python vf.py interface`) : il s'ouvre dans ton navigateur.
- En haut, trois pages : **Vidéos** (toutes tes vidéos), **Analyse** (ce qu'elles ont fait une fois publiées) et
  **Identité** (la marque, la photo de profil, les couleurs : la même DA dans les vidéos, sur TikTok et Instagram).
- Choisis une vidéo. À gauche le **texte** (chaque mot s'allume quand la voix le dit ; double-clic pour réécrire,
  « + » pour ajouter un plan), au milieu la **scène** (Espace pour lire ; prends un personnage à la souris pour le
  déplacer), à droite **ce que tu as choisi** (gestes et visages se choisissent sur dessin).
- Onglets **Personnages**, **Lieux**, **Bible** (cherche une référence ou des mots, « Mettre dans le plan »).
- En haut, **où en est la vidéo**, en quatre étapes : **Texte → Voix → Vidéo → Publiée**. Une étape faite est verte,
  celle à faire maintenant est entourée d'or, et sous chacune un mot dit où elle en est (« Tout est bon », « 2 phrases à
  refaire », « Brouillon sans voix »…). Un clic sur une étape l'ouvre.
- À côté, **un seul bouton doré : la prochaine chose à faire** (« Écrire la vidéo avec Claude », « Corriger les
  erreurs », « Enregistrer la voix », « Créer la vidéo », « Publier »…). Tu n'as qu'à le suivre.
- **Créer la vidéo** fait tout seul, dans l'ordre : contrôle de toutes les images, le MP4, puis les textes de publication.
  S'il voit une image à revoir, il s'arrête et propose « Faire corriger par Claude » (ou « Créer quand même »). Sans voix,
  il te prévient et fait un brouillon muet (pour regarder les images) : ce n'est pas encore la vidéo.
- Les outils plus rares sont dans **« Plus »** (en haut à droite) : compléter la mise en scène, contrôler les images,
  refaire seulement le MP4, versions d'avant, raccourcis. Le journal en bas reste replié (« Détails » pour tout voir) ;
  il s'ouvre tout seul s'il y a un souci.
- Tout s'enregistre tout seul ; Ctrl+Z annule ; l'horloge en haut à droite ramène une version d'avant.
- Si tu modifies pendant que Claude modifie aussi, l'atelier te demande laquelle garder : rien n'est écrasé.
- Sur l'accueil : cherche une vidéo, filtre (à finir, prêtes, publiées) ; le menu « … » d'une vidéo la duplique ou la met
  à la corbeille (elle s'en ressort). **Idées** : « Me proposer des idées » (Claude cherche pour toi : le calendrier,
  ce que tu as déjà fait, ce dont les gens parlent ; 2 à 4 minutes), puis Garder, Pas pour moi, ou En faire une vidéo ; **État de l'outil** dit si tout est installé.
- **Nouvelle vidéo → « Créer et laisser Claude l'écrire »** : Claude écrit tout (script, personnages, lieux, mise en
  scène, vérification dans la Bible) ; la vidéo s'ouvre sur son panneau et tu la regardes s'écrire.
- **L'onglet Claude** (à droite, ou la touche C) : écris ce que tu veux changer (« le garçon est trop petit ici »). Il sait
  quel plan et quel instant tu regardes ; « Montrer un endroit » puis un clic sur l'image : il voit exactement où. Tu vois
  chacune de ses étapes, la vidéo change sous tes yeux ; « Revenir à avant » défait sa retouche, « Arrêter » l'arrête. Il
  ne touche qu'à cette vidéo : jamais la voix (payante) ni le MP4, c'est toi qui les lances. Ça tourne sur ton forfait Claude.
- **Rien ne se perd** : tu peux fermer l'atelier pendant que Claude travaille, il continue ; rouvre-le, tu le retrouves. Si
  ton forfait atteint sa limite (ou si l'ordinateur s'éteint), la demande se met en pause avec tout ce qui est fait ; elle
  reprend toute seule à l'heure du renouvellement (atelier ouvert), ou avec « Reprendre », exactement là où elle en était.
- **Musique** (en haut du texte) : rien par défaut, tu l'ajoutes dans TikTok en publiant. Ou « Importer un morceau » :
  il passe sous ta voix, tu l'entends tout de suite dans la vidéo, tu règles son volume.
- **Voix** (en haut) : deux façons. Avec un forfait ElevenLabs payant, « Générer la voix » fait tout (une phrase ratée se
  refait seule). Avec le forfait gratuit (qui n'autorise pas « Guillaume » depuis un outil) : « Copier le texte », colle-le
  sur elevenlabs.io (voix « Guillaume – Narrator »), télécharge le fichier, puis « Importer la voix complète » : il est
  découpé tout seul, un morceau par plan, et chaque mot des sous-titres est calé sur les vraies pauses de ta voix. Si
  le découpage est douteux, l'atelier le dit (« Synchro incertaine… ») : écoute le plan signalé. « État de l'outil » dit
  si ta clé marche et ce qu'il faut corriger sinon.
- Sur un plan : **Note pour Claude** (« le père est trop petit… ») ; puis « Les faire faire » : Claude les fait toutes.
  **Voix de ce plan** : l'écouter, la refaire, ou **importer ta voix** enregistrée ailleurs (téléphone, site ElevenLabs).
- **Publier** : télécharge le MP4, prends l'image de couverture, copie les textes ; une fois en ligne, « Je l'ai publiée
  aujourd'hui » : la page Analyse s'ouvre sur ses chiffres.
- **Analyse** : pour chaque vidéo publiée, ses chiffres TikTok et Instagram — tape-les, ou « Lire une capture d'écran »
  (choisis-la, glisse-la ou colle-la avec Ctrl+V : Claude lit les chiffres, vérifie ceux qui sont surlignés) — et ce qui
  compte d'abord : les vies touchées (commentaires de foi, demandes de prière, messages), ce que disent les gens. Puis
  « Demander à Claude » (1 à 3 minutes) : il relit tes vidéos (il les a écrites) et dit ce qui marche, ce qui coince, des
  leçons pour les prochaines (« Ajouter à la charte » : il les suivra) et une idée pour la suivante (« En faire une
  vidéo »). Noter les chiffres ne touche jamais à la vidéo : le MP4 reste à jour.
- **Identité** : télécharge la photo de profil (la même sur les deux comptes), écris le nom du compte quand tu l'as
  choisi, copie la bio proposée, et regarde ton profil tel qu'on le verra, avec tes vraies couvertures.
- Raccourcis : Espace (lire), C (écrire à Claude), Z (ce que cache TikTok), F (plein écran), ? (tous les raccourcis).
- **Claude voit ce que tu fais** : quand tu lui écris, il sait quelle vidéo, quel plan et quel instant tu regardes, ce que tu
  es en train d'écrire, tes derniers gestes. Dis simplement « là, le bras est bizarre » : il voit l'image. Et quand il
  améliore l'atelier, la page se met à jour toute seule (rien à relancer).

## 5. Les commandes à la main (si tu veux)
| Commande | Ce que ça fait |
|---|---|
| `python vf.py interface` | l'atelier (le même qu'au double-clic) |
| `python vf.py apercu videos/v04` | une planche d'images de contrôle |
| `python vf.py voix videos/v04 --plan 7` | régénère la voix d'un seul plan |
| `python vf.py finir videos/v04` | comme « Créer la vidéo » : images contrôlées → MP4 → textes de publication |
| `python vf.py analyser` | comme « Demander à Claude » dans Analyse : ce qu'on retient des vidéos publiées |
| `python vf.py rendu videos/v04 --musique ma_musique.mp3` | rendu avec un morceau choisi sous la voix |
| `python vf.py empaqueter` | `dist/videos-foi.skill`, à importer dans claude.ai pour garder le skill à jour là-bas aussi |

## 6. Mettre le projet sur GitHub (conseillé)
Crée un dépôt **privé**, puis `git remote add origin …` et pousse. Le `.gitignore` exclut déjà la clé, les voix et
les rendus. Tu gardes l'historique de chaque amélioration du moteur.

## En cas de souci
- `python vf.py docteur` dit ce qui manque.
- Windows : si `python` n'est pas reconnu, essaie `py vf.py …`.
- Pas de clé ElevenLabs ? Génère la voix sur le site avec `videos/<nom>/video_voix_elevenlabs.txt` (écrit par
  `vf.py verifier`), pose le fichier en `videos/<nom>/voix.mp3`, puis `vf.py rendu`.
