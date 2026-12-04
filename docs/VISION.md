# L'Atelier — la vision (source de vérité)

> Décidée avec Alexis le 04/12/2026. Ce document prime sur tout le reste pour le « quoi » et le « pourquoi ».
> Le « comment » détaillé est dans `knowledge/` (les playbooks) ; l'avancement dans `docs/FEUILLE-DE-ROUTE.md`.
> Toute session de Claude le relit avant de proposer, construire ou écrire quoi que ce soit.

## 1. Ce qu'on construit, en une phrase
Un **atelier local** où Claude et Alexis trouvent des idées d'apps que les gens veulent vraiment payer, les font
construire par Claude au plus haut niveau, puis les font **vendre** : vidéos animées virales, démarchage, lancement et
pilotage — tout le processus bloquant, de l'idée au premier euro, puis à la croissance.

Ce n'est **pas une usine** : plusieurs apps, oui, mais chacune réalisée au maximum de ce que Claude sait faire au moment
où on la fait. On préfère une app excellente qui vend à dix apps moyennes qui ne vendent pas.

## 2. La thèse (pourquoi ça peut marcher en 2026)
1. **Construire ne coûte presque plus rien** : Claude construit une app complète en jours. L'avantage n'est plus de savoir
   coder, mais de **choisir le bon problème**, de livrer une **qualité qui impressionne** (« wow » en moins d'une minute)
   et de **maîtriser la distribution**.
2. **L'attention gratuite est sur TikTok, Reels et Shorts.** Le temps de visionnage — surtout les toutes premières
   secondes — reste le signal le plus constant de l'algorithme ; la **recherche dans TikTok** pèse de plus en plus (les
   mots dits, écrits à l'écran et dans la légende sont indexés). Une app dont on peut **montrer** la valeur en 3 secondes
   a un canal d'acquisition gratuit et illimité.
3. **Le public se lasse du « contenu IA » sans âme** (TikTok teste depuis fin 2025 un réglage pour en voir moins, et
   exige l'étiquette IA sur le contenu réaliste). Notre réponse : **une mascotte dessinée, assumée, avec une vraie
   personnalité** (jamais une fausse personne réaliste), un style reconnaissable, une vraie valeur ou une vraie émotion
   dans chaque vidéo, et **le produit visible à l'écran**. Le modèle Duolingo : un personnage récurrent crée
   l'attachement, et la mascotte a aussi **un rôle dans le produit** (accueil, notifications, états vides).
4. **Une seule personne peut tenir tout le cycle** si l'outil enchaîne les étapes et dit à chaque instant quoi faire
   ensuite. C'est le rôle de l'Atelier.

## 3. Les principes non négociables
1. **Le meilleur de Claude, à chaque fois.** Recherche avant de proposer, vérification avant de dire « fait », pensée
   pour ce qu'Alexis n'a pas demandé. **Une seule app en construction à la fois ; au plus trois en croissance.**
2. **Des preuves, pas des opinions.** Chaque idée, feature et prix s'appuie sur des sources notées dans le dossier :
   mots de vrais utilisateurs (forums, avis 1–3 étoiles des concurrents), concurrents et prix pratiqués, tendances.
3. **La distribution dès le premier jour.** Une idée qu'on ne sait pas montrer en 3 secondes de vidéo ne passe pas.
4. **Valider avant de construire** : page d'attente + premières vidéos-tests sur le PROBLÈME avant la 1re ligne de code
   (sauf micro-app de quelques jours, où construire EST le test).
5. **Débat oui, mensonge jamais.** On provoque la réaction avec des prises de position franches sur des pratiques et des
   idées — jamais avec de faux témoignages, faux avis, faux chiffres, fausses captures d'écran, fausses histoires
   présentées comme vraies, ni en attaquant des personnes, des groupes ou des concurrents nommés. Les sketchs sont de la
   fiction assumée (une mascotte dessinée le rend évident). Toute affirmation sur l'app est vraie ; tout chiffre a sa
   source.
6. **La conformité est intégrée, pas ajoutée après** : RGPD et CNIL (prospection B2B en opposition, jamais de
   particuliers à froid), AI Act (transparence), règles des plateformes (étiquette IA, musique commerciale, aucune
   automatisation interdite). Détails : `knowledge/conformite.md`.
7. **Claude écrit les prompts ; Alexis décide et appuie sur les boutons qui touchent le monde** (envoyer un e-mail,
   publier, payer, dépenser des crédits). L'Atelier prépare tout, jusqu'au dernier clic.
8. **Chaque retour devient une règle générale** : on la nomme, on la rend automatique (outil, vérificateur, playbook),
   on l'écrit dans `docs/LECONS.md`. Jamais une rustine pour un seul cas.
9. **Le temps d'Alexis est la ressource rare.** Chaque écran dit où on en est et la prochaine action ; une vidéo prête
   doit coûter moins de 10 minutes à Alexis ; rien ne se perd (travaux de Claude en pause et reprise, versions, annulation).
10. **Claude décide quand c'est à lui de décider** (autorité donnée par Alexis) et consigne la décision et sa raison dans
    le journal des décisions de la feuille de route ; Alexis peut toujours revenir dessus.

## 4. Le parcours d'une app, de l'idée aux ventes
| Étape | Ce qu'on fait | Porte de sortie (on passe à la suite seulement si…) |
|---|---|---|
| **1. Radar** | Claude cherche (web, forums, avis, tendances) et note des opportunités avec leurs preuves | score ≥ 70/100, douleur ET volonté de payer prouvées par des sources, angle vidéo évident |
| **2. Validation** (1–2 sem.) | Page d'attente + 5 à 10 vidéos-tests sur le problème ; on mesure | signaux clairs : inscrits, commentaires « je le veux », visites de profil ; seuils fixés dans le dossier AVANT le test |
| **3. Conception** | Dossier produit : positionnement, client idéal, promesse, parcours « wow » < 60 s, MVP, prix, marque et mascotte, architecture | dossier relu par Alexis |
| **4. Construction** | Kit de construction (CLAUDE.md de l'app + phases avec critères d'acceptation vérifiables) ; Claude construit phase par phase, l'Atelier vérifie (build, tests, captures) | toutes les phases MVP vertes, parcours « wow » chronométré |
| **5. Lancement** | Liste de lancement (légal, paiement, analytics, SEO, comptes sociaux, annuaires), vidéos de lancement | premier paiement possible de bout en bout |
| **6. Croissance** | Sprints de 2 semaines : contenu quotidien, prospection, expériences ; revue hebdomadaire par Claude | — |
| **7. Décision** (6–8 sem. de croissance) | Doubler la mise / changer d'angle / arrêter | on arrête sans regret : le savoir reste dans `knowledge/` |

## 5. Choisir les apps (la grille, détaillée dans `knowledge/radar.md`)
Note sur 100 : douleur (20), volonté de payer (15), **montrabilité en vidéo** (15), potentiel viral du sujet (10),
effet IA — 10× mieux grâce à l'IA, pas un simple habillage (10), faisabilité au plus haut niveau par Claude en 2 à 4
semaines (10), récurrence du besoin qui justifie un abonnement (10), marge — coût IA par utilisateur très inférieur au
prix, marge brute visée ≥ 80 % (5), risques (5, inversé).
**Éliminatoire** : conseil médical, juridique ou financier réglementé ; données sensibles qu'on ne sait pas protéger ;
apps qui servent à tromper ; audience inatteignable par nos canaux.

## 6. Construire (détails : `knowledge/construction.md`)
- **Mobile d'abord** : le trafic TikTok est mobile. Une app web (PWA) parfaite sur téléphone, rapide, qui s'ouvre bien
  dans le navigateur intégré de TikTok/Instagram ; une app native seulement quand la traction le justifie.
- **Le « wow » en moins de 60 secondes** : la valeur vécue avant toute friction ; l'inscription au moment où on a
  envie de garder le résultat ; le paiement au moment où la valeur est évidente.
- **Les standards de l'Atelier** pour chaque app : TypeScript strict, tests sur la logique métier, accessibilité,
  sécurité (OWASP), i18n prête (FR/EN), événements analytics définis dès la conception, pages légales, état vide et
  erreurs soignés, performance mesurée. La mascotte vit aussi dans l'app.
- **Les prompts sont écrits par Claude** pour Claude : contexte complet, objectif, livrables, contraintes, critères
  d'acceptation vérifiables, commandes de vérification, ce qu'il ne faut pas faire, format de compte rendu.

## 7. Faire connaître : la machine à contenu (détails : `knowledge/viral.md`)
- **Une mascotte par app**, pensée pour son public : nom, personnalité, façon de parler, look, voix. Elle parle
  « face caméra » d'une situation que le public vit, prend position, fait réagir — puis bascule vers l'app (« lien en
  bio »). Formats : **facecam** (le principal), **écran partagé** (l'app en haut, la mascotte qui réagit en bas),
  **diaporama/carrousel**, **sketch à deux**, **réponse vidéo à un commentaire**.
- **La vidéo qui retient** : triple accroche dans les 2 premières secondes (image en mouvement + texte à l'écran +
  phrase), relance vers 3–5 s, une rupture de rythme toutes les 2–3 s (coupe, zoom, insert, émotion), la preuve ou la
  démo, une chute qui se retient, l'appel à l'action, une fin qui boucle sur le début.
- **Faire réagir** : questions ouvertes, choix A/B, « mets pause si… », prises de position assumées, commentaire épinglé
  qui ouvre le débat, réponses vidéo aux meilleurs commentaires.
- **Volume avec qualité** : en sprint de croissance, 1 à 3 vidéos par jour et par compte ; 2 à 3 comptes par app pour
  tester des angles ; la même vidéo sur Reels et Shorts ; 3 accroches différentes pour les vidéos qui marchent.
- **SEO des plateformes** : les mots que les gens cherchent sont dits, écrits à l'écran et dans la légende.
- **Attribution** : un lien en bio par compte (UTM), un code promo par série, « comment nous as-tu connus ? » à
  l'inscription.
- **Son** : la voix (ElevenLabs) devant ; la musique est un vrai morceau, de la bibliothèque **commerciale** de TikTok
  pour un contenu qui promeut notre app (les sons tendance ne sont pas licenciés pour la promotion).

## 8. Vendre (détails : `knowledge/offre.md`)
- Abonnement mensuel + annuel (−20 à −30 %), 2 à 3 paliers au plus, essai court (3–7 jours) ou gratuit limité par l'usage.
- **Un Merchant of Record** (Paddle, Polar, Stripe Managed Payments… frais et disponibilité vérifiés au moment du
  lancement) : il gère la TVA du monde entier à notre place.
- Statut et fiscalité : à valider avec un expert-comptable avant le premier euro.

## 9. Démarcher (détails : `knowledge/prospection.md`)
- **B2B** : e-mails personnalisés (Claude lit le site du prospect et écrit pour LUI), vers des adresses professionnelles,
  en lien avec la fonction de la personne, identité claire, lien d'opposition dans chaque e-mail, opposition respectée à
  vie, domaine d'envoi dédié et chauffé, plafonds par jour, séquence arrêtée dès la réponse.
- **B2C** : jamais de particuliers démarchés à froid. À la place : créateurs et affiliés (adresses « collab » publiques,
  commission récurrente), communautés (réponses utiles rédigées par Claude, postées par Alexis), SEO et visibilité dans
  les réponses des IA.
- **Automatique, mais pas aveugle** : Claude trouve, qualifie, écrit ; l'Atelier envoie dans les plafonds. Les premiers
  messages de chaque campagne sont relus par Alexis ; ensuite le mode automatique peut être activé. Aucun outil qui viole
  les conditions d'une plateforme (pas d'automatisation LinkedIn, pas de DM automatiques TikTok).

## 10. Piloter (détails : `knowledge/pilotage.md`)
- **Vidéo** : taux d'accroche (spectateurs encore là à 2–3 s), % moyen regardé, complétion, partages, commentaires,
  visites de profil, clics sur le lien.
- **App** : visiteurs → inscrits → activés (ont vécu le « wow ») → payants ; revenu mensuel récurrent, désabonnement,
  coût d'acquisition par canal.
- **Revue hebdomadaire** : Claude relit les chiffres et les contenus, dit ce qui marche, ce qu'on arrête, les 3
  expériences de la semaine — et transforme chaque leçon en règle.

## 11. L'Atelier lui-même (les modules)
| Module | Rôle |
|---|---|
| **Pilotage** | Où en est chaque app, la prochaine action, ce qui attend Alexis aujourd'hui |
| **Radar** | Recherche et notation d'opportunités, avec preuves ; « en faire un projet » |
| **Projets** | Chaque app : dossier produit, kit de construction et suivi des phases, lancement, croissance |
| **Studio** | Vidéos (facecam, écran partagé, diaporama, sketch) : script, voix, aperçu, rendu, publication |
| **Mascottes** | Création des personnages (look, expressions, voix) |
| **Prospection** | Campagnes, prospects, messages, envois, réponses, opposition |
| **Savoir** | Les playbooks et les leçons apprises (ce que Claude suit) |
| **Réglages** | Clés (jamais affichées), santé de l'outil, préférences |
| **Claude** | Le panneau où Alexis demande, montre, corrige ; Claude agit dans le périmètre du projet ouvert |

## 12. Ce qu'on ne fera jamais
Spam ; faux avis, faux témoignages, faux chiffres, fausses captures ; achat d'abonnés ou de vues ; bots de commentaires
ou de messages ; automatisation interdite par les conditions d'une plateforme ; démarchage de particuliers sans
consentement ; promesses de revenus ; contenu haineux, dangereux ou de désinformation pour faire réagir ; app qui
nuit à ses utilisateurs ; données personnelles mal protégées ; secrets dans git.

## 13. Hypothèses à vérifier et risques connus
- **Dépendance à TikTok** → toujours republier sur Reels et Shorts ; construire du SEO et une liste e-mail.
- **Réglage « moins d'IA »** des plateformes → mascotte au style propre, valeur réelle, produit à l'écran ; étiquette IA
  quand elle est requise (voix de synthèse, contenu réaliste).
- **Limites du forfait Claude** → les gros travaux de Claude se mettent en pause et reprennent sans perte.
- **Coût ElevenLabs** → ne régénérer que les phrases changées ; forfait payant dès que la production démarre.
- **Délivrabilité e-mail** → domaine dédié, chauffe, volumes progressifs, contenu sans pièges à spam.
- **Publication automatique** : l'API de TikTok ne publie qu'en privé tant que l'app cliente n'est pas auditée →
  d'abord un kit « prêt à publier » ; l'automatisation viendra plateforme par plateforme (Shorts, puis Reels, puis TikTok).
