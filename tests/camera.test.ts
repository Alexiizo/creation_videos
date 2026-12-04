import { describe, expect, it } from 'vitest';
import { HEAD_R } from '../src/engine/character/rig';
import { CHIN_LIMIT, SAFE } from '../src/engine/frame';
import { cameraAt } from '../src/engine/scene/camera';
import { overlayHeight, TOP_BOX } from '../src/engine/scene/layout';
import { compile } from '../src/engine/timeline/compile';
import { Overlay, SHOTS, Video, type VideoInput } from '../src/shared/schemas/video';

/** Chin and hair line, in head radii below / above the head centre. */
const CHIN = 1.04;
const HAIR = 1.35;
const OVERLAYS: VideoInput['lines'][number]['overlay'][] = [
  { kind: 'card', text: 'Vu ✓✓ 21:42' },
  { kind: 'card', text: 'Une carte beaucoup plus longue qui prend trois lignes au moins sur le téléphone' },
  { kind: 'list', title: 'Trois raisons', items: [{ text: 'Un' }, { text: 'Deux' }, { text: 'Trois' }] },
  { kind: 'stat', value: '73 %', label: 'des gens', source: 'nos chiffres' },
  { kind: 'cta', appName: 'Nova', text: 'Essaie' },
];

function timelineOf(lines: VideoInput['lines']) {
  return compile(Video.parse({ id: 'cam', title: 'Cam', mascot: 'nova', lines }));
}

describe('camera framing', () => {
  it('keeps every chin above the captions and every face inside the frame, for every shot', () => {
    const timeline = timelineOf(
      SHOTS.map((shot, i) => ({ id: `l${i}`, text: 'Une phrase assez longue pour durer.', shot })),
    );
    for (const line of timeline.lines) {
      const cam = cameraAt(timeline, (line.start + line.end) / 2);
      expect(cam.y + CHIN * HEAD_R * cam.scale).toBeLessThanOrEqual(CHIN_LIMIT);
      expect(cam.y - HAIR * HEAD_R * cam.scale).toBeGreaterThanOrEqual(SAFE.top);
    }
  });

  it('steps the mascot down under a top insert, never under the insert', () => {
    const timeline = timelineOf(
      OVERLAYS.map((overlay, i) => ({ id: `l${i}`, text: 'Regarde bien ça, deux secondes.', overlay })),
    );
    timeline.lines.forEach((line, i) => {
      const overlay = OVERLAYS[i];
      if (!overlay) return;
      const cam = cameraAt(timeline, (line.start + line.end) / 2);
      const insertBottom = TOP_BOX.y + overlayHeight(Overlay.parse(overlay));
      expect(cam.y - HAIR * HEAD_R * cam.scale).toBeGreaterThanOrEqual(insertBottom);
      expect(cam.y + CHIN * HEAD_R * cam.scale).toBeLessThanOrEqual(CHIN_LIMIT);
    });
  });
});
