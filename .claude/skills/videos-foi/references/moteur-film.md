# Le moteur de film : tout générer à partir du script

**Principe (Alexis, 23/11) : aucune banque de lieux ni de personnages.** Pour chaque vidéo, Claude DÉCRIT les
personnages et COMPOSE les lieux dont CE script a besoin ; le moteur les construit, les met en perspective, les
éclaire et les anime. Le moteur ne contient que des **outils universels** :
- un **squelette 3D** de personnage (vue de face → profil → dos, cinématique inverse des bras et des jambes, marche à
  pieds plantés), habillable à l'infini par description ;
- des **générateurs de lieux** paramétrés (pièce, meubles, bâtiments antiques ou modernes, ville, arbres par espèce,
  végétation, sols, chemins, clôtures, animaux par espèce, accessoires, foule de gens tous différents) et des
  **matières** (ciel, nuages, relief, eau, pluie, neige, particules, rayons, brume, lumières, feu, éclairs) ;
- une **caméra 2,5D** qui cadre les personnages qu'on lui nomme, la profondeur de champ, l'étalonnage, le grain ;
- les **graphismes d'explication** (texte cinétique calé sur la voix, icônes qui se dessinent, annotations
  manuscrites, listes, comparaisons, chiffres, cartes de verset) ;
- la **synchro** au mot (tout ce qui a un `"mot"`) et des lèvres (Rhubarb, sur la vraie voix).

**Rien n'est limité à un stock (Alexis, 30/11 : « des créations littéralement infinies, du sur-mesure »).** Ce qu'aucun
générateur ne fait, Claude le CONSTRUIT pour ce script avec le langage de construction (§ 3 bis) : n'importe quel objet,
meuble, machine, véhicule, façade, enseigne — en perspective, éclairé, ombré, aussi précis que le reste. Les objets
« déjà prêts » (`"gen": "objet"`) ne sont que des raccourcis ; on ne choisit jamais une idée, un plan ou un décor parce
qu'il existe déjà. Le SVG à la main (`"svg"`) n'est plus qu'un dernier recours (sans perspective ni lumière).

Rendu : Chromium (Playwright) dessine chaque image, ffmpeg encode ; Python cale la voix, les sous-titres, les lèvres
et le son. Exemple complet et vérifié, 100 % généré (aucun fichier de décor) : `assets/exemple-film/film.json`
(« Trop loin pour revenir ? », le fils prodigue, Luc 15).

```bash
python3 scripts/verifier_film.py video.json --bible charte.md                           # message + structure, texte voix
python3 scripts/atelier.py --racine <projet> --bible charte.md                         # L'ATELIER : toute la vidéo dans le navigateur
python3 scripts/film.py video.json --bible charte.md --apercu apercu --moments 0.3,0.85  # images de contrôle + planche
python3 scripts/voix.py video.json [--plan 7]                                           # ElevenLabs : un mp3 par plan
python3 scripts/film.py video.json --bible charte.md --voix-plans voix_plans --sortie rendu   # le MP4 final
python3 scripts/film.py video.json --bible charte.md --voix voix.mp3 --sortie rendu     # (voix d'un seul fichier)
python3 scripts/icones.py heart                                                         # chercher une icône (mots anglais)
```
Dans le kit Claude Code, les mêmes commandes s'écrivent `python vf.py verifier|apercu|voix|rendu videos/v03` ; l'atelier :
`python vf.py interface` (ou double-clic sur « Ouvrir l'atelier »).

## 0. Le format « lumière » (par défaut ; `"style": {"format": "plein_ecran"}` pour l'ancien format à sous-titres)
Notre identité visuelle (inspirée pour la PRÉCISION et la NARRATION des meilleures vidéos d'enseignement, jamais
copiée) :
- **L'image vit dans une fenêtre en arche** (un vitrail, une porte ouverte) bordée d'un filet d'or, posée sur un
  **panneau bleu nuit** ; l'arche fait x 120 → 960, y 245 → 1146 (réglable : `"style": {"fenetre": {…}}`) : **dans ce que montrent VRAIMENT
  TikTok et Instagram** (30/11, mesuré sur les écrans d'Alexis : sur un téléphone haut, la vidéo 9:16 remplit la hauteur et
  perd ≈ 97 px de chaque côté ; l'heure et les onglets couvrent le haut jusqu'à y ≈ 240, les boutons le bord droit x ≥ 860 de
  y 830 à 1700, le nom et la légende le bas dès y ≈ 1480 — `ZONE_SURE` dans `film.js`, la touche Z de l'atelier les montre).
  Tout est **composé dans la fenêtre de référence** (x 46 → 1034, y 70 → 1130 : les cadrages, les `y_ecran`, les `y` et
  `position` des graphismes s'écrivent toujours dans ces coordonnées) puis réduit d'un seul facteur dans l'arche réelle :
  chaque plan garde la composition pour laquelle il a été pensé et contrôlé. Le texte dit passe entre x 220 et 860, de
  l'arche à y 1480 (jamais sous les boutons ni sous la légende).
- **Sous l'arche, le texte dit** : par morceaux de phrase (coupés sur la ponctuation, jamais après un article), mot
  à mot avec la voix ; les mots à venir sont bleu-gris, **le mot dit s'allume en or** (« Ta parole est une lampe à
  mes pieds »), les mots dits restent ivoire. Police Fraunces. Pas d'autres sous-titres.
- **Le moment clé passe de la nuit à la lumière** : le lieu (ou le plan) prend un panneau doré
  `"panneau": {"fond": "#f6cf7d", "fond2": "#e39a42", "texte": "#2b1c0e", "gris": "#a8742f", "actif": "#fffaf0",
  "lueur": "#fff3c4"}` — UNE fois par vidéo, sur LA phrase.
- **Les personnages** : `"traits": "simple"` (yeux-points, sourcils, bouche simple — le style de la chaîne),
  `"tete": 1.15–1.4` (tête plus grande, plus expressive) ; `"traits": "aucun"` = silhouette sans visage (une
  figure vue de loin, une foule symbolique). Pas de contours ; ombres découpées douces ; mains en moufle.
- **Les petits signes** qui montrent ce qu'on ressent (§ 5) : ondes d'angoisse, goutte, cœur qui bat, bulle,
  pensée (avec une icône ou une petite scène), traits qui assaillent, téléphone avec message.
- **Le son** : la voix seule, bien vivante, devant ; **aucun son fabriqué** (ni musique composée, ni souffle, pop ou carillon,
  ni ambiance, ni bruitage : Alexis les trouvait mauvais, 29/11). La musique est un VRAI morceau : ajoutée dans TikTok
  en publiant (sous licence, choisie à l'oreille ; « Volume » : son original 100 %, morceau 10–15 %), ou un morceau
  qu'Alexis importe dans l'atelier (`videos/<nom>/musique.mp3`, ou `--musique fichier`) : mixé sous la voix en stéréo,
  fondu d'entrée et de sortie, bouclé s'il est court, un peu plus bas quand on parle (`"style": {"niveau_musique_db": -15}`).
  Le **contrôle du son** à chaque rendu (`rendu/son.json` + une ligne) : −14 LUFS ± 1 (mastering en deux passes),
  crête ≤ −1,5 dBTP, voix ≥ 14 dB au-dessus de la musique ; un brouillon sans voix vise −21 LUFS.
- Repères de cadrage : la caméra `cadre` place les visages dans l'arche (pas besoin d'éviter des sous-titres) ;
  laisser le haut de l'arche respirer ; les groupes larges : `y_ecran` 450–700 (coordonnées de la fenêtre de référence).

## 1. La structure du JSON
```jsonc
{
  "titre": "Trop loin pour revenir ?", "type_video": "recit", "passage": "Luc 15:11-32", "pont": {"ref": "Luc 15:18"},
  "mots_rouges": ["Jésus", "Dieu"],                         // en corail dans les sous-titres
  "style": {"format": "lumiere", "grain": 0.05},
  "mots_par_seconde": 3.0,                                   // voix vivante
  "personnages": { "theo": {…}, "fils": {…}, "jesus": {…} },   // § 2 — décrits pour CE script
  "lieux": { "salon": {…}, "maison": {…}, "champ": {…} },        // § 3 — composés pour CE script
  "plans": [ {…}, {…} ]                                          // § 4 — une phrase = un plan
}
```

## 2. Les personnages (une description, pas une banque)
```jsonc
"theo": {
  "age": "jeune",              // bebe | enfant | ado | jeune | adulte | age   (les proportions suivent l'âge)
  "silhouette": "homme",       // homme | femme ; "corpulence": 0–1 ; "taille": 1 (0,8 petit → 1,15 grand)
  "peau": "#c48a5e", "yeux": "#4a3020",
  "cheveux": {"style": "boucles", "couleur": "#1c130d"},    // court | mi_long | long | boucles | chignon | queue | rase | degarni | chauve
  "barbe": {"style": "courte", "couleur": "#2b1d14"},       // courte | longue | moustache | naissante
  "haut": {"couleur": "#3d4a6b", "col": "capuche", "manches": "longues", "longueur": "hanches", "larges": false},
                               // col : rond | v | chemise | capuche | tunique | aucun ; manches : longues | trois_quarts | courtes | aucune
                               // longueur : taille | hanches | genoux | chevilles (tunique, robe : la robe suit les jambes et
                               // ne s'ouvre jamais en voile ; en marchant, les mollets sortent dessous)
  "bas": {"type": "pantalon", "couleur": "#2b2b33"},        // pantalon | short | jupe | null (sous une tunique longue)
  "manteau": {"type": "drape", "couleur": "#8e2b26"},       // drape (en travers de l'épaule) | veste | cape
  "ceinture": "#4a3423",
  "chaussures": {"type": "baskets", "couleur": "#eee"},     // chaussures | baskets | sandales | bottes | pieds_nus
  "coiffe": {"type": "voile", "couleur": "#d9cbb0"},        // voile | keffieh | turban | capuche | casquette | bonnet | couronne |
                                                            // couronne_epines | casque | {"svg": "…"}
  "tient": "telephone",        // ce qu'il a en main par défaut (ou {"svg": "<g>…</g>", "x", "y", "rot", "echelle"}) ;
                               // une action peut le changer : {"tient": null}
  "gloire": 0                  // une lumière qui émane (un ange) : 0–1
}
```
Un même personnage qui CHANGE (riche puis en haillons, avant/après) = deux descriptions (`fils`, `fils_pauvre`) avec
le même visage (peau, cheveux, âge) et d'autres vêtements : c'est l'histoire qui se voit.
Règles : les gens de la Bible ont la peau mate et les cheveux sombres du Proche-Orient (varier #9c6644 → #e0b08a),
tuniques et manteaux de couleurs naturelles ; les gens d'aujourd'hui ressemblent aux spectateurs (toutes origines).
Jésus : tunique claire, manteau rouge profond, visage `doux`, jamais comique. **Dieu le Père n'est jamais un
personnage** : les identifiants `dieu`, `pere`, `père`, `esprit`… sont refusés (le père d'une parabole s'appelle
`pere_histoire`, jamais `pere`).

## 3. Les lieux : composer avec les générateurs
Un lieu = des **couches** à des **profondeurs** (0 = l'infini, 1 = le plan des personnages, > 1 = premier plan flou).
La caméra les déplace en parallaxe ; la profondeur de champ floute ce qui est loin de la mise au point.

**Le sol et la perspective** (`"sol"`) : c'est ce qui rend le monde LOGIQUE. Avec `"sol": {"horizon": 1000,
"y_ref": 1650, "echelle": 1}`, tout ce qui est posé au sol (personnages, meubles, animaux, accessoires, bâtiments)
prend automatiquement la taille de sa profondeur : plus c'est haut à l'écran (près de l'horizon), plus c'est loin et
petit ; un adulte mesure ≈ 460 px × `echelle` debout à `y_ref`. Les tailles des objets s'écrivent **à `y_ref`**
(un canapé : `l` 620, `h` 300 ; un cochon : `taille` 250). Qui passe devant qui suit les pieds (`y`), même pendant
une marche en profondeur. Un personnage marche vers `x` ET `y` (il se retourne tout seul de face ou de dos).

```jsonc
"maison": {
  "ambiance": "village",                                     // son : vent | mer | pluie | nuit | ville | village | interieur | …
  "sol": {"horizon": 1000, "y_ref": 1650, "echelle": 1},
  "heure": "matin",                                          // nuit | aube | matin | midi | soir | or (§ 3 bis)
  "lumiere": {"cote": -1, "couleur": "#fff1d6", "ombre": "#3a2a3a", "rim": 0.6},
  "etalonnage": {"teinte": "#f2b46b", "teinte_force": 0.12, "contraste": 1.06, "saturation": 1.05},
  "couches": [
    {"gen": "ciel", "haut": "#78aedb", "bas": "#f6dcb0", "horizon": 1000, "astre": [880, 380, 56], "profondeur": 0},
    {"gen": "relief", "y": 990, "amplitude": 190, "couleur": "#c9b38a", "profondeur": 0.15},
    {"gen": "ville", "style": "antique", "rangees": [{"y": 1010, "h": [80, 150], "echelle": 0.42}], "brume": "#f0dcb8", "profondeur": 0.4},
    {"gen": "sol", "y": 1000, "matiere": "terre", "couleur": "#c9a874"},
    {"gen": "batiment", "x": 300, "y": 1330, "l": 760, "h": 560, "style": "antique", "porte_x": 0.25},
    {"gen": "arbre", "espece": "olivier", "x": 110, "y": 1400, "hauteur": 560},
    {"gen": "vegetation", "zone": [-200, 1640, 1300, 1980], "types": ["herbe", "cailloux", "fleurs"], "densite": 0.3}
  ]
}
```
Dessiner PLUS LARGE que l'écran (x −400 → 1500). Un lieu a ses `couches` (le décor) et peut avoir ses `objets` (un banc, un lampadaire : dans chacun de ses plans,
triés en profondeur avec les personnages) ; un plan peut ajouter ses propres `couches` et `objets`. Une clé de lieu
inconnue est une ERREUR du vérificateur (le moteur l'ignorerait sans bruit).

**Générateurs de lieux** (`"gen"`, tous paramétrés, aucun décor tout fait) :
| gen | quoi | réglages |
|---|---|---|
| `piece` | intérieur en perspective : mur du fond, murs latéraux, plafond, sol | `fond: [x0,y0,x1,y1]`, `mur: {couleur, matiere: enduit\|pierre\|brique\|bois\|papier\|carrelage}`, `sol: {couleur, matiere: parquet\|dalles\|carrelage}`, `plafond`, `fenetres: [{x,y,l,h, ciel: nuit\|jour\|aube\|#…, ville, lune, pluie, rideaux}]`, `portes: [{x,l,h,couleur,ouverte}]`, `cadres`, `lumiere: {x,y,r,couleur,intensite}` |
| `meuble` | lit, table, bureau, chaise, banc, canape, etagere, commode, jarre, boite | `type`, `x`, `y` (coin avant gauche au sol), `l`, `h`, `prof`, `couleur`, `couleur2` (tissu) |
| `volume` | boîtes en perspective (muret, estrade, comptoir, caisse) | `boites: [{x,y,l,h,prof,couleur}]` |
| `batiment` | maison antique (enduit, terrasse, poutres, porte en bois, petites fenêtres) ou immeuble moderne | `x`, `y`, `l`, `h`, `style: antique\|maison\|moderne\|immeuble`, `porte_x`, `porte_ouverte`, `escalier`, `toit: plat\|pente\|dome`, `fenetres: {rangs, colonnes, allumees}`, `auvent` |
| `ville` | rangées de bâtiments générés (village de Galilée, ville moderne la nuit) | `style`, `rangees: [{y, h:[min,max], echelle}]`, `de`, `a`, `nuit`, `brume` |
| `arbre` | olivier, palmier, chene, pin, cypres, sapin, figuier, saule, acacia, nu (famine, hiver), buisson | `espece`, `x`, `y`, `hauteur`, `couleur`, `vent`, `seed` |
| `vegetation` | herbes au vent, fleurs, roseaux, buissons, cailloux, en profondeur | `zone`, `types`, `densite`, `couleur`, `fleurs` |
| `rochers`, `sol`, `chemin` | rochers ; sol texturé (herbe, sable, terre, pave, dalles, route) ; route qui file vers l'horizon | `sol: {y, matiere, couleur}` ; `chemin: {de, a, largeur, couleur, sinueux}` |
| `cloture`, `auge`, `feu` | clôture en perspective ; auge ; feu de camp animé — ou feu de BRAISES (charbons qui rougeoient, flammes basses) avec le repas posé dessus (Jean 21:9) | `de`, `a`, `hauteur` ; `l`, `contenu` ; `taille`, `braise`, `poissons`, `pains` |
| `objet` | 39 objets à leur taille réelle (cm), dans la perspective du lieu : maison (frigo, plan_travail, table_repas, tv, ordinateur, lampe_pied, suspension, plante, tapis, cadre, horloge, miroir, lavabo), école (tableau, pupitre, casiers, sac), hôpital (lit_hopital, perfusion, moniteur), église (banc_eglise, autel, vitrail, cierge), rue et transports (voiture, abribus, feu_tricolore, poubelle, haie, enseigne, siege_bus, barre_bus, fenetre_bus qui défile), guirlande, époque (etal, colonne, arcade, rouleau, filet) | `type`, `x`, `y`, `l`/`h`/`prof` (px à y_ref, sinon la taille réelle), `couleur`, `couleur2`, `allume` ; accroché au mur : `y_sol` = le pied du mur ; `lampe_pied`, `suspension`, `tv`, `ordinateur`, `cierge`, `vitrail` (et `abribus` si `allume`) sont des SOURCES |
| `premier_plan` | ce qui passe flou devant nous : feuillage, rideau, porte, etagere, rambarde | `type`, `cote`, `couleur`, `opacite`, avec `"devant": true` |
| `lampadaire` | lampadaire de rue (mât, crosse, lanterne) ; allumé : cône de lumière et flaque au sol, et c'est une SOURCE qui éclaire les personnages | `x`, `y`, `h` (≈ 430), `sens`, `allume`, `lumiere`, `couleur` |
| `animal` | porc, mouton, agneau, chevre, ane, cheval, chien, boeuf, chameau, colombe, coq, poule (le coq `pose: chante` : tête levée, bec ouvert, trois petits arcs — on l'entend sans bruitage) | `espece`, `x`, `y`, `taille`, `sens`, `pose: debout\|broute\|marche\|couche\|chante`, `couleur` ; perché (muret, toit) : `y_sol` = le sol sous lui (sa taille), `profondeur` = celle de son support |
| `accessoire` | pieces, bourse, coupe, pain, lampe (à huile, flamme vivante), bougie, telephone, livre, cruche, carouges, assiette, tasse, baton, panier | `type`, `x`, `y`, `taille`, `couleur`, `allume`, `n` |
| `foule` | des gens GÉNÉRÉS, tous différents (âge, peau, vêtements, coiffes), tournés vers ce qu'ils regardent | `n`, `zone`, `epoque: antique\|moderne`, `vers: [x, y]`, `poses`, `seed`, `sexe: homme\|femme` et `enfants: false` (QUI est là, fidèle au texte : les onze disciples = `"sexe": "homme", "enfants": false`) |
| `barque` | barque de pêche de Galilée (coque, plat-bord, mât et voile latine), DANS l'eau, qui tangue (l'eau devant la coque reste à niveau, ses bords se fondent dans le lac) | `x`, `y` (ligne de flottaison), `l`, `sens`, `voile`, `tangue` (degrés, 0 = immobile), `couleur`, `eau` — passagers : `"porte_par"` + `"coupe_y"` |
| `puits` | margelle de pierres, poutre, corde et seau | `x`, `y`, `r`, `seau`, `couleur` |
| `tombeau` | tombeau taillé dans le roc, pierre ronde | `x`, `y`, `l`, `h`, `ouvert` (0 fermé → 1 roulée), `lumiere` (0–1 : le tombeau vide), `couleur` |
| `croix` | **avec retenue** : du bois nu, jamais de corps ; une ou trois, souvent de loin en contre-jour | `x`, `y`, `h`, `n: 1\|3`, `ecart`, `silhouette`, `couleur` |
| `temple` | le Temple de Jérusalem (stylisé) : sanctuaire blanc et or, portiques, marches | `x`, `y`, `l`, `h`, `couleur`, `or` |

**§ 3 bis — La lumière qui raconte** (`eclairage.js`, banc `heures`). `"heure"` sur le lieu (ou le plan) règle tout
d'un coup : le soleil (couleur, hauteur, côté `lumiere.cote`), la couleur des ombres, l'exposition (la nuit est
sombre et bleue, pas seulement le ciel), les **ombres portées** des personnages (longues à l'aube et au soir, courtes
à midi, aucune la nuit), le **voile de profondeur** (le lointain s'efface dans l'air), la vignette ; un `ciel` sans
couleurs prend celles de l'heure, et le soleil ou la lune se place tout seul — sauf sous l'orage (un lieu avec
`pluie`, `neige` ou `eclair`, ou `"couvert": true`) : ni soleil, ni lune, ni étoiles. Sans heure : lumière neutre, ombres
portées dehors seulement. `"lumiere": {"contre_jour": true}` : silhouettes bordées de lumière, ombres vers nous.
Une **source** posée dans le plan (`lumiere`, `feu`, lampe, bougie) éclaire le côté des personnages tourné vers elle
(à moins de 620 px). Le soir et la nuit, l'**écran d'un téléphone** tenu éclaire le visage penché dessus (une lueur
froide, automatique dès que l'exposition baisse). Le **moment clé** (panneau doré) s'illumine DANS la scène : la lumière dorée monte depuis le
soleil en ≈ 1 s. `"ombre": false` sur un acteur supprime son ombre portée. Raconter avec l'heure : partir le soir,
revenir dans l'or ; la nuit de l'angoisse, l'aube de la réponse.
**Matières** : `ciel` (dégradé, astre, étoiles), `nuages`, `relief`, `eau` (calme → tempête), `pluie`, `neige`,
`particules` (poussière, braises, lucioles), `rayons`, `brume`, `lumiere` (halo de lampe, d'écran, de feu),
`eclair` (`instants: [{"mot": …}]`, + tonnerre). Une couche ou un objet sans générateur : `"svg": "<g>…</g>"`.
Un objet hors-sol (une lumière, des rayons) se range dans la profondeur avec `"y_sol"`.

**Faire vivre un dessin SVG** : `<g data-anim='{"type": …}'>` — `balance`, `flotte`, `vague`, `tangue`, `pulse`,
`tourne`, `vent`, `derive`, `vacille`, `scintille`, et des images-clés `"cles": [{"t": 0, "x": 0}, {"mot": "ouvre",
"x": 120}]`. Les générateurs le font déjà (feuillages, herbes, queues, têtes des animaux qui broutent, flammes).

## 3 bis. Construire sur mesure (`"gen": "construction"`, `scripts/film/web/construire.js`)
Pour tout ce que le script demande et qu'aucun générateur ne fait — un violon, une machine à café, un vélo, un comptoir
de laverie, un lit de camp, une façade d'immeuble, un abribus, un panneau de basket —, Claude le **construit pour ce
script**, comme un menuisier : pièce par pièce, **en centimètres, aux vraies dimensions**. Le moteur met chaque pièce en
perspective dans le lieu, teinte chaque face selon la lumière (dessus clair, côtés plus sombres, dessous plus encore,
comme les meubles), cache ce qu'on ne voit pas, range les pièces de l'arrière vers l'avant, pose l'ombre au sol.
```jsonc
{"gen": "construction", "nom": "machine à laver", "x": 70, "y": 1000,     // x, y : coin avant gauche AU SOL (comme un objet)
 "rotation": 25,                       // degrés autour de la verticale (une chaise tournée)
 "suspendu": true,                     // au mur, au plafond : pas d'ombre au sol (sinon le bas doit toucher y = 0)
 "siege": true,                        // on peut s'y asseoir (le vérificateur ne crie plus « assis dans le vide »)
 "lumiere": {"a": [22, 160, 22], "couleur": "#ffe2a8", "rayon": 70},   // elle éclaire (halo, et les visages voisins)
 "matieres": {"coque": "#e8e4dc"},     // ses propres noms de couleurs, si on veut
 "pieces": [
   {"forme": "boite", "a": [0, 0, 0], "t": [60, 85, 60], "c": "plastique", "arrondi": 2},
   {"forme": "anneau", "a": [30, 40, -0.8], "axe": "z", "r": 19, "epaisseur": 2.2, "c": "chrome"},
   {"forme": "cylindre", "a": [30, 40, -0.4], "axe": "z", "r": 17, "long": 0.4, "c": "#3a4a5a", "matiere": "verre"}]}
```
**Le repère de l'objet** : x vers la droite, y vers le HAUT (0 = le sol), z vers le FOND (0 = la face avant, négatif =
devant elle). Les mesures sont en cm (un adulte ≈ 175, une porte ≈ 208, une table ≈ 75, une assise ≈ 45, une tasse ≈ 9).
**Les formes** (toutes en cm) :
| forme | ce qu'elle fait | mesures |
|---|---|---|
| `boite` | un pavé (caisson, plateau, pied, porte, écran posé) | `a` coin avant gauche bas, `t` [largeur, hauteur, profondeur], `arrondi` |
| `plaque` | une face plane quelconque (écran incliné, toit, pente, vitre) | `points` [[x,y,z]…] (3 ou plus, dans un même plan) |
| `extrusion` | une silhouette avec une épaisseur (corps de guitare, dossier, lettre découpée) | `a`, `contour` [[x,y]…] (face avant), `prof`, `lisse` |
| `cylindre` | un rond qui s'allonge (pied, colonne, roue pleine, cône si `r2`) | `a` centre d'un bout, `axe` y/x/z ou [dx,dy,dz], `r`, `long`, `r2`, `creux` |
| `tour` | un volume tourné (vase, bouteille, tasse, abat-jour, pot) | `a` centre du bas, `profil` [[rayon, hauteur]…] de bas en haut, `ouvert` |
| `sphere` | une boule, un œuf (tête de lampe, feuillage, bouton) | `a` centre, `r` ou [rx, ry, rz] |
| `tube` | une barre ou un fil qui passe par des points (cadre de vélo, guidon, anse, câble) | `points`, `r`, `courbe` (true : lissé) |
| `anneau` | un cercle épais (roue, cerceau, hublot, panier de basket) | `a` centre, `axe`, `r`, `epaisseur` |
| `coussin` | une forme molle (matelas, assise rembourrée) | `a`, `t`, `arrondi` |
| `etoffe` | un tissu posé qui retombe (nappe, drap, couverture) | `a`, `t`, `tombe` |
| `texte` | une inscription (enseigne, étiquette) — jamais du HTML | `a`, `texte`, `taille`, `police` voix/interface/main |
**Répéter** : `"repeter": {"n": 4, "pas": [37, 0, 0]}` (des pieds, des marches, des étagères, une rangée de fenêtres).
**Couleur** (`c`) : un code `#rrggbb` ou une **matière** qui donne la couleur ET le fini (la lumière qu'elle renvoie) :
`bois`, `bois_clair`, `bois_sombre`, `metal`, `chrome`, `laiton`, `fonte`, `or`, `verre` (transparent), `plastique`,
`ceramique`, `cuir` (brillants), `tissu`, `pierre`, `beton`, `terre_cuite`, `papier`, `caoutchouc` (mats), `ecran` (il
luit), `ecran_eteint`. Une couleur à soi avec un fini : `"c": "#c9473a", "matiere": "brillant"` (mat, brillant, metal,
verre, ecran).
**Comment bien construire** (c'est là que se joue la précision) :
1. Partir des VRAIES dimensions de la chose (les chercher si besoin) et d'un croquis mental vu de face : quelles pièces,
   où elles se touchent. Tout ce qui est posé touche ce qui le porte (le bas d'une tasse = le haut du plateau).
2. Peu de pièces bien placées valent mieux que beaucoup : 3 à 15 en général ; un détail qui raconte (le hublot, la
   tasse rouge, l'enseigne allumée) plutôt que dix qui encombrent.
3. Ce qui est collé sur une face (une poignée, un bouton, un hublot) est juste devant elle : z = -0,5 à -1.
4. Un ensemble posé sur un autre (la machine à café sur le comptoir) peut être dans la même construction : ses pièces
   commencent à la hauteur du plateau.
5. REGARDER le résultat en grand (`vf.py apercu`, ou `node gen.js cas.json out.png` dans `scripts/film/test/`) avant de
   continuer : une pièce qui flotte, qui traverse, qui manque se voit tout de suite. Le vérificateur dit si l'ouvrage
   flotte (« suspendu » s'il est au mur), si une forme ou une mesure manque, si une matière n'existe pas.
Bancs de référence (des choses qui n'existent nulle part dans le moteur, construites de zéro) :
`scripts/film/test/bancs/construire/` (une laverie, une rue, des gros plans).

## 4. Les plans (une phrase = une image)
```jsonc
{
  "texte": "Mais son père le voit arriver de loin.",          // lu par la voix + sous-titres
  "registre": "recit", "appui": ["Luc 15:20"],               // aujourdhui | recit | explication | invitation ; bible.md
  "cite": [{"ref": "Luc 15:18"}],                            // pour chaque « … » dit (qui: "jesus" pour ses paroles)
  "lieu": "route", "transition": "fondu",                     // coupe | fondu | noir | blanc
  "camera": [{"t": 0, "cadre": ["pere_histoire", "fils"], "plan": "large"},
             {"mot": "loin", "cadre": "pere_histoire", "plan": "americain", "tremble": 0.2},
             {"t": "fin", "x": 600, "y": 1150, "zoom": 1.3}],   // ou x / y / zoom à la main
  "acteurs": [{"id": "pere_histoire", "x": 330, "y": 1800, "sens": 1,
               "actions": [{"t": 0, "pose": "debout", "visage": "inquiet", "vue": 160},
                           {"mot": "voit", "pose": "regarde_haut", "visage": "surprise"},
                           {"mot": "court", "pose": "court", "x": 900, "y": 1500, "duree": 2.6}]}],
  "objets": [{"gen": "animal", "espece": "porc", "x": 760, "y": 1760, "taille": 260, "pose": "broute"}],
  "graphiques": [ … § 5 … ],
  "pause": 0.5, "etalonnage": {…}
}
```
**La caméra cadre des PERSONNAGES** : `"cadre": id ou [ids]` + `"plan"` → le moteur calcule x, y, zoom pour que
ces personnages soient dans l'image ET leurs visages au-dessus des sous-titres. Plans : `ensemble` (le lieu, petits
personnages), `large` (en pied), `moyen` (des genoux à la tête), `americain`, `serre` (buste), `visage`. Réglages :
`y_ecran` (hauteur du visage, 760–1000), `x_ecran`, `zoom_k`, `dx`, `dy`, `tremble`. Progression type : `ensemble` ou
`large` pour situer → `moyen` pour l'action → `serre` / `visage` pour l'émotion. La caméra bouge toujours un peu.

**Le PLAN DE DÉTAIL (insert)** : la caméra cadre aussi une CHOSE — tout objet, construction, meuble ou couche du lieu
ou du plan qui a un `"id"` : `{"mot": "assiette", "cadre": "assiette", "plan": "detail", "coupe": true}`. Ce que la
phrase nomme se MONTRE (l'assiette qu'il fixe, la lettre qu'elle relit, la lampe qui reste allumée) : l'œil reçoit une
image neuve, la phrase devient concrète. Plans d'une chose : `detail` (elle occupe ≈ 60 % de l'arche), `serre`, `moyen`
(avec ce qui l'entoure), `large`. Le moteur mesure la chose sur son dessin même. Une tête ne doit jamais être à moitié
dans le cadre : soit elle est entière, soit elle est dehors. Le moteur s'approche donc un peu plus pour la sortir, sinon
il monte la chose dans l'image. S'il n'y arrive pas, le contrôle du cadrage le dit. Des mains ou un buste dans un plan de
détail, c'est voulu. Une chose ET un personnage (`["lettre", "marie"]`) se cadrent comme le personnage, élargis pour
que la chose entre. Pour les petits objets, il faut une chose construite qui ait du détail (§ 3 bis). L'agrandissement
s'arrête à ×12, au-delà du trait d'un objet pensé pour être vu de loin.

**Le corps** : `vue` 0 (de face) · 35 (trois-quarts, défaut) · 90 (profil) · 180 (de dos), `sens` 1 (vers la
droite) / −1. Poses : `debout`, `face`, `profil`, `dos`, `marche`, `court`, `assis` (sur un siège : les pieds au
sol à `y`, le siège derrière), `assis_sol`, `assis_sol_tete`, `assis_sol_jambes`, `pleure_assis`, `a_genoux`,
`accroupi`, `allonge`, `prie`, `prie_genoux`, `prosterne`, `mains_levees`, `bras_ouverts`, `accueille`,
`tend_main`, `tend_main_bas` (vers quelqu'un à terre), `prend_main`, `pointe`, `montre_haut`, `regarde_haut`,
`leve_tete`, `tete_baissee`, `mains_visage`, `bras_croises`, `pense`, `telephone`, `appel`, `lit`, `ecoute`,
`enseigne`, `benit`, `salue`, `peur`, `recule`, `rame`, `porte`, `tombe`, `se_noie`, `enlace` (deux personnages
face à face, à ≈ 65 px × échelle l'un de l'autre : les mains se posent sur le DOS de l'autre et le bras côté caméra
passe par-dessus lui ; `"bras_devant": true` fait de même pour une autre pose). Mises en scène éprouvées (banc
`etreinte`) : A — les deux de trois-quarts (`vue` 62, le fils `"angles": {"cou": 30, "penche": 14}`) ; B — l'un de face
(`vue` 35), l'autre de dos (`vue` 150), un peu devant lui (`y` + 20).
**Le jeu est automatique** (§ 7, bancs `transitions`, `gestes`, `secondaire`, `vie`) : chaque action part de l'état
RÉEL du corps (jamais de saut) ; chaque partie du corps a son retard, son élan contraire et son amorti (le buste
mène, la main arrive en dernier ; `"jeu": 0` mécanique, `1` défaut, `1.5` appuyé) ; se lever, s'asseoir ou
s'agenouiller passe par une pose de passage (penché, le poids sur les pieds ; 1 s par défaut) ; une marche pose son
dernier pas ; cheveux longs, voile, ourlet de robe et manteau suivent le corps avec retard (`"secondaire": false` sur
l'acteur pour l'enlever) ; la marche a son poids (plus bas au contact du pied) ; la respiration se voit et suit le
visage (rapide dans la peur, lente dans la paix) ; clignements irréguliers, et un de plus quand il change de pose ;
**au mot appuyé** par la voix (`*mot*` ou `mots_rouges`), il réagit un instant (tête et épaules qui tombent s'il
souffre, sourcils qui montent sinon ; `"reagit": false` sur l'acteur pour l'empêcher).
**Le regard** : `"regarde": "camera"` (il NOUS regarde : la tête se tourne vers nous — pour le « tu »), `"ciel"`,
`"sol"`, ou l'id d'un personnage du plan (ses yeux et sa tête le cherchent). Sans regard écrit, une pose qui tient
quelque chose à lire le regarde (`telephone`, `lit`).
**Une action sans pose** (un visage, un regard qui change au mot) garde la posture en cours — pose, angles, orientation :
assis, il reste assis. Une action AVEC une pose et sans angles reprend la pose telle quelle (« se lève » : debout).
**Toute autre attitude se règle** : `"angles": {"penche": 10, "torsion": 0, "cou": 20, "tete_cote": 0,
"tete_tourne": 0, "epaule_av": 80, "ecart_av": 14, "coude_av": 10, "paume_av": 90, "main_av": "ouverte",
"hanche_av": 86, "genou_av": 86, "assise": 1, …}` (av = bras/jambe côté caméra, ar = de l'autre côté) ou en
**cibles** pour les mains : `"cible_av": "visage"` (poitrine, coeur, ventre, bouche, visage, front, tete, devant,
haut, oreille, telephone, menton, hanche, dos) ou `[x, y, z]`. Mains : detendue | ouverte | poing | pointe | tient |
jointes | benit | griffe — en style papier, la main est 20 % plus grande, les doigts tendus se détachent (main
ouverte en éventail, index qui pointe, deux doigts qui bénissent) et les doigts pliés forment une moufle.
**Visages** : `neutre`, `doux`, `joie`, `rire`, `triste`, `pleure`, `peur`, `terreur`, `surprise`, `choc`,
`colere`, `inquiet`, `honte`, `determine`, `paix`, `prie`, `yeux_fermes`, `emerveille`, `fatigue`, `soulage`,
`tendre` ; `"regard": [x, y]` ; `"parle": 1` → avec `--voix`, la bouche suit la vraie voix (visèmes Rhubarb,
téléchargé une fois ; sinon bouche procédurale).
**Un visage sur mesure** (30/11 : les noms ci-dessus ne sont que des points de départ) : `"visage": {"base": "triste",
"bouche": .2, "sour_a": 10}` — l'émotion exacte de CE moment (un sourire triste, une peur retenue, la honte qui se
détend). Réglages, chacun borné à ce qu'un visage sait faire : `oeil` ouverture 0–1,4 · `paupiere` 0–0,55 · `sour_h`
hauteur des sourcils −0,3–0,6 · `sour_a` angle −25 (colère) – +25 (chagrin, inquiétude) · `bouche` courbe −1–1 ·
`ouvre` 0–0,9 · `plisse` joues 0–0,8 · `pupille` 0,55–1,2 · `regard_y` −1–1 · `rond` (bouche en O), `dents`, `larmes`,
`rougit`, `ferme_doux`, `etoiles` 0–1. Un visage passe en douceur d'un réglage à l'autre, comme d'un nom à l'autre.
**Ce qu'il tient, ce qu'il porte, construit sur mesure** (§ 3 bis, en cm) : `"tient": {"pieces": […], "droit": true}` —
l'origine (0, 0, 0) est le point que la main serre (l'anse d'une tasse, le manche d'un pinceau) ; `"droit": true` garde
l'objet debout quoi que fasse le poignet (tasse pleine, bougie, lanterne), sinon il suit l'axe de la main (téléphone,
pinceau, clé). Une pose qui serre : `porte`, `telephone`, `appel`, `pense`, `lit`, `prend_main`, ou `"main_av": "tient"`.
Porté : `"accessoires": [{"os": "dos", "pieces": […]}]` (dos, torse, bassin, main_av, main_ar : un sac à dos, un
badge, une sacoche). Les COIFFES restent celles que le moteur enroule autour du crâne (`coiffe.type`, toutes couleurs) :
une coiffe construite et collée sur la tête a été essayée et retirée le 30/11 (juste de face, fausse de profil).
Tout ce qui a un `"mot"` est calé sur ce mot (`"mot_n"` pour la 2e occurrence, `"decale"` en secondes).

## 5. Les graphismes : expliquer simplement
| type | quoi | réglages |
|---|---|---|
| `verset` | LA carte de la Parole (serif, mot à mot, référence) ; le monde se floute | `ref`, `texte` (sinon pris dans la Bible), `mot`, `y` |
| `texte` | texte cinétique : chaque mot apparaît QUAND LA VOIX LE DIT (`*mots*` en or) ; remplace les sous-titres ; sur le panneau doré (clair), il passe à l'encre sombre | `texte`, `y`, `taille`, `style: serif`, `synchro: false` (cascade), `fond` (assombrit le monde) |
| `liste` | 2–4 points qui arrivent au mot, avec icônes | `titre`, `items: [{texte, icone, couleur, mot}]`, `y`, `fond` |
| `compare` | deux cartes côte à côte (à l'époque / aujourd'hui) | `gauche: {titre, texte, icone}`, `droite: {…}`, `mot_droite`, `y` |
| `icone` | une icône Lucide qui se dessine (2 400 : `scripts/icones.py`) | `icone`, `position`, `taille`, `couleur`, `texte` |
| `note` | annotation manuscrite + flèche vers ce qu'on montre | `texte`, `cible: [x, y]` (monde), `position` (écran), `taille`, `rotation`, `courbe` |
| `cercle`, `fleche` | entourer / pointer un détail du monde | `cible`, `r`, `texte` |
| `chiffre` | un nombre qui compte (« 2000 ans ») | `valeur`, `de`, `suffixe`, `texte` |
| `lieu`, `titre`, `mot`, `etiquette` | nom du lieu et de l'époque ; titre de fin ; mot-clé ; étiquette | `texte`, `sous`, `t`, `fin` |
| **format lumière** | | |
| `citation` | LA carte de la Parole : nuit, filet d'or, petite lampe ; la citation s'allume mot à mot avec la voix (vérifiée mot pour mot). Sans `entete` : « PAROLE DE JÉSUS » seulement si le plan déclare `"cite": [{"ref": …, "qui": "jesus"}]`, sinon « LA BIBLE DIT » ; un en-tête qui nomme Jésus sans ce « qui » est une ERREUR (on ne met pas dans sa bouche ce que dit le récit) | `ref`, `texte` (sinon pris dans la Bible), `entete` (« PAROLE DE JÉSUS », « IL SE DIT »…), `mot`, `y` |
| `badge` | pastille nuit + filet d'or (« UNE HISTOIRE DE JÉSUS · LUC 15 », « 2 H DU MATIN », « LUC 15:20 ») | `texte`, `position`, `taille`, `fond: clair`, `icone` |
| `bulle` | bulle de parole près de la tête | `sur` (id), `cote`, `contenu: sourire\|gribouillis\|triste\|points\|coeur\|question\|exclamation`, `icone`, `texte` |
| `pensee` | bulle de pensée : une icône, un personnage, ou une VRAIE SCÈNE (le souvenir d'une table pleine, le rêve) | `sur`, `icone`, `acteur: {id, pose, vue, visage}`, ou `scene: {lieu, acteurs, objets, camera}` (une image dans l'image, voir dessous) |
| `ondes`, `goutte` | l'angoisse, le bruit ; la gêne, la peur | `sur`, `vitesse`, `couleur` ; `cote` |
| `coeur` | le cœur qui bat (vite : peur ; lent : paix ; rouge : amour) | `sur`, `bpm`, `dx`, `dy`, `taille`, `couleur` |
| `traits` | ce qui assaille quelqu'un (bruit, regards, pression) | `sur`, `de: gauche\|droite`, `n`, `vitesse` |
| `telephone` | un téléphone tenu vers nous : le message qui s'écrit, la PHOTO qui arrive | `position`, `taille`, `texte` (le message, ou la légende de la photo), `de` (la conversation, en haut : « Famille ♥ »), `photo: {lieu, acteurs, objets, camera, proportion}` (une image dans l'image ; `proportion` = hauteur / largeur, 0,75 par défaut), `rotation` — de `taille` ≥ 75 % de l'arche, c'est un plan sur l'écran : il cache le visage exprès |
| `fin` | l'écran de fin : la lampe allumée, la phrase, le passage | `ligne`, `texte`, `sous` |
| **enseigner** (`enseigner.js`) | | |
| `carte` | la carte EXACTE de la Palestine du 1er siècle (`assets/geographie/palestine_1er_siecle.json`, coordonnées sourcées ; lieux débattus marqués « ? ») : les lieux s'allument en or quand on les dit, le trajet se dessine, les étiquettes évitent l'eau et se décalent | `cadre: tout\|galilee\|lac\|judee\|samarie\|[lat0,lat1,lon0,lon1]` (`lac` : le lac de Galilée et ses villes), `lieux: ["Nazareth", {nom, mot}]`, `trajet: [lieux]`, `mot_trajet`, `regions`, `titre` — un lieu inconnu est une erreur (avec la liste) |
| `frise` | la frise chronologique : une ligne d'or, chaque date arrive avec la voix, « aujourd'hui » en lumière | `points: [{annee (négatif = av. J.-C.), texte, mot, ici, date}]`, `de`, `a`, `titre` |
| `definition` | un mot expliqué : sa langue d'origine (avec prudence : le sens établi, jamais une étymologie douteuse) | `terme`, `langue`, `original`, `translit`, `sens`, `ref`, `y` |
Les annotations se placent dans les zones libres : dans l'arche à côté des visages, jamais dans la colonne de boutons
des applis (x > 860 entre y 830 et 1700, `ZONE_SURE.boutons` de `film.js`, que le contrôle lit aussi) ni en bas. Les
bulles restent d'elles-mêmes dans l'arche, hors de cette colonne.

**L'IMAGE DANS L'IMAGE** (`photo` d'un téléphone, `scene` d'une bulle) : on MONTRE ce qu'une phrase décrirait, au lieu de
l'écrire (jamais « Photo : la grande table… » en texte). C'est une scène figée, décrite comme un plan : `lieu` (ou ses
`couches`), `acteurs`, `objets`, `camera`. Elle est dessinée par le même moteur, sur mesure (le lieu et les personnages
se décrivent comme les autres, dans `lieux` et `personnages`). Le moteur la dessine une fois, puis la cadre sur les
visages comme on prend une photo : le groupe remplit la largeur, les têtes sont au tiers haut. Les lèvres ne bougent pas.
Pour qu'on la lise, il faut des personnages proches les uns des autres, des enfants debout (assis derrière une table, on
ne voit que leurs cheveux), et un grand téléphone (`taille` ≈ 860, au milieu de l'arche).

## 6. Le contrôle (obligatoire avant le rendu)
1. `verifier_film.py` : zéro ERREUR (citations mot pour mot, paroles de Jésus et en-têtes qui les attribuent,
   personnages / lieux / clés de lieu / générateurs connus, mots présents dans le texte, durée). Alerte si un plan
   de plus de 5,5 s ne bouge pas : ni caméra, ni geste, ni graphisme qui vit avec la voix (carte dont les lieux
   s'allument ou dont le trajet se dessine, frise, liste, texte, comparaison, chiffre).
2. `film.py --apercu` : regarder `planche.png` ET des images pleine taille ; corriger chaque alerte **CADRAGE**. Le
   cadrage est contrôlé sur TOUT le plan (tous les 0,1 s, pas seulement aux images de la planche) et selon la vraie
   forme de l'arche : « personnage coupé au bord du cadre » (à moitié dedans — tout entier dehors, c'est un hors-champ,
   pas une alerte), « tête hors de la fenêtre », « tête coupée par l'arche » (plus de 15 % de la tête), avec
   l'intervalle dans le plan (« de 2,8 s à 3,7 s »). Une sortie voulue : `"hors_champ_ok": true` sur l'acteur. Les
   **sauts** aussi, à chaque image (30 i/s) : une tête, une main ou un pied qui bondit seul d'au moins 30 px
   (« !! SAUT plan 4 · marie : poignet av bondit de 142 px ») — souvent une `"transition"` trop courte.
   La **mise en page** aussi (tous les 0,1 s) : deux graphismes qui se recouvrent (« badge et pensee se recouvrent »),
   un graphisme posé sur un visage (« visage caché par liste »), un grand mot posé sur une tête, cheveux compris (« texte posé
   sur la tête »), un signe qui sort de l'arche, le texte dit qui ne tient pas sous l'arche, et tout ce qui est écrit sous les boutons de TikTok
   (à droite de x 940, entre y 770 et 1630 : « passe sous les boutons de TikTok »). Et le
   vérificateur, sans rien dessiner : ce qui flotte (posé sur l'horizon ou au-dessus), les échelles qui ne tiennent
   pas (un animal hors de ×0,5–×2 de sa taille habituelle, un personnage agrandi à la main), les noms inconnus (meuble,
   arbre, animal, matière de sol), les fenêtres, portes et objets accrochés à une hauteur impossible (en cm), l'eau qui ne
   finit pas sur l'horizon, un halo sans lampe, un objet trop grand pour une main.
3. **La grille « œil du réalisateur »** — Claude la passe en REGARDANT TOUTES les images de l'aperçu (pas un échantillon)
   puis des images du MP4 ; il dit ce qu'il a vu et corrigé, ligne par ligne (pas de note qu'il s'attribue à lui-même) :
   | # | Critère | Contrôle automatique qui aide |
   |---|---|---|
   | 1 | Les 2 premières secondes : la situation se comprend, un visage lisible, ça bouge | — |
   | 2 | Chaque phrase est MONTRÉE au moment où elle est dite (une phrase = une image) | mots introuvables (vérificateur) |
   | 3 | Cadrage : visages entiers dans l'arche, l'air au-dessus des têtes | CADRAGE |
   | 4 | Lisible sur un téléphone : personnages assez grands, silhouettes claires, rien ne se recouvre | MISE EN PAGE |
   | 5 | Le jeu : aucun saut, gestes au mot, émotions lisibles, regards dirigés, le moment fort touche | SAUT |
   | 6 | La lumière raconte : l'heure, les ombres, le moment clé qui s'illumine | — |
   | 7 | Le monde est logique : rien ne flotte, échelles, perspective, raccords d'un plan à l'autre | vérificateur |
   | 8 | Enseigner : chaque explication a son visuel juste et exact, aucun texte inutile | carte (lieux vérifiés) |
   | 9 | Le son : voix devant et vivante, aucun son fabriqué (un vrai morceau dessous, ou ajouté dans TikTok), −14 LUFS | `son.json` (+ l'écoute d'Alexis) |
   | 10 | Fidélité et porte : la Bible exacte, Jésus digne, une porte simple sans pression | vérificateur (Bible, appâts) |

## 6 bis. La précision (retour d'Alexis du 25/11 : « un taux de précision parfait »)
Aucun défaut de dessin n'est acceptable : un bras derrière le corps, une main dans le vide, un accoudoir décollé, un
voile sur le visage. Les règles sont AUTOMATIQUES dans le moteur, et contrôlées :
- **Meubles** : chaque pièce (accoudoir, dossier, pied, plateau, coussin) est placée dans le repère du meuble avec
  la même perspective que lui, et dessinée du fond vers l'avant — rien ne flotte à côté. Hauteurs réelles à `y_ref`
  (un adulte ≈ 460 px) : canapé ≈ 224 (assise à la moitié), chaise ≈ 237, banc ≈ 118, lit ≈ 170–180, table ≈ 197 ;
  le vérificateur alerte au-delà de ×0,8–×1,25.
- **Assis** : sur un siège (`assis`, `pleure_assis`, ou `"angles": {"assise": 1}`) il faut un siège sous lui
  (meuble, rochers, volume) — sinon le vérificateur alerte (« assis dans le vide ») ; par terre : `assis_sol…`. Un
  bras que le geste ne règle pas pose la main sur la cuisse (paume vers le bas) au lieu de pendre derrière ; la main
  posée et l'avant-bras passent devant la cuisse et la robe ; une personne assise se montre au moins de trois-quarts
  (de face, les cuisses vues en bout faisaient des boules).
- **Bras** : en deux calques — le haut du bras se range par l'épaule et le coude (il ne passe plus devant le menton),
  l'avant-bras et la main par la main ; les membres se mélangent en rotation (pas de bascule d'une image à l'autre).
- **Vêtements** : le pan arrière du manteau tombe à la verticale du bassin et jamais sous le sol (assis : au bord du
  siège ; par terre : pas de pan) ; la bande du manteau s'arrête à la taille quand on est assis ; le voile encadre
  le visage sans le couvrir (ses pans partent de derrière la joue jusqu'aux épaules).
- **Mains jointes** (prière) : elles ne tiennent rien — le téléphone disparaît.
- **Cadrage** : « corps coupé au bord du cadre » quand le CONTOUR DESSINÉ du personnage sort d'un côté alors qu'il y a la
  place de l'autre, ou des deux côtés (bras ouverts) hors gros plan. Un gros plan (tête ≥ 185 px) peut perdre ses épaules.
- **L'atlas** : `vf.py atlas` dessine TOUTES les poses × 3 vues × 3 personnages types, 40 portraits (8 têtes × 5 humeurs),
  tous les meubles et tous les objets → `bancs/atlas/` (21 planches, ≈ 25 s), et les COMPARE à la référence figée
  (`change_*.png` : référence | nouvelle). À regarder en taille réelle après TOUT changement du dessin ; un changement voulu
  et REGARDÉ se fige par `vf.py atlas --figer`. Des contrôles verts ne suffisent pas : un bord dentelé les passait tous.
- **Visage** (traits simples) : nez en coin (vrai profil), oreilles, paupières, joues ; rien ne dépasse du contour du
  visage. **Cheveux** : mèches et raie (plus de bonnet), mèches de côté d'un seul tenant, cachées sous une coiffe.
- **Épaules** : pente du cou (trapèzes), bras détaché du buste par une ombre de contact. **Écharpe du manteau** : un ruban
  enroulé sur le buste (il s'amincit en tournant, finit net à la ceinture). **Robe assise** : cuisses PUIS mollets.
- **De dos**, ce qui est devant la poitrine est caché (l'avant-bras se range par la main).
- **Debout sans geste** : chacun a son attitude, toujours la même (`RIG.ATTITUDES`) — jamais un mannequin.
- **Barque** : dessinée en deux, les passagers entre l'arrière et la coque (`porte_par`).
- **Bulles** : une bulle ne couvre jamais la tête (elle cherche sa place autour, rapetisse, sinon ne s'affiche pas) ; sa queue
  va vers la tête ; personne hors champ = pas de bulle. **Pièce fermée** : pas d'ombre portée de soleil. **Assis** : pas
  d'attitude « debout ».
- **!! DESSIN** : toute erreur de dessin (nombre impossible, générateur qui échoue) est une alerte de l'aperçu.
- **!! LISIBILITÉ** : luminance des visages mesurée sur l'image (minimum 0,14) ; la nuit, les personnages sont moins
  assombris que le décor, gardent leurs couleurs et portent un liseré de lumière (`eclairage.js surPersonnage`).

## 6 ter. Ce que le moteur règle tout seul (26/11 : « je veux LE truc sans erreur »)
Chaque règle ci-dessous est automatique ; le JSON n'a rien à dire de plus.
- **Les mains devant le visage** : un œil (et son sourcil) qu'une main approche se ferme, puis disparaît sous elle ; il
  se rouvre quand la main s'en va. Rien ne dépasse entre les doigts.
- **La robe en mouvement** se tend d'un appui à l'autre (genou levé, talon) : elle ne rentre jamais entre le mollet et
  la hanche ; le genou plié se voit sous le tissu.
- **Les cheveux longs** tiennent contre le crâne (pas d'oreillettes aux tempes) ; une main portée au visage fait remonter
  la mèche jusqu'à l'épaule (sa pointe ne ressort pas sous le coude). **Bouclés** : une lisière régulière de petites
  boucles (front, tempes, nuque), plus grosses vers le sommet, toutes attachées. **Dégarni** : une seule couronne.
- **La capuche baissée**, vue de dos, passe sous la tête et les cheveux.
- **L'ouverture d'une manche** vue de face est un creux dans l'ombre du tissu (jamais un disque gris uni).
- **Le lointain tient à l'horizon** : quand la caméra monte, descend ou s'approche, le ciel, les collines et la mer restent
  posés sur la ligne où finit le sol (la caméra qui descend n'avale plus les collines).
- **La lumière part de sa source** : `"gen": "rayons"` dans une pièce à fenêtre part de la vitre et finit sur sa tache au
  sol ; dehors, du soleil du ciel. Le chemin de lumière sur l'eau (`astre_x`) suit l'astre qu'on voit, et n'existe pas
  sans astre. Un soleil bas sur l'horizon reste chaud.
- **La barque** est coupée net par la ligne d'eau : en tanguant, elle n'en sort jamais ; dessous, l'ombre de la coque.
- **Une flèche de note** part du bord de ce qui est écrit, jamais à travers un mot.
- **Le texte dit** tient dans une colonne centrée (x 140 → 940) : jamais sous les boutons j'aime / commentaires de TikTok.
  Ses lignes sont équilibrées, et un article, une préposition, « ne », « te », « se » ne finissent jamais une ligne
  (`lie` sur le mot, dans `film.py` ; un bloc lié ne dépasse pas 16 caractères, pour toujours pouvoir se couper).
- **Bâtiment** : la porte et son linteau tiennent dans le mur ; aucune jarre devant une porte.
- **Applique** : platine vissée au mur, tige, abat-jour ; pas d'ombre au sol. **Caisse** : lattes, montants cloués, couvercle.
- **Poser sur un meuble** : `"sur": "<id du meuble>"` (et `"fond"` 0 devant → 1 au fond) calcule la hauteur, la taille et
  l'ordre : une coupe ne flotte jamais devant la table. `"z_ordre"` force l'ordre à la main si besoin.
- **Figurants** : un figurant d'une foule que le cadre coupe en deux est retiré (jamais une moitié de personne au bord).
- **Eau et sol** : l'eau reflète le ciel de l'heure, la barque prend la couleur de l'eau à sa place, le sol au bord de
  l'eau devient un rivage (`rivage`).

## 6 quater. L'atelier (`python vf.py interface`, ou double-clic sur « Ouvrir l'atelier »)
Tout l'outil dans le navigateur, sur http://localhost:8765 (rien ne sort de l'ordinateur ; un autre site ne peut ni lire ni
écrire ; deux écritures en même temps ne s'écrasent jamais : on choisit la version à garder).
- **Trois pages, en haut** (30/11) : **Vidéos** (`#/`), **Analyse** (`#analyse`, `#analyse/<nom>` ouvre les chiffres d'une
  vidéo), **Identité** (`#identite`) ; la marque (`atelier/marque.js`) et la page où l'on est s'allume en or. L'atelier porte
  l'identité de la chaîne (`references/identite.md`) : ses teintes dérivent d'`assets/identite/identite.css`.
- **Accueil** : l'ouverture — « Ta parole est une lampe à mes pieds », chaque mot s'allume en or l'un après l'autre (une fois,
  comme le mot dit dans les vidéos ; immobile si l'on a demandé moins d'animations) — et ce que les vidéos ont fait, dit comme
  la charte le compte (« 3 420 personnes ont entendu parler de Lui, 17 vies touchées ») ; puis les vidéos en arches (la couverture si elle est prise) ; « Nouvelle vidéo » → « Créer et laisser Claude
  l'écrire » (la vidéo s'ouvre sur le panneau Claude : on le regarde l'écrire) ou « je l'écris moi-même » ; chercher un titre ou un passage ; filtres À finir / Prêtes à poster / Publiées ; sur chaque vidéo, un menu :
  Dupliquer (sans voix, rendus ni publication), Mettre à la corbeille (`videos/.corbeille/`, « Annuler » tout de suite, ou
  « Remettre » depuis la Corbeille ; « Vider » efface pour de bon, après confirmation). **Idées** : « Me proposer des
  idées » (Claude cherche : calendrier, déjà fait, web ; passages vérifiés — `formats.md` § 3) avec « Ce qui t'inspire »
  (un commentaire reçu, une envie) ; chaque proposition : En faire une vidéo, Garder (au carnet `videos/idees.json`), Pas pour
  moi (Claude ne proposera plus rien d'approchant) ; le carnet, et « En faire une vidéo » prépare la demande pour Claude.
  La page ne se recharge sur une nouvelle version de son code que si ce code se lit (`node --check`) et que tout ce que ses
  modules importent existe. **État de l'outil** : `vf.py docteur`.
- **Analyse** (`atelier/chiffres.js` — pas « analyse.js », que les bloqueurs de publicité bloquent —, `scripts/analyse.py`) : le bilan (des personnes, puis les vies touchées, la part qui
  regarde jusqu'au bout, la part qui réagit) ; « Ce que Claude en retient » (`vf.py analyser` : résumé, ce qui marche, ce qui
  coince, leçons avec « Ajouter à la charte », une idée pour la suivante avec « En faire une vidéo ») ; vidéo par vidéo (un
  tableau, la phrase de Claude sur chacune ; « Je l'ai publiée » pour celles qui sont prêtes) ; deux graphiques (vues, part
  regardée jusqu'au bout : une mesure chacun). La fiche d'une vidéo : TikTok et Instagram côte à côte, « Lire une capture
  d'écran » (choisie, glissée ou collée : Claude lit les chiffres, ils sont surlignés pour être vérifiés), les vies touchées,
  ce que disent les gens, ce qu'Alexis en retient ; tout s'enregistre seul dans `publication.json` (`references/audit.md` § 2 bis).
- **Identité** (`atelier/identite.js`) : la marque et la photo de profil à télécharger (PNG 1080 × 1080), le nom du compte
  (écrit dans la charte, `"serie"`), la bio proposée, l'aperçu du profil avec les vraies couvertures en 3:4, les couleurs
  (lues dans `identite.css`, un clic copie le code), les écritures, ce qui ne bouge jamais.
- **Musique** (en haut du Texte) : aucune par défaut — elle s'ajoute dans TikTok en publiant ; « Importer un morceau »
  (mp3, wav, m4a… converti en `musique.mp3` stéréo) le met sous la voix, s'entend aussitôt dans la scène, avec son
  volume (`niveau_musique_db`), « Remplacer », « Retirer » ; un lien vers des morceaux gratuits (Pixabay).
- **Texte** : le manuscrit ; chaque mot s'allume quand la voix le dit ; clic sur un mot = cet instant ; double-clic =
  le réécrire ; « + » entre deux plans = un plan de plus (chacun reste où le plan d'avant l'a laissé). Les alertes
  (vérificateur et contrôle des images) se rangent sous leur plan.
- **La scène** : la vidéo qui se joue avec le son ; on prend un personnage ou un objet à la souris ; boucle, vitesse, frise ;
  ce que cache TikTok (Z) ; plein écran (F) ; « ? » rappelle tous les raccourcis.
- **Colonne de droite** : ce qui est choisi (plan, personnage, objet, signe) ; gestes et visages se choisissent SUR
  DESSIN ; les objets se posent à leur taille réelle (un cadre, une horloge vont au mur). Sur un plan : dupliquer le plan ;
  **Voix de ce plan** (l'écouter, « Refaire » une seule phrase, « Importer ma voix » : un mp3, wav ou m4a enregistré
  ailleurs, converti et posé sur le plan ; `vf.py voix` ne le remplace jamais tant que le texte ne change pas) ;
  **Note pour Claude** (`"note"` sur le plan : le vérificateur alerte tant qu'elle est là ; « Les faire faire » les envoie
  toutes à Claude — il fait chaque note puis l'EFFACE).
- **Claude dans l'atelier** (onglet Claude à droite, touche C ; `scripts/assistant.py`, `atelier/claude.js`) : Alexis écrit
  ce qu'il veut ; la demande part avec ce qu'il regarde (plan, instant, ce qu'il a choisi) et, s'il clique « Montrer un
  endroit » puis sur l'image, le point exact (x, y sur 1080 × 1920, et ce qui s'y trouve) ; le serveur fige l'image de cet
  instant, le point entouré d'or (`videos/<nom>/.atelier/claude/vue-N.png`), puis lance `claude -p` (le forfait d'Alexis)
  dans le projet. **Confinement** (`noyau/claude.py`) : `--permission-mode dontAsk` (sans lui, le réglage « tout autoriser »
  d'Alexis passait outre : essai du 26/11) ; écrire seulement dans `videos/<nom>/` ; seules commandes : `vf.py verifier`,
  `realiser [--appliquer]`, `apercu`, `livrables` de CETTE vidéo, `vf.py bible`, `vue`, `session` ; jamais la voix, le
  rendu, git ni `.env` (refusés d'office, y compris `a ; b`, `..`, une autre vidéo). Chaque étape s'affiche en direct (« Lit
  la référence… », « Modifie la vidéo », « Vérifie la vidéo : zéro erreur »…) et la vidéo change sous ses yeux ; pendant
  ce temps elle ne se modifie pas à la main (le serveur refuse : 423) ; « Arrêter » à tout moment. Avant chaque demande,
  une version est gardée : « Revenir à avant » ; tout ce que fait Claude pour une demande s'annule aussi d'un Ctrl+Z. La
  conversation se poursuit (`--resume`) jusqu'à « Nouvelle conversation » ; historique `videos/<nom>/.atelier/claude.json`.
  Raccourcis : Fais mes notes, Corrige les points à revoir, Regarde toutes les images. Une vidéo vide : « Laisser Claude
  l'écrire ». Le Claude de la conversation le sait (`vf.py session` : « Claude DANS l'atelier… »).
  **Rien ne se perd** : Claude tourne détaché de l'atelier et écrit tout ce qu'il fait dans un fichier
  (`videos/<nom>/.atelier/claude/flux-*.jsonl`) ; fermer l'atelier ne le coupe pas, l'atelier rouvert le retrouve (pid et
  heure de départ, jamais confondu avec un autre programme) et rattrape ce qu'il a fait entre-temps. Coupé (ordinateur éteint)
  ou arrivé à la limite du forfait, la demande se met EN PAUSE avec tout ce qui est fait ; « Reprendre » relance la même
  conversation (`--resume`) : il repart exactement d'où il en était (essai réel du 28/11 : coupé en pleine commande, il n'a
  pas refait l'étape faite, a relancé la commande coupée, puis fini). Après la limite, il reprend tout seul à l'heure du
  renouvellement si l'atelier est ouvert (« Ne pas reprendre tout seul » pour l'empêcher) ; l'accueil le dit (« Claude en
  pause, reprend à 19 h 01 »). En pause, la vidéo se retouche à la main ; Claude relit la vidéo avant de reprendre.
- **Personnages, Lieux, Bible** : apparence dessinée en direct ; l'heure et ce qu'on trouve dans un lieu ; la Bible
  Segond 1910 (référence ou mots, quelle que soit leur forme), « Mettre dans le plan » cite mot pour mot.
- **La barre** (29/11, Alexis s'y perdait) : quatre étapes qui disent OÙ EN EST la vidéo — Texte → Voix → Vidéo →
  Publiée ; verte = faite, dorée = la prochaine, un mot dessous (« 2 erreurs », « 3 phrases à refaire », « Brouillon sans
  voix ») — et UN bouton doré, la prochaine chose à faire (`situation()` dans `atelier/etapes.js` : écrire avec Claude →
  corriger les erreurs → faire les notes → la voix → créer la vidéo → publier → noter les chiffres). **Créer la vidéo** =
  `vf.py finir` (images contrôlées → MP4 → livrables ; une image à revoir arrête tout et propose « Faire corriger par
  Claude » ou « Créer quand même », `--forcer`). Un MP4 sans voix est un brouillon : jamais compté comme la vidéo prête
  (`film.videos_finies` ne liste que `video.mp4` et `video_brouillon.mp4`, jamais la muette qu'un rendu raté laisse). Les
  outils (mise en scène automatique, contrôler les images, refaire seulement le MP4, versions, raccourcis) sont dans « Plus » ;
  le journal reste replié sauf s'il y a un souci.
- **Les étapes, en détail** : Mettre en scène, Vérifier, Voix (deux façons : générée depuis l'atelier — forfait ElevenLabs payant —, ou
  faite sur le site d'un seul coup avec le texte à coller, puis « Importer la voix complète » : découpée sur ses pauses,
  un morceau par plan, posé comme une voix importée — `vf.py voix videos/<nom> --importer fichier`) ; la génération est toujours confirmée : les caractères à payer ET ce qu'il reste sur le compte
  ElevenLabs, lu avec la clé de `.env` qui ne sort que vers ElevenLabs), Contrôler, Rendre (une jauge : plans faits sur
  plans à faire ; à la fin, l'onglet et une notification le disent), Publier (le MP4 à télécharger, l'image de couverture
  prise dans le MP4 à l'instant de la scène, les textes à copier, puis « Je l'ai publiée aujourd'hui » : la vidéo compte
  comme publiée et la page Analyse s'ouvre sur ses chiffres — dans `publication.json`, jamais dans le JSON de la vidéo,
  pour que le MP4 reste à jour ; l'ancienne forme `"publication"` du JSON se lit encore). Une commande à la fois, son
  journal, un bouton pour l'arrêter.
- Annuler / refaire (Ctrl+Z / Ctrl+Y), enregistrement automatique, versions d'avant ; ce qu'écrit Claude dans
  `video.json` arrive tout seul dans la page, sans jamais refermer une phrase en train de s'écrire ni redessiner un
  bouton sous le doigt.
- **Relié à Claude** : la page écrit où en est Alexis (`videos/.atelier/session.json`, ses gestes dans `journal.jsonl`, la
  dernière commande dans `travail.json`) ; `vf.py session` le résume, `vf.py vue` rend l'image qu'il regarde ; un hook de
  Claude Code (`.claude/settings.json`, UserPromptSubmit) le donne à Claude à chaque message. Quand le code de la page
  change, elle se recharge (si rien n'est en cours d'écriture) et revient à la vidéo, au plan et à l'instant ; quand le code
  du serveur change, `vf.py interface` le relance (même jeton : la page continue) — seulement si ce nouveau code
  démarre (importé à part d'abord : un code cassé ne ferme jamais l'atelier).
- Tests : `tests/test_atelier.py` (serveur : chemins, autres sites, conflits, noms, commandes ; voix ; Claude dans
  l'atelier avec un faux Claude, `tests/faux_claude.py`, qui parle comme le vrai et modifie vraiment la vidéo ; et
  l'interface pilotée dans un vrai navigateur par `scripts/film/test/atelier_e2e.js`).

## 7. Améliorer le moteur sans rien casser
- **Bancs d'essai d'animation** (`scripts/banc.py`, `vf.py banc <nom>`) : un petit cas au format des vidéos (plans
  muets avec `"duree"`) + des `"bandes"` (`titre`, `de`, `a`, `images`, `cadre`) → des bandes d'images successives
  pour VOIR un mouvement, et la détection automatique des **sauts** (le corps qui change d'un coup entre deux
  images successives ; mesurée seulement si les images sont à ≤ 1/20 s — le moteur contrôle aussi chaque plan à
  30 i/s, et ses « !! SAUT » comptent dans le bilan du banc). Cas fournis dans
  `scripts/film/test/bancs/` : `transitions` (fin de marche, pose qui en coupe une autre, se relever),
  `etreinte` (deux personnages, deux mises en scène), `gestes` (mécanique / joué), `secondaire` (sans / avec
  ressort), `vie` (réaction au mot, regards), `assis` (assise : mains au visage → tête levée / prière). Un
  mouvement s'améliore AVANT → APRÈS sur son banc, côte à côte. Les bras et les jambes se mélangent en ROTATION
  (interpolation sphérique) : une main qui descend du visage passe par devant, sans jamais basculer d'un coup.
- **Personnages seuls et générateurs** : `node scripts/film/test/planche.js cas.json out.png`,
  `node scripts/film/test/gen.js lieux.json out.png`.
- **Rendu par plan, avec cache** (`film/rendu.js`) : tout s'anime en temps DU PLAN (un plan ne dépend que de lui, de
  son lieu, de ses personnages, du style, du moteur et du plan voisin s'il s'y fond) ; les limites des plans tombent
  sur des images. Changer le code du moteur invalide tout le cache (c'est voulu).
- **Non-régression** (`scripts/non_regression.py`) : `vf.py reference <vidéo>` fige les images de contrôle
  (`videos/…/reference/`, JPEG 540 × 960, versionnées) ; après chaque changement du moteur, `vf.py comparer
  <vidéo>` refait l'aperçu et liste les images changées + `apercu/comparaison.png` (référence | nouvelle | zones
  changées en rouge). Le moteur est déterministe : sans changement, 0 image changée. Tout changement doit être
  VOULU ; quand il l'est, on refait la référence.

## 8. Le réalisateur automatique (`scripts/realisateur.py`, `vf.py realiser`)
À partir du texte, du registre et du lieu de chaque plan (et des acteurs posés : qui, où), il PROPOSE ce qui manque —
il ne remplace jamais ce qui est écrit : `video.propose.json` (ou `--appliquer` pour compléter le JSON), plus un compte
rendu plan par plan à relire.
- **Gestes au mot** : un lexique de verbes (court, se lève, serre dans ses bras, tend la main, prie, pleure, tombe,
  lève les yeux, accueille, raconte…) → la pose, au mot où elle est dite ; un mouvement (marche, court) dure tout le
  plan ; l'étreinte met les deux personnages dans les bras l'un de l'autre. Un verbe dont le sujet est le vent, la
  mer, les vagues… n'est pas un geste (« le vent tombe » ne fait pas tomber Jésus).
- **Posture qui continue** : d'un plan à l'autre dans le même lieu, chacun garde sa posture entière (pose, angles —
  assis reste assis —, orientation) ; un geste d'un instant (main tendue, doigt pointé, bénédiction) revient à la
  posture au plan suivant ; un geste fait assis se fait assis. Ce qu'on écrit à la main (actions, visage) continue
  aussi pour les plans que le réalisateur complète.
- **Visages** : l'émotion la plus forte nommée dans le texte ; sinon celle que le personnage avait déjà (elle
  continue d'un plan à l'autre) ; une émotion de bascule (décision, surprise) arrive AU MOT et ne se prolonge pas ;
  les retrouvailles se font en larmes ; l'invitation se dit avec douceur ; Jésus jamais comique. Dans le récit, le
  **danger** (tempête, vagues, « nous périssons »…) fait peur à tous sauf à Jésus, calme ; l'**apaisement** raconté
  (calme, silence, le vent tombe — hors des citations : « Silence ! » dit n'est pas encore le calme) soulage ceux qui
  avaient peur. « Ta tempête » au présent est une image, pas un danger.
- **Sujet** : le personnage nommé hors des citations (« … » et “ … ”, retirées AVANT d'ôter les accents), sinon
  « il / elle » = celui du plan précédent.
- **Cadrage** (situer → agir → émouvoir) : le **1er plan** accroche sur un visage lisible (américain → serré) ; large
  quand le corps bouge ou change de hauteur, quand il y a des choses à voir (objets — une simple lumière ne compte
  pas) ou à annoter, quand deux personnes se touchent (puis on approche) ; moyen pour une carte de citation ou une
  bulle de pensée ; « ensemble » (personnages petits, en bas) sous une liste, une comparaison ou un grand texte ;
  serré pour une émotion forte ou une phrase-choc très courte ; à l'invitation, on va vers le visage (moyen → serré,
  une prière n'a pas besoin du large) ; la caméra pousse un peu, et coupe au geste dans un plan long.
- **Plan de détail** : une chose que la phrase nomme hors des citations (son `nom`, son `type`) et qui est dans le plan
  ou son lieu se montre de près. La caméra coupe sur elle au mot où elle est dite. Si elle est dite dans les 3 premiers
  mots, tout le plan est sur elle. Si elle est nommée en fin de phrase, la coupe recule au début de la proposition
  (« …, seul à table » : on coupe à « seul »), pour avoir le temps de la voir. Ensuite, la caméra s'approche doucement.
  Une chose sans `"id"` en reçoit un. Il n'y a pas de plan de détail dans ces cas : à l'accroche, à la porte ouverte, sur
  un plan qu'occupe une carte, une liste ou un écran, quand un geste est dit après la chose, ni deux plans de suite.
- **Variété** : jamais deux fois de suite la même image dans un lieu (celui qui agit → celui qui écoute → on s'éloigne) ; une
  citation montre celui qui la dit (lu dans l'en-tête) ; personne n'est cadré seul si un voisin serait coupé en deux. Le
  vérificateur alerte à trois fois la même image.
- **Groupe** : tous ceux qui sont à moins de 420 px du sujet entrent dans le cadre avec lui (jamais un voisin coupé
  en deux au bord de l'arche).
- **Regards** : à deux, ils se regardent ; à l'invitation, il nous regarde (`"camera"`).
- **Signes** (un par plan, sur le personnage principal, jamais en double d'une carte) : pensée (« tu te dis », « se
  dit »…, avec une icône), ondes (angoisse), goutte (honte), cœur (amour).
- **Transitions** : fondu quand on change de monde (aujourd'hui ↔ récit) ou quand le temps passe (« puis », « un jour »).
Mesuré sur l'exemple (mise en scène effacée puis refaite, comparée à celle écrite à la main) : `--evaluer` → caméra
80 %, visages 81 %, gestes 92 % (85 % avant la règle d'accroche : l'exemple ouvrait en large, la grille demande un
visage dès la 1re image — écart voulu) ; aucune alerte de cadrage ni de saut à l'aperçu.
