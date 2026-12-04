// La page Analyse : ce que les vidéos publiées ont fait — les vies touchées d'abord, l'attention ensuite, jamais les vues
// seules (references/audit.md). Pour chaque vidéo, ses chiffres TikTok et Instagram, à noter ou à faire lire sur une capture
// par Claude ; puis Claude relit les vidéos (il en connaît le texte : il les a écrites) et en tire des leçons qu'un clic met
// dans la charte. Les chiffres vivent à part de la vidéo (publication.json) : les noter ne touche jamais au MP4.
import { lire, envoyer, envoyerFichier, media } from './api.js';
import { h, bouton, icone, avis, dialogue, texte, long, nombre, pluriel, nombreFr, dateFr } from './ui.js';
import { entete } from './entete.js';
import { nouvelle } from './accueil.js';
import { DOSAGES } from './catalogue.js';

const DOSAGE = Object.fromEntries(DOSAGES);
const SUIVI = 1500;                                  // ms entre deux regards sur une analyse en cours
const DUREE_ANALYSE = '1 à 3 minutes, sur ton forfait Claude';
const aujourdhui = () => new Date().toLocaleDateString('sv-SE');      // AAAA-MM-JJ, à l'heure d'ici
const jour = (iso, o = { day: 'numeric', month: 'long' }) => new Date(iso + 'T12:00').toLocaleDateString('fr-FR', o);
const pourcent = (x) => (x === null || x === undefined ? '—' : `${String(x).replace('.', ',')} %`);
const publiees = (l) => l.filter(v => v.publication?.date).sort((a, b) => a.publication.date.localeCompare(b.publication.date));
const aPublier = (l) => l.filter(v => !v.publication?.date && v.videos?.[0]?.a_jour && !/brouillon/.test(v.videos[0].fichier));
const imageDe = (v) => v.couverture ? media(v.nom, 'rendu/couverture.png', Math.round(v.couverture)) : v.images?.length ? media(v.nom, 'apercu/' + v.images[Math.min(1, v.images.length - 1)], Math.round(v.modifie)) : null;

export async function page(ouvrirNom) {
  const racine = h('main', { class: 'accueil page-analyse' }), etat = { l: [], d: { analyses: [], champs: null }, travail: null };
  let minuterie = null;
  const agir = { fiche: (v) => fiche(v, etat, agir), analyser: (nom) => analyser(nom), recharger: () => recharger() };
  const recharger = async () => { [etat.l, etat.d] = await Promise.all([lire('videos'), lire('analyses')]); dessiner(); };
  const dessiner = () => racine.replaceChildren(entete('analyse'), ...contenu(etat, agir));
  async function suivre() {
    clearTimeout(minuterie);
    if (!racine.isConnected) return;
    let t;
    try { t = await lire('travail'); } catch { minuterie = setTimeout(suivre, SUIVI); return; }
    if (t.quoi !== 'analyser') { if (etat.travail) { etat.travail = null; dessiner(); } return; }
    const avant = etat.travail;
    etat.travail = { fini: t.fini, ligne: (t.lignes || []).filter(x => x.trim()).pop() || 'Je commence…', erreur: t.fini && t.code && !t.arrete ? (t.lignes || []).slice(-2).join(' ') : '', depuis: Math.round(t.ecoule || 0) };
    if (!t.fini) { majTravail(racine, etat.travail) || dessiner(); minuterie = setTimeout(suivre, SUIVI); return; }
    if (avant && !avant.fini && !t.code) { avis('Claude a fini son analyse'); etat.travail = null; }
    await recharger();
  }
  async function analyser(nom = null) {
    try { await envoyer('travail', { quoi: 'analyser', options: nom ? { video: nom } : {} }); } catch (e) { avis(e.message, { genre: 'erreur' }); return; }
    etat.travail = { fini: false, ligne: 'Je commence…', erreur: '', depuis: 0 };
    dessiner();
    racine.querySelector('.retient')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    suivre();
  }
  await recharger();
  suivre();                                          // (une analyse lancée avant : on la retrouve)
  const v = ouvrirNom && etat.l.find(x => x.nom === ouvrirNom);
  if (v) setTimeout(() => agir.fiche(v));
  return racine;
}
// pendant l'analyse, seule la ligne d'état bouge (le reste de la page ne se redessine pas)
function majTravail(racine, t) {
  const el = racine.querySelector('.en-recherche span:last-child');
  if (!el) return false;
  el.textContent = `${t.ligne} (${t.depuis} s)`;
  return true;
}

function contenu(etat, agir) {
  const pub = publiees(etat.l), prets = aPublier(etat.l), derniere = etat.d.analyses[0];
  return [
    h('header', { class: 'titre-page' }, h('h1', {}, 'Analyse'), h('p', {}, 'Ce que tes vidéos publiées ont fait, et ce qu\'on en retient pour les prochaines.')),
    pub.length ? bilan(pub) : h('section', { class: 'vide-analyse' }, h('p', {}, 'Rien de publié pour l\'instant.'), h('p', { class: 'aide' }, 'Quand une vidéo est en ligne, dis-le ici (« Je l\'ai publiée »), puis note ses chiffres ou montre une capture d\'écran à Claude. Il te dira ce qui touche les gens.')),
    pub.length ? retient(etat, derniere, agir) : null,
    pub.length || prets.length ? tableau(pub, prets, derniere, agir) : null,
    pub.length > 1 ? graphiques(pub) : null,
  ].filter(Boolean);
}

// ------------------------------------------------------------------ le bilan : des personnes, puis ce qu'elles ont fait
function bilan(pub) {
  const somme = (k) => pub.reduce((n, v) => n + (v.chiffres?.[k] || 0), 0), vues = somme('vues'), inter = somme('interactions'), vies = somme('vies');
  const bout = pub.filter(v => v.chiffres?.jusqu_au_bout !== null && v.chiffres?.jusqu_au_bout !== undefined);
  const poids = bout.reduce((n, v) => n + (v.chiffres.vues || 0), 0);
  const moyenne = bout.length ? Math.round(10 * (poids ? bout.reduce((n, v) => n + v.chiffres.jusqu_au_bout * (v.chiffres.vues || 0), 0) / poids : bout.reduce((n, v) => n + v.chiffres.jusqu_au_bout, 0) / bout.length)) / 10 : null;
  return h('section', { class: 'bilan', 'aria-label': 'Le bilan' },
    h('p', { class: 'grand-nombre' }, h('strong', {}, nombreFr(vues)), h('span', {}, `${vues > 1 ? 'personnes ont' : 'personne a'} entendu parler de Lui`)),
    h('dl', { class: 'trois' },
      h('div', { class: 'vies' }, h('dt', {}, 'Vies touchées'), h('dd', {}, String(vies)), h('p', { class: 'aide' }, 'Commentaires de foi, demandes de prière, messages')),
      h('div', {}, h('dt', {}, 'Regardent jusqu\'au bout'), h('dd', {}, pourcent(moyenne)), h('p', { class: 'aide' }, 'En moyenne, selon les vues')),
      h('div', {}, h('dt', {}, 'Réagissent'), h('dd', {}, pourcent(vues ? Math.round(1000 * inter / vues) / 10 : null)), h('p', { class: 'aide' }, 'J\'aime, commentaires, partages, enregistrements'))),
    h('p', { class: 'aide' }, `${pluriel(pub.length, 'vidéo publiée', 'vidéos publiées')}. Derrière chaque vue, une personne ; ce qui compte le plus, ce sont les vies touchées, puis l'attention (qui reste jusqu'au bout).`));
}

// ------------------------------------------------------------------ ce que Claude en retient
function retient(etat, a, agir) {
  const t = etat.travail, enCours = t && !t.fini;
  const lancer = enCours
    ? h('p', { class: 'en-recherche', role: 'status' }, h('span', { class: 'roue' }), h('span', {}, `${t.ligne} (${t.depuis} s)`))
    : h('div', { class: 'actions gauche' }, bouton(a ? 'Refaire l\'analyse' : 'Demander à Claude', () => agir.analyser(), { classe: a ? '' : 'or', icone: 'idee' }), h('p', { class: 'aide' }, `Il relit chaque vidéo (son texte, ses chiffres, ce qu'en disent les gens). ${DUREE_ANALYSE}.`));
  return h('section', { class: 'retient' },
    h('h2', {}, 'Ce que Claude en retient'),
    t?.erreur ? h('p', { class: 'aide alerte' }, t.erreur) : null,
    a ? carteAnalyse(a, agir) : h('p', { class: 'aide' }, 'Pas encore d\'analyse. Note les chiffres d\'au moins une vidéo, puis demande à Claude.'),
    lancer,
    etat.d.analyses.length > 1 ? h('details', { class: 'plus' }, h('summary', {}, `Les analyses d'avant (${etat.d.analyses.length - 1})`), etat.d.analyses.slice(1).map(x => carteAnalyse(x, agir, true))) : null);
}
function carteAnalyse(a, agir, ancienne = false) {
  const liste = (titre, l, classe) => l.length ? h('div', { class: classe }, h('h3', {}, titre), h('ul', {}, l.map(x => h('li', {}, x)))) : null;
  return h('article', { class: 'analyse' + (ancienne ? ' ancienne' : '') },
    h('p', { class: 'date-analyse' }, `${dateFr(a.quand, { dateStyle: 'long' })}, sur ${pluriel(a.nb_videos, 'vidéo', 'vidéos')}${a.video ? ` (surtout ${a.video})` : ''}`),
    h('p', { class: 'resume' }, a.resume),
    h('div', { class: 'deux-listes' }, liste('Ce qui marche', a.forces, 'forces'), liste('Ce qui coince', a.faiblesses, 'faiblesses')),
    a.lecons.length ? h('div', { class: 'lecons' }, h('h3', {}, 'Les leçons pour les prochaines vidéos'), h('ol', {}, a.lecons.map((x, k) => h('li', {}, h('span', {}, x.texte),
      x.ajoutee ? h('span', { class: 'dans-charte' }, icone('ok'), 'Dans la charte')
        : bouton('Ajouter à la charte', async () => { try { await envoyer('analyses/lecon', { id: a.id, lecon: k }); avis('Ajoutée à la charte : Claude la suivra pour les prochaines vidéos'); agir.recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { classe: 'discret', icone: 'plus' }))))) : null,
    a.prochaine ? h('div', { class: 'idee-suivante' }, h('h3', {}, 'Une idée pour la suivante'), h('p', {}, a.prochaine),
      bouton('En faire une vidéo', async () => { const l = await lire('videos'); nouvelle(l, null, v => { location.hash = '#/' + v; }, { titre: '', dosage: '', passage: '', texte: a.prochaine }); }, { classe: ancienne ? 'discret' : 'or' })) : null);
}

// ------------------------------------------------------------------ vidéo par vidéo
function tableau(pub, prets, a, agir) {
  const ligne = (v) => {
    const c = v.chiffres || {}, img = imageDe(v), mot = a?.par_video?.[v.nom];
    return h('tr', {},
      h('th', { scope: 'row' }, h('div', { class: 'qui' }, h('span', { class: 'mini-arche' }, img ? h('img', { src: img, alt: '', loading: 'lazy' }) : null),
        h('div', {}, h('a', { href: `#/${v.nom}` }, v.titre), h('p', { class: 'aide' }, [DOSAGE[v.dosage], v.passage].filter(Boolean).join(', ')), mot ? h('p', { class: 'mot-claude' }, mot) : null))),
      h('td', {}, jour(v.publication.date), h('span', { class: 'aide' }, c.age !== null && c.age !== undefined ? (c.age > 1 ? `il y a ${c.age} jours` : c.age === 1 ? 'hier' : "aujourd'hui") : '')),
      h('td', { class: 'nb' }, c.vues ? nombreFr(c.vues) : '—'), h('td', { class: 'nb' }, pourcent(c.jusqu_au_bout)), h('td', { class: 'nb' }, pourcent(c.taux)),
      h('td', { class: 'nb vies' }, c.vies ? String(c.vies) : '—'),
      h('td', {}, bouton(c.vues ? 'Ses chiffres' : 'Noter ses chiffres', () => agir.fiche(v), { classe: c.vues ? 'discret' : 'or', icone: 'crayon' })));
  };
  return h('section', { class: 'par-video' },
    h('h2', {}, 'Vidéo par vidéo'),
    pub.length ? h('div', { class: 'defile-x' }, h('table', { class: 'chiffres-videos' },
      h('thead', {}, h('tr', {}, ['Vidéo', 'Publiée', 'Vues', 'Jusqu\'au bout', 'Réagissent', 'Vies touchées', ''].map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, [...pub].reverse().map(ligne)))) : null,
    prets.length ? h('div', { class: 'a-publier' }, h('h3', {}, 'Prêtes, pas encore publiées'), h('ul', {}, prets.map(v => h('li', {}, h('span', {}, v.titre),
      bouton('Je l\'ai publiée', async () => { try { await envoyer(`video/${v.nom}/publication`, { date: aujourdhui() }); await agir.recharger(); const w = (await lire('videos')).find(x => x.nom === v.nom); if (w) agir.fiche(w); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { icone: 'ok' }))))) : null);
}

// ------------------------------------------------------------------ deux graphiques : une mesure chacun, jamais deux échelles
function graphiques(pub) {
  return h('section', { class: 'graphiques' }, h('h2', {}, 'D\'une vidéo à l\'autre'),
    h('div', { class: 'deux-graphiques' },
      barres('Vues', pub.map(v => [v.titre, v.chiffres?.vues || 0, v.publication.date]), (x) => nombreFr(x)),
      barres('Regardée jusqu\'au bout', pub.map(v => [v.titre, v.chiffres?.jusqu_au_bout ?? null, v.publication.date]), pourcent, 100)));
}
const HAUT = 150, LARGE = 34, ECART = 12, PAS_ETIQUETTE = 8, MARGE_ECHELLE = 64;      // px : hauteur du tracé, d'une barre, entre deux barres ; la place du haut de l'échelle
function barres(titre, l, montre, max = null) {
  const haut = Math.max(max || 0, ...l.map(([, x]) => x || 0)) || 1, largeur = l.length * (LARGE + ECART);
  const svg = `<svg viewBox="0 ${-PAS_ETIQUETTE} ${largeur + MARGE_ECHELLE} ${HAUT + 2 * PAS_ETIQUETTE}" width="${largeur + MARGE_ECHELLE}" height="${HAUT + 2 * PAS_ETIQUETTE}">
<line x1="0" x2="${largeur}" y1="0" y2="0" class="echelle"/><line x1="0" x2="${largeur}" y1="${HAUT}" y2="${HAUT}" class="base"/>${l.map(([, x], i) => {
    const hb = x === null ? 0 : Math.max(2, HAUT * x / haut), xb = i * (LARGE + ECART) + ECART / 2;
    return `<g class="barre-v" tabindex="0" data-i="${i}"><rect class="cible" x="${xb - ECART / 2}" y="0" width="${LARGE + ECART}" height="${HAUT}"/>${x === null ? `<line class="manque" x1="${xb + 4}" x2="${xb + LARGE - 4}" y1="${HAUT - 1}" y2="${HAUT - 1}"/>` : `<path d="M${xb} ${HAUT}V${HAUT - hb + 4}a4 4 0 0 1 4-4h${LARGE - 8}a4 4 0 0 1 4 4V${HAUT}Z"/>`}</g>`;
  }).join('')}</svg>`;
  const zone = h('div', { class: 'trace' }), info = h('p', { class: 'info-barre', role: 'status' });
  zone.innerHTML = svg;                              // (du dessin fabriqué ici, jamais un texte venu d'ailleurs : titres et nombres passent par info)
  const echelle = document.createElementNS('http://www.w3.org/2000/svg', 'text');      // le haut de l'échelle, en texte (jamais du HTML)
  Object.entries({ x: largeur + 6, y: 4, class: 'valeur-echelle' }).forEach(([k, x]) => echelle.setAttribute(k, x));
  echelle.textContent = montre(haut);
  zone.querySelector('svg').append(echelle);
  const montrer = (i) => { const [t, x, d] = l[i]; info.textContent = `${t} (${jour(d)}) : ${x === null ? 'pas noté' : montre(x)}`; };
  zone.querySelectorAll('.barre-v').forEach(g => { const i = Number(g.dataset.i); g.addEventListener('pointerenter', () => montrer(i)); g.addEventListener('focus', () => montrer(i)); });
  montrer(l.length - 1);
  return h('figure', { class: 'graphique' }, h('figcaption', {}, titre, h('span', { class: 'aide' }, ' — de la plus ancienne à la plus récente')), zone, info);
}

// ------------------------------------------------------------------ les chiffres d'une vidéo (TikTok, Instagram, les vies touchées)
function fiche(v, etat, agir) {
  const champs = etat.d.champs, nom = v.nom;
  let p = v.publication || { plateformes: {}, vies: {} };
  const noter = async (corps, quoi) => {
    try { p = await envoyer(`video/${nom}/publication`, corps); enregistre.textContent = `${quoi} : enregistré`; agir.recharger(); } catch (e) { avis(e.message, { genre: 'erreur' }); }
  };
  const enregistre = h('p', { class: 'aide enregistre-fiche', role: 'status' }, 'Tout s\'enregistre tout seul.');
  const bloc = ([cle, nomP]) => {
    const x = p.plateformes[cle] || {}, grille = h('div', { class: 'chiffres' });
    const remplir = (y) => grille.replaceChildren(...champs.chiffres.map(c => nombre(c.nom, y[c.cle], val => noter({ plateforme: cle, chiffres: { [c.cle]: val ?? null } }, c.nom), { min: 0, max: c.max ?? undefined, pas: c.decimal ? .1 : 1 })));
    remplir(x);
    return h('fieldset', { class: 'plateforme' }, h('legend', {}, nomP),
      h('div', { class: 'deux' }, texte('Lien', x.lien, val => noter({ plateforme: cle, lien: val || null }, 'Le lien'), { exemple: 'https://…' }),
        h('div', { class: 'champ' }, h('label', { for: `date-${cle}` }, 'Publiée le'), h('input', { type: 'date', id: `date-${cle}`, value: x.date || '', onchange: e => noter({ plateforme: cle, date_plateforme: e.target.value || null }, 'La date') }))),
      capture(nom, cle, nomP, (r) => { p = r.publication; remplir(p.plateformes[cle] || {}); grille.querySelectorAll('input').forEach((el, i) => el.classList.toggle('lu', r.lus.includes(champs.chiffres[i].cle))); agir.recharger(); }),
      grille);
  };
  const vies = h('fieldset', { class: 'vies-touchees' }, h('legend', {}, 'Les vies touchées'), h('p', { class: 'aide' }, 'Ce qui compte d\'abord : les commentaires de foi (« je veux le connaître », « prie pour moi »), les demandes de prière, les messages reçus.'),
    h('div', { class: 'chiffres' }, champs.vies.map(([cle, nomV]) => nombre(nomV, p.vies[cle], val => noter({ vies: { [cle]: val ?? null } }, nomV), { min: 0 }))));
  const d = dialogue(`Les chiffres de « ${v.titre} »`, [
    h('div', { class: 'tete-fiche' }, h('div', { class: 'champ' }, h('label', { for: 'date-pub' }, 'Publiée le'), h('input', { type: 'date', id: 'date-pub', value: p.date || '', onchange: e => noter({ date: e.target.value || null }, 'La date') })), enregistre),
    h('div', { class: 'deux-plateformes' }, champs.plateformes.map(bloc)),
    vies,
    long('Ce que disent les gens', p.paroles, val => noter({ paroles: val }, 'Les commentaires'), { lignes: 3, exemple: 'Colle ici les commentaires qui t\'ont marqué : Claude les lira.' }),
    long('Ce que j\'en retiens', p.lecon, val => noter({ lecon: val }, 'Ta leçon'), { lignes: 2, exemple: 'Les 3 premières secondes ont retenu les gens ; la fin était trop longue…' }),
    h('div', { class: 'actions' }, bouton('Analyser cette vidéo avec Claude', () => { d.fermer(); agir.analyser(nom); }, { icone: 'idee' }), bouton('Fermer', () => d.fermer(), { classe: 'or' })),
  ], { classe: 'tres-large' });
}

// une capture d'écran des statistiques : choisie, glissée ou collée (Ctrl+V) ; Claude y lit les chiffres
function capture(nom, cle, nomP, fait) {
  const statut = h('span', { class: 'aide' }, 'ou glisse-la ici, ou colle-la (Ctrl+V)');
  const fichier = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: e => { lireImage(e.target.files[0]); e.target.value = ''; } });
  let occupe = false;
  async function lireImage(f) {
    if (!f || occupe) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { avis('Une capture d\'écran (PNG, JPEG ou WebP)', { genre: 'erreur' }); return; }
    occupe = true;
    zone.classList.add('lit');
    statut.textContent = 'Claude lit ta capture… (une minute environ)';
    try {
      const r = await envoyerFichier(`video/${nom}/capture/${cle}`, f);
      avis(`Claude a lu ${pluriel(r.lus.length, 'chiffre', 'chiffres')} sur ${nomP} : vérifie-les (ils sont surlignés)`);
      statut.textContent = 'Lue. Une autre ? Choisis-la, glisse-la ou colle-la.';
      fait(r);
    } catch (e) { avis(e.message, { genre: 'erreur' }); statut.textContent = 'ou glisse-la ici, ou colle-la (Ctrl+V)'; }
    occupe = false;
    zone.classList.remove('lit');
  }
  const zone = h('div', { class: 'capture', tabindex: '0', 'aria-label': `Capture des statistiques ${nomP} : colle-la ici`,
    onpaste: e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); lireImage(f); } },
    ondragover: e => { e.preventDefault(); zone.classList.add('survol'); }, ondragleave: () => zone.classList.remove('survol'),
    ondrop: e => { e.preventDefault(); zone.classList.remove('survol'); lireImage(e.dataTransfer?.files?.[0]); } },
    bouton('Lire une capture d\'écran', () => fichier.click(), { icone: 'image' }), statut, fichier);
  return zone;
}
