// Le texte de la vidéo, comme un manuscrit : un paragraphe par plan ; chaque mot s'allume quand la voix le dit (la signature de la
// chaîne), un clic sur un mot mène à cet instant, un point d'or dessous dit qu'un geste ou un signe y est accroché.
import { E, quand, modifier, choisir, planA, aCorriger, planChoisi, PENDANT_CLAUDE, rafraichirResume } from './etat.js';
import { aller, allerAuPlan, joue } from './scene.js';
import { h, bouton, icone, texte, choix, glisse, pluriel, confirmer, sansDeranger, avis } from './ui.js';
import { envoyer, envoyerFichier } from './api.js';
import { DOSAGES, REGISTRES, joli } from './catalogue.js';
import { demander, demandeNotes, ecrireTout } from './claude.js';

export const normal = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9']/g, '');
const REGISTRE = Object.fromEntries(REGISTRES);
let racine, blocs = [], enEdition = null;

export function construire() {
  racine = h('div', { class: 'manuscrit' });
  const redessine = sansDeranger(racine, dessiner);
  quand('film', redessine); quand('resolu', redessine); quand('points', redessine); quand('resume', redessine); quand('selection', marquer); quand('temps', eclairer);
  dessiner();
  return racine;
}
// les mots qui portent quelque chose : un geste, un regard, un signe, un mouvement de caméra
function accroches(p) {
  const out = [];
  for (const a of p.acteurs || []) for (const x of a.actions || []) if (x.mot) out.push(normal(x.mot));
  for (const l of [p.graphiques, p.camera]) for (const x of l || []) if (x.mot) out.push(normal(x.mot));
  return out;
}
export const motsDe = (p) => (p.texte || '').split(/\s+/).filter(Boolean).map(m => m.replace(/\*/g, ''));

function paragraphe(p, i) {
  const r = E.resolu?.plans[i], ecrits = motsDe(p), minutes = r?.mots?.length === ecrits.length ? r.mots : null, acc = accroches(p);
  const mots = ecrits.map((m, k) => {
    const n = normal(m), nu = n.includes("'") ? n.split("'").pop() : n, marque = acc.some(a => n === a || nu === a || (a.length > 3 && nu.startsWith(a)));
    return [h('span', { class: 'mot' + (marque ? ' accroche' : '') + (minutes?.[k].accent ? ' appuye' : ''), title: marque ? 'Un geste, un signe ou la caméra part sur ce mot' : undefined, 'data-t': minutes ? (r.debut + minutes[k].t).toFixed(3) : undefined, onclick: (e) => { e.stopPropagation(); choisir({ genre: 'plan', plan: i }); if (minutes) aller(r.debut + minutes[k].t + .05); } }, m), ' '];
  });
  const points = aCorriger().filter(x => x.plan === i + 1);
  const el = h('article', { class: 'paragraphe ' + (p.registre || (p.fin ? 'fin' : '')), 'data-plan': i, onclick: () => { choisir({ genre: 'plan', plan: i }); allerAuPlan(i); }, ondblclick: () => editer(i) },
    h('header', {}, h('button', { type: 'button', class: 'numero', 'aria-label': `Plan ${i + 1}` }, String(i + 1)), h('span', { class: 'ou' }, [REGISTRE[p.registre], joli(p.lieu)].filter(Boolean).join(', ')), bouton('', e => { e.stopPropagation(); editer(i); }, { icone: 'crayon', titre: `Modifier le texte du plan ${i + 1}`, classe: 'discret mini' })),
    enEdition === i ? saisie(p, i) : h('p', { class: 'dit' }, mots.length ? mots : h('em', {}, p.fin ? 'Écran de fin' : 'Plan sans texte')),
    p.note ? h('p', { class: 'note-claude', title: 'Note pour Claude' }, icone('note'), h('span', {}, p.note)) : null,
    points.filter(x => !x.texte.includes("note d'Alexis")).length ? h('ul', { class: 'points' }, points.filter(x => !x.texte.includes("note d'Alexis")).map(x => h('li', { class: x.niveau }, icone('alerte'), h('span', {}, x.texte.replace(/^plan \d+ : /, ''))))) : null);
  return el;
}
function editer(i) {
  if (E.claude) { avis(PENDANT_CLAUDE); return; }          // (ce qu'on écrirait serait refusé : on ne l'ouvre pas)
  enEdition = i; choisir({ genre: 'plan', plan: i }); dessiner(); racine.querySelector('textarea')?.focus();
}
function saisie(p, i) {
  let garde = true;
  const fin = () => { const v = z.value.trim().replace(/\s+/g, ' '); if (enEdition !== i) return; enEdition = null; if (garde) modifier(`le texte du plan ${i + 1}`, f => { if (v) f.plans[i].texte = v; else delete f.plans[i].texte; }); dessiner(); };
  const z = h('textarea', { class: 'saisie', rows: 4, 'aria-label': `Texte du plan ${i + 1}`, value: p.texte || '', onclick: e => e.stopPropagation(), ondblclick: e => e.stopPropagation(), onblur: fin, onkeydown: e => { if (e.key === 'Escape') { garde = false; z.blur(); } if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); z.blur(); } } });
  z.depart = null;                  // (ouverte, elle est toujours « en train de s'écrire »)
  return z;
}
const entre = (i) => h('button', { type: 'button', class: 'entre', 'aria-label': `Ajouter un plan ici (en position ${i + 1})`, onclick: () => inserer(i) }, icone('plus'));
// dans un nouveau plan, chacun est là où le plan d'avant l'a laissé : sa place, sa posture, son visage
function reste(a) {
  const l = a.actions || [], dit = (cle) => [...l].reverse().find(x => x[cle] !== undefined)?.[cle], arrive = [...l].reverse().find(x => x.x !== undefined || x.y !== undefined);
  const action = { t: 0, pose: ['marche', 'court'].includes(dit('pose')) ? 'debout' : dit('pose') || 'debout', visage: dit('visage') || 'neutre' };
  for (const cle of ['angles', 'vue']) { const v = [...l].reverse().find(x => x.pose !== undefined)?.[cle]; if (v !== undefined) action[cle] = v; }
  if (arrive) Object.assign(a, { x: arrive.x ?? a.x, y: arrive.y ?? a.y });
  return Object.assign(a, { actions: [action] });
}
export function inserer(i) {
  const modele = E.film.plans[Math.max(0, i - 1)] || {};
  modifier('ajouter un plan', f => { f.plans.splice(i, 0, { texte: '', registre: modele.registre || 'recit', ...(modele.lieu ? { lieu: modele.lieu } : {}), acteurs: JSON.parse(JSON.stringify(modele.acteurs || [])).map(reste) }); });
  editer(i);
}
export async function supprimer(i) {
  if (E.film.plans[i].texte && !await confirmer(`Supprimer le plan ${i + 1} ?`, `« ${E.film.plans[i].texte} » Tu pourras l'annuler.`, 'Supprimer', { danger: true })) return;
  modifier(`supprimer le plan ${i + 1}`, f => { f.plans.splice(i, 1); });
  choisir({ genre: 'plan', plan: Math.max(0, Math.min(i, E.film.plans.length - 1)) });
}
export function deplacerPlan(i, d) {
  const j = i + d;
  if (j < 0 || j >= E.film.plans.length) return;
  modifier(`déplacer le plan ${i + 1}`, f => { const [p] = f.plans.splice(i, 1); f.plans.splice(j, 0, p); });
  choisir({ genre: 'plan', plan: j });
}

function dessiner() {
  if (!E.film) return;
  const haut = racine.parentElement?.scrollTop, f = E.film, n = f.plans.reduce((s, p) => s + motsDe(p).length, 0), generaux = aCorriger().filter(x => !x.plan);
  const champ = (cle, quoi) => v => modifier(quoi, film => { film[cle] = v || ''; });
  racine.replaceChildren(
    h('div', { class: 'entete-film' }, texte('Passage', f.passage, champ('passage', 'le passage'), { exemple: 'Luc 15:11-32' }), choix('Dosage', f.dosage || 'recit', DOSAGES, champ('dosage', 'le dosage'))),
    musique(f),
    h('p', { class: 'compte' }, `${pluriel(f.plans.length, 'plan', 'plans')}, ${pluriel(n, 'mot', 'mots')}, ${Math.round(E.resolu?._total || 0)} secondes`),
    ...(E.erreur ? [h('p', { class: 'erreur-film' }, icone('alerte'), h('span', {}, E.erreur))] : []),
    ...notesPourClaude(f),
    ...(generaux.length ? [h('ul', { class: 'points generaux' }, generaux.map(x => h('li', { class: x.niveau }, icone('alerte'), h('span', {}, x.texte))))] : []),
    ...(E.bilan ? [h('pre', { class: 'erreur-film' }, E.bilan)] : []),
    ...(f.plans.length ? f.plans.flatMap((p, i) => [entre(i), paragraphe(p, i)]).concat(entre(f.plans.length)) : [vide()]));
  blocs = [...racine.querySelectorAll('.paragraphe')];
  if (haut) racine.parentElement.scrollTop = haut;
  marquer();
  eclairer();
}
// la musique : jamais fabriquée. Un vrai morceau, ajouté dans TikTok en publiant (le plus simple : sous licence, choisi à
// l'oreille), ou importé ici : il passe alors sous la voix (fondus, bouclé si besoin, plus bas quand on parle)
const PIXABAY = 'https://pixabay.com/fr/music/';
const volume = (v) => v <= -21 ? 'très bas' : v <= -17 ? 'bas' : v <= -13 ? 'moyen' : 'fort';
const minSec = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}`;
function musique(f) {
  const m = E.resume?.musique;
  const fichier = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async e => {
    const x = e.target.files[0];
    e.target.value = '';
    if (!x) return;
    avis(`J'importe « ${x.name} »…`);
    try { await envoyerFichier(`video/${E.nom}/musique`, x); await rafraichirResume(); avis('Le morceau est sous ta voix : lance la lecture pour l\'écouter'); } catch (err) { avis(err.message, { genre: 'erreur' }); }
  } });
  const retirer = async () => { try { await envoyer(`video/${E.nom}/musique/retirer`); await rafraichirResume(); avis('Plus de musique dans la vidéo'); } catch (err) { avis(err.message, { genre: 'erreur' }); } };
  // (repliée en une ligne ; ouverte, elle le reste malgré les redessins du texte)
  const bloc = (resume, ...dedans) => h('details', { class: 'musique-film' + (m ? ' avec' : ''), open: musiqueOuverte, ontoggle: e => { musiqueOuverte = e.target.open; } }, h('summary', {}, resume), ...dedans, fichier);
  if (!m) return bloc(h('span', {}, 'Musique : ', h('span', { class: 'aide' }, 'aucune, ajoutée dans TikTok en publiant')),
    h('p', { class: 'aide' }, "Dans TikTok, les morceaux sont sous licence et tu les choisis à l'oreille. Ou importe un morceau à toi : il passera sous ta voix (fondus, bouclé s'il est court, plus bas quand tu parles)."),
    h('div', { class: 'actions gauche' }, bouton('Importer un morceau', () => fichier.click(), { icone: 'importer' }), h('a', { class: 'bouton discret', href: PIXABAY, target: '_blank', rel: 'noopener noreferrer' }, 'Morceaux gratuits (Pixabay)')));
  const niveau = f.style?.niveau_musique_db ?? m.niveau_defaut;
  return bloc(h('span', { class: 'morceau-choisi' }, 'Musique : ', `« ${m.nom} »`, m.duree ? h('span', { class: 'aide' }, ` ${minSec(m.duree)}, sous ta voix`) : ''),
    glisse('Volume', niveau, v => modifier('le volume de la musique', film => { film.style = Object.assign({}, film.style, { niveau_musique_db: v }); }), { min: -26, max: -6, pas: 1, montre: volume }),
    h('div', { class: 'actions gauche' }, bouton('Remplacer', () => fichier.click(), { icone: 'importer', classe: 'discret' }), bouton('Retirer', retirer, { icone: 'corbeille', classe: 'discret' })));
}
let musiqueOuverte = false;

// les notes laissées sur les plans : Claude les fait toutes d'un coup (il les efface une fois faites)
function notesPourClaude(f) {
  const n = f.plans.filter(p => String(p.note || '').trim()).length;
  if (!n) return [];
  return [h('div', { class: 'notes-claude' }, icone('note'), h('span', {}, pluriel(n, 'note pour Claude', 'notes pour Claude')), bouton('Les faire faire', () => { document.getElementById('o-claude')?.click(); demander(demandeNotes()); }, { classe: 'discret', inactif: !!E.claude }))];
}
const vide = () => h('div', { class: 'vide' }, h('p', {}, "Rien n'est encore écrit."),
  h('p', {}, "Claude peut l'écrire en entier : le script, les personnages, les lieux, la mise en scène. Tu la verras s'écrire ici, plan après plan."),
  h('div', { class: 'actions gauche' }, bouton("Laisser Claude l'écrire", () => { document.getElementById('o-claude')?.click(); ecrireTout(); }, { classe: 'or', inactif: !!E.claude }), bouton('Écrire le premier plan', () => inserer(0))));
function marquer() {
  const i = planChoisi();
  for (const b of blocs) b.classList.toggle('choisi', Number(b.dataset.plan) === i);
}
let dernierPlan = -1;
function eclairer() {
  const i = planA(E.t);
  blocs.forEach((b, k) => {
    if (k !== i && k !== dernierPlan) return;
    let actif = null;
    for (const m of b.querySelectorAll('.mot[data-t]')) { const dit = k === i && Number(m.dataset.t) <= E.t + .02; m.classList.toggle('dite', dit); m.classList.remove('actif'); if (dit) actif = m; }
    if (actif && joue()) actif.classList.add('actif');
  });
  if (i !== dernierPlan && joue()) blocs[i]?.scrollIntoView({ block: 'nearest' });
  dernierPlan = i;
}
