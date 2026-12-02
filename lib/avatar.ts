/**
 * Generated avatars: a friendly face drawn from a short seed, so a profile picture needs no upload and
 * nothing is fetched from another site. The same seed always gives the same face.
 */

export const AVATAR_SEED = /^[a-z0-9]{4,16}$/;
export const isAvatarSeed = (s: string): boolean => AVATAR_SEED.test(s);

/** A new random seed, for the "shuffle" button. */
export function randomAvatarSeed(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-2);
}

const BACKGROUNDS = ['#F4A261', '#E76F51', '#2A9D8F', '#8AB17D', '#E9C46A', '#6D9DC5', '#B388EB', '#F28482', '#84A59D', '#5E81AC', '#FFB4A2', '#90BE6D'] as const;
const SKIN = ['#FFE3CC', '#F6CBA5', '#E9B48A', '#D29A6B', '#A86F47', '#7A4B2C'] as const;
const HAIR = ['#2B2118', '#4A3426', '#8B5A2B', '#D9A85B', '#B5523B', '#8E8E8E', '#22304D', '#F2EDE4'] as const;

export type HairStyle = 'none' | 'short' | 'side' | 'bun' | 'curly' | 'long' | 'spiky';
export type Eyes = 'dots' | 'happy' | 'wink' | 'wide';
export type Mouth = 'smile' | 'grin' | 'small' | 'open';

export interface AvatarSpec {
  readonly background: string;
  readonly skin: string;
  readonly hairColor: string;
  readonly hair: HairStyle;
  readonly eyes: Eyes;
  readonly mouth: Mouth;
  readonly cheeks: boolean;
  readonly glasses: boolean;
}

/** FNV-1a: turns the seed into a number to start the random sequence. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The parts of the face for a seed. */
export function avatarSpec(seed: string): AvatarSpec {
  let s = hash(seed) || 1;
  const next = (): number => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] as T;
  return {
    background: pick(BACKGROUNDS),
    skin: pick(SKIN),
    hairColor: pick(HAIR),
    hair: pick(['none', 'short', 'short', 'side', 'bun', 'curly', 'long', 'long', 'spiky'] as const),
    eyes: pick(['dots', 'dots', 'happy', 'wink', 'wide'] as const),
    mouth: pick(['smile', 'smile', 'grin', 'small', 'open'] as const),
    cheeks: next() < 0.45,
    glasses: next() < 0.2,
  };
}
