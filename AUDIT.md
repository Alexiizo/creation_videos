# Audit du moteur — état des lieux et plan (24/11/2026)

> Phase 0 de la mission « le moteur d'animation le plus fort possible pour faire connaître Dieu ».
> Rien n'a été modifié dans le moteur : on a installé, mesuré, regardé. Les captures sont dans `audit/`.

## 1. L'intention (à valider par Alexis)
1. Le seul but : que des gens rencontrent Jésus. Chaque vidéo raconte un passage comme un film, l'explique
   simplement et montre comment le vivre ce soir — un ado qui n'a jamais ouvert une Bible comprend tout.
2. Le moteur doit être au niveau de la vidéo de référence en **précision** (des acteurs, pas des pantins ; une
   mise en scène lisible sur un téléphone ; une voix vivante calée au mot), avec **notre** DA : la lumière.
3. Rien n'est sacrifié pour aller vite : fidélité à la Bible, Dieu le Père jamais représenté, aucun appât, aucune
   banque ; chaque retour d'Alexis devient une règle générale du moteur.

## 2. Ce qui a été fait et mesuré
| Quoi | Résultat |
|---|---|
| Machine | Intel i5-11400H (6 cœurs / 12 fils), 15,6 Go de RAM, Windows 11 |
| Installation | L'installateur n'avait jamais tourné : installé numpy 2.2, scipy 1.15, ffmpeg 9.1 (winget), Playwright 1.65 + Chromium. FluidSynth : absent de winget (optionnel, piano de synthèse en attendant). Pas de `.env`, pas de dépôt git (non créés : à toi de décider). |
| `vf.py docteur` | **Plante** quand Claude le lance (voir § 4.6) ; avec le contournement : tout ✓ |
| `vf.py verifier` (exemple) | 24 plans, 219 mots, 91,6 s, **100/100**, zéro alerte |
| `vf.py apercu` (exemple) | 48 images en 70 s, aucune alerte de cadrage |
| Rendu complet (brouillon sans voix, 11 workers) | **34 min 07 s** pour 91,6 s (2 747 images) = 0,75 s par image en temps réel, ≈ 9× plus lent que l'estimation de la doc. RAM saturée (0,6 Go libres) : les 11 encodeurs ffmpeg prennent 6,25 Go ; les 11 pages tournent dans **un seul** Chromium, dont le processus principal (captures PNG) a pris 1 355 s de CPU contre ~30 s par page pour le dessin |
| Coût d'une image | dessin (JavaScript) **2,5–3 ms** ; capture PNG **815–1 070 ms** → c'est la capture qui coûte, pas le moteur |
| Studio | sans carte graphique : 6–8 i/s ; avec la RTX 3060 : **58–60 i/s** sur la plupart des plans, mais **18 i/s sur le plan 1** (l'accroche) |
| Son (brouillon : musique + transitions, sans voix) | −20,4 LUFS (cible brouillon −21), crête −3,7 dBTP, LRA 4,9 LU. Le −14 LUFS final ne peut pas se mesurer sans voix |
| Images du MP4 final | une image au milieu de chaque plan + la 1re : conformes à l'aperçu, sauf ce que montre § 4.8 |

## 3. Ce qui est fort (à garder et à porter plus haut)
- **L'identité « lumière » fonctionne** : arche dorée, nuit, le mot dit qui s'allume en or, le panneau qui passe
  à l'or sur « Et il court. », la lampe de fin. Reconnaissable dès la 1re image (`audit/00_planche_exemple.jpg`).
- **La fidélité est outillée** : Segond 1910 intégrée, citations vérifiées mot pour mot, paroles de Jésus
  contrôlées, garde-fous du message dans le vérificateur.
- **Tout est généré et logique** : squelette 3D (face → dos), sol en perspective, chaque chose à sa taille
  (meubles, cochons, personnages au loin), foules et animaux générés, aucune banque.
- **Le texte à l'écran = la voix** : découpage propre (jamais après un article), karaoké mot à mot.
- **La chaîne de travail existe** : vérifier → studio → aperçu → voix → rendu ; bancs d'essai des personnages.

## 4. Ce qui est faible — classé par impact sur le spectateur
### 4.1 Les moments qui doivent émouvoir ne se lisent pas (impact maximal)
`audit/01_etreinte.jpg` — l'étreinte du père, LA image de la vidéo : la barbe blanche fait un masque sur le
visage, le fils disparaît derrière le père, les mains (moufles) sont tournées vers l'extérieur comme un « stop »,
le manteau drapé ressemble à une planche. Causes dans le moteur : aucune **interaction à deux** (chaque
personnage est posé seul ; `enlace` est une pose d'une personne, ses mains ne vont pas sur le dos de l'autre) ;
barbe longue dessinée comme une calotte opaque ; mains « moufle » sans forme expressive (ouverte, tendue, sur le
cœur) ; le banc d'essai de l'étreinte (`test/enlace.json`) est dans un ancien format et ne dessine plus rien de
juste — il n'existe **aucun banc d'essai à deux personnages**.

### 4.2 Des pantins, pas des acteurs (visible dans chaque plan)
`audit/02_saut_de_pose.jpg` — mesuré sur un mini-film : **à la fin d'une marche, le corps saute** de la foulée
de profil à la pose debout en une image (22 358 pixels changent, contre ~20 normalement) ; **une pose lancée avant
la fin de la précédente claque** (les bras s'ouvrent d'un coup : 14 211 pixels en une image). Le mélange part de
la pose *visée* précédente, pas de l'état réel du corps. Ensuite :
- pas d'anticipation, d'amorti ni de chevauchement : tout le corps bouge d'un bloc, même courbe, 0,5 s (le
  retard par partie du corps existe dans `rig.js` mais il est multiplié par 0 — désactivé) ;
- mouvement secondaire quasi absent : cheveux longs un peu bruités, rien pour la barbe, le voile, les manches,
  le manteau ; la robe ne suit que les jambes ;
- la respiration (± 0,4°) ne se voit pas ; les clignements tombent à intervalle fixe ; le regard ne cherche
  personne (pas de regard vers l'autre, vers le ciel, vers nous au « tu ») ; aucune réaction au mot ;
- les poses lisent comme des schémas : Jésus « bras ouverts » en T raide (`audit/03_moment_cle.jpg`), la course
  du père sans poids (pas d'inclinaison, la robe ne vole pas, pas de poussière).

### 4.3 La lumière ne raconte pas encore
`audit/03_moment_cle.jpg`, `audit/04_recit.jpg` — en format lumière, **tout le monde passe dans un filtre
global** (sépia 0,12, saturation 0,85, contraste 0,97) : les scènes sont délavées, beiges, sans profondeur. Les
extérieurs clés sont des bandes plates (ciel / sol / disque pâle). Pas d'ombre portée (une ellipse sous les
pieds), un ombrage en 2 tons à direction fixe, pas de source qui éclaire vraiment (la lampe, la fenêtre, le
soleil levant). Le passage « nuit → lumière dorée » est la couleur du panneau, pas une lumière dans la scène.

### 4.4 Des décors et des animaux encore pauvres dans les plans clés
La route du retour (le plan le plus important) n'a presque rien à regarder ; les cochons sont géométriques
(têtes triangulaires) ; il manque les lieux bibliques majeurs (lac et barque, Temple, Jérusalem, tombeau, désert,
croix) et d'aujourd'hui (lycée, bus, hôpital, rue, église).

### 4.5 Le son n'a jamais été entendu ni validé
La voix ElevenLabs n'a été testée que contre une API simulée ; les lèvres (Rhubarb) jamais sur une vraie voix ;
la musique est composée par règles (4 accords I–V–vi–IV) ; personne n'a écouté le mixage. Le volume final est
réglé par un `loudnorm` en une passe (moins précis que deux passes).

### 4.6 La production : des pièges sous Windows, un rendu long
- **Bug bloquant** : quand Claude lance `vf.py` (sortie redirigée), Python 3.10 sous Windows plante sur « ✓ /
  ✅ ». `vf.py docteur` et `vf.py verifier` plantent ; **`vf.py voix` planterait après avoir payé** la génération
  du premier plan. `docteur` plante aussi si numpy manque, au lieu de le dire.
- L'installateur Windows : ffmpeg n'est visible qu'après avoir rouvert le terminal ; FluidSynth n'est pas sur
  winget ; la version de Playwright n'est pas fixée.
- Chaque rendu refait tout ; le rendu n'utilise pas la carte graphique ; un seul navigateur pour tous les workers
  (goulot d'étranglement) ; `workers = cœurs − 1` sans tenir compte de la RAM.
- Le studio rame sur le plan 1 (18 i/s) : les filtres (flou, ombres portées par objet, sépia sur toute l'image)
  coûtent cher à peindre.
- Pas d'images de référence pour la non-régression : rien ne prévient si une amélioration en casse une autre.

### 4.7 Enseigner : il manque les graphismes de fond
Pas de carte (Palestine du 1er siècle), de frise, de généalogie, de définition d'un mot. Ce qui existe (citation,
liste, comparaison, note manuscrite, icônes) est bon et bien calé sur la voix.

### 4.8 Les contrôles automatiques laissent passer des défauts visibles
`audit/06_controles_manques.jpg` — vu dans le MP4, **non signalé** par l'aperçu (« aucune alerte ») :
- plan 12 (« Je me lèverai ») : au milieu du plan, **le fils a la tête coupée** par le haut de l'arche. Le cadrage
  n'est contrôlé qu'à 2 instants par plan (35 % et 90 %) et avec un rectangle, pas la courbe de l'arche ;
- plan 19 : « Pas de conditions » arrive en gris clair sur le mur beige, presque illisible ;
- écran de fin : « Lis toute l'histoire » trop petit pour un téléphone, référence écrite « LUC · 15 · 11-32 ».

## 5. Le plan en phases (ordre proposé, à valider)
| Phase | Ce que tu verras changer | Critères d'acceptation (prouvés en image ou en chiffres) |
|---|---|---|
| **1. Fondations** (court) | Rien à l'écran ; tout marche du premier coup sous Windows ; les défauts de § 4.8 sont attrapés | `vf.py` (docteur, verifier, voix…) ne plante plus depuis Claude Code ; cadrage contrôlé sur tout le plan et selon l'arche (le plan 12 est signalé) ; images de référence de l'exemple + comparaison automatique ; banc d'essai **à deux personnages** et banc « bande d'images » pour l'animation |
| **2. A — Le jeu d'acteur** | Des gestes qui préparent, frappent et se posent ; cheveux, barbe, voile, manches, manteau qui suivent ; mains lisibles (ouverte, tendue, sur le cœur, jointes) ; regards dirigés ; réactions au mot ; marche et course avec du poids ; **une étreinte, une main tendue qui se touchent vraiment** | Détecteur de sauts : zéro saut hors coupe sur l'exemple ; étreinte lisible en vignette téléphone (270 px), 2–3 variantes côte à côte, **tu choisis** ; bande de 8 images de la course : inclinaison, contact, robe en retard |
| **3. C — La lumière et le monde** | Heure du jour par lieu, soleil bas et contre-jour, ombres portées au sol, la lampe et la fenêtre qui éclairent les visages, profondeur de brume ; le moment clé qui s'illumine DANS la scène ; nouveaux lieux bibliques et d'aujourd'hui | Même scène à 4 heures côte à côte (nuit, aube, jour, or), **tu choisis** ; écart de luminosité mesuré (fin du délavé) ; chaque nouveau lieu regardé en aperçu |
| **4. F — La production** | Rendu par plan avec cache (on ne refait que ce qui a changé), sur la carte graphique, un navigateur par worker, nombre de workers selon la RAM ; `vf.py tout` (vérifier → voix → rendu → description, hashtags, commentaire, journal) ; si tu le veux : retouche directe dans le studio | Retoucher 1 plan = ≤ 15 % du temps d'un rendu complet ; rendu complet **sous 10 min** (aujourd'hui 34 min) sans saturer la RAM ; studio ≥ 50 i/s sur **tous** les plans de l'exemple |
| **5. B — Le réalisateur automatique** | À partir du texte et du registre, une proposition de cadrages, gestes, visages et signes d'émotion, que Claude relit | Sur l'exemple réécrit sans caméra ni gestes : ≥ 80 % des plans correctement mis en scène d'office ; la 2e vraie vidéo s'écrit 2× plus vite |
| **6. D — Enseigner** | Carte exacte du 1er siècle, frise, généalogie, définition d'un mot, « à l'époque / aujourd'hui » — animés au rythme de la voix | Chaque lieu de la carte sourcé ; texte à l'écran = ce qui est dit |
| **7. E — Le son** | Musique qui installe → monte au tournant → s'apaise → se résout (piano + cordes) ; mastering contrôlé | −14 ± 1 LUFS, crête ≤ −1,5 dBTP, voix ≥ 14 dB au-dessus de la musique, mesurés à chaque rendu ; **ton écoute** |
| **8. G — Le contrôle qualité** | Contrôles automatiques (cadrage, objets qui flottent, échelles, textes qui débordent, contrastes, niveaux) + grille « œil du réalisateur » notée /10 avant chaque livraison | Le contrôle attrape les défauts connus de l'exemple ; grille appliquée et notée |
| **H — La preuve** (en continu) | 3 vraies vidéos de bout en bout (angoisse, honte, deuil…) : une après la phase 2, une après la phase 4, une après la phase 7 | Tes retours intégrés en règles générales ; mesure des vies touchées (`references/audit.md`) |

**Dès que tu as ta clé ElevenLabs** (indépendant des phases) : valider `vf.py voix` sur 2–3 phrases, les lèvres
sur la vraie voix, et tu écoutes un premier mixage (Claude ne peut pas écouter).

Chaque phase suit le même cycle : banc d'essai AVANT → amélioration → APRÈS côte à côte → non-régression sur
l'exemple → documentation (`moteur-film.md`, leçon dans `charte.md`) → `vf.py empaqueter` → commit préparé.

## 6. Avancement
### Phase 1 — Fondations : faite (24/11/2026)
| Critère | Preuve |
|---|---|
| `vf.py` ne plante plus depuis Claude Code | `docteur`, `verifier`, `bible.py --verifier` lancés sans contournement : OK. La console passe en UTF-8 au chargement du noyau (`noyau/__init__.py`) ; le studio lit le vérificateur en UTF-8. `docteur` sans numpy (simulé) : le dit au lieu de planter |
| L'installateur Windows marche | Lancé pour de vrai deux fois (63 s, relançable) : PATH rechargé après winget (ffmpeg trouvé sans rouvrir le terminal), Playwright fixé à 1.65.1 (`package.json` + verrou), accents corrects (fichier en UTF-8 avec BOM pour PowerShell 5.1), SoundFont téléchargée, `.env` créé depuis le modèle, dépôt git créé, `docteur` : « Prêt. » |
| Cadrage contrôlé sur tout le plan et selon l'arche | `vf.py apercu` balaie chaque plan tous les 0,1 s : le plan 12 de l'exemple est signalé (« tête hors de la fenêtre de 2,8 s à 3,7 s »), aucune fausse alerte ailleurs. Cause générale corrigée : la caméra suit un personnage qui se lève (clé jumelle en fin de transition) → plus aucune alerte |
| Images de référence + comparaison | `vf.py reference` / `vf.py comparer` : 48 images figées (3,8 Mo) ; deux aperçus successifs → 48 / 48 identiques (moteur déterministe) ; une image altérée exprès → détectée (1,4 %) avec la planche référence / nouvelle / zones changées |
| Banc à deux personnages + bandes d'images | `vf.py banc etreinte` (l'étreinte AVANT la phase 2), `vf.py banc transitions` : les 2 sauts mesurés à l'audit sont détectés automatiquement (fin de marche ×985, pose coupée ×12), aucun faux saut sur « il se relève » |

Reste hors phase 1 : FluidSynth à installer à la main sous Windows (optionnel, phase 7).

### Phase 2 — Le jeu d'acteur : faite (24/11/2026)
| Critère | Preuve |
|---|---|
| Zéro saut | Le jeu se compose en couches : une action part de l'état RÉEL du corps (pose en cours, marche). Banc `transitions` : les 2 sauts de l'audit ont disparu. Nouveau contrôle à chaque image dans `vf.py apercu` : **0 saut sur les 2 747 images de l'exemple** ; un saut fabriqué exprès (pose en 0,01 s) est bien signalé (poignets : 142 et 153 px) — `audit/12_sans_sauts.jpg` |
| Anticipation, chevauchement, amorti | Retard, élan et dépassement par partie du corps (`RIG.JEU`). Mesuré : la main dépasse sa cible de 7 % puis se pose, le buste prend un élan contraire de ≈ 11 % ; `"jeu"` règle l'ampleur. Se lever / s'asseoir / s'agenouiller passent par une pose de passage (banc `gestes`) |
| Mouvement secondaire | Ressort amorti sans mémoire (rendu déterministe, dans n'importe quel ordre) : cheveux longs, voile, ourlet, pan du manteau suivent le corps — `audit/09_mouvement_secondaire.jpg` (sans / avec). Corrigé en route : marcher vers le fond n'allonge pas la robe |
| Mains lisibles | Style papier : main 20 % plus grande, doigts tendus détachés (ouverte, index, bénédiction), doigts pliés en moufle — `audit/10_mains_avant_apres.jpg` |
| Regard, respiration, réactions au mot | `"regarde"` : `camera` (il nous regarde), `ciel`, `sol`, un personnage ; respiration selon le visage ; clignements irréguliers + en changeant de pose ; réaction aux mots appuyés — `audit/11_vie_regard_reaction.jpg` |
| Marche avec poids | Le rebond était inversé (corrélation −0,06 entre l'écart des pieds et la descente de la tête) ; corrigé : +0,47, rebond de 7 px |
| L'étreinte se touche | Mains sur le dos de l'autre, bras côté caméra par-dessus l'autre (calque devant), barbe longue sans « bavoir », couronne dégarnie derrière les oreilles — `audit/07_etreinte_avant_apres.jpg` |

**À trancher par Alexis (pas bloquant)** : la mise en scène de l'étreinte — `audit/08_etreinte_mises_en_scene.jpg`. A (les deux de
trois-quarts, utilisée dans l'exemple) se lit maintenant ; B (le père de face, le fils de dos contre lui) montre davantage
le visage du père. Honnêtement : c'est nettement mieux, pas encore bouleversant — le prochain gain viendra de la lumière
(phase 3 : la lumière dorée qui les enveloppe) et d'un gros plan sur le visage du père.

### Phase 3 — La lumière et le monde : faite en grande partie (24/11/2026)
| Critère | Preuve |
|---|---|
| Même scène à 4 heures | `"heure"` (nuit, aube, matin, midi, soir, or) : soleil ou lune placé tout seul, couleur et hauteur de la lumière, exposition (la nuit est vraiment sombre et bleue), ombres portées (longues à l'aube, courtes à midi), voile de profondeur — banc `heures`, `audit/14_quatre_heures.jpg` |
| Fin du délavé | Étalonnage par défaut 1,04 / 0,97 / sépia 0,05 (3 variantes : `audit/13_etalonnages.jpg`). **Mesure honnête** : le contraste de luminance de l'exemple ne bouge presque pas (+0 à +2 %, 33 à 40 images sur 48 plus contrastées) — les palettes très beiges de ses lieux dominent ; le gain se voit dans la direction de la lumière, les ombres portées et l'humeur de l'heure (la route du départ au soir, le retour dans l'or) |
| Sources qui éclairent | Une lampe, un feu, un halo à moins de 620 px éclairent le côté du personnage tourné vers eux |
| Le moment clé s'illumine | Sur le panneau doré, la lumière dorée monte depuis le soleil en ≈ 1 s (réduite de moitié après un premier essai qui brûlait l'image) |
| Contre-jour | `"contre_jour": true` : silhouettes bordées de lumière, ombres vers nous — essayé sur l'étreinte (`bancs/etreinte`), laissé en option : sur un fond aussi clair, l'effet reste faible |
| Nouveaux lieux bibliques | `barque` (dans l'eau, qui tangue), `puits`, `tombeau` (ouvert, lumière dorée au fond), `croix` (bois nu, avec retenue), `temple` — `audit/15_lieux_bibliques.jpg` |
| Coût | Studio avec la carte graphique : 40 à 60 i/s (le plan 1 est passé de 18 à 40 i/s) ; capture 0,5 s/image |

Reste de la phase 3 (à reprendre) : lieux d'aujourd'hui (lycée, bus, hôpital, bureau, rue, église), synagogue, marché,
désert de Judée, Jérusalem ; une lumière de fenêtre qui découpe le sol d'une pièce.

### Phase 4 — La production : faite (24/11/2026)
| Critère | Preuve |
|---|---|
| Rendu complet sous 10 min | **2 min 34 s** pour les 92 s de l'exemple (avant : 34 min 07 s) — carte graphique, capture PNG sans perte « rapide » (131 ms/image au lieu de 716), un navigateur par worker, 4 workers (mesuré : 4, 6 ou 8 vont aussi vite), ffmpeg limité en threads (fini la RAM saturée) |
| Ne refaire que ce qui a changé | Rendu par plan avec cache : rien de changé → 15 s ; un plan retouché → **24 s** (16 % du rendu complet ; le critère était 15 %) ; le son est gardé s'il n'a pas changé |
| Déterminisme conservé | Carte graphique : 47 / 48 images identiques au rendu logiciel ; deux aperçus de suite : 48 / 48 identiques |
| `vf.py tout` | Vérifier → voix (si la clé est là) → aperçu + contrôles (s'arrête aux alertes, `--forcer` sinon) → rendu → livrables (`vf.py livrables` : description ≤ 150 caractères et sans appât, hashtags, commentaire à épingler, rappel « contenu IA », ligne de journal) — 34 s sur l'exemple en cache |
| Studio fluide | 40 à 60 i/s avec la carte graphique |

Pas encore fait : la retouche directe dans le studio (glisser un personnage, choisir une pose) — pas demandée pour
l'instant.

### Phase 5 — Le réalisateur automatique : faite (24/11/2026)
| Critère | Preuve |
|---|---|
| ≥ 80 % des plans mis en scène d'office | L'exemple, mise en scène effacée (caméra, gestes, visages, signes, transitions) puis refaite par `vf.py realiser` et comparée à celle écrite à la main : **caméra 85 %** (même famille de plan), **visages 81 %** (même valence), **gestes nommés 92 %** — `audit/16_realisateur.jpg` (à la main / d'office) |
| Une mise en scène propre | La version d'office passe le vérificateur (100/100) et l'aperçu sans aucune alerte de cadrage ni de saut ; relue image par image : 5 défauts trouvés (« pense » dans « dépense », bulle en double d'une carte, « montre » = pointer, course trop courte, téléphone oublié), tous corrigés en règles générales |
| Ne jamais écraser | Sur l'exemple déjà mis en scène, il ne propose que 2 transitions manquantes |
| Écrire 2× plus vite | **À mesurer** sur les vraies vidéos (phase H) : on pose les acteurs, le réalisateur propose le reste, Claude relit |

Repéré pour la phase 8 : une bulle peut recouvrir un badge (plan 1 de la version d'office) — le contrôle des
chevauchements entre graphismes manque.

### Phase 6 — Enseigner : faite en grande partie (24/11/2026)
| Critère | Preuve |
|---|---|
| Carte exacte du 1er siècle | `carte` : littoral, lac de Galilée, Jourdain, mer Morte (plus étendue au 1er siècle), 6 régions, 18 lieux avec leur référence biblique ; coordonnées vérifiées le 24/11 ([Wikipédia — Capharnaüm](https://en.wikipedia.org/wiki/Capernaum), [puits de Jacob](https://en.wikipedia.org/wiki/Jacob%27s_Well), [Magdala](https://en.wikipedia.org/wiki/Magdala), [Naïn](https://en.wikipedia.org/wiki/Nein), [Umm Qais / Gadara](https://en.wikipedia.org/wiki/Um_Qais)) ; Cana, Bethsaïda, Béthanie au-delà du Jourdain marqués « ? » (emplacement débattu) ; un lieu inconnu est une erreur — `audit/17_enseigner.jpg` |
| Animé au rythme de la voix | Les lieux s'allument en or au mot, le trajet se dessine au mot (« Nazareth » → « Bethléem »), la frise pose chaque date avec la voix, la définition se révèle en trois temps |
| Lisible | Étiquettes du côté de la terre, décalées quand deux lieux sont proches (Jérusalem / Bethléem à 8 km), régions et noms des eaux effacés s'ils gênent ; vérifié en pleine taille |
| Texte à l'écran = ce qui est dit | Rien n'est ajouté en dehors des noms de lieux, des dates et du mot expliqué ; le karaoké reste le texte dit |

Reste : l'arbre généalogique ; d'autres cartes (l'Égypte et le Sinaï pour l'Exode, les voyages de Paul).

### Phase 7 — Le son : faite pour ce qui se mesure (24/11/2026)
| Critère | Preuve |
|---|---|
| La chaîne de la voix marche | Testée de bout en bout avec une voix de doublure (Hortense, la voix française de Windows, un fichier par plan) : durée calée sur la voix (78,1 s), **lèvres Rhubarb : 445 visèmes** — un bug Windows trouvé et corrigé (Rhubarb n'écrit rien sur une sortie redirigée : il écrit maintenant dans un fichier ; s'il échoue, la bouche procédurale prend le relais au lieu de faire planter le rendu) |
| −14 LUFS, crête, voix intelligible | Mastering en deux passes : **−14,0 LUFS**, crête **−1,9 dBTP** (≤ −1,5), **voix +19 dB** au-dessus de la musique (≥ 14) — mesurés et écrits à chaque rendu (`rendu/son.json`) |
| Musique qui suit l'histoire | Mesurée par tranches de 2 s : elle installe, monte à partir de 30 s, culmine sur le moment clé (40–56 s : il court, l'étreinte), s'apaise, se résout. Thème de 5 notes posé au début, repris une octave plus haut au moment clé, puis avant la fin ; cadence dominante → tonique |
| Bug ancien corrigé | `"tonalite": "G"` jouait en ré (décalage d'une quinte) : sol est maintenant sol |

**Ce que Claude ne peut pas faire, à faire par Alexis** :
1. **Écouter** `bancs/ecoute_voix_de_test.mp4` (voix de doublure, pas la vraie) : la musique monte-t-elle au bon moment ? Est-elle trop présente, trop discrète ? Les sons de transition sont-ils discrets ?
2. **Tester la vraie voix** : mettre la clé dans `.env`, puis `python vf.py voix videos/exemple-trop-loin --plan 1 --plan 2` et écouter.
3. Optionnel, le vrai piano : installer FluidSynth (le zip Windows sur github.com/FluidSynth/fluidsynth/releases, son dossier `bin` dans le PATH) — la SoundFont est déjà téléchargée.

### Phase 8 — Le contrôle qualité : faite (24/11/2026)
| Critère | Preuve |
|---|---|
| Contrôles automatiques | À chaque aperçu, sur tout le plan : CADRAGE, SAUT (30 i/s), et nouvelle **MISE EN PAGE** (tous les 0,1 s : graphismes qui se recouvrent, visage caché par un graphisme, texte dit trop long). Le vérificateur, sans rien dessiner : **ce qui flotte** (posé sur l'horizon ou au-dessus) et **les échelles** (animal hors de ×0,5–×2, personnage agrandi). Le son : `son.json` à chaque rendu |
| Ils attrapent les défauts connus | La bulle sur le badge (repérée à l'œil en phase 5) et une liste sur le visage du père : signalées dans la version mise en scène d'office, puis évitées par le réalisateur (2 règles ajoutées) ; témoin fabriqué (cochon géant dans le ciel, père à l'échelle 1,8) : 3 alertes sur 3 |
| Pas de fausses alertes | L'exemple : 0 alerte (une fausse au départ — la flèche d'une annotation mesurée par sa boîte — corrigée : on mesure le texte des annotations, pas leurs traits) ; vérificateur 100/100 |
| Images de référence | 48 images figées, comparaison à chaque changement du moteur (phase 1) |
| Grille « œil du réalisateur » /10 | Écrite (`moteur-film.md` § 6), obligatoire avant de livrer (≥ 8/10) |

**La grille appliquée honnêtement à l'exemple (24/11/2026) : 8,5 / 10.**
1 accroche 1 · 2 une phrase = une image 1 · 3 cadrage 1 · 4 lisibilité 1 · 5 le jeu **0,5** (aucun saut, gestes au mot,
mais l'étreinte se lit sans encore bouleverser) · 6 la lumière 1 · 7 monde logique 1 · 8 enseigner 1 · 9 le son **0,5**
(mesures bonnes avec une voix de doublure ; ni vraie voix ni écoute) · 10 fidélité et porte 1.

### Phase H — Les vraies vidéos : vidéo 1 faite (24/11/2026)
**« Quand la tempête est dans ta tête »** (`videos/v04-tempete`, Marc 4:35-41, pont 1 Pierre 5:7) : Léa, la nuit, le
cœur qui cogne → la barque dans la tempête, Jésus qui dort, « Silence ! Tais-toi ! », le calme dans l'or → « Lui est
dans ta barque » → une prière simple. 22 plans, 160 mots, ≈ 63 s.

| Critère | Preuve |
|---|---|
| Zéro alerte | Vérificateur 100/100 (4 citations vérifiées mot pour mot) ; aperçu : 0 CADRAGE, 0 SAUT, 0 MISE EN PAGE (17 alertes à la 1re mise en scène → 0, chaque fois par une règle générale) |
| Le réalisateur fait l'essentiel | Caméra des 21 plans parlés : 21/21 proposées par le réalisateur, aucune écrite à la main ; 8 plans mis en scène entièrement d'office, 2 complétés ; à la main : Jésus qui dort, les disciples qui le réveillent, Léa assise qui relève la tête |
| Rendu | 63 s de vidéo : 1 min 47 la 1re fois (image + son), 19 s après la retouche d'un plan ; −14,1 LUFS, crête −1,9 dBTP, voix +20 dB (voix de doublure) |
| Livrables | `vf.py livrables` : description (≤ 150 car., aucun appât), hashtags, commentaire à épingler, ligne de journal |

**Ce que la vidéo a appris au moteur (règles générales, pour toutes les vidéos)** — le réalisateur : un verbe dont le
sujet est le vent ou la mer n'est pas un geste ; le danger fait peur à tous sauf à Jésus, l'apaisement raconté soulage
(hors des citations) ; la posture entière continue d'un plan à l'autre (assis reste assis), un geste d'un instant
revient à la posture ; ce qui est écrit à la main continue aussi ; les citations sont enfin retirées avant d'ôter les
accents (bug : « … » disparaissait avec les accents, le sujet pouvait être pris DANS une citation) ; un groupe se
cadre ensemble ; un grand texte en haut → personnages en bas ; la 1re image accroche sur un visage ; à l'invitation
on va vers le visage. Le moteur : un personnage à moitié coupé au bord est une alerte, tout entier hors champ n'en est
pas une ; sous l'orage ni lune ni soleil ; l'eau devant la barque reste à niveau quand elle tangue (plus de
rectangle) ; sur le panneau doré, le texte passe à l'encre sombre ; une pose qui tient un téléphone le regarde ; la
nuit, l'écran éclaire le visage ; carte « lac » (le lac de Galilée et ses villes). Non-régression : l'exemple
46/48 images identiques, les 2 changées = le regard qui descend sur le téléphone (voulu, référence refaite) ; bancs
sans saut.

**La grille appliquée à v04 : 9,5 / 10.** 1 accroche 1 (le visage de Léa éclairé par l'écran dès la 1re image) ·
2 une phrase = une image 1 · 3 cadrage 1 · 4 lisibilité 1 · 5 le jeu 1 (Jésus dort pendant que les autres ont peur,
on le secoue, il se lève, commande ; ils respirent) · 6 la lumière 1 (nuit bleue, soir, orage sans lune, l'or du
calme) · 7 monde logique 1 · 8 enseigner 1 (la carte du lac, « Il était DANS la barque ») · 9 le son **0,5** (mesures
bonnes, mais voix de doublure et pas d'écoute) · 10 fidélité et porte 1.

**À faire par Alexis** : regarder `videos/v04-tempete/rendu/brouillon_voix_de_doublure.mp4` (voix de Windows, pas la
vraie) ; puis, la clé dans `.env` : `python vf.py voix videos/v04-tempete` → `python vf.py rendu videos/v04-tempete`.
Reste de la phase H : la mesure « écrire 2× plus vite » (sur le temps réel d'Alexis).

**Vidéo 2 — « Quand tu as honte »** (`videos/v05-honte`, Luc 22:54-62 et Jean 21:1-19, pont 1 Jean 1:9) : Hugo, seul
sur un banc la nuit → Pierre jure fidélité, renie Jésus près d'un brasier, le coq chante, Jésus le regarde, Pierre
pleure → la croix, le tombeau vide → au bord du lac, un feu de braises : « Simon, fils de Jonas, m'aimes-tu? »,
« Pais mes brebis. », Jésus le relève → « Ce que tu as fait, il le sait déjà. Et il t'attend quand même. » 25 plans,
226 mots, 84 s. Détail qui enseigne, vérifié : le même mot grec (ἀνθρακιά, « feu de braises ») en Jean 18:18 et 21:9,
et nulle part ailleurs dans le Nouveau Testament (la Louis Segond traduit « brasier » puis « charbons allumés »).

| Critère | Preuve |
|---|---|
| Zéro alerte | Vérificateur 100/100 (4 citations vérifiées mot pour mot) ; aperçu : 0 CADRAGE, 0 SAUT, 0 MISE EN PAGE |
| Rendu | 84 s de vidéo en 2 min 23 (image + son) ; −14,0 LUFS, crête −1,9 dBTP, voix +19 dB (voix de doublure) |
| Livrables | `vf.py livrables` (description sans appât, hashtags, commentaire, journal) |
| Grille | **9,5 / 10** — tout à 1 sauf le son (0,5 : voix de doublure, pas d'écoute) |

**Ce que la vidéo a appris au moteur** : le coq (et la poule) qui chante ; le feu de braises avec le poisson et le pain ;
le lampadaire, qui est aussi une source de lumière ; un animal perché prend la taille du sol sous lui (`y_sol`) ;
**bug** : les `objets` d'un lieu étaient ignorés sans bruit → le moteur les dessine, et toute clé de lieu inconnue est
maintenant une ERREUR du vérificateur ; **bug** : une action sans pose (un visage qui change au mot) remettait le
personnage debout — elle garde maintenant la posture (touchait aussi v04 : le disciple qui rame se levait à
« éclate ») ; **bug** : les polices ne se chargeaient qu'à leur 1re utilisation, une image pouvait partir sans texte
(une image de référence de l'exemple avait un badge vide) → toutes chargées avant la 1re capture ; deux aperçus
successifs : 48/48 images identiques.

**Vidéo 3 — « Quand tu as perdu quelqu'un »** (`videos/v06-deuil`, Jean 11:1-44, pont Apocalypse 21:4) : Inès, le
soir, le fauteuil vide de sa grand-mère, « Dieu, où étais-tu ? » → Jésus a perdu un ami ; la carte (Béthanie, près
de Jérusalem, le trajet depuis l'au-delà du Jourdain, marqué « ? » car débattu) ; Marthe : « Seigneur, si tu eusses
été ici… » — « C'est ta question, à toi aussi » ; « Je suis la résurrection et la vie » ; Marie dit la même phrase ;
« Jésus pleura. » ; le mot grec ἐδάκρυσεν (une seule fois dans le Nouveau Testament) ; « Lazare, sors! » dans l'or →
« Il pleure avec toi » → une prière simple. 19 plans, 185 mots, 67 s.

| Critère | Preuve |
|---|---|
| Zéro alerte | Vérificateur 100/100 (5 citations vérifiées mot pour mot) ; aperçu : 0 CADRAGE, 0 SAUT, 0 MISE EN PAGE |
| Rendu | 67 s de vidéo ; −14,0 LUFS, crête −1,9 dBTP, voix +20 dB (voix de doublure) |
| Livrables | `vf.py livrables` (description sans appât, hashtags, commentaire, journal) |
| Grille | **9,5 / 10** — tout à 1 sauf le son (0,5 : voix de doublure, pas d'écoute) |

**Ce que la vidéo a appris au moteur** — **bug** : de face, le voile couvrait tout le visage (l'anneau « tour de
tête moins visage » se remplissait : le trou tournait dans le même sens que le contour) → réparé, et ses pans
descendent maintenant jusqu'aux épaules ; **bug** : une foule passait devant les personnages → elle se range par
son rang le plus en avant ; **fidélité** : une carte de la Parole disait « PAROLE DE JÉSUS » par défaut (même pour
« Jésus pleura. », qui est le récit) → l'en-tête vient de la citation déclarée, et le vérificateur refuse un
en-tête qui attribue à Jésus une citation qui n'est pas déclarée la sienne (témoin : erreur levée) ; **bug** : les
mains qui quittent le visage sautaient de 130 px (deux directions presque opposées mélangées en ligne droite) → les
membres se mélangent en rotation (nouveau banc `assis`), et le banc compte maintenant les sauts que le moteur voit à
30 i/s (il annonçait « aucun saut » à tort) ; le réalisateur : la Bible citée au « tu » n'est pas l'émotion du
personnage ; le vérificateur : une carte qui s'allume avec la voix compte comme du mouvement ; sur l'or, le mot dit
reste blanc mais cerné d'encre (blanc sur or ≈ 1,4:1). Non-régression : l'exemple 48/48 après chaque correctif (les
seules images changées étaient voulues : un entre-deux de geste, les mots dorés cernés) ; 9 bancs sans saut.

**Temps de rendu, mesurés honnêtement** : les derniers rendus (67 s de vidéo en 2 min 43 à froid, 15 s si rien n'a
changé) ont tourné pendant qu'un jeu (League of Legends) occupait la machine ; les mesures de la phase 4, machine
libre, restent la référence (92 s de vidéo en ≈ 2 min 30).

### Retour d'Alexis du 25/11 — la précision : faite (25/11/2026)
« Un canapé dont le bord n'est pas collé, des bras qui s'affichent derrière le corps… je veux une précision
parfaite. » Méthode : un **atlas** de tout ce que le moteur dessine (44 poses × 3 vues × 3 personnages types + 8
meubles à 5 positions, `vf.py atlas`), regardé en taille réelle, puis les 3 vidéos revues plan par plan en grand.

| Défaut trouvé | Cause | Réglé pour toutes les vidéos |
|---|---|---|
| Accoudoirs et dossier qui flottent à côté du canapé ; tiroirs et livres de travers de loin | pièces placées sans la perspective du meuble, tailles en px fixes | pièces dans le repère du meuble, du fond vers l'avant ; tailles proportionnelles |
| Assise du canapé trop haute ou trop basse | hauteurs de meubles libres | proportions réelles + alerte du vérificateur (×0,8–×1,25) |
| Bras assis qui passent derrière les cuisses (on ne voit plus les bras) | le bras « pend » comme debout | mains posées sur les cuisses ; avant-bras et main dessinés devant la cuisse et la robe |
| Assis de face : cuisses en boules | cuisses vues en bout | au moins trois-quarts quand on est assis |
| Épaule du bras lointain devant le menton | le bras entier rangé par la main posée loin devant | deux calques : le haut du bras par l'épaule et le coude |
| Pierre assis dans le vide | pose assise sans siège | alerte du vérificateur ; v05 : il s'effondre par terre |
| Tache rouge sous la robe (Jésus accroupi, assis par terre) | pan et bande du manteau qui descendaient sous le sol | pan à la verticale du bassin, jamais sous le sol ; bande arrêtée à la taille assis |
| Pans du voile en « cache-oreilles » | pans partis de la joue | ils partent de derrière la joue jusqu'aux épaules |
| Téléphone serré entre les mains qui prient | les mains jointes tenaient l'objet | des mains jointes ne tiennent rien |
| Jésus coupé au bord de l'arche (tête dedans) | le contrôle ne regardait que la tête | **annoncé à tort le 25/11 au matin** : ce contrôle-là n'attrapait PAS le cas (essai sans alerte). Refait dans la nuit sur le contour dessiné, témoin à l'appui |
| Route qui file dans le ciel (v06) | chemin donné à l'envers | le bout proche est retrouvé tout seul |
| Une capture refusée par la carte graphique (un jeu ouvert) | — | 4 essais avant d'abandonner, message clair |

Non-régression (corrigé) : 8 bancs existent, dont 4 relancés à la fin ; la référence de l'exemple a été figée sur des
pourcentages, sans que toutes les images soient regardées ; 6 planches de revue sur 24 n'avaient pas été vues ; la tache
rouge n'était réglée qu'assis par terre, pas accroupi. Les notes 9,5/10 de v04–v06 étaient surévaluées : Alexis a vu tout de
suite des défauts que je n'avais pas cherchés. Les 3 vidéos étaient à 100/100, 0 alerte (−14 LUFS). **Sujets** : la charte et `formats.md` § 3 imposent maintenant
trois dosages (récit / vie / question), jamais trois du même de suite.

### Nuit du 25/11 — « fais TOUT » : l'outil au complet
**Réparé d'abord** (annoncé à tort la veille) : voir les deux corrections ci-dessus. Les deux faits sur le grec, écrits de mémoire,
ont été VÉRIFIÉS : ἀνθρακιά (G439), 2 occurrences dans le NT, Jean 18:18 et 21:9 ; δακρύω (G1145), 1 occurrence, Jean 11:35
(biblehub.com, blueletterbible.org, billmounce.com ; le verbe existe ailleurs, dans la Septante).

| Domaine | Fait | Preuve |
|---|---|---|
| Tests | `vf.py tests` : vérificateur, réalisateur, livrables, lisibilité, dessin (chaque défaut connu a son témoin) | 37 tests passent |
| Atlas | 21 planches (poses, 40 portraits, meubles, 39 objets), référence figée et comparée | 21/21 identiques deux fois de suite ; témoin (épaules abaissées) : 19 planches signalées |
| Contrôles | CORPS COUPÉ (contour dessiné), LISIBILITÉ (pixels), DESSIN (erreurs), texte qui touche un visage, 3× la même image, pièce sans plafond, objet inconnu | témoins : Jésus coupé, visage à 0,10, coordonnée NaN, bulle sur le visage (2 cas) → alertes ; le 1er contrôle de la bulle n'attrapait RIEN (il mesurait la queue) : refait sur le corps de la bulle ; bug réel trouvé par DESSIN : tout parquet partant de l'horizon sortait en NaN (7 854 erreurs cachées par mes filtres) |
| Personnages | visage, nez, oreilles, cheveux, épaules, ombre de contact, écharpe-ruban, robe assise, de dos, prosterné, attitudes, voile | atlas figé une première fois après n'avoir revu que 16 des 110 cases changées (faute), puis revu EN ENTIER (396 cases, à taille réduite) avant d'être refigé |
| Lumière | nuit lisible et bleue, liseré, moment doré qui ne délave plus les visages | luminance des visages, remesurée à la fin : 287 visages, minimum 0,17, médiane 0,44, aucun sous le seuil 0,14 |
| Décors | 39 objets, premiers plans flous, barque en deux parties, carte lisible (échelle, collines, noms plus grands) | atlas_objets.png |
| Réalisateur | variété des cadres, celui qui parle, jamais un voisin coupé | tests ; 80 / 81 / 92 % d'accord avec l'exemple |
| Vidéos | v04, v05, v06 remises en scène ; **v07 « Quand tu te compares »** (dosage vie) ; **v08 « Quand Dieu ne répond pas »** (dosage question) | 6 vidéos à 100/100, 0 alerte |

**Ce qui n'est PAS fait ou pas prouvé** : la vraie voix et l'écoute (Alexis) ; « écrire 2× plus vite » (à mesurer sur son
temps) ; studio sans retouche directe ; pas d'arbre généalogique ni de cartes hors Palestine ; l'étreinte reste lisible sans
bouleverser ; la barbe longue de trois-quarts garde un bord droit ; décors d'aujourd'hui encore simples (peu de matière) ; les mains
sur le visage se confondent avec la peau ; en fin de rapprochement, un figurant du fond peut être coupé au bord ; les
contrôles ne voient pas tout : les bulles sur les visages, « cinq » oiseaux dont deux visibles et une phrase infidèle (v07,
« il leur montre » au lieu de « il leur parle ») ont été trouvés à l'œil, sur les 206 images. Pas de note sur 10 : c'est à
Alexis de juger.

### 26/11 — « LE truc sans erreur » et l'atelier
Les défauts listés le 25/11 comme « pas faits » ont été traités dans le moteur, pour toutes les vidéos, puis TOUTES les images
des six vidéos ont été regardées (254 images, planches de six, zooms sur chaque doute), l'atelier a été construit et testé.

| Défaut (ou manque) | Ce qui a changé | Preuve |
|---|---|---|
| Mains sur le visage confondues avec la peau, un œil entre les doigts | l'œil et le sourcil qu'une main approche se ferment puis disparaissent sous elle (distance mesurée main ↔ œil) | images exemple 12,3 s, 74,6 s ; v06, v08 |
| Robe qui rentre entre mollet et hanche en marchant | l'anneau du tissu suit les deux jambes et se tend d'un appui à l'autre | essais de marche (4 personnages) ; v06 8,4 s |
| Cheveux longs : « oreillettes » aux tempes ; mèche qui ressort sous le coude | mèches contre le crâne ; une main au visage remonte la mèche à l'épaule | atlas (21 planches), v05, v07 |
| Boucles détachées au front ; deux couronnes au dégarni | lisière régulière de petites boucles attachées ; une seule couronne | portraits de l'atlas |
| Capuche qui transparaît à travers les cheveux, de dos | la capuche passe sous la tête et les cheveux | essai de dos (5 vues) |
| La caméra qui descend avale les collines | le lointain reste posé sur l'horizon | exemple 46,8 s (route) |
| Rayons qui partent d'un point du mur ou du vide ; reflet sur l'eau sans soleil | les rayons partent de la vitre (dedans) ou du soleil (dehors) ; le reflet suit l'astre | exemple plans 1, 12, 21-22 ; v04, v05 |
| La barque sort de l'eau en tanguant | coupée net par la ligne d'eau, quille sous l'eau | v04 (tous les plans de barque) |
| Flèche de note qui barre son texte | elle part du bord de ce qui est écrit | exemple plan 12 |
| Grand mot posé sur la tête de Jésus (v06 plan 14) | nouveau contrôle « texte posé sur la tête » (témoin : il l'a vu), cadre corrigé | v06 : alerte puis 0 |
| Porte hors du mur, jarre devant une porte ; applique sans fixation ; caisse plate | porte tenue dans le mur ; platine et tige ; lattes et montants | atlas_objets, atlas_meubles |
| Creux de manche gris uni | un creux dans l'ombre du tissu | v07 plan 9 |
| Recherche biblique par mots qui ne trouvait pas « marcha sur les eaux » | recherche par racines, les mots rares d'abord | test (Matthieu 14:29 trouvé) |
| Pas d'interface | **l'atelier** (`vf.py interface`, double-clic « Ouvrir l'atelier ») : texte, scène à la souris, gestes sur dessin, personnages, lieux, Bible, étapes jusqu'à la publication | 14 tests (serveur, voix, navigateur réel), 3 passages de suite au vert |

Défauts de l'atelier trouvés en le testant, et corrigés : l'écran se redessinait pendant qu'on écrivait (la phrase se fermait,
un clic sur un bouton juste après une saisie se perdait) ; « Arrêter » restait affiché ; une alerte en double ; le journal en
désordre si une commande écrivait autre chose que de l'UTF-8 ; les vignettes d'objets mal cadrées ; la barre des étapes se
chevauchait sous 1 280 px.

**Mesuré à la fin** : 52 tests au vert ; 6 vidéos à 100/100 et 0 alerte d'image ; 8 bancs sans saut ; atlas : 21 planches
regardées une à une, puis figées ; référence de l'exemple refaite après avoir regardé ses 48 images.

**Ce qui n'est PAS prouvé par moi** : la vraie voix ElevenLabs et l'écoute (Alexis) ; l'usage réel de l'atelier par Alexis
(les parcours sont testés par un navigateur automatique, pas par lui) ; « écrire 2× plus vite » (à mesurer sur son temps).

### 26/11 (suite) — l'atelier pour le vrai travail
Demandé par Alexis : « des petites améliorations… supprimer des vidéos… tout ce dont je pourrais avoir besoin ».

| Besoin | Ce qui existe maintenant | Preuve |
|---|---|---|
| Supprimer sans regret | corbeille (`videos/.corbeille/`), « Annuler » aussitôt, « Remettre », « Vider » confirmé ; refusé pendant une commande sur la vidéo | test serveur (nom repris → « -2 », chemins piégés refusés), parcours navigateur |
| Partir d'une vidéo existante | Dupliquer (sans voix, rendus, publication) ; dupliquer un plan | tests |
| Retrouver une vidéo | recherche, filtres À finir / Prêtes / Publiées, état sur chaque arche | capture |
| Garder ses idées | carnet `videos/idees.json` → « En faire une vidéo » (la demande à Claude contient l'idée) | test |
| Dire à Claude ce qui ne va pas | « Note pour Claude » par plan, « Copier la demande », alerte du vérificateur tant qu'elle reste | tests, parcours |
| Une phrase ratée | voix par plan : écouter, refaire celle-là, importer sa propre voix (mp3/wav/m4a → mp3) ; jamais remplacée ni repayée par `vf.py voix` | test avec ElevenLabs simulé ; témoin : sans la protection, la voix importée était refaite |
| Savoir ce que coûte la voix | la confirmation dit les caractères ET ce qu'il reste sur le compte (clé lue dans `.env`, envoyée seulement à ElevenLabs) | test sans clé |
| Attendre un rendu | jauge plans faits / à faire, titre de l'onglet et notification à la fin | journal |
| Poster | télécharger le MP4, image de couverture prise dans le MP4, après la publication : date, lien, chiffres, leçon | tests (ffmpeg) |
| Voir comme sur TikTok | zones cachées par l'application (Z), plein écran (F), raccourcis (?) | parcours |
| Installation | « État de l'outil » = `vf.py docteur` ; relancer l'atelier déjà ouvert rouvre l'onglet au lieu d'une erreur | tests |
| Un fichier audio abîmé | refusé à l'import ; dans une vidéo, il est nommé au lieu de faire planter la liste | test |

**Trouvé en chemin, corrigé pour toutes les vidéos** : le texte dit passait sous les boutons de TikTok dans 58 plans sur les six
vidéos (nouveau contrôle, puis colonne x 140 → 940, lignes équilibrées, petits mots liés au suivant) → 0 alerte, les 254 phrases
regardées.

**Mesuré à la fin** : 66 tests au vert (dont le parcours dans un vrai navigateur) ; 6 vidéos à 0 alerte ; référence de l'exemple
refaite après avoir regardé la comparaison (seul le texte a changé).

### 26/11 (soir) — l'atelier relié à Claude
Demandé par Alexis : que l'outil soit connecté à ce que fait Claude, sans relancer, et que Claude ait accès en temps réel à ce
qu'il fait dans l'atelier.

| Sens | Ce qui existe | Preuve |
|---|---|---|
| Alexis → Claude | la page écrit `videos/.atelier/session.json` (vidéo, onglet, plan, instant, sélection, saisie en cours, fenêtre ouverte), le journal de ses gestes, la dernière commande ; un hook donne `vf.py session --court` à Claude à chaque message ; `vf.py vue` rend l'image exacte en 3 s | parcours réel sur une copie : accueil → plan 7 → note en cours de frappe → note enregistrée, chaque étape lue par `vf.py session` ; tests (session, inactif, oublié, journal borné, commande notée) |
| Claude → Alexis | `video.json` suivi en direct (déjà) ; l'accueil suit les vidéos créées, changées, supprimées ; le code de la page changé → rechargement tout seul, retour au même plan et au même instant ; le code du serveur changé → relance par `vf.py interface`, même jeton, jamais pendant une commande | copie : CSS changé → page rechargée sur « Plan 7 » ; `livrables.py` touché → nouveau processus, même jeton ; test de la relance qui attend la fin d'une commande |

Vérifié en passant : une vidéo neuve fabrique bien son son dans l'atelier (6,8 s la première fois) ; l'erreur vue dans les tests
venait du test qui effaçait son dossier pendant la composition (corrigé). 74 tests au vert.

### 26/11 (soir) — l'atelier trouve les idées
Remarque d'Alexis : l'outil doit lui proposer, voire lui trouver, les idées de vidéos. Fait : « Me proposer des idées » dans
l'atelier (`vf.py idees`, `scripts/idees.py`) appelle Claude Code en ligne de commande (forfait d'Alexis, lecture et web
seulement) avec ce qui est fait et ses chiffres, le carnet, les idées écartées, le calendrier calculé (Pâques de Meeus :
2024 → 2027 justes ; Avent 2026 : 29/11) ; il propose 6 idées (2 par dosage) ; chaque passage et verset clé est vérifié dans
la Segond. Premier essai réel : 6 idées en 3 min 06, toutes vérifiées, situations concrètes, sources citées (Crédoc,
L'Étudiant, Ipsos, Aleteia). Tests : serveur, vérification biblique (passage inventé écarté, lien non web retiré), lecture
de la réponse, calendrier, parcours dans le navigateur (chercher, écrire pendant la recherche, écarter, garder, en faire une
vidéo). Garde-fou ajouté : la page ne se recharge plus sur un code qui ne se lit pas (une faute de frappe a cassé l'accueil
une minute pendant ce travail).

### 27/11 — Claude dans l'atelier
Demande d'Alexis : « que ça fasse tout », puis un outil intuitif et précis pour corriger une vidéo, relié à son Claude local.
Fait : l'onglet Claude de chaque vidéo (`scripts/assistant.py`, `atelier/claude.js`) — la demande part avec le plan,
l'instant, ce qui est choisi et l'endroit montré sur l'image (figée, entourée d'or) ; chaque étape en direct ; la vidéo
change sous ses yeux ; « Revenir à avant », Ctrl+Z, « Arrêter » ; la conversation continue (`--resume`) ; « Créer et
laisser Claude l'écrire » depuis l'accueil. Sécurité : `claude -p` héritait du « tout autoriser » d'Alexis (essai : il
écrivait hors de la vidéo et lançait n'importe quoi, aucun refus) ; `noyau/claude.py` impose `--permission-mode dontAsk`
avec une liste blanche par vidéo — témoins : autre fichier, `..`, autre vidéo, `a ; b` tous refusés ; la recherche d'idées
passe par le même confinement. Pendant que Claude travaille, le serveur refuse toute écriture sur la vidéo (423) et ne se
relance pas. Garde-fou de la page : elle ne se recharge plus si un module importe une fonction qui n'existe pas (node
--check ne le voyait pas). Défauts trouvés en regardant les captures et corrigés : un champ refusé gardait son texte,
l'accueil du panneau ne s'affichait pas, un clic sur « Arrêter » se perdait (bouton refait chaque seconde), « Arrêter »
pendant la prise d'image n'arrêtait rien, un avis couvrait « Envoyer », la limite du forfait s'affichait en anglais.
Tests : 13 côté serveur avec un faux Claude (`tests/faux_claude.py`), le parcours dans le navigateur (montrer, demander,
étapes, la page suit, revenir, verrou, arrêter).
Essais réels (banc isolé, le vrai Claude d'Alexis) : 1) « le garçon est trop petit ici » en montrant Théo → 1 min 06,
13 tours : il a regardé l'image entourée, rapproché la caméra du plan 1 (zoom 1,2 puis 1,06), vérifié (100/100), regardé
l'aperçu ; seul video.json changé. 2) « Créer et laisser Claude l'écrire » (« Quand tu n'arrives plus à prier », question,
Romains 8:26-27) → 25 min : 20 plans, 90 s, 4 personnages, 6 lieux, 4 citations vérifiées mot pour mot, Jésus seulement
avec Matthieu 6:8, 100/100, livrables écrits ; 40 images d'aperçu sans alerte. Rien n'a été écrit hors de la vidéo
(témoin intact). Le premier essai, la veille, avait buté sur la limite hebdomadaire du forfait : le message est traduit.

### 28/11 — rien ne se perd (limite du forfait, atelier fermé, coupure)
Demande d'Alexis : qu'une création coupée par la limite du forfait ou par la fermeture de l'outil reprenne EXACTEMENT où
elle en était. Vérifié d'abord avec le vrai Claude : coupé net en pleine commande, `claude -p --resume` sur la même session
n'a pas refait l'étape faite, a relancé la commande coupée, puis fini. Fait : Claude tourne détaché (sa propre console
invisible, son propre groupe) et écrit son flux dans `videos/<nom>/.atelier/claude/flux-*.jsonl` ; l'atelier le relit au fil
de l'eau, le retrouve au redémarrage (pid + heure de départ : jamais confondu avec un autre programme) et rattrape ce qu'il a
fait entre-temps ; coupé ou limité, la demande est EN PAUSE ; « Reprendre » (ou tout seul à l'heure du renouvellement,
lue dans « resets 7pm (Europe/Paris) ») relance la même conversation. Défauts trouvés en chemin : un fil au même nom était
relu comme le sien (ouvert en ajout ; désormais neuf à chaque passage) ; une vérification partie juste avant de quitter une
vidéo répondait 404 si on la mettait aussitôt à la corbeille (le 404 intermittent du parcours de test : la page ne
redemande plus rien d'une vidéo quittée). Sécurité revérifiée : les commandes de simple lecture que Claude Code laisse passer
ne lisent pas `.env` (bloqué par les règles, essai technique). Tests : limite puis reprise, reprise tout seul (ni avant
l'heure, ni s'il ne le veut pas), atelier rouvert pendant qu'il travaille, atelier rouvert après qu'il a fini, coupure puis
reprise, heures de renouvellement ; parcours navigateur (la pause se voit, se règle, se reprend).

### 29/11 — plus aucun son fabriqué
Retour d'Alexis : la musique composée et les bruitages synthétisés sont mauvais. Fait : retirés partout (la musique
composée `noyau/musique.py`, le souffle / pop / carillon du montage, les ambiances et bruitages de l'ancien format,
l'étape « vrai piano » des installateurs et de `docteur`). Le MP4 porte la voix seule ; la musique est un VRAI morceau :
ajouté dans TikTok en publiant (rappel dans « Publier » : son original 100 %, morceau 10–15 %), ou importé dans
l'atelier (en haut du Texte : converti en `musique.mp3` stéréo, mixé sous la voix avec fondus, bouclé s'il est court,
plus bas quand on parle ; volume réglable ; s'entend aussitôt dans la scène). Pas de banque de bruitages externe :
Claude ne peut pas écouter pour choisir, et pour une vidéo qui enseigne mieux vaut aucun bruitage qu'un mauvais. Défaut
trouvé par les tests : un morceau de moins de 4 s ne se bouclait pas (raccord adapté à sa longueur). Incident : un octet
nul glissé dans `atelier.py` pendant cette retouche a fermé l'atelier ouvert d'Alexis (relancé sur un code qui ne
démarrait pas) ; désormais l'atelier n'accepte de se relancer que si son nouveau code démarre (test témoin).

### 29/11 — la voix, avec une clé et un compte comme ceux d'Alexis
Trois refus d'ElevenLabs en chemin, chacun traduit et vérifié avec sa vraie clé (lectures gratuites seulement) : l'identifiant
de la clé collé à la place de la clé (« sk_… ») ; l'accès « Utilisateur » manquant, qui ne sert qu'à afficher les crédits (il
ne bloque plus rien) ; le forfait gratuit, qui n'autorise pas les voix de la bibliothèque (« Guillaume ») par l'API. Ajouts :
« État de l'outil » essaie vraiment la clé ; la bonne voix parmi plusieurs « Guillaume » (le compte avait « Narration and
voiceover » avant « Narrator ») ; « Importer la voix complète » (voix faite sur le site d'un seul coup, découpée sur ses pauses,
un morceau par plan, jamais repayée) et `vf.py voix --importer`. Tests : refus traduits, choix de la voix, découpe d'une voix
complète (chaque plan a son morceau, plus rien à payer).

### 29/11 — un outil où l'on ne se perd plus, et des sous-titres calés
Retour d'Alexis : la barre d'étapes n'était pas logique (la première n'était jamais verte), il se perdait ; et avec sa voix
faite sur le site, les sous-titres étaient parfois décalés.
- **Sous-titres** : cause trouvée sur son vrai fichier — le site d'ElevenLabs ignore les pauses demandées entre les plans ;
  la découpe prenait les plus longues pauses et donnait à deux plans le son du voisin (33 et 43 caractères/s). Désormais la
  découpe cherche les coupes qui donnent à CHAQUE plan la durée que demande son texte (`duree._coupes`, programmation
  dynamique), et dans un plan chaque mot qui suit une ponctuation s'allume quand la voix reprend vraiment (`mots.temps_mots`
  avec les pauses mesurées ; avant : jusqu'à 0,65 s d'écart). Un plan douteux est NOMMÉ (« Synchro incertaine (plan 2) »).
  La voix de v01 a été redécoupée (l'ancienne découpe gardée à part). Témoins : découpe, mot après une ponctuation, phrase
  oubliée.
- **La barre** : Texte → Voix → Vidéo → Publiée (verte = faite, dorée = la prochaine, un mot d'état dessous) et un seul
  bouton doré pour la prochaine chose à faire ; « Créer la vidéo » (`vf.py finir`) enchaîne images contrôlées → MP4 →
  textes de publication et s'arrête sur une image à revoir pour proposer « Faire corriger par Claude ». Outils rares dans
  « Plus », journal replié (« Détails »). Parcours vérifié dans un vrai navigateur, de la vidéo vide à la vidéo créée.
- **Défauts trouvés en le faisant pour de vrai** : un brouillon sans voix (donc muet depuis qu'aucun son n'est fabriqué)
  ne se créait pas, loudnorm refusant de régler −inf (témoin) ; la vidéo muette intermédiaire qu'un rendu raté laisse était
  comptée comme « MP4 prêt » (`film.videos_finies`) ; un brouillon muet l'était aussi (désormais « Brouillon sans voix »).

### 30/11 — une DA à nous, et l'analyse des chiffres
Retour d'Alexis : une vraie DA propre au compte (la même dans les vidéos, l'outil, TikTok et Instagram), une partie
analyse pour les chiffres de chaque vidéo publiée, et un outil qui reste clair.
- **L'identité « la lampe »** : nommée à partir de ce que font déjà les vidéos (la nuit, l'arche bordée d'or, le mot dit qui
  s'allume, la lampe du Psaume 119:105), sans rien changer à leur image. Source unique `assets/identite/identite.css` ;
  la marque dessinée par le code (`atelier/marque.js` : la lampe dans l'arche ; la flamme seule pour l'onglet) ; un test
  vérifie que les vidéos, la marque et l'identité ont les mêmes couleurs. Variantes de la marque gardées :
  `bancs/identite/marques-variantes.png` (la première flamme ressemblait à une goutte d'eau, l'arche ouverte semblait
  coupée dans le rond du profil : corrigé avant de choisir). Référence : `references/identite.md`.
- **L'atelier** porte cette identité : trois pages en haut (Vidéos, Analyse, Identité) ; l'accueil s'ouvre sur le verset dont
  chaque mot s'allume en or (une fois, immobile si l'on demande moins d'animations) et sur ce que les vidéos ont fait.
- **Analyse** : les chiffres vivent dans `publication.json` (avant, ils étaient dans `video.json` et les noter rendait le
  MP4 « à refaire » : défaut trouvé en lisant le code, corrigé ; l'ancienne forme se lit encore). TikTok et Instagram, les
  vies touchées d'abord ; Claude lit une capture d'écran (confiné à cette seule image, témoin) ; `vf.py analyser` relit les
  vidéos publiées avec leur texte minuté et en tire des leçons générales, qu'un clic met dans la charte (témoin : la ligne
  entre dans le tableau, une seule fois). Le nom du compte s'écrit dans la charte (`"serie"`), rien d'autre n'y bouge.
- **Vérifié** : 11 nouveaux tests (chiffres, refus, ancienne forme, capture, analyse et charte, identité, nom du compte) ;
  le parcours navigateur passe par Analyse (des chiffres notés dans la fiche, `video.json` intact) et par Identité ; pages
  regardées à 1440 px et à 390 px (aucun débordement).

### 30/11 — l'exemple de référence a sa place
`videos/exemple-trop-loin` (la référence de non-régression du moteur) avait été mis à la corbeille avec les vidéos de test,
puis la corbeille vidée : plus aucune comparaison possible, un test sauté. Il revient dans `exemple/`, HORS de `videos/` :
absent de la liste de l'atelier, il ne peut plus partir à la corbeille d'un clic. Recréé depuis la copie du skill
(`assets/exemple-film/film.json`, identique par test) ; vérificateur 100/100 ; aperçu sans alerte ; les 48 images
regardées une à une avant de figer `exemple/reference/` ; `vf.py comparer` : 48 identiques. `vf.py reference` et
`vf.py comparer` s'en servent sans argument ; `vf.py empaqueter` en tire l'exemple du skill.

### 30/11 — une page bleue chez Alexis
Son bloqueur de publicité bloquait `atelier/analyse.js` (le nom ressemble à un script de pistage) ; un module bloqué
empêche toute la page de se charger : écran bleu, rien d'autre. Le module s'appelle désormais `chiffres.js` ; un test
refuse tout fichier servi dont le nom ressemble à du pistage (analy, track, stat, ads, pixel…) ; si la page reste vide
6 s, `secours.js` (un script simple, qui tourne même quand les modules sont bloqués) dit quoi faire au lieu d'un écran
muet ; plus de demande de `favicon.ico` (404). Vérifié dans un vrai navigateur, avec et sans le module bloqué.

### 30/11 — des créations infinies : construire sur mesure
Retour d'Alexis : « je ne veux pas de banque d'idées, de personnages, de décors déjà prêts ; les créations doivent être
littéralement infinies ». État des lieux : les idées et les textes étaient déjà écrits pour chaque vidéo ; le moteur, lui,
puisait dans des listes (≈ 45 objets, 35 générateurs, ≈ 20 visages, des types de vêtements) et refusait tout objet hors liste.
- **Le langage de construction** (`film/web/construire.js`, `"gen": "construction"`) : n'importe quel objet ou ouvrage,
  décrit en cm avec 11 formes (boîte, plaque, extrusion, cylindre, tour, sphère, tube, anneau, coussin, étoffe, texte), des
  matières (couleur + fini : mat, brillant, métal, verre, écran), des répétitions, une rotation, une lumière. Le moteur
  projette dans la perspective du lieu, teinte chaque face comme les meubles, cache les faces qu'on ne voit pas, range les
  pièces, pose l'ombre. Défauts vus et corrigés en le regardant : un cadre de vélo courbé (les tubes sont droits, « courbe »
  pour un câble), les coins carrés qui dépassaient d'une boîte arrondie (sa silhouette arrondie dessous). Bancs :
  `scripts/film/test/bancs/construire/` (une laverie, une rue, des gros plans, des personnages) → `bancs/construire_*.png`.
- **Le vérificateur** comprend les constructions (formes, mesures, matières ; ce qui flotte ; « siege » ; « lumiere » compte
  comme une source) et propose de construire au lieu de refuser un objet inconnu. L'atelier : « Construire sur mesure avec
  Claude » en tête de « Quoi poser ? » ; le Claude de l'atelier sait qu'il peut construire dans `video.json`.
- **Les personnages** : `"visage": {"base", réglages…}` (chaque réglage borné à ce qu'un visage sait faire, témoin) ;
  `"tient": {"pieces", "droit"}` et `"accessoires": [{"os", "pieces"}]`. Essayée puis retirée : une coiffe construite collée
  sur la tête (juste de face, glissait de trois-quarts, disparaissait de profil).
- **Les mots** : le commentaire à épingler s'écrit pour chaque vidéo (plus de phrase par défaut) ; le verset du pont se
  cherche dans la Bible pour la blessure de CE personnage (plus de table blessure → verset) ; le vérificateur signale un
  personnage, un lieu ou un ouvrage recopié d'une autre vidéo (Jésus excepté).
- **Vérifié** : 129 tests (dont 9 nouveaux : faces cachées, aucune valeur impossible sous 5 rotations × 9 places, visage
  borné, objet tenu, siège construit, ouvrage qui flotte, mal décrit, recopié) ; l'exemple de référence inchangé (48/48).

### 30/11 — la vidéo telle que la montre le téléphone
Premier retour sur v01 publiée (captures TikTok et Instagram d'Alexis, iPhone 19,5:9) : la vidéo 9:16 remplit la hauteur et
perd ≈ 97 px de chaque côté ; l'heure et « Reels » / « Rechercher » couvraient le haut de l'arche et le badge, le filet d'or
était coupé sur les côtés, les boutons de TikTok couvraient le bord droit. Fait : les zones mesurées sur ses captures
(`ZONE_SURE`, film.js ; la touche Z de l'atelier) ; l'arche descend et se resserre (x 120 → 960, y 245 → 1146 : l'ancienne
réduite d'un seul facteur) ; la caméra et les graphismes composent toujours dans la fenêtre de référence puis UNE réduction
les pose dans l'arche (chaque plan garde la composition contrôlée ; essayé avant : déplacer les marges une à une — des listes
plus hautes sur les visages, des notes qui se chevauchent, une caméra explicite qui coupait une tête) ; le contrôle du cadrage
mesure la tête et le gros plan dans la fenêtre réduite (sinon faux « tête coupée ») ; le texte dit passe entre x 220 et 860,
jusqu'à y 1480. Vérifié : 0 alerte sur l'exemple et sur v01, les 92 images regardées avec les zones des applis par-dessus,
la référence de l'exemple refigée ; un test garde l'arche et le texte dans la zone visible.
