import { describe, expect, it } from 'vitest';
import { InvalidDataError, safeJoin } from '../src/server/workspace';
import { Overlay, Video } from '../src/shared/schemas/video';

describe('honesty rules in the schema', () => {
  it('refuses a number without its source', () => {
    expect(Overlay.safeParse({ kind: 'stat', value: '73 %', label: 'des gens' }).success).toBe(false);
  });

  it('refuses a comment that is not a real one', () => {
    expect(Overlay.safeParse({ kind: 'comment', author: '@a', text: 'Trop bien' }).success).toBe(false);
    expect(Overlay.safeParse({ kind: 'comment', author: '@a', text: 'Trop bien', real: true }).success).toBe(true);
  });
});

describe('video schema', () => {
  it('fills defaults and refuses unsafe ids', () => {
    const v = Video.parse({ id: 'demo', title: 'Démo', mascot: 'nova', lines: [{ id: 'l1', text: 'Salut.' }] });
    expect(v.captions.maxWords).toBe(3);
    expect(Video.safeParse({ ...v, id: '../etc' }).success).toBe(false);
  });
});

describe('safeJoin', () => {
  it('refuses any path outside its base', () => {
    expect(() => safeJoin('/base', '../etc/passwd')).toThrow(InvalidDataError);
    expect(() => safeJoin('/base', '/etc/passwd')).toThrow(InvalidDataError);
    expect(safeJoin('/base', 'videos/demo/video.json')).toBe('/base/videos/demo/video.json');
  });
});
