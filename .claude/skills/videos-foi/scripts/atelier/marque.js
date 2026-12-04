// La marque de la chaîne : l'arche des vidéos (la fenêtre bordée d'or) et, dedans, la lampe allumée — « Ta parole est une
// lampe à mes pieds » (Psaume 119:105). Dessinée ici, jamais une image toute faite : la même sert à l'onglet, à l'atelier, à la
// photo de profil TikTok et Instagram. Les couleurs sont celles des vidéos (assets/identite/identite.css, contrôlé par un test).
export const COULEURS = { nuitProfonde: '#0b1020', nuit: '#121830', filet: '#e9b65c', lampe: '#ffd36b', coeur: '#fff3c4', aube: '#e39a42', ivoire: '#f4ecdc' };
export const VARIANTES = [['lampe', 'La lampe (retenue)'], ['flamme', 'La flamme seule'], ['rayons', 'La lumière qui sort']];

const RAYONS = [-62, -38, -14, 14, 38, 62];          // degrés, autour de la flamme
// la flamme, dessinée pied en (0, 0) : une pointe qui penche à peine, une petite langue à gauche ; le cœur clair dedans
const FLAMME = 'M0 -27C3.6 -20 11 -14.5 11 -6.4 11 0.6 6 4 0 4S-11 0.4-11-6C-11-11.2-7.6-14.6-5.2-18-4.6-14.4-3.2-12-1.4-10.8-2.4-16.4-1.6-22 0-27Z';
const COEUR = 'M0 -12C2.4 -9 4.6 -6.6 4.6 -3.4 4.6-.6 2.6 1.2 0 1.2S-4.6-.6-4.6-3.4C-4.6-6.4-2.2-9 0-12Z';
const ARCHE = 'M24 87V42a26 26 0 0 1 52 0v45a3 3 0 0 1-3 3H27a3 3 0 0 1-3-3Z';      // la fenêtre des vidéos, fermée par un seuil
const CADRE_PROFIL = [-8, -6, 116, 116];             // la photo de profil : un peu d'air autour (le rond des applications)
let numero = 0;
// variante : 'lampe' (une lampe à huile, la flamme dessus) | 'flamme' (la flamme seule, lisible en tout petit) | 'rayons'
// profil : true = la photo de profil (un carré de nuit avec la lueur, de l'air autour) ; false = la marque seule
export function marque({ variante = 'lampe', profil = false, titre = 'La lampe dans l\'arche' } = {}) {
  const c = COULEURS, id = 'm' + (++numero), petit = variante === 'flamme';
  const [fx, fy, fe] = variante === 'lampe' ? [50, 66.5, .78] : [50, 66, 1.08];          // le pied de la flamme, sa taille
  const place = (d) => `<path transform="translate(${fx} ${fy}) scale(${fe})" d="${d}"`;
  const flamme = place(FLAMME), coeur = place(COEUR);
  const lampe = variante === 'lampe'
    ? `<path d="M33 74.5c3.6-4.4 10-6.4 17-6.4s13.4 2 17 6.4c-3 3.9-9.6 6-17 6s-14-2.1-17-6Z" fill="${c.filet}"/><path d="M66.2 73.2c3.4-.8 5.6.2 5.8 2.2.2 1.8-1.6 2.8-4.4 2.4" fill="none" stroke="${c.filet}" stroke-width="2" stroke-linecap="round"/><ellipse cx="50" cy="68.6" rx="4.6" ry="1.7" fill="${c.aube}"/>`
    : '';
  const rayons = variante === 'rayons'
    ? `<g stroke="${c.lampe}" stroke-width="1.6" stroke-linecap="round" opacity=".7">${RAYONS.map(a => { const r = a * Math.PI / 180, p = (d) => `${(50 + Math.sin(r) * d).toFixed(2)} ${(58 - Math.cos(r) * d).toFixed(2)}`; return `<path d="M${p(17)}L${p(23)}"/>`; }).join('')}</g>`
    : '';
  const yLueur = variante === 'lampe' ? 60 : 58;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${profil ? CADRE_PROFIL.join(' ') : '0 0 100 100'}" role="img" aria-label="${titre}">
<defs>
<linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.nuit}"/><stop offset="1" stop-color="${c.nuitProfonde}"/></linearGradient>
<radialGradient id="${id}l" cx="50" cy="${yLueur}" r="${petit ? 26 : 30}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c.lampe}" stop-opacity=".55"/><stop offset=".45" stop-color="${c.lampe}" stop-opacity=".16"/><stop offset="1" stop-color="${c.lampe}" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.lampe}"/><stop offset="1" stop-color="${c.aube}"/></linearGradient>
<clipPath id="${id}a"><path d="${ARCHE}"/></clipPath>
</defs>
${profil ? `<rect x="${CADRE_PROFIL[0]}" y="${CADRE_PROFIL[1]}" width="${CADRE_PROFIL[2]}" height="${CADRE_PROFIL[3]}" fill="${c.nuitProfonde}"/><circle cx="50" cy="${yLueur}" r="48" fill="url(#${id}l)" opacity=".55"/>` : ''}
<path d="${ARCHE}" fill="url(#${id}n)"/>
<g clip-path="url(#${id}a)"><circle cx="50" cy="${yLueur}" r="${petit ? 26 : 30}" fill="url(#${id}l)"/></g>
${rayons}${lampe}
${flamme} fill="url(#${id}f)"/>${coeur} fill="${c.coeur}"/>
<path d="${ARCHE}" fill="none" stroke="${c.filet}" stroke-width="${petit ? 3.4 : 2.4}" stroke-linejoin="round"/>
</svg>`;
}
// la marque en élément (pour la page) : du SVG fabriqué ici, jamais un texte saisi
export function elementMarque(o = {}) {
  const el = new DOMParser().parseFromString(marque(o), 'image/svg+xml').documentElement;
  el.setAttribute('class', o.classe || 'marque');
  if (o.decor) { el.setAttribute('aria-hidden', 'true'); el.removeAttribute('role'); }
  return document.importNode(el, true);
}
// l'icône de l'onglet : la flamme seule (la lampe ne se lit pas à 16 pixels)
export function poserIcone() {
  const l = document.querySelector('link[rel=icon]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' }));
  l.type = 'image/svg+xml';
  l.href = 'data:image/svg+xml,' + encodeURIComponent(marque({ variante: 'flamme' }));
}
// la photo de profil (TikTok, Instagram) : un carré de nuit, la marque au centre — tient dans le rond que montrent les deux
export async function photoProfil(variante = 'lampe', cote = 1080) {
  const svg = marque({ variante, profil: true }).replace('<svg ', `<svg width="${cote}" height="${cote}" `);
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  const toile = Object.assign(document.createElement('canvas'), { width: cote, height: cote }), ctx = toile.getContext('2d');
  ctx.fillStyle = COULEURS.nuitProfonde;
  ctx.fillRect(0, 0, cote, cote);
  ctx.drawImage(img, 0, 0, cote, cote);
  URL.revokeObjectURL(img.src);
  return new Promise((res, rej) => toile.toBlob(b => (b ? res(b) : rej(new Error("L'image n'a pas pu être fabriquée"))), 'image/png'));
}
