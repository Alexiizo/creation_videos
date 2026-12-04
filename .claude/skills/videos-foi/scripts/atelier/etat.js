// L'état de la vidéo ouverte : le film (video.json), sa version résolue (temps, mots…), la sélection, l'instant ; annuler / refaire ;
// enregistrement automatique. Toute modification passe par modifier() : rien ne se perd, tout s'annule.
import { lire, envoyer, Erreur } from './api.js';
import { avis, confirmer, ecritEnCours } from './ui.js';

const ATTENTE = 450, SURVEILLANCE = 1500, VERIFIER_APRES = 1200, PAS_MAX = 120;      // ms ; nombre de pas d'annulation
const FAIT = 'Enregistré', A_FAIRE = 'À enregistrer';
// claude : le numéro de la demande que Claude fait en ce moment sur cette vidéo (la vidéo ne se modifie alors pas à la main)
const VIDE = { nom: null, film: null, resolu: null, resume: null, version: null, v_resolu: null, t: 0, points: [], score: null, bilan: '', erreur: null, enregistre: FAIT, alertes_image: [], claude: null, claudeVu: null };
export const PENDANT_CLAUDE = "Claude travaille sur cette vidéo : attends qu'il ait fini, ou arrête-le";
export const E = Object.assign({ selection: { genre: 'plan', plan: 0 }, passe: [], futur: [] }, VIDE);
const ecoute = {};
export const quand = (evt, fn) => { (ecoute[evt] ||= new Set()).add(fn); return () => ecoute[evt].delete(fn); };
export const dire = (evt, x) => { for (const fn of [...(ecoute[evt] || [])]) fn(x); };
const copie = (x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));

// ------------------------------------------------------------------ ouvrir, fermer
let minuterie = null, attenteVerif = null, veille = null, enCours = Promise.resolve();
export async function ouvrir(nom) {
  const d = await lire(`video/${nom}`);
  Object.assign(E, VIDE, { nom, film: d.film, version: d.version, resume: d.resume, passe: [], futur: [], points: [], alertes_image: [], selection: { genre: 'plan', plan: 0 } });
}
export async function demarrer() {
  await resoudre();
  veille = setInterval(surveiller, SURVEILLANCE);
  verifierBientot(0);
}
export async function fermer() {
  await enregistrer();
  clearInterval(veille); clearTimeout(minuterie); clearTimeout(attenteVerif);
  E.nom = null;
  for (const k of Object.keys(ecoute)) ecoute[k].clear();
}
async function resoudre() {
  const nom = E.nom, r = await lire(`video/${nom}/resolu`);
  if (nom !== E.nom) return;
  E.v_resolu = r._version;
  E.erreur = r.erreur || null;
  if (r.erreur) dire('erreur', r.erreur); else { E.resolu = r; dire('resolu'); }
}
export const total = () => (E.resolu?.plans || []).reduce((m, p) => Math.max(m, p.debut + p.duree), 0);
export const planA = (t) => Math.max(0, (E.resolu?.plans || []).findIndex(p => t >= p.debut && t < p.debut + p.duree));

// ------------------------------------------------------------------ modifier, annuler, refaire
// pendant que Claude travaille, un geste ne s'applique pas (il serait écrasé) : on le dit, et tout ce qui a bougé se remet
// (le champ où l'on écrivait reprend sa vraie valeur, le personnage qu'on traînait revient à sa place)
function pendantClaude() {
  if (!E.claude) return false;
  avis(PENDANT_CLAUDE);
  document.activeElement?.blur();
  dire('film');
  dire('resolu');
  return true;
}
export function modifier(quoi, fn) {
  if (pendantClaude()) return;
  const avant = JSON.stringify(E.film), sel = copie(E.selection);
  fn(E.film);
  if (JSON.stringify(E.film) === avant) return;
  E.passe.push({ quoi, film: avant, sel });
  if (E.passe.length > PAS_MAX) E.passe.shift();
  E.futur = [];
  change();
  dire('action', quoi);
}
function change() {
  E.enregistre = A_FAIRE;
  dire('film');
  clearTimeout(minuterie);
  minuterie = setTimeout(enregistrer, ATTENTE);
}
function saute(de, vers, mot) {
  if (pendantClaude()) return;
  const pas = de.pop();
  if (!pas) return;
  vers.push({ quoi: pas.quoi, film: JSON.stringify(E.film), sel: copie(E.selection) });
  E.film = JSON.parse(pas.film);
  E.selection = pas.sel;
  change();
  dire('selection');
  dire('action', `${mot.toLowerCase()} : ${pas.quoi}`);
  avis(`${mot} : ${pas.quoi}`);
}
export const annuler = () => saute(E.passe, E.futur, 'Annulé');
export const refaire = () => saute(E.futur, E.passe, 'Refait');

// ------------------------------------------------------------------ enregistrer
export function enregistrer() { enCours = enCours.then(ecrire, ecrire); return enCours; }
async function ecrire() {
  clearTimeout(minuterie);
  if (!E.nom || E.enregistre === FAIT) return;
  const nom = E.nom, envoye = JSON.stringify(E.film);
  E.enregistre = 'Enregistrement…';
  dire('etat');
  try {
    const r = await envoyer(`video/${nom}`, { film: E.film, version: E.version });
    if (nom !== E.nom) return;
    E.version = r.version;
    E.enregistre = JSON.stringify(E.film) === envoye ? FAIT : A_FAIRE;
    dire('etat');
    await resoudre();
    await rafraichirResume();
    verifierBientot();
  } catch (e) {
    if (!(e instanceof Erreur)) throw e;
    if (e.code !== 409) { E.enregistre = 'Non enregistré'; dire('etat'); avis(e.message, { genre: 'erreur', action: ['Réessayer', enregistrer] }); return; }
    await conflit(e.donnees);
  }
}
// quelqu'un d'autre (Claude, un éditeur) a écrit entre-temps : on choisit, rien n'est écrasé en silence
async function conflit(autre) {
  const garder = await confirmer('Deux versions de cette vidéo', "Elle a été modifiée ailleurs (par Claude ou dans un éditeur) pendant tes retouches. Si tu gardes l'autre version, tes retouches se retrouvent avec « Annuler ».", "Garder l'autre version", { non: 'Garder la mienne' });
  E.version = autre.version;
  if (!garder) { E.enregistre = A_FAIRE; return ecrire(); }
  E.passe.push({ quoi: "l'autre version", film: JSON.stringify(E.film), sel: copie(E.selection) });
  await remplacer(autre);
}
async function remplacer(d) {
  Object.assign(E, { film: d.film, version: d.version, resume: d.resume, enregistre: FAIT });
  dire('film');
  await resoudre();
  verifierBientot();
}
let regarde = false;
async function surveiller() {
  if (regarde || !E.nom || E.enregistre !== FAIT || document.hidden || ecritEnCours()) return;      // (une phrase en train de s'écrire se finit d'abord)
  regarde = true;
  try { await comparer(); } catch { /* l'atelier s'est fermé : le prochain geste le dira */ } finally { regarde = false; }
}
async function comparer() {
  const nom = E.nom, stable = () => nom === E.nom && E.enregistre === FAIT && !ecritEnCours(), v = await lire(`video/${nom}/version`);
  if (!stable()) return;
  if (v.json !== E.version) {
    const d = await lire(`video/${nom}`);
    if (!stable()) return;
    // tout ce que fait Claude pour une demande s'annule d'un coup (un seul pas, pris avant sa première retouche)
    if (!E.claude || E.claudeVu !== E.claude) E.passe.push({ quoi: E.claude ? 'ce que Claude a fait' : 'la modification faite ailleurs', film: JSON.stringify(E.film), sel: copie(E.selection) });
    E.claudeVu = E.claude;
    await remplacer(d);
    if (!E.claude) avis('La vidéo a été modifiée ailleurs : elle est à jour');
  } else if (v.resolu !== E.v_resolu) { await resoudre(); await rafraichirResume(); }
}
// Claude a fini : sa dernière retouche arrive tout de suite (et compte encore dans son pas d'annulation)
export async function rattraper() {
  if (!E.nom || E.enregistre !== FAIT) return;
  try { await comparer(); } catch { /* l'atelier s'est fermé : la prochaine surveillance le dira */ }
}
export async function rafraichirResume() {
  const nom = E.nom;
  if (!nom) return;
  let r;
  try { r = await lire(`video/${nom}/resume`); } catch (e) { if (nom !== E.nom) return; throw e; }
  if (nom === E.nom) { E.resume = r; dire('etat'); dire('resume'); }
}
export async function revenir(fichier) {
  if (pendantClaude()) return;
  await enregistrer();
  const avant = JSON.stringify(E.film), d = await envoyer(`video/${E.nom}/revenir`, { fichier });
  E.passe.push({ quoi: "le retour à une version d'avant", film: avant, sel: copie(E.selection) });
  await remplacer(d);
}

// ------------------------------------------------------------------ vérifier (tout seul, après chaque retouche)
function verifierBientot(attente = VERIFIER_APRES) { clearTimeout(attenteVerif); attenteVerif = setTimeout(verifier, attente); }
export async function verifier() {
  const nom = E.nom;
  if (!nom) return;
  let r;
  try { r = await lire(`video/${nom}/verifier`); } catch (e) { if (nom !== E.nom) return; throw e; }      // (on l'a quittée entre-temps, peut-être mise à la corbeille : rien à dire)
  if (nom !== E.nom) return;
  Object.assign(E, { points: r.points, score: r.score, bilan: r.bilan });
  dire('points');
}
// tout ce qui est à corriger : le vérificateur (le texte, la structure) et les contrôles de l'image (aperçu)
export const aCorriger = () => [...E.points, ...E.alertes_image];

// ------------------------------------------------------------------ sélection
export function choisir(sel) { E.selection = sel; dire('selection'); }
export const planChoisi = () => Math.max(0, Math.min(E.selection.plan ?? 0, (E.film?.plans.length || 1) - 1));
export const plan = (i = planChoisi()) => E.film?.plans[i];
