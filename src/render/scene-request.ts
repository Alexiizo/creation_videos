// Node side: gathers everything the render page needs to draw a video (video, mascot, valid voice timings).

import { voiceState } from '../server/voice/clips';
import { paths, readJson } from '../server/workspace';
import { Mascot } from '../shared/schemas/mascot';
import { Video } from '../shared/schemas/video';
import type { SceneRequest } from './page/api';

export async function sceneRequest(videoId: string): Promise<SceneRequest> {
  const video = await readJson(paths.video(videoId), Video);
  const mascot = await readJson(paths.mascot(video.mascot), Mascot);
  const { timings } = await voiceState(video, mascot);
  const voice = Object.keys(timings).length > 0 ? timings : undefined;
  return { video, mascot, voice, assetBase: `/workspace/videos/${video.id}/` };
}
