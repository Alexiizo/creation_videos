// L'accueil : toutes les vidéos, chacune dans son arche ; la suivante commence ici. On y retrouve une vidéo (recherche, où elle
// en est), on la duplique ou on la met à la corbeille (elle s'en ressort), on garde ses idées, on voit si l'outil est prêt.
import { lire, envoyer, media } from './api.js';
import { h, bouton, icone, dialogue, confirmer, avis, copier, texte, long, choix, pluriel, menu, nombreFr, dateFr } from './ui.js';
import { DOSAGES, ANNONCES as ANNONCE } from './catalogue.js';
import { phraseEcrire, ouvrirEnArrivant, heureFr } from './claude.js';
import { entete } from './entete.js';

const DOSAGE = Object.fromEntries(DOSAGES);
const FILTRES = [['tout', 'Toutes'], ['en_cours', 'À finir'], ['pretes', 'Prêtes à poster'], ['publiees', 'Publiées']];
const MEMOIRE = 'atelier.filtre';
const sansAccents = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const lireMemoire = () => { try { return localStorage.getItem(MEMOIRE) || 'tout'; } catch { return 'tout'; } };
const garder = (v) => { try { localStorage.setItem(MEMOIRE, v); } catch { /* navigation privée : le filtre ne se retient pas */ } };

export async function accueil(ouvrir) {
  const racine = h('main', { class: 'accueil' }), etat = { filtre: lireMemoire(), cherche: '', l: [], idees: [] };
  const haut = h('div', {}), ouverture = h('section', { class: 'ouverture', 'aria-label': 'La mission' }, verset(), h('p', { class: 'mission' })), contenu = h('div', {});
  racine.append(haut, ouverture, contenu);         // (l'ouverture ne se redessine pas : le verset ne s'allume qu'une fois)
  let signe = '';
  const dessiner = () => {
    haut.replaceChildren(entete('videos', bouton(etat.idees.length ? `Idées (${etat.idees.length})` : 'Idées', () => carnet(etat, ouvrir, recharger), { icone: 'idee', classe: 'discret' }), bouton('Corbeille', () => corbeille(recharger), { icone: 'corbeille', classe: 'discret' }), bouton("État de l'outil", installation, { icone: 'reglages', classe: 'discret' })));
    ouverture.querySelector('.mission').replaceChildren(...mission(etat.l));
    contenu.replaceChildren(...page(etat, ouvrir, recharger).filter(Boolean));      // (replaceChildren écrirait « null » en toutes lettres)
  };
  async function recharger() {
    [etat.l, etat.idees] = await Promise.all([lire('videos'), lire('idees').catch(() => [])]);
    signe = signature(etat.l);
    dessiner();
  }
  await recharger();
  // ce que Claude crée ou change arrive tout seul (sauf pendant qu'on cherche ou qu'une fenêtre est ouverte)
  signe = signature(etat.l);
  const veille = setInterval(async () => {
    if (!racine.isConnected) { clearInterval(veille); return; }
    if (document.hidden || document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea') || racine.querySelector('.menu-liste:not([hidden])')) return;
    let l;
    try { l = await lire('videos'); } catch { return; }
    if (signature(l) !== signe && racine.isConnected) { signe = signature(l); etat.l = l; dessiner(); }
  }, SUIVI_ACCUEIL);
  return racine;
}
const SUIVI_ACCUEIL = 3000;                     // ms
const signature = (l) => JSON.stringify(l.map(v => [v.nom, v.modifie, v.titre, v.videos?.[0]?.modifie, v.couverture, v.notes, v.publication, v.chiffres, v.claude]));

// (la recherche et les filtres ne redessinent que la liste : le champ garde son curseur)
function page(etat, ouvrir, recharger) {
  if (etat.l.length <= 3) etat.filtre = 'tout';
  const l = etat.l, derniers = l.slice(0, 2).map(v => v.dosage), troisieme = derniers.length === 2 && derniers[0] === derniers[1] ? derniers[0] : null;
  const compte = Object.fromEntries(FILTRES.map(([k]) => [k, l.filter(v => dans(v, k)).length]));
  const grille = h('ul', { class: 'arches' }), filtres = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Montrer' }), vide = h('p', { class: 'aide vide', hidden: true }, 'Aucune vidéo ici.');
  const lister = () => {
    const visibles = l.filter(v => dans(v, etat.filtre) && (!etat.cherche || sansAccents(`${v.titre} ${v.passage} ${v.nom}`).includes(sansAccents(etat.cherche))));
    filtres.replaceChildren(...FILTRES.map(([k, t]) => h('button', { type: 'button', class: 'segment', 'aria-pressed': String(etat.filtre === k), onclick: () => { etat.filtre = k; garder(k); lister(); } }, `${t} `, h('span', { class: 'nb' }, String(compte[k])))));
    grille.replaceChildren(etat.filtre === 'tout' && !etat.cherche ? h('li', {}, h('button', { type: 'button', class: 'arche neuve', onclick: () => nouvelle(l, troisieme, ouvrir, null, null, () => carnet(etat, ouvrir, recharger)) }, h('span', { class: 'fenetre' }, icone('plus')), h('span', { class: 'titre' }, 'Nouvelle vidéo'), h('span', { class: 'aide' }, troisieme ? `Pas encore ${ANNONCE[troisieme]} : varie` : 'Un passage, une situation ou une question'))) : '', ...visibles.map(v => carte(v, ouvrir, recharger)));
    vide.hidden = !!visibles.length || !l.length;
  };
  const champ = h('input', { type: 'search', class: 'cherche', value: etat.cherche, placeholder: 'Chercher un titre, un passage…', 'aria-label': 'Chercher une vidéo', oninput: e => { etat.cherche = e.target.value; lister(); } });
  lister();
  return [
    h('header', { class: 'titre-page' }, h('h1', {}, 'Tes vidéos'), h('p', {}, l.length ? `${pluriel(l.length, 'vidéo', 'vidéos')}. Ouvre-en une pour la regarder, la corriger, la finir.` : 'Aucune vidéo encore. Commence la première.')),
    l.length > 3 ? h('div', { class: 'tri' }, champ, filtres) : null,
    grille, vide,
  ];
}
// la signature de la chaîne : le verset dont chaque mot s'allume en or, comme le mot dit dans les vidéos (une fois)
const VERSET = ['Ta', 'parole', 'est', 'une', 'lampe', 'à', 'mes', 'pieds'], ALLUME = 'lampe';
function verset() {
  return h('figure', { class: 'verset-lampe' },
    h('blockquote', {}, '« ', VERSET.map((m, i) => h('span', { class: m === ALLUME ? 'cle' : '', style: { '--i': i } }, m)).flatMap((x, i) => i ? [' ', x] : [x]), ' »'),
    h('figcaption', {}, 'Psaume 119:105'));
}
// ce que les vidéos ont déjà fait, dit comme la charte le compte : des personnes qui ont entendu parler de Lui
function mission(l) {
  const vues = l.reduce((n, v) => n + (v.chiffres?.vues || 0), 0), vies = l.reduce((n, v) => n + (v.chiffres?.vies || 0), 0);
  if (!vues) return ['Une vidéo vue 200 fois, ce sont 200 personnes qui ont entendu parler de Lui.'];
  return [h('strong', {}, nombreFr(vues)), ` ${vues > 1 ? 'personnes ont' : 'personne a'} entendu parler de Lui grâce à tes vidéos`, vies ? `, et ${pluriel(vies, 'vie a été touchée', 'vies ont été touchées')}. ` : '. ', h('a', { href: '#analyse' }, "Voir ce qu'elles ont fait")];
}
// où en est une vidéo : à finir (pas de MP4 à jour, ou des notes pour Claude), prête à poster, publiée
function dans(v, filtre) {
  const publiee = !!v.publication?.date, prete = !v.erreur && v.plans && v.videos[0]?.a_jour && !v.notes;
  return filtre === 'tout' || (filtre === 'publiees' ? publiee : filtre === 'pretes' ? prete && !publiee : !prete && !publiee);
}
function carte(v, ouvrir, recharger) {
  const image = v.couverture ? media(v.nom, 'rendu/couverture.png', Math.round(v.couverture)) : v.images.length ? media(v.nom, 'apercu/' + v.images[Math.min(1, v.images.length - 1)], Math.round(v.modifie)) : null;
  return h('li', { class: 'avec-menu' },
    h('a', { class: 'arche', href: `#/${v.nom}` }, h('span', { class: 'fenetre' }, image ? h('img', { src: image, alt: '', loading: 'lazy' }) : null), h('span', { class: 'titre' }, v.titre), h('span', { class: 'aide' }, v.erreur ? 'À corriger : elle ne se lit pas' : resume(v)), h('span', { class: 'ou-en' + (v.publication?.date ? ' publiee' : '') }, ouEn(v))),
    menu(`Actions pour « ${v.titre} »`, [
      ['Ouvrir', () => ouvrir(v.nom), { icone: 'crayon' }],
      ['Dupliquer', async () => { try { const r = await envoyer(`video/${v.nom}/dupliquer`); avis(`Copie créée : ${r.nom}`, { action: ['L\'ouvrir', () => ouvrir(r.nom)] }); recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { icone: 'copier' }],
      ['Mettre à la corbeille', () => supprimer(v, recharger), { icone: 'corbeille', danger: true }],
    ]));
}
const resume = (v) => v.plans ? `${DOSAGE[v.dosage] || 'Récit'}, ${Math.round(v.duree || 0)} secondes${v.passage ? `, ${v.passage}` : ''}` : 'Pas encore écrite';
function ouEn(v) {
  const p = v.publication;
  if (v.claude?.etat === 'travaille') return v.plans ? 'Claude y travaille…' : "Claude l'écrit…";
  if (v.claude?.etat === 'pause') return v.claude.reprise ? `Claude en pause, reprend ${heureFr(v.claude.reprise)}` : 'Claude en pause : à reprendre';
  if (p?.date) return `Publiée le ${new Date(p.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}${v.chiffres?.vues ? `, ${nombreFr(v.chiffres.vues)} vues` : ''}`;
  if (!v.plans) return 'À écrire';
  if (v.notes) return pluriel(v.notes, 'note pour Claude', 'notes pour Claude');
  const m = v.videos[0];
  if (m) return m.a_jour ? 'MP4 prêt' : 'MP4 à refaire';
  return v.voix?.a_jour ? 'Voix enregistrée' : 'À mettre en voix';
}
async function supprimer(v, recharger) {
  if (!await confirmer(`Mettre « ${v.titre} » à la corbeille ?`, 'Elle disparaît de la liste avec sa voix et ses rendus. Tu pourras la remettre depuis la corbeille tant qu\'elle n\'est pas vidée.', 'Mettre à la corbeille', { danger: true })) return;
  try {
    const r = await envoyer(`video/${v.nom}/supprimer`);
    avis(`« ${v.titre} » est dans la corbeille`, { action: ['Annuler', async () => { await envoyer('corbeille/remettre', { cle: r.corbeille }); recharger(); }], duree: 9000 });
    recharger();
  } catch (e) { avis(e.message, { genre: 'erreur' }); }
}

// ------------------------------------------------------------------ la corbeille
async function corbeille(recharger) {
  const corps = h('div', { class: 'corbeille' });
  const montre = async () => {
    const l = await lire('corbeille');
    corps.replaceChildren(l.length ? h('ul', { class: 'versions' }, l.map(x => h('li', {}, h('span', {}, h('strong', {}, x.titre), h('span', { class: 'aide' }, ` mise à la corbeille le ${dateFr(x.quand, { dateStyle: 'long', timeStyle: 'short' })}`)), bouton('Remettre', async () => { try { const r = await envoyer('corbeille/remettre', { cle: x.cle }); avis(`« ${x.titre} » est revenue${r.nom !== x.nom ? ` (sous le nom ${r.nom})` : ''}`); await montre(); recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); } })))) : h('p', { class: 'aide' }, 'La corbeille est vide.'),
      l.length ? h('div', { class: 'actions' }, bouton('Vider la corbeille', async () => { if (await confirmer('Vider la corbeille ?', `${pluriel(l.length, 'vidéo sera effacée', 'vidéos seront effacées')} pour de bon, avec leurs voix et leurs rendus. On ne pourra plus les remettre.`, 'Vider pour de bon', { danger: true })) { await envoyer('corbeille/vider'); await montre(); } }, { classe: 'danger' })) : '');
  };
  await montre();
  dialogue('Corbeille', corps, {});
}

// ------------------------------------------------------------------ les idées : celles que Claude trouve, et le carnet
// « Me proposer des idées » lance Claude (sur le forfait d'Alexis) : il regarde ce qui est fait, le calendrier, ce dont les
// gens parlent ; chaque passage est vérifié dans la Segond avant d'arriver ici. Garder → le carnet ; Pas pour moi → Claude
// ne proposera plus rien d'approchant ; En faire une vidéo → la vidéo et la phrase pour Claude.
const SUIVI_IDEES = 1500;                       // ms
const premiere = (x) => x.premiere_phrase ? ` Première phrase : “${x.premiere_phrase}”.` : '';
const ideeComplete = (x) => `${x.situation} Verset clé : ${x.cle || x.passage}.${premiere(x)}${x.bascule ? ` Ce qui fait basculer : ${x.bascule}` : ''}`;
function carnet(etat, ouvrir, recharger) {
  const corps = h('div', { class: 'carnet' }), neuve = { texte: '', dosage: 'vie', passage: '' }, cherche = { theme: '' };
  let props = { lots: [] }, recherche = null, minuterie = null, ouverte = true;
  const ecrire = async (idees) => { try { etat.idees = await envoyer('idees', { idees }); montre(); recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); } };
  const charger = async () => { try { props = await lire('propositions'); } catch (e) { avis(e.message, { genre: 'erreur' }); } montre(); };
  const agir = async (route, x, quoi) => { try { props = await envoyer(`propositions/${route}`, { id: x.id, utilisee: route === 'utilisee' }); if (route === 'garder') etat.idees = await lire('idees'); if (quoi) avis(quoi); montre(); recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); } };
  async function suivre() {
    clearTimeout(minuterie);
    if (!ouverte) return;
    let t;
    try { t = await lire('travail'); } catch { minuterie = setTimeout(suivre, SUIVI_IDEES); return; }
    if (t.quoi !== 'idees') { if (recherche) { recherche = null; etatRecherche(); } return; }
    recherche = { fini: t.fini, ligne: (t.lignes || []).filter(x => x.trim()).pop() || 'Je commence…', erreurs: t.fini && t.code ? (t.lignes || []).slice(-3) : [], depuis: Math.round(t.ecoule || 0) };
    etatRecherche();                               // (seule la ligne d'état bouge : ce qu'on tape à côté reste)
    if (!t.fini) { minuterie = setTimeout(suivre, SUIVI_IDEES); return; }
    if (!t.code && !t.arrete) { avis('Les idées sont prêtes'); recherche = null; await charger(); }
  }
  const lancer = async () => {
    try { await envoyer('travail', { quoi: 'idees', options: { theme: cherche.theme } }); recherche = { fini: false, ligne: 'Je commence…', erreurs: [], depuis: 0 }; etatRecherche(); suivre(); } catch (e) { avis(e.message, { genre: 'erreur' }); }
  };
  const zone = h('div', { class: 'zone-recherche' });
  const etatRecherche = () => zone.replaceChildren(
    recherche && !recherche.fini
      ? h('p', { class: 'en-recherche', role: 'status' }, h('span', { class: 'roue' }), h('span', {}, `${recherche.ligne} (${recherche.depuis} s)`))
      : h('div', { class: 'actions gauche' }, bouton(props.lots.length ? "D'autres idées" : 'Me proposer des idées', lancer, { classe: 'or', icone: 'idee' }),
        h('p', { class: 'aide' }, 'Claude regarde ce que tu as déjà fait, le calendrier (Avent, Noël, Carême…), ce dont les gens parlent en ce moment, et vérifie chaque passage dans la Bible. 2 à 4 minutes, sur ton forfait Claude.')),
    recherche?.erreurs?.length ? h('ul', { class: 'points' }, recherche.erreurs.map(l => h('li', { class: 'erreur' }, icone('alerte'), h('span', {}, l)))) : '');
  const proposee = (x) => h('li', { class: 'proposition' },
    h('div', { class: 'tete' }, h('span', { class: 'dosage ' + x.dosage }, DOSAGE[x.dosage] || x.dosage), h('h3', {}, x.titre)),
    h('p', {}, x.situation),
    x.premiere_phrase ? h('p', { class: 'premiere' }, `“${x.premiere_phrase}”`) : '',
    h('p', { class: 'passage' }, h('strong', {}, x.passage), x.cle && x.cle !== x.passage ? `, verset clé : ${x.cle}` : ''),
    x.cle_texte ? h('blockquote', { class: 'verset-cle' }, `« ${x.cle_texte} »`) : '',
    x.bascule ? h('p', { class: 'aide' }, `Ce qui fait basculer : ${x.bascule}`) : '',
    x.pourquoi ? h('p', { class: 'aide' }, `Pourquoi maintenant : ${x.pourquoi} `, x.source ? h('a', { href: x.source, target: '_blank', rel: 'noopener noreferrer' }, 'source') : '') : '',
    h('div', { class: 'actions gauche' },
      bouton('En faire une vidéo', () => { d.fermer(); nouvelle(etat.l, null, ouvrir, { titre: x.titre, dosage: x.dosage, passage: x.passage, texte: ideeComplete(x) }, () => agir('utilisee', x)); }, { classe: 'or' }),
      bouton('Garder', () => agir('garder', x, 'Gardée dans ton carnet'), { icone: 'plus' }),
      bouton('Pas pour moi', () => agir('ecarter', x, 'Écartée : Claude ne proposera plus rien d\'approchant'), { classe: 'discret' })));
  const montre = () => { etatRecherche(); corps.replaceChildren(
    h('section', { class: 'trouver' },
      h('h3', {}, 'Des idées trouvées pour toi'),
      long("Ce qui t'inspire (facultatif)", cherche.theme, v => { cherche.theme = v; }, { lignes: 2, exemple: 'Un commentaire reçu, une situation vue autour de toi, une envie, un passage…', vif: v => { cherche.theme = v; } }),
      zone,
      ...props.lots.map((lot, k) => k === 0
        ? h('ul', { class: 'propositions' }, lot.idees.map(proposee))
        : h('details', { class: 'plus' }, h('summary', {}, `Proposées le ${dateFr(lot.quand, { dateStyle: 'long', timeStyle: 'short' })} (${lot.idees.length})`), h('ul', { class: 'propositions' }, lot.idees.map(proposee))))),
    h('section', { class: 'mes-idees' },
      h('h3', {}, 'Mon carnet'),
      h('div', { class: 'nouvelle-idee' }, long('Une idée à moi', '', v => { neuve.texte = v; }, { lignes: 2, exemple: 'Quelqu\'un qui n\'ose plus prier après une rechute…' }),
        h('div', { class: 'deux' }, choix('Dosage', neuve.dosage, DOSAGES, v => { neuve.dosage = v; }), texte('Passage (si tu sais)', '', v => { neuve.passage = v; }, { exemple: 'Luc 15' })),
        h('div', { class: 'actions' }, bouton('Garder l\'idée', () => { if (!neuve.texte.trim()) { avis('Écris l\'idée d\'abord'); return; } ecrire([{ texte: neuve.texte, dosage: neuve.dosage, passage: neuve.passage, quand: Date.now() / 1000 }, ...etat.idees]); neuve.texte = neuve.passage = ''; }, { icone: 'plus' }))),
      etat.idees.length ? h('ul', { class: 'idees' }, etat.idees.map(x => h('li', {}, h('p', {}, x.texte), h('p', { class: 'aide' }, [DOSAGE[x.dosage], x.passage, dateFr(x.quand)].filter(Boolean).join(' · ')),
        h('div', { class: 'actions gauche' }, bouton('En faire une vidéo', () => { d.fermer(); nouvelle(etat.l, null, ouvrir, x, () => ecrire(etat.idees.filter(y => y.id !== x.id))); }, { classe: 'or' }), bouton('Effacer', () => ecrire(etat.idees.filter(y => y.id !== x.id)), { icone: 'corbeille', classe: 'discret' }))))) : h('p', { class: 'aide' }, "Rien de gardé pour l'instant."))); };
  montre();
  const d = dialogue('Idées de vidéos', corps, { classe: 'large', ferme: () => { ouverte = false; clearTimeout(minuterie); } });
  charger();
  suivre();                                        // (une recherche déjà lancée : on la retrouve)
}

// ------------------------------------------------------------------ l'état de l'outil (python vf.py docteur)
async function installation() {
  const corps = h('div', {}, h('p', { class: 'aide' }, 'Je regarde ce qui est installé…'));
  dialogue("État de l'outil", corps, {});
  try {
    const r = await lire('installation');
    const MARQUE = { ok: '✓', manque: '✗', option: '·' };
    corps.replaceChildren(h('p', {}, r.pret ? 'Tout ce qu\'il faut est installé.' : 'Il manque quelque chose : suis l\'indication en face, ou demande à Claude.'),
      h('ul', { class: 'installation' }, r.lignes.map(x => h('li', { class: x.etat }, h('span', { class: 'marque', 'aria-hidden': 'true' }, MARQUE[x.etat]), h('span', {}, x.texte)))));
  } catch (e) { corps.replaceChildren(h('p', { class: 'aide' }, e.message)); }
}

// ------------------------------------------------------------------ une nouvelle vidéo (d'une idée, peut-être)
export function nouvelle(l, troisieme, ouvrir, idee = null, faite = null, versIdees = null) {
  const n = Math.max(0, ...l.map(v => Number((v.nom.match(/^v(\d+)/) || [])[1]) || 0)) + 1;
  const etat = { titre: idee?.titre || '', passage: idee?.passage || '', dosage: idee?.dosage || ['recit', 'vie', 'question'].find(d => d !== troisieme && d !== l[0]?.dosage) || 'recit', idee: idee?.texte || '' };
  const nom = () => `v${String(n).padStart(2, '0')}` + (slug(etat.titre) ? '-' + slug(etat.titre) : ''), demande = h('p', { class: 'demande' }), maj = () => { demande.textContent = phraseEcrire(nom(), etat); };
  // créer ; et, si on le veut, Claude l'écrit aussitôt (la vidéo s'ouvre sur son panneau : on le regarde faire)
  const creer = async (parClaude) => {
    let r;
    try { r = await envoyer('videos', { nom: nom(), titre: etat.titre, passage: etat.passage, dosage: etat.dosage }); } catch (e) { avis(e.message, { genre: 'erreur' }); return; }
    if (parClaude) {
      try { await envoyer(`video/${r.nom}/claude`, { texte: phraseEcrire(r.nom, etat), mode: 'ecrire' }); ouvrirEnArrivant(r.nom); } catch (e) { avis(`La vidéo est créée, mais Claude n'a pas pu commencer : ${e.message}`, { genre: 'erreur' }); }
    }
    d.fermer();
    await faite?.();
    ouvrir(r.nom);
  };
  const d = dialogue('Nouvelle vidéo', [
    idee ? h('blockquote', { class: 'idee' }, idee.texte) : null,
    !idee && versIdees ? h('p', { class: 'aide' }, "Pas encore d'idée ? ", h('button', { type: 'button', class: 'lien', onclick: () => { d.fermer(); versIdees(); } }, "Laisse Claude t'en proposer")) : '',
    texte('Titre', etat.titre, v => { etat.titre = v.trim(); maj(); }, { exemple: 'Quand tu as tout raté' }),
    choix('Dosage', etat.dosage, DOSAGES, v => { etat.dosage = v; maj(); }, { aide: 'Jamais trois fois le même de suite.' }),
    texte('Passage (si tu sais déjà)', etat.passage, v => { etat.passage = v.trim(); maj(); }, { exemple: 'Jean 21:1-19' }),
    h('div', { class: 'actions empile' }, bouton("Créer et laisser Claude l'écrire", () => creer(true), { classe: 'or' }),
      h('p', { class: 'aide' }, `Claude écrit tout (le script, les personnages, les lieux, la mise en scène) et vérifie chaque citation dans la Bible ; tu le regardes faire, puis tu corriges avec lui. ${DUREE_ECRITURE}, sur ton forfait Claude.`),
      bouton("Créer, je l'écris moi-même", () => creer(false), { classe: 'discret' })),
    h('details', { class: 'plus' }, h('summary', {}, 'Ou la demander dans ta conversation avec Claude'), h('div', { class: 'a-claude' }, demande, bouton('Copier la phrase', () => copier(demande.textContent, 'La phrase pour Claude'), { icone: 'copier' }))),
  ], { classe: 'petit' });
  maj();
}
const DUREE_ECRITURE = 'Compte 20 à 30 minutes';      // (mesuré le 27/11 : 25 min pour 20 plans, images regardées comprises)
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').filter(m => !['quand', 'tu', 'te', 'de', 'la', 'le', 'les', 'un', 'une', 'et', 'a', 'as', 'est', 'ta', 'ton', 'tes'].includes(m)).slice(0, 3).join('-');
