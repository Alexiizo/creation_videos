// The video frame and what the apps really show of it.

export const FRAME = { width: 1080, height: 1920, fps: 30 } as const;

/**
 * What TikTok and Instagram really show (measured 30/11/2026 on Alexis's screens, iPhone 19.5:9): the 9:16 video fills
 * the height, its sides are cropped (~97 px each), the status bar and "Reels"/"Search" cover the top, the button column
 * (profile, like, comments, share) covers the right edge, the account name and caption cover the bottom.
 */
export const SAFE = {
  top: 240,
  bottom: 1480,
  left: 100,
  right: 980,
  buttons: { x: 860, y0: 830, y1: 1700 },
} as const;

/**
 * Captions sit below the chin (the camera keeps every chin above y 1220) and above the caption of the app (1480), beside
 * the buttons: their column stops before x 860.
 */
export const CAPTION_COLUMN = { left: 110, right: 850, center: 480, y: 1330 } as const;

/** No framing may put the chin lower than this: the captions start just below. */
export const CHIN_LIMIT = 1220;

/** Top band for the written hook and overlays (above the mascot's face). */
export const TOP_BAND = { left: 110, right: 970, center: 540, top: SAFE.top + 30 } as const;
