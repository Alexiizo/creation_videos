import { describe, expect, it } from 'vitest';
import { paginate, syllables, tokenize } from '../src/engine/timeline/text';

describe('tokenize', () => {
  it('glues French opening quotes to the next word and closing ones to the previous word', () => {
    const tokens = tokenize('Mais le petit « vu » lui, il dit : non !');
    expect(tokens.map((t) => t.display)).toEqual(['Mais', 'le', 'petit', '« vu »', 'lui,', 'il', 'dit :', 'non !']);
  });

  it('keeps character offsets that cover the glued punctuation', () => {
    const text = 'le « vu » ici';
    const vu = tokenize(text)[1];
    expect(vu && text.slice(vu.start, vu.end)).toBe('« vu »');
  });

  it('never loses a trailing opening quote', () => {
    expect(tokenize('fin «').map((t) => t.display)).toEqual(['fin «']);
  });
});

describe('paginate', () => {
  it('never ends a caption page on a weak word', () => {
    const tokens = tokenize('Je vais te montrer le truc que personne ne te dit jamais');
    const pages = paginate(tokens, 'fr', { maxWords: 3, maxChars: 21 });
    for (const page of pages.slice(0, -1)) {
      const last = tokens[page[page.length - 1] ?? -1]?.display ?? '';
      expect(['le', 'te', 'que', 'ne', 'de', 'la', 'un', 'une']).not.toContain(last.toLowerCase());
    }
    expect(pages.flat()).toEqual(tokens.map((_, i) => i));
  });

  it('breaks after the end of a sentence', () => {
    const tokens = tokenize('Non, attends. Réfléchis deux secondes.');
    const pages = paginate(tokens, 'fr', { maxWords: 3, maxChars: 21 });
    expect(pages[0]?.map((i) => tokens[i]?.display)).toEqual(['Non,', 'attends.']);
  });
});

describe('syllables', () => {
  it('counts French syllables without the mute final e', () => {
    expect(syllables('répondre', 'fr')).toBe(2);
    expect(syllables('commentaire', 'fr')).toBe(3);
  });
});
