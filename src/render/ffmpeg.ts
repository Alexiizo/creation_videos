// ffmpeg, shipped with the project (ffmpeg-static): nothing to install on the machine. Always called with an argument
// list (never through a shell).

import { execFile } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';

const MAX_LOG = 4000;

export function ffmpegBinary(): string {
  if (!ffmpegPath) throw new Error('ffmpeg is not available for this platform (ffmpeg-static)');
  return ffmpegPath;
}

export function runFfmpeg(args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      ffmpegBinary(),
      ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      { maxBuffer: 16 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) reject(new Error(`ffmpeg failed: ${stderr.slice(-MAX_LOG) || error.message}`));
        else resolve();
      },
    );
  });
}
