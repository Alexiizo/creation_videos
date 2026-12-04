// Claude dans l'atelier : on lui écrit depuis la vidéo ouverte. Il sait ce qu'on regarde (le plan, l'instant, ce qu'on a choisi,
// l'endroit qu'on lui montre sur l'image) ; chaque étape de son travail s'affiche en direct et la vidéo change sous nos yeux ;
// chaque demande se défait (« Revenir à avant »). Tant qu'il travaille, la vidéo ne se modifie pas à la main (etat.js).
// Le serveur lance Claude Code sur le forfait d'Alexis, confiné à cette vidéo (assistant.py).
import { E, quand, dire, planChoisi, enregistrer, aCorriger, revenir, rattraper, rafraichirResume, verifier } from './etat.js';
import { lire, envoyer, media } from './api.js';
import { h, bouton, icone, avis, pluriel, confirmer, dialogue } from './ui.js';
import { DOSAGES, ANNONCES as ANNONCE } from './catalogue.js';
import { nomDe } from './session.js';
import * as scene from './scene.js';

const SUIVI = 1000, REPOS = 5000;              // ms : on relit le travail de Claude chaque seconde quand il travaille, sinon toutes les 5 s
const DOSAGE = Object.fromEntries(DOSAGES);
const ETATS = { fait: 'Fait', arrete: 'Arrêté', echec: "N'a pas abouti", pause: 'En pause' };
const REPRENABLES = ['pause', 'arrete', 'echec'];
// « à 19 h 01 », « demain à 9 h 30 », « le 2 décembre à 19 h »
export function heureFr(s) {
  const d = new Date(s * 1000), auj = new Date(), dem = new Date(Date.now() + 864e5), meme = (a, b) => a.toDateString() === b.toDateString();
  const h_ = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`.replace(/ h 00$/, ' h');
  return meme(d, auj) ? `à ${h_}` : meme(d, dem) ? `demain à ${h_}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h_}`;
}
const C = { racine: null, fil: null, saisie: null, envoi: null, contexte: null, raccourcis: null, travail: null, etat: null, rev: null, point: null, minuterie: null, nom: null };

// ------------------------------------------------------------------ les phrases toutes faites
export const phraseEcrire = (nom, e) => `Écris la vidéo videos/${nom}${e.titre ? ` « ${e.titre} »` : ''} (dosage : ${(DOSAGE[e.dosage] || 'Récit').toLowerCase()}, ${ANNONCE[e.dosage] || ANNONCE.recit})${e.passage ? `, à partir de ${e.passage}` : ''}${e.idee ? `. L'idée : ${e.idee}` : ''}. Suis le skill videos-foi jusqu'à zéro alerte.`;
const notes = () => (E.film?.plans || []).map((p, i) => [i + 1, String(p.note || '').trim()]).filter(([, n]) => n);
export const demandeNotes = () => `Fais les notes que j'ai laissées sur les plans : ${notes().map(([i, n]) => `plan ${i} : ${n}`).join(' ; ')}. Efface chaque note une fois faite, puis vérifie jusqu'à zéro alerte.`;
export const demandePoints = (l) => `Corrige ces points à revoir : ${l.map(x => (x.plan ? `plan ${x.plan} : ` : '') + x.texte.replace(/^plan \d+ : /, '')).join(' ; ')}. Puis vérifie, et regarde les images des plans touchés.`;
const DEMANDE_IMAGES = "Fais l'aperçu de tous les plans, regarde la planche en entier et corrige tout ce qui cloche (un personnage coupé ou trop petit, un texte caché par TikTok, un geste raté, une lumière qui ne va pas). Dis-moi ce que tu as corrigé.";

// ------------------------------------------------------------------ le panneau
export function construire() {
  C.nom = E.nom;
  C.fil = h('div', { class: 'fil', role: 'log', 'aria-label': 'Conversation avec Claude', 'aria-live': 'polite' });
  C.saisie = h('textarea', { rows: 3, 'aria-label': 'Ta demande à Claude', placeholder: 'Dis à Claude ce que tu veux changer…', lang: 'fr', spellcheck: 'true',
    onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); envoyerSaisie(); } } });
  C.envoi = h('div', { class: 'envoi' });
  C.contexte = h('div', { class: 'contexte-claude' });
  C.raccourcis = h('div', { class: 'raccourcis-claude' });
  C.travail = h('div', { class: 'travail-claude', role: 'status' });
  C.racine = h('div', { class: 'claude' }, C.fil,
    h('div', { class: 'compose' }, C.raccourcis, C.contexte, C.saisie, C.envoi, C.travail,
      h('p', { class: 'aide' }, "Il ne touche qu'à cette vidéo. La voix et le MP4 restent à toi.")));
  for (const x of ['selection', 'temps']) quand(x, montrerContexte);
  for (const x of ['points', 'film']) quand(x, montrerRaccourcis);
  C.rev = C.signe = null;
  montrerContexte();
  setTimeout(suivre);                            // (une fois le panneau posé dans la page)
  return C.racine;
}
export const focus = () => C.saisie?.focus();
// une demande commencée pour Alexis (il la finit avec ses mots) : le panneau Claude s'ouvre, le curseur au bout
export function preparer(debut) {
  document.getElementById('o-claude')?.click();
  if (!C.saisie) return;
  C.saisie.value = debut;
  C.saisie.focus();
  C.saisie.setSelectionRange(debut.length, debut.length);
}
// une vidéo créée depuis l'accueil pour que Claude l'écrive s'ouvre sur ce panneau (on le regarde faire)
const OUVRIR = 'atelier.claude';
export const ouvrirEnArrivant = (nom) => { try { sessionStorage.setItem(OUVRIR, nom); } catch { /* sans mémoire d'onglet : on ouvre sur les réglages */ } };
export function ouvrirAuDepart(nom) {
  try { const oui = sessionStorage.getItem(OUVRIR) === nom; sessionStorage.removeItem(OUVRIR); return oui; } catch { return false; }
}

// ce qu'il regarde, dit simplement (et envoyé avec la demande)
function contexte() {
  const s = E.selection || {}, p = C.point, c = { plan: planChoisi() + 1, t: Math.round((p ? p.t : E.t) * 100) / 100 };
  if (s.genre && s.genre !== 'plan') c.selection = { genre: s.genre, id: s.id ?? (s.genre === 'acteur' ? E.film.plans[s.plan]?.acteurs?.[s.k]?.id : '') ?? '', nom: nomDe(s) };
  if (p) { c.point = { x: p.x, y: p.y, sur: p.sur }; c.plan = Math.max(1, (E.resolu?.plans || []).findIndex(q => p.t >= q.debut && p.t < q.debut + q.duree) + 1); }
  return c;
}
const secondes = (t) => `${String(Math.round(t * 10) / 10).replace('.', ',')} s`;
function resumeContexte(c, mode) {
  if (mode === 'ecrire') return 'Toute la vidéo';
  const s = c?.selection;
  return [c?.plan ? `Plan ${c.plan}${c.t !== undefined ? ` à ${secondes(c.t)}` : ''}` : '', s ? (s.id || s.nom) : '', c?.point ? `un endroit montré${c.point.sur ? ` (${c.point.sur})` : ''}` : ''].filter(Boolean).join(', ');
}
function montrerContexte() {
  if (!C.contexte || !E.film) return;
  const c = contexte();
  C.contexte.replaceChildren(
    h('span', { class: 'jeton-contexte', title: 'Claude saura ce que tu regardes' }, icone('cible'), h('span', {}, resumeContexte({ ...c, point: null }))),
    C.point
      ? h('span', { class: 'jeton-contexte point' }, h('span', {}, `Endroit montré${C.point.sur ? ` : ${C.point.sur}` : ''}`), bouton('', () => poserPoint(null), { icone: 'fermer', titre: "Retirer l'endroit montré", classe: 'discret mini' }))
      : bouton('Montrer un endroit', montrer, { icone: 'cible', titre: "Clique ensuite sur l'image : Claude saura exactement où", classe: 'discret' }));
}
function montrer() {
  if (scene.pointe()) { scene.pointer(null); return; }
  scene.pointer(p => { poserPoint(p); C.saisie.focus(); });
}
function poserPoint(p) { C.point = p; scene.marquerPoint(p); montrerContexte(); }
export function annulerPointage() { if (!scene.pointe()) return false; scene.pointer(null); return true; }

function montrerRaccourcis() {
  if (!C.raccourcis || !E.film) return;
  const n = notes().length, pts = aCorriger(), libre = !occupee();
  C.raccourcis.replaceChildren(...(!E.film.plans.length ? [] : [
    n ? bouton(`Fais mes notes (${n})`, () => demander(demandeNotes()), { classe: 'jeton-action', inactif: !libre }) : null,
    pts.length ? bouton(`Corrige les points à revoir (${pts.length})`, () => demander(demandePoints(pts)), { classe: 'jeton-action', inactif: !libre }) : null,
    bouton('Regarde toutes les images', () => demander(DEMANDE_IMAGES), { classe: 'jeton-action', inactif: !libre }),
  ]).filter(Boolean));
}

// ------------------------------------------------------------------ demander
const occupee = () => !!C.etat?.occupe;
async function envoyerSaisie() {
  const t = C.saisie.value.trim();
  if (!t) { C.saisie.focus(); return; }
  if (await demander(t)) C.saisie.value = '';
}
export async function demander(texte, mode = 'corriger') {
  if (C.etat && !C.etat.disponible) { avis("Claude Code n'est pas installé sur cet ordinateur : installe-le (commande claude), puis relance l'atelier", { genre: 'erreur' }); return false; }
  const enPause = C.etat?.echanges.at(-1)?.etat === 'pause';
  if (enPause && !await confirmer('Une demande est en pause', "Si tu en envoies une nouvelle, celle en pause ne pourra plus être reprise (ce qu'elle a déjà fait reste dans la vidéo). Tu peux aussi la reprendre d'abord.", 'Envoyer la nouvelle')) return false;
  await enregistrer();
  if (E.enregistre !== 'Enregistré') { avis("La vidéo n'est pas enregistrée : je n'envoie rien à Claude", { genre: 'erreur' }); return false; }
  try {
    const etat = await envoyer(`video/${E.nom}/claude`, { texte, mode, contexte: mode === 'ecrire' ? {} : contexte() });
    dire('action', `demande à Claude : ${texte.slice(0, 120)}`);
    poserPoint(null);
    await recevoir(etat);
    suivre();
    return true;
  } catch (e) { avis(e.message, { genre: 'erreur' }); return false; }
}
// une vidéo encore vide : Claude l'écrit en entier (le titre, le dosage et le passage déjà choisis servent de point de départ)
export const ecrireTout = (idee = '') => demander(phraseEcrire(E.nom, { titre: E.film.titre, dosage: E.film.dosage, passage: E.film.passage, idee }), 'ecrire');

// ------------------------------------------------------------------ suivre son travail
async function suivre() {
  clearTimeout(C.minuterie);
  const nom = C.nom;
  if (!nom || nom !== E.nom || !C.racine?.isConnected) return;
  try { await recevoir(await lire(`video/${nom}/claude`)); } catch { /* l'atelier redémarre : on réessaie */ }
  C.minuterie = setTimeout(suivre, occupee() ? SUIVI : REPOS);
}
// (la conversation se redessine d'abord : ce qui suit — la dernière retouche, le résumé, la vérification — prend du temps)
async function recevoir(etat) {
  if (C.nom !== E.nom) return;
  const avant = E.claude, ici = etat.occupe?.nom === E.nom ? etat.occupe.id : null;
  C.etat = etat;
  if (etat.rev !== C.rev) { C.rev = etat.rev; dessinerFil(); montrerRaccourcis(); }
  montrerTravail();
  document.getElementById('o-claude')?.classList.toggle('pause', etat.echanges.at(-1)?.etat === 'pause');
  if (ici !== avant) await verrouiller(ici);
}
// reprendre la demande interrompue : la même conversation, exactement là où il en était
async function reprendre(x) {
  await enregistrer();
  try { await recevoir(await envoyer(`video/${E.nom}/claude/reprendre`, { id: x.id })); dire('action', 'reprendre la demande à Claude'); suivre(); } catch (e) { avis(e.message, { genre: 'erreur' }); }
}
async function repriseAuto(x, oui) {
  try { await recevoir(await envoyer(`video/${E.nom}/claude/auto`, { id: x.id, auto: oui })); } catch (e) { avis(e.message, { genre: 'erreur' }); }
}
// Claude commence : la vidéo se verrouille ; il finit : sa dernière retouche arrive, puis on la rend
async function verrouiller(id) {
  const fini = !id && E.claude;
  if (fini) await rattraper();
  E.claude = id;
  document.querySelector('main.atelier')?.classList.toggle('claude-travaille', !!id);
  document.getElementById('o-claude')?.classList.toggle('travaille', !!id);
  dire('etat');
  if (fini && C.nom === E.nom) {               // (on a pu quitter la vidéo entre-temps : rien à rafraîchir alors)
    await rafraichirResume();
    if (C.nom === E.nom) await verifier();
    const x = C.etat.echanges.at(-1), visible = !document.getElementById('p-claude')?.hidden;
    if (x && !visible) avis(x.etat === 'fait' ? 'Claude a fini' : `Claude : ${ETATS[x.etat] || x.etat}`, { genre: x.etat === 'echec' ? 'erreur' : '', action: ['Voir', () => document.getElementById('o-claude')?.click()] });
  }
}
// (les boutons ne se refont que si l'état change : refaits chaque seconde, un clic sur « Arrêter » tombait parfois dans le vide)
function montrerTravail() {
  const e = C.etat, ici = e.occupe?.nom === E.nom, ailleurs = e.occupe && !ici;
  const x = ici ? e.echanges.find(y => y.id === e.occupe.id) : null, depuis = x ? Math.max(0, Math.round(Date.now() / 1000 - (x.relance || x.debut))) : 0;
  const signe = JSON.stringify([ici, ailleurs && e.occupe.nom, e.disponible, e.echanges.length > 0, x?.mode, x?.reprises]);
  const texte = `${x?.reprises ? 'Il a repris' : x?.mode === 'ecrire' ? 'Il écrit la vidéo' : 'Il travaille'}, depuis ${duree(depuis)}`;
  if (signe === C.signe) { const d = C.envoi.querySelector('.en-recherche span:last-child'); if (d) d.textContent = texte; return; }
  C.signe = signe;
  C.travail.replaceChildren(
    ailleurs ? h('p', { class: 'aide' }, `Claude travaille sur « ${e.occupe.nom} » : envoie ta demande quand il aura fini là-bas.`) : '',
    !e.disponible ? h('p', { class: 'aide alerte' }, "Claude Code n'est pas installé sur cet ordinateur (commande claude) : installe-le, puis relance l'atelier.") : '');
  C.envoi.replaceChildren(
    ici ? bouton('Arrêter', arreter, { classe: 'danger' }) : bouton('Envoyer', envoyerSaisie, { classe: 'or', icone: 'envoyer', inactif: !!e.occupe || !e.disponible, titre: 'Entrée pour envoyer, Maj+Entrée pour aller à la ligne' }),
    ici ? h('p', { class: 'en-recherche' }, h('span', { class: 'roue' }), h('span', {}, texte))
      : e.echanges.length && !e.occupe ? bouton('Nouvelle conversation', nouvelle, { classe: 'discret', titre: "Claude oublie ce qui s'est dit avant (l'historique reste là)" }) : '');
}
async function arreter() {
  try { await envoyer('claude/arreter'); } catch (e) { avis(e.message, { genre: 'erreur' }); }
}
async function nouvelle() {
  try { await recevoir(await envoyer(`video/${E.nom}/claude/oublier`)); avis("Nouvelle conversation : Claude repart de zéro (il voit toujours la vidéo)"); } catch (e) { avis(e.message, { genre: 'erreur' }); }
}
const duree = (s) => s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` : `${s} s`;

// ------------------------------------------------------------------ la conversation
function dessinerFil() {
  const l = C.etat.echanges, bas = C.fil.scrollHeight - C.fil.scrollTop - C.fil.clientHeight < 60;
  const ouverts = new Set([...C.fil.querySelectorAll('details[open]')].map(d => d.dataset.id));      // (les étapes qu'on a dépliées le restent)
  C.fil.replaceChildren(...(l.length ? l.map(echange) : [accueil()]));
  for (const d of C.fil.querySelectorAll('details')) d.open = ouverts.has(d.dataset.id);
  if (bas || occupee()) C.fil.scrollTop = C.fil.scrollHeight;
}
function accueil() {
  if (!E.film.plans.length) return h('div', { class: 'claude-vide' },
    h('p', {}, "Cette vidéo est encore vide. Claude peut l'écrire en entier : le script, les personnages, les lieux, la mise en scène, la vérification. Tu la verras s'écrire ici."),
    bouton("Laisser Claude l'écrire", () => ecrireTout(C.saisie.value.trim()), { classe: 'or' }),
    h('p', { class: 'aide' }, "Une idée précise ? Écris-la dans le champ ci-dessous d'abord : il partira d'elle."));
  return h('div', { class: 'claude-vide' },
    h('p', {}, "Demande à Claude ce que tu veux changer. Il voit le plan et l'instant que tu regardes, et ce que tu as choisi."),
    h('ul', { class: 'exemples' }, ['Le père est trop petit dans ce plan', 'Raccourcis la phrase du plan 3', 'Construis un vélo appuyé contre le mur, ici', 'Ajoute un plan où Jésus lui tend la main'].map(t => h('li', {}, h('button', { type: 'button', class: 'lien', onclick: () => { C.saisie.value = t; C.saisie.focus(); } }, `« ${t} »`)))),
    h('p', { class: 'aide' }, "« Montrer un endroit » : clique sur l'image, il saura exactement où."));
}
function echange(x) {
  const enCours = x.etat === 'en cours', derniere = x === C.etat.echanges.at(-1);
  return h('article', { class: 'echange ' + x.etat.replace(' ', '-') },
    x.nouvelle ? h('p', { class: 'coupure' }, 'Nouvelle conversation') : '',
    h('div', { class: 'demande-alexis' },
      h('p', {}, x.demande),
      h('p', { class: 'ctx' }, resumeContexte(x.contexte, x.mode)),
      x.image ? h('button', { type: 'button', class: 'vue-envoyee', title: "L'image que tu regardais", onclick: () => agrandir(x) }, h('img', { src: media(E.nom, `.atelier/claude/${x.image}`, x.id), alt: "L'image que tu regardais" })) : ''),
    etapes(x, enCours),
    x.etat === 'pause' && derniere ? pause(x) : x.reponse ? h('p', { class: 'reponse-claude' }, x.reponse) : '',
    !enCours ? h('div', { class: 'apres' },
      h('span', { class: 'aide' }, x.etat === 'pause' && !derniere ? 'Laissée en pause' : `${ETATS[x.etat] || x.etat}${x.fin && !x.reprises && x.etat !== 'pause' ? `, en ${duree(Math.round(x.fin - x.debut))}` : ''}`),
      h('span', { class: 'ressort' }),
      derniere && x.etat !== 'pause' && REPRENABLES.includes(x.etat) ? bouton('Reprendre', () => reprendre(x), { classe: 'discret', icone: 'lecture', titre: "Il continue la même demande, là où il s'est arrêté", inactif: occupee() }) : '',
      x.avant ? bouton('Revenir à avant', () => revenirAvant(x, derniere), { classe: 'discret', icone: 'annuler', titre: 'Remettre la vidéo comme elle était avant cette demande', inactif: occupee() }) : '') : '');
}
// une demande en pause (la limite du forfait, une coupure) : ce qui est fait est gardé, elle reprend exactement d'ici
function pause(x) {
  const p = x.pause || {}, limite = p.raison === 'limite';
  return h('div', { class: 'pause-claude', role: 'status' },
    h('p', { class: 'titre-pause' }, limite ? 'En pause : ton forfait Claude a atteint sa limite' : "En pause : le travail a été coupé (l'atelier ou l'ordinateur s'est fermé)"),
    h('p', {}, "Tout ce qu'il a déjà fait est gardé dans la vidéo. Il reprendra exactement là où il s'est arrêté, dans la même conversation, sans refaire ce qui est fait."),
    limite ? (p.reprise
      ? (p.auto
        ? h('p', { class: 'aide' }, `Il reprend tout seul ${heureFr(p.reprise)}, si l'atelier est ouvert. `, h('button', { type: 'button', class: 'lien', onclick: () => repriseAuto(x, false) }, 'Ne pas reprendre tout seul'))
        : h('p', { class: 'aide' }, 'Tu le reprendras toi-même. ', h('button', { type: 'button', class: 'lien', onclick: () => repriseAuto(x, true) }, `Reprendre tout seul ${heureFr(p.reprise)}`)))
      : h('p', { class: 'aide' }, "L'heure du renouvellement n'est pas connue : reprends-le quand ton forfait est renouvelé.")) : '',
    h('div', { class: 'actions gauche' }, bouton(limite ? 'Reprendre maintenant' : "Reprendre là où il s'est arrêté", () => reprendre(x), { classe: 'or', icone: 'lecture', inactif: occupee() })));
}
function etapes(x, enCours) {
  const l = x.etapes || [];
  if (!l.length) return enCours ? h('p', { class: 'aide' }, 'Il lit ta demande…') : '';
  const liste = h('ol', { class: 'etapes-claude' }, l.map((e, k) => h('li', { class: e.genre + (enCours && k === l.length - 1 ? ' maintenant' : '') }, e.texte)));
  if (enCours) return liste;
  return h('details', { class: 'plus etapes-faites', 'data-id': String(x.id) }, h('summary', {}, `Ce qu'il a fait (${pluriel(l.length, 'étape', 'étapes')})`), liste);
}
async function revenirAvant(x, derniere) {
  const quoi = derniere ? 'Ce que Claude a fait pour cette demande sera défait.' : 'Ce qui a été fait depuis cette demande (par Claude ou par toi) sera défait aussi.';
  if (!await confirmer('Revenir à avant cette demande ?', `${quoi} Tu pourras y revenir par les versions d'avant.`, 'Revenir à avant')) return;
  try { await revenir(x.avant); avis('La vidéo est revenue à avant cette demande'); } catch (e) { avis(e.message, { genre: 'erreur' }); }
}
function agrandir(x) {
  dialogue("L'image que tu regardais", h('img', { class: 'vue-grande', src: media(E.nom, `.atelier/claude/${x.image}`, x.id), alt: `Plan ${x.contexte?.plan || ''}` }), { classe: 'petit' });
}
