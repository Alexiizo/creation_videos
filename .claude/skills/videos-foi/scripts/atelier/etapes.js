// Où en est la vidéo, et quoi faire ensuite. Quatre vraies étapes (Texte, Voix, Vidéo, Publiée), cochées d'après ce qui est
// FAIT — pas des boutons d'outils (29/11, Alexis : « la toute première étape n'est jamais en vert, je me perds ») — et la
// prochaine chose à faire, en un seul bouton doré. Les outils (mise en scène automatique, contrôle des images…) sont dans
// le menu « Plus ». Une commande à la fois, son journal en direct, un bouton pour l'arrêter. La voix coûte des crédits :
// elle se confirme toujours. « Créer la vidéo » enchaîne seul : images contrôlées → MP4 → textes de publication.
import { E, quand, dire, modifier, enregistrer, rafraichirResume, verifier, aCorriger, choisir, revenir } from './etat.js';
import { lire, envoyer, envoyerFichier, media, Erreur } from './api.js';
import { allerAuPlan } from './scene.js';
import { demander, demandeNotes, demandePoints } from './claude.js';
import { marque } from './marque.js';
import { h, bouton, icone, dialogue, confirmer, avis, copier, texte, long, nombre, pluriel, sansDeranger, nombreFr, dateFr } from './ui.js';

const NOMS = { realiser: 'Mise en scène', voix: 'Voix', apercu: 'Contrôle des images', rendu: 'Rendu du MP4', finir: 'Création de la vidéo', livrables: 'Textes de publication' };
const AVEC_JAUGE = ['rendu', 'finir'], AVEC_ALERTES = ['apercu', 'finir'];
const SUIVI = 600, DESCRIPTION_MAX = 150;      // ms ; caractères
const DEJA_DIT = /TROP (COURT|LONG)/;          // le vérificateur le dit déjà
const LONG = 20;                               // s : au-delà, la fin d'une commande se signale (onglet, notification)
let barre, journal, texteJournal, titreJournal, btArreter, jauge, travail = null, lignes = 0, horloge = null, avance = null;

export function construire() {
  barre = h('nav', { class: 'etapes', 'aria-label': 'Étapes de la vidéo' });
  texteJournal = h('pre', { tabindex: '0', hidden: true });                 // (le détail technique : replié, sauf en cas de souci)
  titreJournal = h('strong', {});
  jauge = h('progress', { class: 'jauge', max: 1, value: 0, hidden: true, 'aria-label': 'Avancement' });
  btArreter = bouton('Arrêter', async () => { try { await envoyer('travail/arreter'); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { classe: 'danger' });
  const btDetails = bouton('Détails', () => { texteJournal.hidden = !texteJournal.hidden; btDetails.setAttribute('aria-pressed', String(!texteJournal.hidden)); }, { classe: 'discret', enfonce: false });
  journal = h('section', { class: 'journal', hidden: true, 'aria-label': 'Journal' }, h('header', {}, h('span', { class: 'roue' }), titreJournal, jauge, h('span', { class: 'ressort' }), btDetails, btArreter, bouton('', () => { journal.hidden = true; }, { icone: 'fermer', titre: 'Fermer le journal', classe: 'discret' })), texteJournal);
  const redessine = sansDeranger(barre, dessiner);
  for (const x of ['etat', 'points', 'film', 'resolu']) quand(x, redessine);
  dessiner();
  suivre(true);
  return { barre, journal };
}
const occupe = () => travail && !travail.fini;
function etape(nom, action, [etat, detail], o = {}) {
  return h('button', { type: 'button', class: `etape ${etat}${o.prochaine ? ' prochaine' : ''}`, title: o.titre || detail, 'aria-current': o.prochaine ? 'step' : undefined, onclick: action },
    h('span', { class: 'nom' }, nom), h('span', { class: 'detail' }, detail));
}
const ouvrirClaude = () => document.getElementById('o-claude')?.click();
// où en est la vidéo : l'état de chaque étape, et LA prochaine chose à faire
const estBrouillon = (mp4) => /brouillon/.test(mp4?.fichier || '');
const videoPrete = (r) => !!r.videos[0]?.a_jour && !estBrouillon(r.videos[0]);
function situation() {
  const r = E.resume, n = E.film.plans.length, pts = aCorriger(), erreurs = pts.filter(x => x.niveau === 'erreur'), v = r.voix, mp4 = r.videos[0];
  const prete = videoPrete(r);                     // (un brouillon muet sert à regarder les images : ce n'est pas la vidéo)
  const etats = {
    texte: !n ? ['', 'À écrire'] : erreurs.length ? ['mauvaise', pluriel(erreurs.length, 'erreur', 'erreurs')] : r.notes ? ['attention', pluriel(r.notes, 'note pour Claude', 'notes pour Claude')]
      : E.score === null ? ['', 'Vérification…'] : pts.length ? ['faite', pluriel(pts.length, 'remarque', 'remarques')] : ['faite', 'Tout est bon'],
    voix: !n ? ['', 'Après le texte'] : v.a_dire && v.a_jour === v.a_dire ? ['faite', 'Enregistrée'] : v.a_jour ? ['attention', pluriel(v.a_dire - v.a_jour, 'phrase à refaire', 'phrases à refaire')] : ['', 'À enregistrer'],
    video: !mp4 ? ['', 'Pas encore'] : prete ? ['faite', 'MP4 prêt'] : estBrouillon(mp4) ? ['attention', 'Brouillon sans voix'] : ['attention', 'À refaire'],
    publiee: r.publication?.date ? ['faite', `Le ${new Date(r.publication.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`] : ['', 'Pas encore'],
  };
  const voixFaite = v.a_dire && v.a_jour === v.a_dire;
  const prochaine = !n ? ['texte', "Écrire la vidéo avec Claude", ouvrirClaude, "Claude écrit tout : le script, les personnages, les lieux, la mise en scène"]
    : erreurs.length ? ['texte', pluriel(erreurs.length, "Corriger l'erreur", 'Corriger les erreurs'), montrerPoints, 'Ce qui empêche la vidéo d\'être juste (la Bible, le texte, la structure)']
    : r.notes ? ['texte', 'Faire faire mes notes', () => { ouvrirClaude(); demander(demandeNotes()); }, 'Claude fait les notes que tu as laissées sur les plans, puis les efface']
    : E.score === null ? null
    : !voixFaite ? ['voix', v.a_jour ? 'Refaire la voix' : 'Enregistrer la voix', voix, 'Générée depuis l\'atelier, ou faite sur le site d\'ElevenLabs puis importée']
    : !prete ? ['video', mp4 && !estBrouillon(mp4) ? 'Refaire la vidéo' : 'Créer la vidéo', creerVideo, 'Tout seul : les images contrôlées, le MP4, les textes de publication']
    : !r.publication?.date ? ['publiee', 'Publier', publier, 'Le MP4 à télécharger, la couverture, les textes à copier']
    : ['publiee', 'Noter les chiffres', versAnalyse, 'TikTok et Instagram, les vies touchées : Claude s\'en sert pour les leçons'];
  return { etats, prochaine };
}
// les chiffres se notent à un seul endroit : la page Analyse, ouverte sur cette vidéo
const versAnalyse = () => { location.hash = '#analyse/' + encodeURIComponent(E.nom); };
function dessiner() {
  const r = E.resume;
  if (!r || !E.film) return;
  const { etats, prochaine } = situation(), ici = prochaine?.[0], claude = !!E.claude;
  const enCours = occupe() ? `${NOMS[travail.quoi] || travail.quoi} en cours…` : claude ? 'Claude travaille…' : null;
  barre.replaceChildren(
    h('ol', { class: 'progression', 'aria-label': 'Où en est la vidéo' },
      h('li', {}, etape('Texte', () => (aCorriger().length ? montrerPoints() : ouvrirClaude()), etats.texte, { prochaine: ici === 'texte', titre: 'Le texte, vérifié tout seul (la Bible mot pour mot, la structure)' })),
      h('li', {}, etape('Voix', voix, etats.voix, { prochaine: ici === 'voix' })),
      h('li', {}, etape('Vidéo', () => (videoPrete(r) ? publier() : creerVideo()), etats.video, { prochaine: ici === 'video', titre: 'Le MP4, prêt pour TikTok' })),
      h('li', {}, etape('Publiée', () => (r.publication?.date ? versAnalyse() : publier()), etats.publiee, { prochaine: ici === 'publiee', titre: r.publication?.date ? 'Ses chiffres, dans la page Analyse' : 'Le MP4, la couverture, les textes à copier' }))),
    prochaine || enCours ? h('button', { type: 'button', class: 'bouton or prochaine-etape', disabled: !!enCours, title: enCours || prochaine[3], onclick: () => prochaine?.[2]() },
      icone(enCours ? 'histoire' : 'envoyer'), h('span', {}, enCours || prochaine[1])) : '');
}
// « Créer la vidéo » : tout seul, dans l'ordre — les images contrôlées, le MP4, ses textes de publication. S'il trouve une
// image à revoir, il s'arrête et propose de la faire corriger par Claude (ou de créer quand même).
export async function creerVideo(forcer = false) {
  if (E.resume?.voix?.a_jour !== E.resume?.voix?.a_dire && !await confirmer('La voix n\'est pas complète', 'Sans la voix, la vidéo sera un brouillon muet aux durées estimées. Enregistre d\'abord la voix (étape « Voix »), ou crée quand même un brouillon.', 'Créer un brouillon')) return;
  lancer('finir', forcer ? { forcer: true } : {});
}
// la création s'est arrêtée sur des images à revoir : les voir, les faire corriger par Claude, ou créer quand même
function imagesARevoir() {
  const l = E.alertes_image;
  const d = dialogue(pluriel(l.length, 'image à revoir avant le MP4', 'images à revoir avant le MP4'), [
    h('ul', { class: 'points liste' }, l.map(x => h('li', { class: 'alerte' }, icone('alerte'), h('span', {}, x.texte), x.plan ? bouton(`Plan ${x.plan}`, () => { d.fermer(); choisir({ genre: 'plan', plan: x.plan - 1 }); allerAuPlan(x.plan - 1); }) : null))),
    h('div', { class: 'actions' }, bouton('Créer quand même', () => { d.fermer(); creerVideo(true); }), bouton('Faire corriger par Claude', () => { d.fermer(); ouvrirClaude(); demander(demandePoints(l)); }, { classe: 'or' })),
  ], { classe: 'large' });
}

// ------------------------------------------------------------------ lancer une commande et la suivre
export async function lancer(quoi, options = {}) {
  await enregistrer();
  if (E.enregistre !== 'Enregistré') { avis("La vidéo n'est pas enregistrée : je ne lance rien", { genre: 'erreur' }); return; }
  try { travail = await envoyer(`video/${E.nom}/travail`, { quoi, options }); } catch (e) { if (!(e instanceof Erreur)) throw e; avis(e.message, { genre: 'erreur' }); return; }
  dire('action', `lancer : ${NOMS[quoi].toLowerCase()}${options.plan ? ` (plan ${options.plan})` : ''}`);
  lignes = 0;
  avance = AVEC_JAUGE.includes(quoi) ? { faits: 0, total: null } : null;
  if (AVEC_JAUGE.includes(quoi) && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { /* refusé : l'onglet le dira */ });
  texteJournal.textContent = '';
  texteJournal.hidden = true;
  journal.hidden = false;
  if (AVEC_ALERTES.includes(quoi)) { E.alertes_image = []; dire('points'); }
  dessiner();
  suivre();
}
async function suivre(premier = false) {
  clearTimeout(horloge);
  const nom = E.nom;
  let t;
  try { t = await lire(`travail?depuis=${lignes}`); } catch { return; }                 // (l'atelier s'est fermé : le prochain geste le dira)
  if (!nom || nom !== E.nom) return;
  if (premier && (t.fini || t.nom !== E.nom)) { travail = t.fini ? null : t; if (!t.fini) { titreJournal.textContent = `${NOMS[t.quoi]} en cours sur ${t.nom}`; } return; }
  if (premier) journal.hidden = false;
  travail = t;
  if (t.lignes.length) { const bas = texteJournal.scrollHeight - texteJournal.scrollTop - texteJournal.clientHeight < 40; texteJournal.append(t.lignes.join('\n') + '\n'); if (bas) texteJournal.scrollTop = texteJournal.scrollHeight; alertes(t); progresser(t); }
  lignes = t.total_lignes;
  journal.classList.toggle('tourne', !t.fini);
  btArreter.hidden = t.fini;
  const s = Math.round(t.ecoule || 0), duree = s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` : `${s} s`;
  const reste = avance?.total ? ` (${avance.faits} plans sur ${avance.total}${avance.faits >= avance.total ? ', montage du son' : ''})` : '';
  titreJournal.textContent = t.fini ? `${NOMS[t.quoi]} : ${t.arrete ? 'arrêté' : t.code ? 'à corriger' : 'fait'} en ${duree}` : `${NOMS[t.quoi]}, depuis ${duree}${reste}`;
  jauge.hidden = t.fini || !avance?.total;
  if (!t.fini) { horloge = setTimeout(suivre, SUIVI); return; }
  if (!premier && (t.ecoule || 0) > LONG) signaler(`${NOMS[t.quoi]} : ${t.arrete ? 'arrêté' : t.code ? 'à corriger' : 'fait'}`);
  await rafraichirResume();
  await verifier();
  dessiner();
  if (t.arrete) return;
  if (t.code && t.quoi === 'finir' && E.alertes_image.length) { imagesARevoir(); return; }
  if (t.code) { texteJournal.hidden = false; avis(`${NOMS[t.quoi]} : quelque chose est à corriger (le détail est ouvert en bas)`, { genre: 'erreur' }); return; }
  if (t.quoi === 'apercu') avis(E.alertes_image.length ? pluriel(E.alertes_image.length, 'point à revoir dans les images', 'points à revoir dans les images') : 'Toutes les images sont bonnes');
  else if (t.quoi === 'rendu' || t.quoi === 'finir') avis(estBrouillon(E.resume?.videos[0]) ? 'Le brouillon est prêt (sans voix) : enregistre la voix pour la vraie vidéo' : 'La vidéo est prête', { action: ['La regarder', publier], duree: 9000 });
  else avis(`${NOMS[t.quoi]} : fait`);
}
// le rendu dit combien de plans il a à faire, puis chaque plan fini : une jauge
function progresser(t) {
  if (!avance) return;
  for (const l of t.lignes) {
    const m = l.match(/(\d+) plan\(s\) déjà rendus \(cache\), (\d+) à rendre/);
    if (m) avance.total = Number(m[2]);
    if (/^\s*plan \d+ rendu/.test(l)) avance.faits++;
  }
  if (avance.total) { jauge.max = avance.total; jauge.value = Math.min(avance.faits, avance.total); }
}
// une commande longue est finie : l'onglet le dit (et une notification, si l'atelier est caché et qu'on l'a permis)
function signaler(message) {
  if (!document.hidden) return;
  const titre = document.title;
  document.title = `✓ ${message}`;
  addEventListener('visibilitychange', () => { document.title = titre; }, { once: true });
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification("L'atelier", { body: message, icon: 'data:image/svg+xml,' + encodeURIComponent(marque({ variante: 'flamme' })) }); } catch { /* pas de notification : le titre suffit */ }
}

// la voix coûte des crédits : on dit combien, et ce qu'il reste sur le compte ElevenLabs
export async function confirmerVoix(caracteres, plan = null) {
  let reste = '';
  try {
    const c = await lire('credits');
    if (c.sans_cle) { avis("Pas de clé ElevenLabs dans .env : enregistre la voix sur le site, puis « Importer ma voix » sur chaque plan", { genre: 'erreur' }); return false; }
    if (c.cle_refusee) { avis(c.raison, { genre: 'erreur' }); return false; }
    if (c.inconnu && c.raison) reste = ` (Tes caractères restants ne se lisent pas : ${c.raison}.)`;
    if (c.restants !== undefined) reste = ` Il te reste ${nombreFr(c.restants)} caractères${c.renouvellement ? ` jusqu'au ${dateFr(c.renouvellement, { day: 'numeric', month: 'long' })}` : ''}.`;
    if (c.restants !== undefined && c.restants < caracteres) reste += ' Ce n\'est pas assez : ElevenLabs refusera la fin.';
  } catch { /* ElevenLabs ne répond pas : on demande quand même */ }
  const quoi = plan ? `La phrase du plan ${plan}` : pluriel(E.resume.voix.a_dire - E.resume.voix.a_jour, 'phrase', 'phrases');
  return confirmer(plan ? `Enregistrer la voix du plan ${plan}` : 'Enregistrer la voix', `${quoi} à enregistrer avec ta voix ElevenLabs : ${nombreFr(caracteres)} caractères de ton forfait.${reste} Ce qui est déjà enregistré ne se paie pas deux fois.`, 'Enregistrer');
}

// les alertes de l'image (« !! CADRAGE plan 4 · léa : … ») rejoignent leurs plans
function alertes(t) {
  if (!AVEC_ALERTES.includes(t.quoi)) return;
  for (const l of t.lignes) { if (DEJA_DIT.test(l)) continue; const m = l.match(/!!\s*([A-ZÉÈ ]+?)\s+plan (\d+)\s*(.*)$/); if (m) E.alertes_image.push({ niveau: 'alerte', plan: Number(m[2]), texte: m[3].replace(/^[·\s]+/, '') }); else if (l.includes('!!')) E.alertes_image.push({ niveau: 'alerte', plan: null, texte: l.replace(/^.*!!\s*/, '') }); }
  dire('points');
}

// ------------------------------------------------------------------ chaque étape
export async function miseEnScene() {
  if (await confirmer('Mettre en scène', 'Le réalisateur complète ce qui manque (caméra, gestes, visages, signes) sans toucher à ce que tu as réglé. Tu pourras annuler.', 'Compléter')) lancer('realiser');
}
function montrerPoints() {
  const l = aCorriger();
  if (!l.length) { avis(E.score === null ? 'Vérification en cours…' : `Tout est bon (${E.score} sur 100)`); return; }
  const d = dialogue(pluriel(l.length, 'point à revoir', 'points à revoir'), [
    h('ul', { class: 'points liste' }, l.map(x => h('li', { class: x.niveau }, icone('alerte'), h('span', {}, x.texte), x.plan ? bouton(`Plan ${x.plan}`, () => { d.fermer(); choisir({ genre: 'plan', plan: x.plan - 1 }); allerAuPlan(x.plan - 1); }) : null))),
    h('div', { class: 'actions' }, bouton('Faire corriger par Claude', () => { d.fermer(); ouvrirClaude(); demander(demandePoints(l)); }, { classe: 'or', inactif: !!E.claude })),
  ], { classe: 'large' });
}
// la voix, de deux façons : générée depuis l'atelier (il faut un forfait ElevenLabs payant : le gratuit n'autorise pas
// « Guillaume » depuis un outil), ou faite sur leur site d'un seul coup puis importée ici — découpée toute seule sur ses pauses
const SITE_ELEVENLABS = 'https://elevenlabs.io/app/speech-synthesis/text-to-speech';
async function voix() {
  const v = E.resume.voix, nom = E.nom;
  await enregistrer();
  if (!v.caracteres) { avis('La voix est à jour'); return; }
  const copierTexte = async () => {
    try { const r = await fetch(media(nom, 'video_voix_elevenlabs.txt', Date.now())); if (!r.ok) throw new Error(); copier(await r.text(), 'Le texte de la voix'); } catch { avis('Le texte de la voix n\'est pas encore prêt : lance « Vérifier », puis réessaie', { genre: 'erreur' }); }
  };
  const fichier = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    d.fermer();
    avis(`Je découpe « ${f.name} » sur ses pauses…`);
    try {
      const r = await envoyerFichier(`video/${nom}/voix-complete`, f);
      await rafraichirResume();
      avis(`${pluriel(r.plans, 'plan a sa voix', 'plans ont leur voix')}${r.remarques.length ? ` — ${r.remarques.join(' ')}` : ' : écoute la vidéo'}`, { genre: r.remarques.length ? 'erreur' : '', duree: 9000 });
    } catch (x) { avis(x.message, { genre: 'erreur' }); }
  } });
  const d = dialogue('La voix', [
    h('section', { class: 'facon-voix' }, h('h3', {}, "Depuis l'atelier"),
      h('p', { class: 'aide' }, `${pluriel(v.a_dire - v.a_jour, 'phrase', 'phrases')} à enregistrer (${nombreFr(v.caracteres)} caractères) ; une phrase ratée se refait seule. Il faut un forfait ElevenLabs payant : le gratuit n'autorise pas « Guillaume » depuis un outil.`),
      h('div', { class: 'actions gauche' }, bouton('Générer la voix', async () => { d.fermer(); if (await confirmerVoix(v.caracteres)) lancer('voix'); }, { classe: 'or', icone: 'son' }))),
    h('section', { class: 'facon-voix' }, h('h3', {}, "Sur le site d'ElevenLabs (forfait gratuit)"),
      h('ol', { class: 'pas-a-pas' },
        h('li', {}, 'Copie le texte, prêt à coller (avec les pauses entre les phrases). ', bouton('Copier le texte', copierTexte, { icone: 'copier', classe: 'discret' })),
        h('li', {}, 'Sur ', h('a', { href: SITE_ELEVENLABS, target: '_blank', rel: 'noopener noreferrer' }, 'elevenlabs.io'), ', colle-le, choisis « Guillaume – Narrator » (Stabilité 40 %, Similarité 75 %, Exagération du style 30 %), génère et télécharge le fichier.'),
        h('li', {}, 'Importe-le ici : il est découpé tout seul sur ses pauses, un morceau par plan.')),
      h('div', { class: 'actions gauche' }, bouton('Importer la voix complète', () => fichier.click(), { icone: 'importer' })), fichier),
  ], { classe: 'petit' });
}
async function publier() {
  await enregistrer();
  const nom = E.nom, lv = () => E.film.livrables || {}, corps = h('div', { class: 'publier' });
  const champ = (cle, quoi) => v => { modifier(quoi, f => { f.livrables = Object.assign({}, f.livrables); if (v === '' || v === undefined) delete f.livrables[cle]; else f.livrables[cle] = v; }); enregistrer().then(montre); };
  const montre = async () => {
    let p;
    try { p = await lire(`video/${nom}/publier`); } catch (e) { avis(e.message, { genre: 'erreur' }); return; }
    if (nom !== E.nom) return;
    const r = E.resume, mp4 = r.videos[0], desc = lv().description || '', copie = (cle, quoi) => h('div', { class: 'a-copier' }, h('div', {}, h('strong', {}, quoi), h('p', {}, p.blocs[cle] || '')), bouton('Copier', () => copier(p.blocs[cle] || '', quoi), { icone: 'copier' }));
    const compte = h('span', { class: 'compte' }, `${desc.length} sur ${DESCRIPTION_MAX}`);
    corps.replaceChildren(
      h('div', { class: 'film-fini' }, mp4 ? h('video', { controls: true, preload: 'metadata', src: media(nom, 'rendu/' + mp4.fichier, Math.round(mp4.modifie)) }) : h('div', { class: 'pas-de-film' }, h('p', {}, 'Pas encore de MP4.'), bouton('Rendre la vidéo', () => { d.fermer(); lancer('rendu'); }, { classe: 'or' })),
        mp4 ? h('p', { class: 'aide' }, `${mp4.fichier}, ${(mp4.octets / 1e6).toFixed(1).replace('.', ',')} Mo, ${new Date(mp4.modifie * 1000).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}${mp4.a_jour ? '' : '. La vidéo a changé depuis : à refaire.'}`) : null,
        h('div', { class: 'actions gauche' }, mp4 ? h('a', { class: 'bouton', href: media(nom, 'rendu/' + mp4.fichier, Math.round(mp4.modifie)), download: `${nom}.mp4` }, icone('telecharger'), h('span', {}, 'Télécharger')) : null, bouton('Ouvrir le dossier', async () => { try { await envoyer(`video/${nom}/ouvrir`); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { icone: 'dossier' })),
        mp4 ? couverture(nom, r, montre) : null),
      h('div', { class: 'textes' },
        ...(p.erreurs.length ? [h('ul', { class: 'points' }, p.erreurs.map(x => h('li', { class: 'erreur' }, icone('alerte'), h('span', {}, x))))] : []),
        copie('DESCRIPTION', 'Description'), copie('HASHTAGS', 'Hashtags'), copie('COMMENTAIRE À ÉPINGLER', 'Commentaire à épingler'), copie('JOURNAL', 'Ligne de journal'),
        h('p', { class: 'aide' }, 'Sur TikTok : active l\'étiquette « contenu généré par l\'IA ».'),
        h('p', { class: 'aide' }, r.musique
          ? `Musique : déjà dans la vidéo (« ${r.musique.nom} »). N'en ajoute pas d'autre dans TikTok.`
          : 'Musique : ajoute-la dans TikTok (« Ajouter un son », un morceau calme), puis « Volume » : son original à 100 %, morceau ajouté vers 10 à 15 %.'),
        apres(nom, () => d.fermer()),
        h('details', { class: 'plus', open: p.manque.length > 0 }, h('summary', {}, p.manque.length ? `Il manque : ${p.manque.join(', ')}` : 'Modifier ces textes'), long('Description', desc, champ('description', 'la description'), { lignes: 3, vif: v => { compte.textContent = `${v.length} sur ${DESCRIPTION_MAX}`; compte.classList.toggle('trop', v.length > DESCRIPTION_MAX); } }), compte, texte('Hashtag de la situation', lv().hashtag, champ('hashtag', 'le hashtag'), { exemple: '#pardon' }), texte('Situation', lv().situation, champ('situation', 'la situation')), texte('Invitation', lv().invitation, champ('invitation', "l'invitation"), { exemple: 'prière' }), texte('Commentaire à épingler', lv().commentaire, champ('commentaire', 'le commentaire')), nombre('Numéro de la vidéo', lv().numero, champ('numero', 'le numéro'), { min: 1 }))));
  };
  await montre();
  const d = dialogue('Publier', corps, { classe: 'tres-large', ferme: () => lancerSansBruit(nom) });
}
// l'image de couverture de TikTok : prise dans le MP4, à l'instant affiché dans la scène
function couverture(nom, r, montre) {
  const c = r.couverture;
  return h('div', { class: 'couverture' },
    c ? h('img', { src: media(nom, 'rendu/couverture.png', Math.round(c)), alt: 'Image de couverture' }) : null,
    h('div', {}, h('strong', {}, 'Image de couverture'), h('p', { class: 'aide' }, c ? 'Choisis un autre instant dans la scène, puis reprends-la.' : 'Place la scène sur la plus belle image, puis prends-la.'),
      h('div', { class: 'actions gauche' }, bouton(c ? 'La reprendre ici' : 'Prendre cette image', async () => { try { await envoyer(`video/${nom}/couverture`, { t: E.t }); await rafraichirResume(); montre(); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { icone: 'image' }),
        c ? h('a', { class: 'bouton', href: media(nom, 'rendu/couverture.png', Math.round(c)), download: `${nom}-couverture.png` }, icone('telecharger'), h('span', {}, 'Télécharger')) : null)));
}
// après la publication : un clic pour dire qu'elle est en ligne ; ses chiffres se notent dans la page Analyse (à part de la
// vidéo : les noter ne rend jamais le MP4 « à refaire »)
function apres(nom, fermer) {
  const p = E.resume.publication;
  if (p?.date) return h('div', { class: 'a-claude' }, h('p', {}, `Publiée le ${new Date(p.date + 'T12:00').toLocaleDateString('fr-FR', { dateStyle: 'long' })}.`),
    bouton('Noter ses chiffres', () => { fermer(); versAnalyse(); }, { classe: 'or', icone: 'crayon' }));
  return h('div', { class: 'a-claude' }, h('p', {}, 'Une fois en ligne (TikTok, Instagram), dis-le : elle comptera comme publiée, et tu pourras noter ses chiffres.'),
    bouton('Je l\'ai publiée aujourd\'hui', async () => {
      try { await envoyer(`video/${nom}/publication`, { date: new Date().toLocaleDateString('sv-SE') }); await rafraichirResume(); fermer(); versAnalyse(); } catch (e) { avis(e.message, { genre: 'erreur' }); }
    }, { classe: 'or', icone: 'ok' }));
}
// les textes à copier sont aussi écrits dans livrables.txt, à côté de la vidéo
async function lancerSansBruit(nom) { if (nom === E.nom && !occupe() && E.enregistre === 'Enregistré') { try { await envoyer(`video/${nom}/travail`, { quoi: 'livrables' }); setTimeout(rafraichirResume, 1500); } catch { /* une autre commande tourne : ils seront écrits la prochaine fois */ } } }

// ------------------------------------------------------------------ revenir à une version d'avant
export async function historique() {
  await enregistrer();
  const l = await lire(`video/${E.nom}/versions`);
  const d = dialogue("Versions d'avant", l.length ? h('ul', { class: 'versions' }, l.map(v => h('li', {}, h('span', {}, new Date(v.quand * 1000).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })), h('span', { class: 'aide' }, pluriel(v.plans, 'plan', 'plans')), bouton('Y revenir', async () => { d.fermer(); try { await revenir(v.fichier); avis('La version est revenue'); } catch (e) { avis(e.message, { genre: 'erreur' }); } })))) : h('p', { class: 'aide' }, "Pas encore de version gardée : elles s'ajoutent à mesure que tu modifies la vidéo."), {});
}
