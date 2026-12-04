// Pure math helpers. Every engine function is a pure function of time: no Math.random, no state between frames.

export const TAU = Math.PI * 2;

export function clamp(x: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, x));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function invLerp(a: number, b: number, x: number): number {
  return a === b ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a));
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = invLerp(a, b, x);
  return t * t * (3 - 2 * t);
}

export const ease = {
  outCubic: (t: number): number => 1 - (1 - clamp(t)) ** 3,
  inCubic: (t: number): number => clamp(t) ** 3,
  inOutCubic: (t: number): number => {
    const x = clamp(t);
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  },
  outQuad: (t: number): number => 1 - (1 - clamp(t)) ** 2,
  inOutSine: (t: number): number => -(Math.cos(Math.PI * clamp(t)) - 1) / 2,
  /** Overshoots then settles: the "pop" of TikTok editing. */
  outBack: (t: number, overshoot = 1.70158): number => {
    const x = clamp(t) - 1;
    return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
  },
  /** A damped spring settling to 1 (one or two visible wobbles). */
  outSpring: (t: number, wobble = 7, damping = 6): number => {
    const x = clamp(t);
    return 1 - Math.exp(-damping * x) * Math.cos(wobble * x);
  },
};

/**
 * Envelope of something that exists between `start` and `end`, with an attack and a release (0..1).
 * Used for gestures, punches, overlays: always continuous, so nothing ever jumps.
 */
export function envelope(t: number, start: number, end: number, attack: number, release: number): number {
  if (t <= start || t >= end + release) return 0;
  const up = attack > 0 ? clamp((t - start) / attack) : 1;
  const down = t > end ? 1 - clamp((t - end) / Math.max(release, 1e-6)) : 1;
  return Math.min(up, down);
}

/** A short bump (0 → 1 → 0) centred on `at`, `width` seconds wide. */
export function bump(t: number, at: number, width: number): number {
  const x = (t - at) / (width / 2);
  if (x <= -1 || x >= 1) return 0;
  return 0.5 + 0.5 * Math.cos(Math.PI * x);
}

/** FNV-1a hash of a string: stable seeds from ids. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth deterministic noise in [-1, 1]: a sum of three sines with seeded phases (cheap, random-access in time). */
export function wobble(seed: number, t: number, speed = 1): number {
  const r = prng(seed);
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  const p3 = r() * TAU;
  const x = t * speed;
  return (Math.sin(x * 1.0 + p1) * 0.5 + Math.sin(x * 2.3 + p2) * 0.3 + Math.sin(x * 4.1 + p3) * 0.2) / 1.0;
}

export function round(x: number, digits = 3): number {
  const k = 10 ** digits;
  return Math.round(x * k) / k;
}
