// CONSTRUIRE n'importe quoi, sur mesure, pour CE script (Alexis, 30/11 : « des créations infinies, pas ce qu'il y a en
// stock »). Claude décrit l'objet ou l'ouvrage en centimètres, pièce par pièce, avec quelques formes de base ; le moteur
// le met en perspective dans le lieu, éclaire chaque face comme le reste du monde (dessus clair, côtés plus sombres),
// cache ce qu'on ne voit pas, range les pièces de l'arrière vers l'avant et pose l'ombre au sol. Rien n'est une image
// toute faite, rien n'est pris dans une liste : un violon, une machine à café, un vélo, un comptoir de laverie…
//   {gen:"construction", nom, x, y (coin avant gauche au sol, comme un objet), rotation (degrés autour de la verticale),
//    suspendu (au mur, au plafond : pas d'ombre au sol), lumiere: {a, couleur, rayon}, pieces: [ … ]}
// Une pièce : {forme, c (couleur ou matière), matiere, repeter: {n, pas: [dx, dy, dz]}, + ses mesures (cm)} :
//   boite     a [x,y,z] (coin avant gauche bas), t [largeur, hauteur, profondeur], arrondi
//   plaque    points [[x,y,z]…] (une face plane : un écran incliné, un toit, une rampe)
//   extrusion a [x,y,z], contour [[x,y]…] (la face avant, y vers le haut), prof (épaisseur vers le fond)
//   cylindre  a [x,y,z] (centre d'un bout), axe "y"|"x"|"z"|[dx,dy,dz], r, long, r2 (l'autre bout : un cône)
//   tour      a [x,y,z] (centre du bas), profil [[rayon, hauteur]…] de bas en haut (un vase, une bouteille, un abat-jour)
//   sphere    a [x,y,z] (centre), r (ou [rx, ry, rz])
//   tube      points [[x,y,z]…], r, courbe (un cadre de vélo, un guidon, un tuyau ; "courbe": true pour une anse, un câble)
//   anneau    a [x,y,z] (centre), axe, r, epaisseur (une roue, un cerceau, un cadre rond)
//   coussin   a, t (une forme molle : matelas, siège rembourré)     etoffe  a, t, tombe (un tissu posé qui retombe)
//   texte     a, texte, taille (cm), police "voix"|"interface"|"main" (une enseigne, une étiquette)
(function (G) {
  const B = G.B, f = B.f, MONDE = G.MONDE, GEN = MONDE.GEN, { arrondi } = MONDE;
  const CM = 460 / 175;                              // px par centimètre à y_ref (un adulte ≈ 175 cm ≈ 460 px)
  const OMBRE = '#2b2140', N_ROND = 36;              // la teinte des ombres du monde ; points d'un cercle
  const sombre = (c, k) => B.teinte(c, OMBRE, k), clair = (c, k) => B.clair(c, k);
  const HALO = 'filter="url(#flou30)" style="mix-blend-mode:screen"';
  const texteSur = (s) => String(s).replace(/[<>&"]/g, '');
  // les matières : une couleur et un fini (le fini change la lumière, jamais la forme)
  const MATIERES = {
    bois: ['#8a5a3a', 'mat'], bois_clair: ['#c9a06a', 'mat'], bois_sombre: ['#4a3022', 'mat'], metal: ['#b9bfc6', 'metal'],
    chrome: ['#dfe3e8', 'metal'], laiton: ['#c9a24a', 'metal'], fonte: ['#3a3b40', 'metal'], verre: ['#c9dfea', 'verre'],
    plastique: ['#e8e8e8', 'brillant'], ceramique: ['#f3f1ec', 'brillant'], tissu: ['#7a8aa8', 'mat'], cuir: ['#6a3f2a', 'brillant'],
    pierre: ['#b8ad9a', 'mat'], beton: ['#a9a8a2', 'mat'], terre_cuite: ['#b5704a', 'mat'], papier: ['#f4eee2', 'mat'],
    caoutchouc: ['#2a2a2e', 'mat'], or: ['#d9ab5a', 'metal'], ecran: ['#dfeaff', 'ecran'], ecran_eteint: ['#22242b', 'verre'],
  };
  const FORMES = ['boite', 'plaque', 'extrusion', 'cylindre', 'tour', 'sphere', 'tube', 'anneau', 'coussin', 'etoffe', 'texte'];

  // ------------------------------------------------------------------ l'espace de l'objet (cm) → l'écran
  // rotation autour de la verticale, au centre de l'emprise ; puis la perspective du lieu (MONDE.atelier)
  function repere(p, k, P, x, y, emprise) {
    const u = CM * k, A = MONDE.atelier(P, x, y, k), a = (p.rotation || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const cx = (emprise.x0 + emprise.x1) / 2, cz = (emprise.z0 + emprise.z1) / 2;
    const monde = ([px, py, pz]) => a ? [cx + (px - cx) * co - (pz - cz) * si, py, cz + (px - cx) * si + (pz - cz) * co] : [px, py, pz];
    const ecran = (q) => { const [px, py, pz] = monde(q); return A.pt(px * u, py * u, pz * u); };
    // la caméra dans l'espace de l'objet : au point de fuite, à la distance de vue, devant le tableau
    const camera = [(P.vx - x) / u, (y - P.h) / u, -P.D / u];
    const echelle = (pz) => P.D / (P.D + pz * u);                // la réduction en profondeur
    return { u, A, monde, ecran, camera, echelle };
  }
  const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], pv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ps = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norme = (a) => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };
  const centre = (pts) => pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);
  const normale = (pts) => { let n = [0, 0, 0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n = [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])]; } return norme(n); };

  // la teinte d'une face selon son orientation : le dessus s'éclaire, les côtés s'assombrissent, le dessous plus encore
  // (les mêmes valeurs que les boîtes du moteur : un objet construit se tient à côté d'un meuble sans détonner)
  function teinte(c, n) {
    const w = [Math.max(0, n[1]), Math.max(0, -n[1]), Math.max(0, -n[2]), Math.abs(n[0]) + Math.max(0, n[2])], v = [.16, -.45, 0, -.3];
    const s = w.reduce((a, x, i) => a + x * v[i], 0) / (w.reduce((a, x) => a + x, 0) || 1);
    return s >= 0 ? clair(c, s) : sombre(c, -s);
  }
  const chemin = (pts) => 'M' + pts.map(q => f(q[0]) + ',' + f(q[1])).join('L') + 'Z';
  const aire = (q) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  function couleurDe(pc, mats) {
    const nom = pc.c ?? pc.matiere ?? 'bois', m = MATIERES[nom] || MATIERES[mats?.[nom]], h = /^#[0-9a-f]{6}$/i.test(nom) ? nom : /^#[0-9a-f]{6}$/i.test(mats?.[nom] || '') ? mats[nom] : m?.[0] || '#9a8a7a';
    const fini = (MATIERES[pc.matiere]?.[1]) || (['mat', 'brillant', 'metal', 'verre', 'ecran'].includes(pc.matiere) ? pc.matiere : null) || m?.[1] || 'mat';
    return { c: h, fini };
  }
  // une face plane (points 3D), vue seulement si elle regarde la caméra ; teintée selon le fini
  function face(R, pts, coul, ctr, o = {}) {
    let n = normale(pts);
    if (ctr && ps(n, sous(centre(pts), ctr)) < 0) n = n.map(v => -v);       // la normale sort du volume
    const vue = ps(n, sous(R.camera, centre(pts))) > 0;
    if (!vue && !o.double) return null;
    if (!vue) n = n.map(v => -v);                                             // une plaque se voit des deux côtés
    const q = pts.map(R.ecran), d = o.arrondi ? arrondi(q, o.arrondi) : chemin(q);
    let s = `<path d="${d}" fill="${teinte(coul.c, n)}"${coul.fini === 'verre' ? ' opacity=".5"' : ''}/>`;
    if (coul.fini === 'metal' || coul.fini === 'brillant' || coul.fini === 'verre') s += reflet(q, coul.fini === 'metal' ? .28 : .14);
    if (coul.fini === 'ecran' && n[2] < -.3) s += `<path d="${d}" fill="${coul.c}" opacity=".35" ${HALO}/>`;
    return { s, z: centre(pts.map(R.monde))[2], y: Math.min(...pts.map(p => p[1])) };
  }
  // un reflet oblique, dans la face (le brillant d'un métal, d'une vitre, d'un plastique)
  function reflet(q, o) {
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
    if (w < 6 || h < 6) return '';
    const id = 'rf' + Math.round(x0 * 7 + y0 * 13 + w);
    return `<defs><clipPath id="${id}"><path d="${chemin(q)}"/></clipPath></defs><path clip-path="url(#${id})" d="M${f(x0 + w * .18)},${f(y0)}L${f(x0 + w * .34)},${f(y0)}L${f(x0 + w * .16)},${f(y1)}L${f(x0)},${f(y1)}Z" fill="#fff" opacity="${o}"/>`;
  }

  // ------------------------------------------------------------------ les formes
  const coins = (a, t) => { const [x, y, z] = a, [l, h, p] = t; return [[x, y, z], [x + l, y, z], [x + l, y + h, z], [x, y + h, z], [x, y, z + p], [x + l, y, z + p], [x + l, y + h, z + p], [x, y + h, z + p]]; };
  const FACES_BOITE = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  // une boîte aux arêtes arrondies : d'abord sa silhouette arrondie (la teinte des côtés : les arêtes tournent), puis ses
  // faces arrondies dessus — aucun coin carré ne dépasse d'une face arrondie
  function boite(R, pc, coul) {
    const k = coins(pc.a, pc.t), ctr = centre(k), r = pc.arrondi ? pc.arrondi * R.u * R.echelle(R.monde(ctr)[2]) : 0;
    const faces = FACES_BOITE.map(fc => face(R, fc.map(j => k[j]), coul, ctr, r ? { arrondi: r } : {})).filter(Boolean);
    if (!r) return faces;
    const contour = { s: `<path d="${arrondi(enveloppe(k.map(R.ecran)), r)}" fill="${sombre(coul.c, .3)}"/>`, z: R.monde(ctr)[2] + .001, y: pc.a[1] };
    return [contour, ...faces];
  }
  function plaque(R, pc, coul) { return [face(R, pc.points, coul, null, { double: true })].filter(Boolean); }
  function extrusion(R, pc, coul) {
    const [x, y, z] = pc.a, e = pc.prof ?? 2, av = pc.contour.map(([u, v]) => [x + u, y + v, z]), ar = av.map(([u, v]) => [u, v, z + e]), ctr = centre([...av, ...ar]), out = [];
    for (let i = 0; i < av.length; i++) { const j = (i + 1) % av.length; out.push(face(R, [av[i], av[j], ar[j], ar[i]], coul, ctr)); }
    const r = pc.lisse ? (pc.lisse === true ? 3 : pc.lisse) * R.u : 0;
    out.push(face(R, [...ar].reverse(), coul, ctr, r ? { arrondi: r } : {}), face(R, av, coul, ctr, r ? { arrondi: r } : {}));
    return out.filter(Boolean);
  }
  // un cercle de rayon r autour d'un centre, dans le plan perpendiculaire à l'axe
  function cercle(c, axe, r) {
    const a = norme(axe), t = Math.abs(a[1]) < .9 ? [0, 1, 0] : [1, 0, 0], e1 = norme(pv(a, t)), e2 = pv(a, e1);
    return Array.from({ length: N_ROND }, (_, i) => { const g = i / N_ROND * Math.PI * 2, cs = Math.cos(g) * r, sn = Math.sin(g) * r; return [c[0] + e1[0] * cs + e2[0] * sn, c[1] + e1[1] * cs + e2[1] * sn, c[2] + e1[2] * cs + e2[2] * sn]; });
  }
  // l'enveloppe convexe (points à l'écran) : la silhouette d'un volume rond
  function enveloppe(q) {
    const p = [...q].sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), bas = [], haut = [];
    for (const v of p) { while (bas.length > 1 && x(bas[bas.length - 2], bas[bas.length - 1], v) <= 0) bas.pop(); bas.push(v); }
    for (const v of p.reverse()) { while (haut.length > 1 && x(haut[haut.length - 2], haut[haut.length - 1], v) <= 0) haut.pop(); haut.push(v); }
    return [...bas.slice(0, -1), ...haut.slice(0, -1)];
  }
  // un volume rond se teinte en dégradé : la lumière vient du haut à gauche, comme partout dans le monde
  let nDeg = 0;
  function rondeur(q, coul, axeEcran) {
    const id = 'cv' + (++nDeg) + Math.round(q[0][0] + q[0][1]), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    const [ax, ay] = axeEcran ? norme([-axeEcran[1], axeEcran[0], 0]) : [1, 0], cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, L = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
    const sg = ax < 0 ? -1 : 1, c = coul.c, met = coul.fini === 'metal';
    const stops = met ? [[0, sombre(c, .2)], [.25, clair(c, .45)], [.4, c], [.8, sombre(c, .38)], [1, sombre(c, .2)]] : [[0, clair(c, .1)], [.35, c], [.85, sombre(c, .3)], [1, sombre(c, .36)]];
    return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(cx - sg * ax * L)}" y1="${f(cy - sg * ay * L)}" x2="${f(cx + sg * ax * L)}" y2="${f(cy + sg * ay * L)}">${stops.map(([o, s]) => `<stop offset="${o}" stop-color="${s}"/>`).join('')}</linearGradient></defs><path d="${chemin(q)}" fill="url(#${id})"${coul.fini === 'verre' ? ' opacity=".55"' : ''}/>` + (coul.fini === 'brillant' || coul.fini === 'verre' ? reflet(q, .16) : '');
  }
  const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  function cylindre(R, pc, coul) {
    const ax = Array.isArray(pc.axe) ? norme(pc.axe) : AXES[pc.axe || 'y'], L = pc.long ?? 10, a = pc.a, b = [a[0] + ax[0] * L, a[1] + ax[1] * L, a[2] + ax[2] * L];
    const ca = cercle(a, ax, pc.r ?? 5), cb = cercle(b, ax, pc.r2 ?? pc.r ?? 5), ea = ca.map(R.ecran), eb = cb.map(R.ecran), pa = R.ecran(a), pb = R.ecran(b);
    let s = rondeur(enveloppe([...ea, ...eb]), coul, [pb[0] - pa[0], pb[1] - pa[1]]);
    // le bout qu'on voit (celui qui regarde la caméra)
    for (const [c3, e, sgn] of [[b, eb, 1], [a, ea, -1]]) {
      const n = ax.map(v => v * sgn);
      if (ps(n, sous(R.camera, c3)) > 0 && Math.abs(aire(e)) > 1) s += `<path d="${chemin(e)}" fill="${teinte(coul.c, n)}"/>` + (pc.creux ? `<path d="${chemin(e.map(p => [B.lerp(p[0], (e[0][0] + e[N_ROND / 2][0]) / 2, .14), B.lerp(p[1], (e[0][1] + e[N_ROND / 2][1]) / 2, .14)]))}" fill="${sombre(coul.c, .5)}"/>` : '');
    }
    return [{ s, z: R.monde(centre([a, b]))[2], y: Math.min(a[1], b[1]) - (pc.r ?? 5) }];
  }
  function tour(R, pc, coul) {
    const [x, y, z] = pc.a, prof = pc.profil || [[5, 0], [5, 10]], anneaux = prof.map(([r, h]) => cercle([x, y + h, z], [0, 1, 0], Math.max(.01, r)).map(R.ecran));
    // la silhouette : le bord droit de bas en haut, le bord gauche de haut en bas (pour chaque anneau, ses points extrêmes)
    const droite = anneaux.map(e => e.reduce((m, p) => (p[0] > m[0] ? p : m))), gauche = anneaux.map(e => e.reduce((m, p) => (p[0] < m[0] ? p : m)));
    const bas = anneaux[0], haut = anneaux[anneaux.length - 1];
    let s = rondeur([...arc(bas, true), ...droite.slice(1, -1), ...arc(haut, false), ...gauche.slice(1, -1).reverse()], coul);
    const [rh, hh] = prof[prof.length - 1], cHaut = [x, y + hh, z];
    if (rh > .5 && ps([0, 1, 0], sous(R.camera, cHaut)) > 0) s += `<path d="${chemin(haut)}" fill="${pc.ouvert ? sombre(coul.c, .45) : teinte(coul.c, [0, 1, 0])}"/>` + (pc.ouvert ? `<path d="${chemin(haut)}" fill="none" stroke="${clair(coul.c, .2)}" stroke-width="${f(Math.max(1, R.u * .4))}"/>` : '');
    return [{ s, z: R.monde([x, y, z])[2], y }];
  }
  // une moitié d'anneau à l'écran : celle du bas (le pied posé, vu de devant) de gauche à droite, ou celle du haut (le bord
  // du fond) de droite à gauche — le contour d'un volume tourné passe par là
  function arc(e, dessous) {
    const g = e.reduce((m, p, i) => (p[0] < e[m][0] ? i : m), 0), d = e.reduce((m, p, i) => (p[0] > e[m][0] ? i : m), 0);
    const de = (i0, i1) => { const a = []; for (let i = i0; i !== i1; i = (i + 1) % e.length) a.push(e[i]); a.push(e[i1]); return a; };
    const a1 = de(g, d), a2 = de(d, g).reverse(), moy = (a) => a.reduce((s, p) => s + p[1], 0) / a.length;      // deux chemins de g à d
    const bas = moy(a1) >= moy(a2) ? a1 : a2, hautArc = bas === a1 ? a2 : a1;
    return dessous ? bas : [...hautArc].reverse();
  }
  function sphere(R, pc, coul) {
    const [rx, ry, rz] = Array.isArray(pc.r) ? pc.r : [pc.r ?? 5, pc.r ?? 5, pc.r ?? 5], c = pc.a, k = R.echelle(R.monde(c)[2]), [px, py] = R.ecran(c);
    const id = 'sp' + (++nDeg) + Math.round(px + py), a = rx * R.u * k, b = ry * R.u * k;
    const s = `<defs><radialGradient id="${id}" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="${clair(coul.c, coul.fini === 'mat' ? .14 : .4)}"/><stop offset=".5" stop-color="${coul.c}"/><stop offset="1" stop-color="${sombre(coul.c, .38)}"/></radialGradient></defs><ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(a)}" ry="${f(b)}" fill="url(#${id})"${coul.fini === 'verre' ? ' opacity=".55"' : ''}/>`;
    void rz;
    return [{ s, z: R.monde(c)[2], y: c[1] - ry }];
  }
  function tube(R, pc, coul) {
    const pts = pc.points || [], q = pts.map(R.ecran), k = R.echelle(R.monde(centre(pts))[2]), w = 2 * (pc.r ?? 1) * R.u * k, d = pc.courbe ? B.lisse(q) : 'M' + q.map(p => f(p[0]) + ',' + f(p[1])).join('L');      // droit par défaut (un cadre, un pied) ; "courbe" : un câble, une anse
    const s = `<path d="${d}" fill="none" stroke="${sombre(coul.c, .3)}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${coul.c}" stroke-width="${f(w * .62)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${f(-w * .12)},${f(-w * .12)})"/>` +
      (coul.fini !== 'mat' ? `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="${f(w * .16)}" stroke-linecap="round" transform="translate(${f(-w * .22)},${f(-w * .22)})"/>` : '');
    return [{ s, z: R.monde(centre(pts))[2], y: Math.min(...pts.map(p => p[1])) }];
  }
  // un anneau (une roue, un cerceau, un cadre rond) : un cercle autour d'un axe, d'une épaisseur donnée
  function anneau(R, pc, coul) {
    const ax = Array.isArray(pc.axe) ? norme(pc.axe) : AXES[pc.axe || 'z'], q = cercle(pc.a, ax, pc.r ?? 10).map(R.ecran), k = R.echelle(R.monde(pc.a)[2]), w = 2 * (pc.epaisseur ?? 1) * R.u * k, d = chemin(q);
    const s = `<path d="${d}" fill="none" stroke="${sombre(coul.c, .28)}" stroke-width="${f(w)}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${coul.c}" stroke-width="${f(w * .55)}" stroke-linejoin="round" transform="translate(${f(-w * .14)},${f(-w * .14)})"/>` +
      (coul.fini !== 'mat' ? `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="${f(w * .14)}" transform="translate(${f(-w * .26)},${f(-w * .26)})"/>` : '');
    return [{ s, z: R.monde(pc.a)[2], y: pc.a[1] - (pc.r ?? 10) }];
  }
  function coussin(R, pc, coul) { const [x, y, z] = pc.a, [l, h, p] = pc.t, u = R.u; return [{ s: R.A.mou(x * u, y * u, z * u, l * u, h * u, p * u, coul.c, { r: pc.arrondi ? pc.arrondi * u : undefined }), z: R.monde(centre(coins(pc.a, pc.t)))[2], y }]; }
  function etoffe(R, pc, coul) { const [x, y, z] = pc.a, [l, , p] = pc.t, u = R.u; return [{ s: R.A.etoffe(x * u, (x + l) * u, y * u, z * u, (z + p) * u, (pc.tombe ?? 20) * u, coul.c), z: R.monde([x, y, z + p / 2])[2], y }]; }
  const POLICES = { voix: ['Fraunces', 600], interface: ['Inter', 800], main: ['Caveat', 700] };
  function texte(R, pc, coul) {
    const c = pc.a, [px, py] = R.ecran(c), k = R.echelle(R.monde(c)[2]), [fam, gr] = POLICES[pc.police] || POLICES.interface;
    return [{ s: `<text x="${f(px)}" y="${f(py)}" text-anchor="${pc.aligne || 'middle'}" font-family="${fam}" font-weight="${gr}" font-size="${f((pc.taille ?? 8) * R.u * k)}" fill="${coul.c}">${texteSur(pc.texte ?? '')}</text>`, z: R.monde(c)[2] - .01, y: c[1] }];
  }
  const DESSINE = { boite, plaque, extrusion, cylindre, tour, sphere, tube, anneau, coussin, etoffe, texte };

  // ------------------------------------------------------------------ l'ouvrage entier
  // les pièces, une fois les répétitions déroulées (n pieds, n marches, n étagères…)
  function deroule(pieces) {
    const out = [];
    for (const pc of pieces || []) {
      const n = Math.max(1, Math.min(200, pc.repeter?.n ?? 1)), [dx, dy, dz] = pc.repeter?.pas || [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const dep = (q) => [q[0] + dx * i, q[1] + dy * i, q[2] + dz * i];
        out.push(Object.assign({}, pc, pc.a ? { a: dep(pc.a) } : {}, pc.points ? { points: pc.points.map(dep) } : {}));
      }
    }
    return out;
  }
  // l'emprise (cm) : ce que l'ouvrage occupe — pour l'ombre au sol, la rotation, le vérificateur
  function emprise(pieces) {
    const pts = [];
    for (const pc of pieces) {
      if (pc.forme === 'boite' || pc.forme === 'coussin' || pc.forme === 'etoffe') pts.push(...coins(pc.a, pc.t || [1, 1, 1]));
      else if (pc.points) pts.push(...pc.points);
      else if (pc.forme === 'extrusion') for (const [u, v] of pc.contour || []) pts.push([pc.a[0] + u, pc.a[1] + v, pc.a[2]], [pc.a[0] + u, pc.a[1] + v, pc.a[2] + (pc.prof ?? 2)]);
      else if (pc.forme === 'tour') for (const [r, h] of pc.profil || []) pts.push([pc.a[0] - r, pc.a[1] + h, pc.a[2] - r], [pc.a[0] + r, pc.a[1] + h, pc.a[2] + r]);
      else if (pc.forme === 'cylindre') { const ax = Array.isArray(pc.axe) ? norme(pc.axe) : AXES[pc.axe || 'y'], L = pc.long ?? 10, r = Math.max(pc.r ?? 5, pc.r2 ?? 0); for (const t of [0, L]) pts.push([pc.a[0] + ax[0] * t - r, pc.a[1] + ax[1] * t - r, pc.a[2] + ax[2] * t - r], [pc.a[0] + ax[0] * t + r, pc.a[1] + ax[1] * t + r, pc.a[2] + ax[2] * t + r]); }
      else if (pc.forme === 'anneau') { const r = (pc.r ?? 10) + (pc.epaisseur ?? 1); pts.push([pc.a[0] - r, pc.a[1] - r, pc.a[2] - r], [pc.a[0] + r, pc.a[1] + r, pc.a[2] + r]); }
      else if (pc.forme === 'sphere') { const r = Array.isArray(pc.r) ? pc.r : [pc.r ?? 5, pc.r ?? 5, pc.r ?? 5]; pts.push([pc.a[0] - r[0], pc.a[1] - r[1], pc.a[2] - r[2]], [pc.a[0] + r[0], pc.a[1] + r[1], pc.a[2] + r[2]]); }
      else if (pc.a) pts.push(pc.a);
    }
    if (!pts.length) return { x0: 0, x1: 1, y0: 0, y1: 1, z0: 0, z1: 1 };
    const m = (i, g) => g(...pts.map(p => p[i]));
    return { x0: m(0, Math.min), x1: m(0, Math.max), y0: m(1, Math.min), y1: m(1, Math.max), z0: m(2, Math.min), z1: m(2, Math.max) };
  }
  GEN.construction = (p) => {
    const pieces = deroule(p.pieces), E = emprise(pieces), x = p.x ?? 400, y = p.y ?? 1500, k = MONDE.kSol(p, p.y_sol ?? y), P = MONDE.PERSP(p);
    const R = repere(p, k, P, x, y, E);
    let morceaux = [];
    pieces.forEach((pc, i) => {
      const dessin = DESSINE[pc.forme];
      if (!dessin) throw new Error(`construction ${p.nom || ''} : forme « ${pc.forme} » inconnue — formes : ${FORMES.join(', ')}`);
      morceaux.push(...dessin(R, pc, couleurDe(pc, p.matieres)).map((m, j) => Object.assign(m, { i, j, devant: pc.devant })));
    });
    // de l'arrière vers l'avant ; à profondeur égale, ce qui est posé dessus après ce qui le porte ; « devant » en dernier
    morceaux.sort((a, b) => (!!a.devant - !!b.devant) || (b.z - a.z > 1.5 ? 1 : a.z - b.z > 1.5 ? -1 : a.i - b.i || a.y - b.y || a.j - b.j));
    let s = morceaux.map(m => m.s).join('');
    if (p.lumiere) {
      const L = p.lumiere, [lx, ly] = R.ecran(L.a || [(E.x0 + E.x1) / 2, E.y1, (E.z0 + E.z1) / 2]), r = (L.rayon ?? 60) * R.u;
      s += `<circle cx="${f(lx)}" cy="${f(ly)}" r="${f(r)}" fill="${L.couleur || '#ffe2a8'}" opacity="${L.force ?? .26}" ${HALO}/>`;
    }
    const sol = p.suspendu || E.y0 > 3 ? '' : (() => { const a = R.ecran([E.x0, 0, (E.z0 + E.z1) / 2]), b = R.ecran([E.x1, 0, (E.z0 + E.z1) / 2]), pr = (E.z1 - E.z0) * R.u; return `<ellipse cx="${f((a[0] + b[0]) / 2)}" cy="${f((a[1] + b[1]) / 2 + 3)}" rx="${f(Math.abs(b[0] - a[0]) * .56 + 4)}" ry="${f(Math.max(4, pr * .06))}" fill="#120c1c" opacity=".3" filter="url(#flou6)"/>`; })();
    return sol + s;
  };
  // une construction TENUE ou PORTÉE par un personnage (sa tasse, son pinceau, son sac) : dessinée à plat, vue un peu
  // d'en haut, l'origine (0, 0, 0) au point où la main la tient ; 1 cm = la taille d'un cm sur un adulte. Gardée en mémoire
  // tant que sa description ne change pas (un personnage se redessine à chaque image)
  const LIBRE = { horizon: -2000, fuite: 0, distance: 6000, x: 0, y: 0, suspendu: true }, dejaFaits = new WeakMap();
  function svgLibre(p) {
    if (!dejaFaits.has(p)) dejaFaits.set(p, GEN.construction(Object.assign({}, p, LIBRE)));
    return dejaFaits.get(p);
  }
  // pour l'éclairage des personnages et le vérificateur : où est la lumière, ce que l'ouvrage occupe
  MONDE.construction = {
    FORMES, MATIERES: Object.keys(MATIERES), emprise: (p) => emprise(deroule(p.pieces)), svgLibre,
    // ce qu'un personnage tient ou porte : {svg} tel quel, {pieces} construit (même place, même échelle)
    commeSvg: (t) => (t && t.pieces ? Object.assign({}, t, { svg: svgLibre(t) }) : t),
    lumiere: (p) => { if (!p.lumiere) return null; const E = emprise(deroule(p.pieces)), k = MONDE.kSol(p, p.y_sol ?? p.y ?? 1500), R = repere(p, k, MONDE.PERSP(p), p.x ?? 400, p.y ?? 1500, E), [lx, ly] = R.ecran(p.lumiere.a || [(E.x0 + E.x1) / 2, E.y1, (E.z0 + E.z1) / 2]); return { x: lx, y: ly, couleur: p.lumiere.couleur || '#ffe2a8' }; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
