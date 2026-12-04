// Si la page reste vide (un module de l'atelier n'a pas pu se charger : le plus souvent un bloqueur de publicité qui
// prend un nom de fichier pour un pistage), on le dit au lieu de laisser un écran bleu muet. Un script simple, pas un
// module : il tourne même quand les modules sont bloqués. Dès que l'atelier se dessine, il remplace ce message.
(function () {
  var ATTENTE = 6000;                                // ms : l'atelier se dessine d'habitude en moins d'une seconde
  setTimeout(function () {
    var app = document.getElementById('app');
    if (!app || app.childElementCount) return;
    var main = document.createElement('main'), titre = document.createElement('h1'), texte = document.createElement('p'), bouton = document.createElement('button');
    main.className = 'accueil secours';
    titre.textContent = "L'atelier n'a pas pu se charger";
    texte.textContent = "Une partie de la page a été bloquée. Si tu as un bloqueur de publicité (uBlock, AdBlock…), désactive-le pour localhost, puis recharge. Sinon, ferme l'atelier et rouvre-le.";
    bouton.className = 'bouton or';
    bouton.type = 'button';
    bouton.textContent = 'Recharger la page';
    bouton.onclick = function () { location.reload(); };
    main.append(titre, texte, bouton);
    app.append(main);
  }, ATTENTE);
})();
