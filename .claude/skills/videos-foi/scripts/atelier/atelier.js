// L'atelier : l'accueil, puis une vidéo (le texte à gauche, la scène au milieu, ce qu'on a choisi à droite, les étapes en haut).
import * as etat from './etat.js';
import * as scene from './scene.js';
import * as texte from './texte.js';
import * as inspecteur from './inspecteur.js';
import * as fiches from './fiches.js';
import * as etapes from './etapes.js';
import { accueil } from './accueil.js';
import * as session from './session.js';
import * as claude from './claude.js';
import * as chiffres from './chiffres.js';     // (pas « analyse.js » : les bloqueurs de publicité le prennent pour un pistage)
import * as identite from './identite.js';
import { poserIcone } from './marque.js';
import { h, bouton, avis, ecritEnCours, dialogue, menu } from './ui.js';

const { E } = etat, app = document.getElementById('app');
const GAUCHE = [['texte', 'Texte', texte.construire], ['personnages', 'Personnages', fiches.listePersonnages], ['lieux', 'Lieux', fiches.listeLieux], ['bible', 'Bible', fiches.bible]];
const DROITE = [['reglages', 'Réglages', inspecteur.construire], ['claude', 'Claude', claude.construire, 'panneau-claude']];
const onglet = (id) => document.getElementById('o-' + id)?.click();

// les adresses : #/ (les vidéos), #/<nom> (une vidéo), #analyse[/<nom>] (les chiffres, ceux d'une vidéo ouverts), #identite
const PAGES = { analyse: ['Analyse', chiffres.page], identite: ['Identité', identite.page] };
async function naviguer() {
  const page = /^#(analyse|identite)(?:\/(.+))?$/.exec(location.hash), nom = page ? '' : decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  if (E.nom) await etat.fermer();
  try {
    if (page) { const [titre, fait] = PAGES[page[1]]; document.title = `${titre} (atelier)`; app.replaceChildren(await fait(page[2] ? decodeURIComponent(page[2]) : null)); session.accueil(); return; }
    if (!nom) { document.title = "L'atelier"; app.replaceChildren(await accueil(v => { location.hash = '#/' + v; })); session.accueil(); return; }
    await etat.ouvrir(nom);
    document.title = `${E.film.titre || nom} (atelier)`;
    app.replaceChildren(...video());
    await etat.demarrer();
    session.suivre();
    const r = session.retour(nom);                     // (rechargée après une amélioration : on revient où l'on était)
    if (r) { if (r.selection) etat.choisir(r.selection); scene.aller(r.t || 0); if (r.onglet) onglet(r.onglet); }
    if (claude.ouvrirAuDepart(nom)) onglet('claude');  // (créée pour que Claude l'écrive : on le regarde faire)
  } catch (e) {
    app.replaceChildren(h('main', { class: 'accueil' }, h('header', { class: 'titre-page' }, h('h1', {}, 'Impossible d\'ouvrir'), h('p', {}, e.message)), h('a', { class: 'bouton', href: '#/' }, 'Toutes les vidéos')));
  }
}
function video() {
  const { barre, journal } = etapes.construire(), vue = scene.construire(), enregistre = h('span', { class: 'enregistre', role: 'status' });
  const btA = bouton('', etat.annuler, { icone: 'annuler', titre: 'Annuler (Ctrl Z)', classe: 'discret' }), btR = bouton('', etat.refaire, { icone: 'refaire', titre: 'Refaire (Ctrl Y)', classe: 'discret' });
  const titre = h('input', { type: 'text', class: 'titre-film', 'aria-label': 'Titre de la vidéo', value: E.film.titre || '', placeholder: 'Sans titre', onchange: e => etat.modifier('le titre', f => { f.titre = e.target.value.trim(); }) });
  const suivi = () => { enregistre.textContent = E.claude ? 'Claude travaille…' : E.enregistre; enregistre.classList.toggle('mal', E.enregistre === 'Non enregistré'); enregistre.classList.toggle('claude', !!E.claude); btA.disabled = !E.passe.length; btR.disabled = !E.futur.length; if (document.activeElement !== titre) titre.value = titre.depart = E.film.titre || ''; };
  for (const x of ['etat', 'film', 'resolu']) etat.quand(x, suivi);
  let derniereErreur = null;
  etat.quand('erreur', m => { if (m !== derniereErreur) { derniereErreur = m; avis(m, { genre: 'erreur' }); } });
  etat.quand('resolu', () => { derniereErreur = null; });
  suivi();
  return [
    h('header', { class: 'barre' }, h('a', { class: 'bouton discret', href: '#/', title: 'Toutes les vidéos', 'aria-label': 'Toutes les vidéos' }, ...bouton('', null, { icone: 'retour' }).childNodes), titre, barre, h('span', { class: 'ressort' }), enregistre, btA, btR,
      // les outils (ce ne sont pas des étapes) : rangés ici, la barre ne montre que où en est la vidéo et quoi faire ensuite
      menu('Plus', [
        ['Compléter la mise en scène (automatique)', etapes.miseEnScene, { icone: 'crayon' }],
        ['Contrôler toutes les images', () => etapes.lancer('apercu'), { icone: 'image' }],
        ['Refaire seulement le MP4', () => etapes.lancer('rendu'), { icone: 'lecture' }],
        ["Versions d'avant", etapes.historique, { icone: 'histoire' }],
        ['Raccourcis clavier', raccourcis, { icone: 'clavier' }],
      ])),
    h('main', { class: 'atelier' }, colonne(GAUCHE, 'gauche', 'Texte et éléments'), vue, colonne(DROITE, 'droite', 'Réglages et Claude')),
    journal,
  ];
}
// une colonne à onglets (le premier ouvert) ; un panneau défile, sauf s'il a sa propre mise en page (Claude : la conversation et sa saisie)
function colonne(liste, cote, libelle) {
  const panneaux = liste.map(([id, , fait, classe], k) => h('div', { class: classe || 'defile', role: 'tabpanel', id: 'p-' + id, 'aria-labelledby': 'o-' + id, hidden: k > 0 }, fait()));
  const montre = (k) => { onglets.forEach((o, j) => { o.setAttribute('aria-selected', j === k); o.tabIndex = j === k ? 0 : -1; }); panneaux.forEach((p, j) => { p.hidden = j !== k; }); };
  const onglets = liste.map(([id, nom], k) => h('button', { type: 'button', role: 'tab', id: 'o-' + id, 'aria-controls': 'p-' + id, 'aria-selected': String(k === 0), tabindex: k ? '-1' : '0', onclick: () => montre(k), onkeydown: e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.stopPropagation(); const j = (k + d + liste.length) % liste.length; montre(j); onglets[j].focus(); } } }, nom));
  return h('aside', { class: 'colonne ' + cote, 'aria-label': libelle }, h('div', { class: 'onglets', role: 'tablist' }, onglets), panneaux);
}
// le clavier : jamais quand on écrit dans un champ ou dans une boîte de dialogue
addEventListener('keydown', e => {
  if (!E.nom || document.querySelector('dialog[open]')) return;
  const champ = e.target.closest?.('input,textarea,select,[contenteditable]'), bt = e.target.closest?.('button,a,summary');
  if ((e.ctrlKey || e.metaKey) && !champ && ['z', 'y'].includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) etat.refaire(); else etat.annuler(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ecritEnCours()?.blur(); etat.enregistrer(); return; }
  if (champ || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space' && !bt) { e.preventDefault(); scene.lecture(!scene.joue()); }
  if (e.key === 'l') scene.basculerBoucle();
  if (e.key === 'f') scene.pleinEcran();
  if (e.key === 'z') scene.basculerZones();
  if (e.key === 'c') { e.preventDefault(); onglet('claude'); claude.focus(); }
  if (e.key === '?') raccourcis();
  const fleche = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (fleche) { const pas = e.shiftKey ? 10 : 2; if (scene.pousser(fleche[0] * pas, fleche[1] * pas)) e.preventDefault(); else if (fleche[0]) { e.preventDefault(); scene.voisin(fleche[0]); } }
  if (e.key === 'Escape' && !claude.annulerPointage()) etat.choisir({ genre: 'plan', plan: etat.planChoisi() });
});
const RACCOURCIS = [['Espace', 'Lire / mettre en pause'], ['← →', 'Plan précédent / suivant (ou déplacer ce qui est choisi)'], ['↑ ↓', 'Déplacer ce qui est choisi (Maj : plus vite)'], ['L', 'Rejouer le plan en boucle'], ['F', 'Plein écran'], ['Z', 'Ce que cache TikTok'], ['C', 'Écrire à Claude'], ['Ctrl Z / Ctrl Y', 'Annuler / refaire'], ['Ctrl S', 'Enregistrer tout de suite'], ['Échap', 'Revenir au plan (ou ne plus montrer d\'endroit)'], ['Double-clic sur un texte', 'Le réécrire'], ['?', 'Cette aide']];
function raccourcis() {
  dialogue('Raccourcis clavier', h('dl', { class: 'raccourcis' }, RACCOURCIS.flatMap(([k, t]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, t)])), { classe: 'petit' });
}
addEventListener('beforeunload', e => { ecritEnCours()?.blur(); if (E.nom && E.enregistre !== 'Enregistré') { etat.enregistrer(); e.preventDefault(); } });
addEventListener('hashchange', naviguer);
poserIcone();
session.demarrer();
naviguer();
