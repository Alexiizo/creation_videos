// Le haut des pages de l'atelier (hors d'une vidéo) : la marque, et les trois endroits — les vidéos, ce qu'elles ont fait,
// notre identité. La page où l'on est s'allume en or, comme le mot dit.
import { h } from './ui.js';
import { elementMarque } from './marque.js';

export const PAGES = [['videos', 'Vidéos', '#/'], ['analyse', 'Analyse', '#analyse'], ['identite', 'Identité', '#identite']];

export function entete(ici, ...outils) {
  return h('header', { class: 'entete-site' },
    h('a', { class: 'signature', href: '#/', 'aria-label': "L'atelier : toutes les vidéos" }, elementMarque({ decor: true }), h('span', {}, "L'atelier")),
    h('nav', { 'aria-label': 'Les pages' }, h('ul', {}, PAGES.map(([id, nom, lien]) => h('li', {}, h('a', { href: lien, 'aria-current': id === ici ? 'page' : undefined }, nom))))),
    h('div', { class: 'outils' }, ...outils));
}
