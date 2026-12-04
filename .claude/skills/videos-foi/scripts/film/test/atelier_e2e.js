// L'atelier piloté dans un vrai navigateur : node atelier_e2e.js <url> <vidéo> <video.json>   (appelé par tests/test_atelier.py)
// Chaque vérification regarde ce qui est écrit dans video.json, pas seulement ce qui s'affiche.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [url, nom, fichier] = process.argv.slice(2);
const film = () => JSON.parse(fs.readFileSync(fichier, 'utf8'));
const soucis = [];
let page = null;
function verifie(vrai, quoi) { console.log(vrai ? 'ok ' : 'NON', quoi); if (!vrai) soucis.push(quoi); }
// attend que le fichier dise vrai (l'enregistrement est automatique, un instant après le geste)
async function ecrit(test, quoi) {
  for (let i = 0; i < 50; i++) { try { if (test(film())) return verifie(true, quoi); } catch { /* le fichier s'écrit */ } await new Promise(r => setTimeout(r, 120)); }
  verifie(false, quoi);
}
(async () => {
  const b = await chromium.launch(), p = page = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const erreurs = [];
  p.on('pageerror', e => erreurs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/409/.test(m.text())) erreurs.push(m.text()); });
  p.on('response', r => { if (r.status() === 404 || r.status() >= 500) erreurs.push(r.status() + ' sur ' + r.url().replace(url, '') + ' (' + r.request().resourceType() + ')'); });
  await p.goto(url + '/');
  await p.waitForSelector('a.arche');
  const rienDeVide = async (ou) => verifie(!/\b(null|undefined|NaN)\b/.test(await p.locator('body').innerText()), `rien de vide écrit à l'écran (${ou})`);
  await rienDeVide('accueil');

  // des idées trouvées par Claude : on les cherche, en écarte une, en garde une, en fait une vidéo
  await p.locator('.outils .bouton', { hasText: 'Idées' }).click();
  await p.locator('dialog .trouver textarea').fill('Un commentaire reçu');
  await p.locator('dialog .bouton', { hasText: 'Me proposer des idées' }).click();
  verifie(await p.locator('dialog .en-recherche').waitFor({ timeout: 3000 }).then(() => true, () => false), 'la recherche se voit pendant qu\'elle tourne');
  await p.locator('dialog .trouver textarea').fill('Je tape pendant la recherche');
  await p.waitForSelector('dialog .proposition', { timeout: 15000 });
  verifie(await p.locator('dialog .trouver textarea').inputValue() === 'Je tape pendant la recherche', 'ce qu\'on tape pendant la recherche reste');
  verifie(await p.locator('dialog .proposition').count() === 2, 'les idées proposées s\'affichent');
  await rienDeVide('idées');
  await p.locator('dialog .proposition', { hasText: 'seul a Noel' }).locator('.bouton', { hasText: 'Pas pour moi' }).click();
  await p.waitForFunction(() => document.querySelectorAll('dialog .proposition').length === 1);
  await p.locator('dialog .proposition').locator('.bouton', { hasText: 'Garder' }).click();
  await p.waitForSelector('dialog .mes-idees .idees li');
  verifie((await p.locator('dialog .mes-idees').innerText()).includes('Quand tu attends'), 'une idée gardée va au carnet');
  await p.locator('dialog .mes-idees .idees li').first().locator('.bouton', { hasText: 'En faire une vidéo' }).click();
  await p.waitForSelector('dialog .demande', { state: 'attached' });
  verifie((await p.locator('dialog .demande').textContent()).includes('Bus de 7 h 12'), 'la phrase pour Claude porte toute l\'idée');
  verifie(await p.locator('dialog .bouton.or', { hasText: "Créer et laisser Claude l'écrire" }).isVisible(), "et Claude peut l'écrire tout de suite");
  await p.keyboard.press('Escape');

  await p.goto(`${url}/#/${nom}`);
  await p.waitForSelector('.morceau');
  await p.waitForFunction(() => document.querySelector('iframe').contentWindow.FILM?.film()?.plans.length);
  await p.waitForTimeout(800);

  // prendre un personnage à la souris et le déplacer, puis annuler
  const i = film().plans.findIndex(q => q.acteurs?.length === 1 && !q.fin);
  await p.locator('.numero').nth(i).click();
  await p.waitForTimeout(500);
  const place = await p.evaluate(() => { const F = document.querySelector('iframe').contentWindow.FILM, t = Number(document.querySelector('.frise').getAttribute('aria-valuenow')), e = F.elements(t).find(x => x.genre === 'acteur'), c = document.querySelector('.calque').getBoundingClientRect(), k = c.width / 1080, y = Math.max(e.boite[1], 100); return [c.left + (e.boite[0] + e.boite[2]) / 2 * k, c.top + (y + 130) * k, k]; });
  const avant = film().plans[i].acteurs[0].x;
  await p.mouse.move(place[0], place[1]);
  await p.mouse.down();
  await p.mouse.move(place[0] + 50, place[1], { steps: 6 });
  await p.mouse.up();
  await ecrit(f => f.plans[i].acteurs[0].x > avant + 5, 'un personnage se déplace à la souris');
  await p.keyboard.press('Control+z');
  await ecrit(f => f.plans[i].acteurs[0].x === avant, "et le déplacement s'annule");

  // choisir un geste sur dessin (une fois la scène rechargée : un clic pendant le rechargement tombe dans le vide)
  await p.waitForFunction(() => document.querySelector('.enregistre').textContent === 'Enregistré');
  await p.waitForTimeout(700);
  await p.mouse.click(place[0], place[1]);
  await p.locator('.choix-image').first().click();
  await p.locator('.case', { hasText: 'Mains levées' }).click();
  await ecrit(f => f.plans[i].acteurs[0].actions[0].pose === 'mains_levees', 'un geste se choisit sur dessin');

  // écrire : modifier un texte, ajouter un plan entre deux
  await p.keyboard.press('Escape');
  await p.locator('.paragraphe').nth(1).locator('.mini').click({ force: true });
  await p.locator('.saisie').fill('Une phrase *toute* neuve.');
  await p.keyboard.press('Enter');
  await ecrit(f => f.plans[1].texte === 'Une phrase *toute* neuve.', 'un texte se modifie');
  const n = film().plans.length;
  await p.locator('.entre').nth(2).click({ force: true });
  await p.locator('.saisie').fill('Un plan de plus.');
  await p.keyboard.press('Enter');
  await ecrit(f => f.plans.length === n + 1 && f.plans[2].texte === 'Un plan de plus.', "un plan s'ajoute");

  // écrire longtemps : ni l'enregistrement, ni le vérificateur, ni Claude ne referment ce qui s'écrit, ni n'écrasent un autre plan
  await p.locator('.paragraphe').nth(0).locator('.mini').click({ force: true });
  await p.locator('.saisie').fill('Une phrase longue');
  const ailleurs = film(); ailleurs.plans.unshift({ texte: 'Le plan de Claude.', registre: 'recit' });
  fs.writeFileSync(fichier, JSON.stringify(ailleurs));
  await p.waitForTimeout(4000);
  await p.locator('.saisie').pressSequentially(', toujours ouverte.');
  verifie(await p.locator('.saisie').inputValue() === 'Une phrase longue, toujours ouverte.', "une phrase qui s'écrit reste ouverte");
  await p.keyboard.press('Escape');
  await p.waitForFunction(n => document.querySelectorAll('.paragraphe').length === n, ailleurs.plans.length, { timeout: 8000 }).catch(() => {});
  verifie(film().plans[0].texte === 'Le plan de Claude.' && await p.locator('.paragraphe').count() === ailleurs.plans.length, "et rien n'est écrasé");
  await p.waitForTimeout(600);

  // écrire dans un champ puis appuyer aussitôt sur un bouton : le champ est gardé ET le bouton répond
  await p.locator('.paragraphe').nth(0).locator('.numero').click();
  await p.locator('.inspecteur textarea').first().fill('Écrit dans la colonne de droite.');
  await p.locator('.inspecteur .entete .bouton[title="Descendre ce plan"]').click();
  await ecrit(f => f.plans[1].texte === 'Écrit dans la colonne de droite.', 'un champ quitté sur un bouton : les deux comptent');

  // un objet dans un lieu, à sa taille réelle
  await p.locator('#o-lieux').click();
  await p.locator('#p-lieux .fiche').first().click();
  await p.waitForTimeout(300);
  await p.locator('.inspecteur .ajout', { hasText: 'Ajouter' }).first().click();
  await p.locator('.case', { hasText: 'Commode' }).click();
  await ecrit(f => Object.values(f.lieux).some(l => (l.objets || []).some(o => o.type === 'commode' && o.h === 237)), 'un meuble se pose dans un lieu');

  // la Bible
  await p.locator('#o-bible').click();
  await p.locator('.bible input').fill('Luc 15:20');
  await p.waitForSelector('.verset');
  verifie((await p.locator('.verset').first().textContent()).includes('Luc 15:20'), 'la Bible se cherche');

  // lire
  await p.keyboard.press('Escape');
  await p.locator('#o-texte').click();
  const t0 = await p.locator('.temps').textContent();
  await p.locator('.transport .rond').click();
  const avance = await p.waitForFunction(t => document.querySelector('.temps')?.textContent !== t, t0, { timeout: 8000 }).then(() => true, () => false);      // (chargé, l'ordinateur peut mettre plus d'une seconde à lancer la lecture)
  await p.locator('.transport .rond').click();
  verifie(avance, 'la vidéo se joue');

  // Claude modifie le fichier : la page suit ; deux écritures à la fois : on choisit, rien n'est écrasé
  const f2 = film(); f2.titre = 'Écrit par Claude';
  fs.writeFileSync(fichier, JSON.stringify(f2));
  await p.waitForFunction(() => document.querySelector('.titre-film').value === 'Écrit par Claude', null, { timeout: 8000 }).then(() => verifie(true, "ce qu'écrit Claude arrive tout seul"), () => verifie(false, "ce qu'écrit Claude arrive tout seul"));
  await p.locator('.titre-film').fill('Écrit par moi');
  const f3 = film(); f3.passage = 'Luc 15:20';
  fs.writeFileSync(fichier, JSON.stringify(f3));
  await p.keyboard.press('Enter');
  await p.evaluate(() => document.activeElement.blur());
  await p.waitForSelector('dialog[open]', { timeout: 8000 });
  verifie(film().passage === 'Luc 15:20', "un conflit n'écrase rien");
  await p.locator('dialog .bouton', { hasText: 'Garder la mienne' }).click();
  await ecrit(f => f.titre === 'Écrit par moi', 'et la version choisie est gardée');

  // la barre : où en est la vidéo (quatre étapes, celle à faire marquée) et la prochaine étape en un bouton ; les outils dans « Plus »
  await p.waitForSelector('.prochaine-etape:not([disabled])', { timeout: 10000 }).catch(() => {});
  verifie(await p.locator('.progression .etape').count() === 4 && await p.locator('.prochaine-etape').isVisible() && await p.locator('.progression .etape[aria-current=step]').count() === 1,
    'la barre dit où en est la vidéo, et la prochaine étape');
  // une commande (depuis « Plus »), ses alertes rangées à leur plan
  await p.locator('.barre .menu > .bouton').click();
  await p.locator('.menu-choix', { hasText: 'Contrôler toutes les images' }).click();
  const rangee = p.locator('.paragraphe').nth(1).locator('.points', { hasText: 'corps coupé' });
  verifie(await rangee.waitFor({ timeout: 8000 }).then(() => true, () => false), "une alerte d'image se range sous son plan");

  // une note pour Claude : écrite sur un plan, elle se voit dans le texte et se copie en une demande
  await p.keyboard.press('Escape');
  await p.locator('.numero').nth(0).click();
  await p.locator('.inspecteur .note-champ textarea').fill('Le père est trop petit');
  await p.keyboard.press('Tab');
  await ecrit(f => f.plans[0].note === 'Le père est trop petit', 'une note pour Claude se pose sur un plan');
  // et Claude sait où en est Alexis : la vidéo, le plan, ce qu'il vient de faire
  const fSession = path.join(path.dirname(path.dirname(fichier)), '.atelier', 'session.json');
  let vu = null;
  for (let k = 0; k < 40; k++) { try { vu = JSON.parse(fs.readFileSync(fSession, 'utf8')); if (vu.vue?.plan === 1 && vu.video === nom) break; } catch { /* pas encore écrit */ } await new Promise(r => setTimeout(r, 150)); }
  verifie(vu?.video === nom && vu?.vue?.plan === 1, 'Claude voit la vidéo et le plan ouverts');
  await p.waitForSelector('.paragraphe .note-claude');
  verifie(await p.locator('.notes-claude').isVisible(), 'et la demande pour Claude est prête à copier');

  // dupliquer un plan
  const avantCopie = film().plans.length;
  await p.locator('.inspecteur .entete .bouton[title="Dupliquer ce plan"]').click();
  await ecrit(f => f.plans.length === avantCopie + 1 && f.plans[1].note === 'Le père est trop petit', 'un plan se duplique');

  // ce que cache TikTok, les raccourcis
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press('z');
  verifie(await p.locator('.zones-tiktok').isVisible(), 'les zones de TikTok se montrent (Z)');
  await p.keyboard.press('?');
  verifie(await p.locator('dialog[open] .raccourcis').isVisible(), "l'aide des raccourcis s'ouvre (?)");
  await p.keyboard.press('Escape');

  // Claude dans l'atelier : la demande part avec ce qu'on regarde (et l'endroit montré) ; ses étapes se voient ; la vidéo
  // change sous nos yeux ; tout se défait ; pendant qu'il travaille, rien ne s'écrit à la main ; il s'arrête à la demande
  await p.keyboard.press('c');
  await p.waitForSelector('#p-claude:not([hidden]) .compose textarea');
  verifie(await p.evaluate(() => document.activeElement?.matches('.compose textarea')), 'C ouvre Claude, prêt à écrire');
  const titreAvant = film().titre;
  await p.locator('.contexte-claude .bouton', { hasText: 'Montrer un endroit' }).click();
  const cq = await p.locator('.calque').boundingBox();
  await p.mouse.click(cq.x + cq.width * .5, cq.y + cq.height * .4);
  verifie(await p.locator('.jeton-contexte.point').isVisible() && await p.locator('.repere-point').isVisible(), "l'endroit montré se voit (sur l'image et dans la demande)");
  await p.locator('.compose textarea').fill("TITRE: Écrit par Claude dans l'atelier");
  await p.keyboard.press('Enter');
  verifie(await p.locator('.echange.en-cours .etapes-claude li').first().waitFor({ timeout: 6000 }).then(() => true, () => false), "ses étapes se voient pendant qu'il travaille");
  await ecrit(f => f.titre === "Écrit par Claude dans l'atelier", 'Claude modifie la vidéo');
  await p.waitForSelector('.echange.fait .reponse-claude', { timeout: 15000 });
  await p.waitForFunction(() => document.querySelector('.titre-film').value === "Écrit par Claude dans l'atelier", null, { timeout: 8000 }).then(() => verifie(true, 'et la page suit'), () => verifie(false, 'et la page suit'));
  verifie((await p.locator('.echange.fait .ctx').innerText()).includes('un endroit montré'), "la demande garde ce qu'on regardait");
  await p.locator('.echange.fait .bouton', { hasText: 'Revenir à avant' }).click();
  await p.locator('dialog .bouton.or', { hasText: 'Revenir à avant' }).click();
  await ecrit(f => f.titre === titreAvant, 'et tout se défait');
  await p.locator('.compose textarea').fill('LENT');
  await p.keyboard.press('Enter');
  await p.waitForSelector('#o-claude.travaille');
  const pendant = film().titre;
  await p.locator('.titre-film').fill('À la main');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  verifie(film().titre === pendant && await p.locator('.titre-film').inputValue() === pendant, "pendant qu'il travaille, rien ne s'écrit à la main (et le champ reprend sa valeur)");
  await p.locator('.envoi .bouton', { hasText: 'Arrêter' }).click();
  verifie(await p.locator('.echange.arrete').waitFor({ timeout: 10000 }).then(() => true, () => false), "il s'arrête à la demande");
  await p.waitForSelector('#o-claude:not(.travaille)', { timeout: 5000 });
  verifie(await p.locator('.echange.arrete .bouton', { hasText: 'Reprendre' }).isVisible(), "et se reprend là où il s'est arrêté");

  // la limite du forfait en pleine création : ce qui est fait reste, la demande attend, puis reprend exactement d'ici
  await p.locator('.compose textarea').fill('LIMITE');
  await p.keyboard.press('Enter');
  const enPause = p.locator('.echange.pause .pause-claude');
  verifie(await enPause.waitFor({ timeout: 15000 }).then(() => true, () => false), 'la limite du forfait met la demande en pause');
  verifie(film().titre === 'Partiel' && (await enPause.innerText()).includes('Il reprend tout seul') && await p.locator('#o-claude.pause').count() === 1, "ce qu'il a fait reste, il dit quand il reprendra");
  await enPause.locator('.lien', { hasText: 'Ne pas reprendre tout seul' }).click();
  verifie(await p.locator('.pause-claude .lien', { hasText: 'Reprendre tout seul' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'on choisit de ne pas reprendre tout seul');
  await p.locator('.pause-claude .bouton', { hasText: 'Reprendre maintenant' }).click();
  await ecrit(f => f.titre === 'Repris', 'la reprise finit la même demande');
  await p.waitForSelector('#o-claude:not(.travaille):not(.pause)', { timeout: 10000 });
  verifie(await p.locator('.echange.fait .etapes-claude li.reprise').count() === 1 && await p.locator('.echange').count() === 3, 'une seule demande, la reprise marquée dans ses étapes');

  // la page Analyse : ouverte sur une vidéo (#analyse/<nom>), ses chiffres se notent dans la fiche ; ils vont dans
  // publication.json, JAMAIS dans video.json (le MP4 resterait « à refaire ») ; la vidéo compte alors comme publiée
  const publication = path.join(path.dirname(fichier), 'publication.json'), avantChiffres = fs.statSync(fichier).mtimeMs;
  await p.goto(url + '/#analyse');
  await p.waitForSelector('.page-analyse .titre-page h1');
  verifie(await p.locator('.entete-site nav a[aria-current=page]').innerText() === 'Analyse', 'la page où l\'on est s\'allume dans le haut');
  await rienDeVide('analyse');
  await p.goto(url + `/#analyse/${nom}`);
  await p.waitForSelector('dialog fieldset.plateforme');
  const tiktok = p.locator('dialog fieldset.plateforme', { hasText: 'TikTok' });
  await tiktok.getByLabel('Vues', { exact: true }).fill('1500');
  await tiktok.getByLabel('Jusqu\'au bout (%)').fill('31.5');
  await p.locator('dialog fieldset.vies-touchees').getByLabel('Demandes de prière').fill('2');
  await p.locator('dialog fieldset.vies-touchees').getByLabel('Demandes de prière').press('Tab');
  let pub = null;
  for (let k = 0; k < 50 && !(pub && pub.vies?.prieres === 2); k++) { await new Promise(r => setTimeout(r, 120)); try { pub = JSON.parse(fs.readFileSync(publication, 'utf8')); } catch { /* il s'écrit */ } }
  verifie(pub?.plateformes?.tiktok?.vues === 1500 && pub.plateformes.tiktok.jusqu_au_bout === 31.5 && pub.vies.prieres === 2, 'les chiffres notés vont dans publication.json');
  verifie(!!pub?.date, 'des chiffres notés : la vidéo compte comme publiée (aujourd\'hui)');
  verifie(fs.statSync(fichier).mtimeMs === avantChiffres, 'video.json n\'a pas bougé : le MP4 reste à jour');
  await p.locator('dialog .bouton', { hasText: 'Fermer' }).last().click();
  await p.waitForFunction(() => /1\s500/.test(document.querySelector('.chiffres-videos')?.innerText || ''));
  verifie(/2 vies? touchées?|Vies touchées\s*2/i.test(await p.locator('.bilan').innerText()), 'le bilan compte les vies touchées');
  await rienDeVide('analyse avec chiffres');
  // la page Identité : la marque, les couleurs lues dans identite.css (une seule source), l'aperçu du profil
  await p.locator('.entete-site nav a', { hasText: 'Identité' }).click();
  await p.waitForSelector('.page-identite .marque-grande svg');
  const couleurs = await p.locator('.couleurs li').allInnerTexts();
  verifie(couleurs.length === 8 && couleurs.some(x => x.includes('#ffd36b')), 'les couleurs de l\'identité, avec leur code');
  verifie(await p.locator('.grille-profil img').count() >= 0 && await p.locator('.apercu-profil .profil-haut .rond-profil svg').count() === 1, 'l\'aperçu du profil, avec la photo de profil');
  await rienDeVide('identité');

  // la corbeille : une vidéo s'y met et s'en ressort (une seconde sur l'accueil d'abord, comme une main : une requête partie
  // de la vidéo juste avant de la quitter aurait sinon sa réponse après la mise à la corbeille)
  await p.goto(url + '/#/');
  await p.waitForSelector('a.arche');
  await p.waitForTimeout(1000);
  const carte = p.locator('li.avec-menu', { has: p.locator(`a[href="#/${nom}"]`) });
  await carte.locator('.menu > .bouton').click({ force: true });
  await carte.locator('.menu-choix', { hasText: 'corbeille' }).click();
  await p.locator('dialog .bouton.danger', { hasText: 'Mettre à la corbeille' }).click();
  await p.waitForSelector(`a[href="#/${nom}"]`, { state: 'detached' });
  verifie(!fs.existsSync(fichier), 'une vidéo se met à la corbeille');
  await p.locator('.outils .bouton', { hasText: 'Corbeille' }).click();
  await p.locator('dialog .bouton', { hasText: 'Remettre' }).first().click();
  for (let k = 0; k < 40 && !fs.existsSync(fichier); k++) await new Promise(r => setTimeout(r, 100));
  verifie(fs.existsSync(fichier) && film().plans.length === avantCopie + 1, 'et en ressort telle quelle');
  await p.waitForSelector('dialog[open] .corbeille p.aide');
  await rienDeVide('corbeille vide');

  verifie(!erreurs.length, 'aucune erreur dans la page' + (erreurs.length ? ' : ' + erreurs.slice(0, 3).join(' | ') : ''));
  await b.close();
  process.exit(soucis.length ? 1 : 0);
})().catch(async e => {
  console.log('ÉCHEC', e.message);
  if (page) {                          // (de quoi comprendre : ce que montre la colonne de droite, l'image de la page)
    console.log('colonne de droite :', (await page.locator('.inspecteur').innerText().catch(() => '?')).slice(0, 300).replace(/\s+/g, ' '));
    const image = path.join(require('os').tmpdir(), 'atelier_e2e_echec.png');
    await page.screenshot({ path: image }).then(() => console.log('image :', image), () => {});
  }
  process.exit(1);
});
