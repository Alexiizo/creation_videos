// La page Identité : ce qui fait reconnaître la chaîne partout — dans les vidéos, sur TikTok et Instagram, ici. La marque (et
// la photo de profil à télécharger), les couleurs et les écritures (lues dans assets/identite/identite.css : une seule
// source), le nom du compte, l'aperçu du profil avec les vraies couvertures, et les règles qui ne bougent pas.
import { lire, envoyer, media } from './api.js';
import { h, bouton, avis, copier, texte } from './ui.js';
import { entete } from './entete.js';
import { elementMarque, marque, photoProfil } from './marque.js';

const COULEURS = [
  ['--id-nuit', 'Nuit', 'Le panneau des vidéos, le fond de tout'], ['--id-nuit-profonde', 'Nuit profonde', 'Le bas du panneau'],
  ['--id-lampe', 'Lampe', 'Le mot dit, ce qui vit : une seule chose allumée à la fois'], ['--id-filet', 'Filet d\'or', 'Le bord de l\'arche, les références des versets'],
  ['--id-ivoire', 'Ivoire', 'Les mots dits, le texte'], ['--id-brume', 'Brume', 'Les mots pas encore dits'],
  ['--id-aube', 'Aube', 'Le moment clé : la nuit passe à la lumière, une fois'], ['--id-corail', 'Corail', 'Un mot clé (« Jésus »)'],
];
const BIO = 'La Bible racontée et expliquée simplement, pour ta vie d\'aujourd\'hui.';
const BIO_MAX = 80;                                  // caractères : la bio TikTok (Instagram en accepte 150)
const REGLES = {
  toujours: ['La nuit, l\'arche bordée d\'or, et le mot dit qui s\'allume en or', 'La lumière qui raconte l\'espoir ; une fin toujours lumineuse', 'Jésus digne et doux ; la Bible Segond 1910, citée mot pour mot', 'Une porte ouverte simple à la fin'],
  jamais: ['Dieu le Père représenté (ni visage, ni corps)', 'Un appât : « abonne-toi », l\'argent, la peur', 'Une image toute faite, un style copié', 'Un son fabriqué : la voix seule, et un vrai morceau dessous'],
};
const valeur = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export async function page() {
  const [l, id] = await Promise.all([lire('videos'), lire('identite')]);
  const racine = h('main', { class: 'accueil page-identite' }), compte = { nom: id.nom || '' };
  const profil = h('div', {}), majProfil = () => profil.replaceChildren(apercuProfil(l, compte.nom));
  majProfil();
  racine.append(entete('identite'),
    h('header', { class: 'titre-page' }, h('h1', {}, 'Notre identité'), h('p', {}, 'La même partout : dans les vidéos, sur TikTok et Instagram, et ici.')),
    sectionMarque(),
    h('section', { class: 'compte' }, h('h2', {}, 'Le compte'),
      h('div', { class: 'deux' },
        texte('Nom du compte', compte.nom, async v => { try { compte.nom = (await envoyer('identite', { nom: v })).nom; majProfil(); avis(compte.nom ? 'Nom du compte gardé (dans la charte)' : 'Nom du compte effacé'); } catch (e) { avis(e.message, { genre: 'erreur' }); } }, { exemple: 'Pas encore choisi', max: 30, aide: 'Il s\'écrit dans la charte : Claude s\'en sert pour les textes.' }),
        h('div', { class: 'champ' }, h('span', { class: 'libelle' }, `Bio proposée (${BIO.length} caractères sur ${BIO_MAX})`), h('p', { class: 'bio' }, BIO), h('div', { class: 'actions gauche' }, bouton('Copier la bio', () => copier(BIO, 'La bio'), { icone: 'copier', classe: 'discret' })))),
      profil),
    sectionCouleurs(), sectionEcritures(), sectionRegles());
  return racine;
}

function sectionMarque() {
  const telecharger = async () => {
    try { const b = await photoProfil(); lien(URL.createObjectURL(b), 'photo-de-profil.png'); } catch (e) { avis(e.message, { genre: 'erreur' }); }
  };
  return h('section', { class: 'marque-section' },
    h('div', { class: 'marque-grande' }, elementMarque({ titre: 'La marque : la lampe allumée dans l\'arche' })),
    h('div', { class: 'marque-texte' },
      h('h2', {}, 'La lampe dans l\'arche'),
      h('p', {}, 'L\'arche, c\'est la fenêtre de nos vidéos. Dedans, une lampe allumée : « Ta parole est une lampe à mes pieds » (Psaume 119:105). C\'est ce que fait chaque vidéo : la Parole qui éclaire une vie d\'aujourd\'hui.'),
      h('div', { class: 'ronds' }, h('span', { class: 'rond-profil grand' }, elementMarque({ profil: true, decor: true })), h('span', { class: 'rond-profil petit' }, elementMarque({ profil: true, decor: true })), h('p', { class: 'aide' }, 'Ta photo de profil, telle que TikTok et Instagram la montrent.')),
      h('div', { class: 'actions gauche' }, bouton('Télécharger la photo de profil', telecharger, { classe: 'or', icone: 'telecharger' }),
        bouton('La marque seule (SVG)', () => lien(URL.createObjectURL(new Blob([marque()], { type: 'image/svg+xml' })), 'marque.svg'), { icone: 'telecharger', classe: 'discret' })),
      h('p', { class: 'aide' }, 'PNG de 1080 × 1080, la marque dans le rond : la même sur les deux comptes.')));
}
function lien(url, nom) {
  const a = h('a', { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function sectionCouleurs() {
  return h('section', { class: 'couleurs' }, h('h2', {}, 'Les couleurs'), h('p', { class: 'aide' }, 'Celles des vidéos, au même ton près. Clique sur une couleur pour copier son code.'),
    h('ul', {}, COULEURS.map(([v, nom, role]) => { const hex = valeur(v); return h('li', {}, h('button', { type: 'button', class: 'pastille-id', style: { '--c': `var(${v})` }, 'aria-label': `Copier ${nom} : ${hex}`, onclick: () => copier(hex, nom) }), h('div', {}, h('strong', {}, nom), h('code', {}, hex), h('p', { class: 'aide' }, role))); })));
}
function sectionEcritures() {
  return h('section', { class: 'ecritures' }, h('h2', {}, 'Les écritures'),
    h('div', { class: 'specimens' },
      h('figure', {}, h('p', { class: 'specimen voix' }, '« Venez à moi, vous tous qui êtes fatigués et chargés, et je vous donnerai du repos. »', h('span', { class: 'ref' }, 'Matthieu 11:28')), h('figcaption', {}, h('strong', {}, 'Fraunces'), ' : la Parole, les titres, ce que dit la vidéo')),
      h('figure', {}, h('p', { class: 'specimen interface' }, 'Une histoire de Jésus. Luc 15.'), h('figcaption', {}, h('strong', {}, 'Inter Display'), ' : les étiquettes, les chiffres, l\'outil')),
      h('figure', {}, h('p', { class: 'specimen main' }, 'il a tout perdu…'), h('figcaption', {}, h('strong', {}, 'Caveat'), ' : une annotation à la main, rarement'))));
}
function sectionRegles() {
  return h('section', { class: 'regles' }, h('h2', {}, 'Ce qui ne bouge jamais'),
    h('div', { class: 'deux-listes' }, h('div', { class: 'forces' }, h('h3', {}, 'Toujours'), h('ul', {}, REGLES.toujours.map(x => h('li', {}, x)))),
      h('div', { class: 'faiblesses' }, h('h3', {}, 'Jamais'), h('ul', {}, REGLES.jamais.map(x => h('li', {}, x))))));
}

// le profil tel qu'on le verra : la photo, le nom, la bio, et la grille des couvertures (3:4, comme TikTok et Instagram)
function apercuProfil(l, nom) {
  const videos = [...l].filter(v => v.couverture || v.images?.length).sort((a, b) => (b.publication?.date || '9').localeCompare(a.publication?.date || '9')).slice(0, 9);
  const image = (v) => v.couverture ? media(v.nom, 'rendu/couverture.png', Math.round(v.couverture)) : media(v.nom, 'apercu/' + v.images[Math.min(1, v.images.length - 1)], Math.round(v.modifie));
  return h('figure', { class: 'apercu-profil' },
    h('div', { class: 'telephone' },
      h('div', { class: 'profil-haut' }, h('span', { class: 'rond-profil' }, elementMarque({ profil: true, decor: true })), h('strong', {}, nom || 'Nom du compte'), h('p', {}, BIO)),
      h('ul', { class: 'grille-profil' }, videos.length ? videos.map(v => h('li', {}, h('img', { src: image(v), alt: v.titre, loading: 'lazy' }), v.publication?.date ? null : h('span', { class: 'pas-encore' }, 'pas encore publiée')))
        : h('li', { class: 'vide' }, 'Tes couvertures viendront ici'))),
    h('figcaption', { class: 'aide' }, 'Les deux applications montrent les couvertures en 3:4 : garde le visage et l\'action au milieu de l\'image quand tu la prends (Publier → Image de couverture).'));
}
