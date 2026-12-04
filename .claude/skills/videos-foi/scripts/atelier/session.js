// Claude et l'atelier, reliés. La page dit au serveur où en est Alexis (videos/.atelier/session.json : la vidéo ouverte, le
// plan et l'instant qu'il regarde, ce qu'il a choisi, ce qu'il est en train d'écrire, ses gestes) — Claude le lit à chaque
// message. Et quand Claude change le code de l'atelier, la page se recharge d'elle-même et revient où elle était.
import { E, quand, planChoisi } from './etat.js';
import { lire, envoyer } from './api.js';
import { ecritEnCours, avis } from './ui.js';
import * as scene from './scene.js';

const ATTENTE = 700, LECTURE = 3000, BATTEMENT = 15000, OUTIL = 4000, ACTIONS_MAX = 60;      // ms ; gestes en attente d'envoi
const RETOUR = 'atelier.retour';
let minuterie = null, envoi = 0, actions = [], versionOutil = null, enAttente = false, prevenu = false;

// une fois pour toutes : ce qui s'écrit dans un champ, le battement de cœur, la version de l'outil
export function demarrer() {
  addEventListener('input', () => planifier(), true);
  addEventListener('toggle', () => planifier(), true);
  setInterval(() => { if (!document.hidden) envoyer_(); }, BATTEMENT);
  setInterval(verifierOutil, OUTIL);
  verifierOutil();
}
// à chaque vidéo ouverte (ses écouteurs s'effacent quand on la ferme)
export function suivre() {
  for (const x of ['selection', 'film', 'etat', 'points']) quand(x, () => planifier());
  quand('temps', () => planifier(scene.joue() ? LECTURE : ATTENTE));
  quand('action', (quoi) => { actions.push({ quoi, quand: Date.now() / 1000 }); actions = actions.slice(-ACTIONS_MAX); planifier(); });
  planifier(0);
}
export const accueil = () => planifier(0);

function planifier(delai = ATTENTE) {
  if (minuterie && delai >= ATTENTE) return;          // (un envoi est déjà prévu)
  clearTimeout(minuterie);
  minuterie = setTimeout(envoyer_, Math.max(0, Math.min(delai, LECTURE - (Date.now() - envoi))));
}
export function nomDe(sel) {
  const p = E.film?.plans[sel.plan];
  if (sel.genre === 'objet') { const s = sel.source || {}, l = s.ou === 'lieu' ? E.film?.lieux?.[p?.lieu] : p, o = l?.[s.liste]?.[s.k]; return o ? (o.type || o.espece || o.gen || '') : ''; }
  if (sel.genre === 'graphique') { const g = p?.graphiques?.[sel.k]; return g ? `${g.type}${g.texte ? ` : ${String(g.texte).slice(0, 60)}` : ''}` : ''; }
  if (sel.genre === 'lieu') return sel.nom || '';
  return '';
}
function etat() {
  if (!E.nom || !E.film) return { page: (/^#(analyse|identite)/.exec(location.hash) || [, 'accueil'])[1], video: null, actions };
  const sel = E.selection || {}, champ = ecritEnCours(), dlg = document.querySelector('dialog[open]');
  const libelle = champ ? (champ.labels?.[0]?.textContent || champ.getAttribute('aria-label') || champ.placeholder || '').trim() : '';
  return {
    page: 'video', video: E.nom, titre: E.film.titre || '', enregistre: E.enregistre, actions,
    vue: { onglet: document.querySelector('[role=tab][aria-selected=true]')?.textContent || '', plan: planChoisi() + 1, t: Math.round(E.t * 10) / 10, joue: scene.joue(),
      selection: { genre: sel.genre, id: sel.id, k: sel.k, nom: nomDe(sel) }, dialogue: dlg?.getAttribute('aria-label') || '' },
    saisie: champ ? { champ: libelle, texte: champ.value } : null,
  };
}
async function envoyer_() {
  clearTimeout(minuterie);
  minuterie = null;
  envoi = Date.now();
  const corps = etat(), parties = actions.length;
  try { await envoyer('session', corps); actions = actions.slice(parties); } catch { /* l'atelier redémarre : le prochain envoi rattrapera */ }
}

// ------------------------------------------------------------------ l'outil a changé : se recharger sans rien perdre
async function verifierOutil() {
  let v;
  try { v = (await lire('outil')).version; } catch { return; }
  if (!versionOutil) { versionOutil = v; return; }
  if (v !== versionOutil) enAttente = true;
  if (!enAttente) return;
  const sur = (!E.nom || E.enregistre === 'Enregistré') && !ecritEnCours() && !document.querySelector('dialog[open]') && !scene.joue();
  if (!sur) { if (!prevenu) { prevenu = true; avis("L'atelier a été amélioré : il se recharge dès que tu as fini ce que tu fais"); } return; }
  const onglet = document.querySelector('.colonne.droite [role=tab][aria-selected=true]')?.id.replace(/^o-/, '');
  try { sessionStorage.setItem(RETOUR, JSON.stringify({ nom: E.nom, selection: E.selection, t: E.t, onglet })); } catch { /* sans mémoire d'onglet : on revient au début de la vidéo */ }
  location.reload();
}
// après un rechargement : la vidéo, le plan et l'instant où l'on était
export function retour(nom) {
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem(RETOUR) || 'null'); sessionStorage.removeItem(RETOUR); } catch { return null; }
  return r && r.nom === nom ? r : null;
}
