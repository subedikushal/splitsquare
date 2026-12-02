import { avatarSpec } from '@/lib/avatar';
import { initials } from '@/lib/format';

const INK = '#2A2420';

/** A generated face for a seed, drawn as an inline SVG on a 64×64 grid. */
export function AvatarFace({ seed, className = 'size-9' }: { seed: string; className?: string }) {
  const a = avatarSpec(seed);
  return (
    <svg viewBox="0 0 64 64" className={`${className} shrink-0 rounded-full`} aria-hidden>
      <circle cx="32" cy="32" r="32" fill={a.background} />
      {a.hair === 'long' ? <path d="M12 34c0-14 9-24 20-24s20 10 20 24v22H12z" fill={a.hairColor} /> : null}
      {a.hair === 'bun' ? <circle cx="32" cy="11" r="7" fill={a.hairColor} /> : null}
      <ellipse cx="32" cy="36" rx="17" ry="19" fill={a.skin} />
      <ellipse cx="15.5" cy="37" rx="2.6" ry="3.6" fill={a.skin} />
      <ellipse cx="48.5" cy="37" rx="2.6" ry="3.6" fill={a.skin} />
      <Hair style={a.hair} color={a.hairColor} />
      <Eyes kind={a.eyes} />
      {a.cheeks ? (
        <g fill="#F26B6B" opacity="0.28">
          <circle cx="22" cy="43" r="3.2" />
          <circle cx="42" cy="43" r="3.2" />
        </g>
      ) : null}
      <Mouth kind={a.mouth} />
      {a.glasses ? (
        <g fill="none" stroke={INK} strokeWidth="1.6">
          <circle cx="25" cy="37" r="5" />
          <circle cx="39" cy="37" r="5" />
          <path d="M30 37h4" />
        </g>
      ) : null}
    </svg>
  );
}

function Hair({ style, color }: { style: string; color: string }) {
  switch (style) {
    case 'short':
      return <path d="M15 33c0-12 7-18 17-18s17 6 17 18c-3-6-9-9-17-9s-14 3-17 9z" fill={color} />;
    case 'side':
      return <path d="M15 34c-1-13 7-20 18-20 9 0 16 6 16 16-6-1-12-4-16-9-3 6-9 10-18 13z" fill={color} />;
    case 'bun':
    case 'long':
      return <path d="M15 35c0-12 7-19 17-19s17 7 17 19c-2-5-5-8-9-9-6 3-14 4-25 9z" fill={color} />;
    case 'curly':
      return (
        <g fill={color}>
          {[
            [18, 26],
            [24, 20],
            [32, 18],
            [40, 20],
            [46, 26],
            [16, 32],
            [48, 32],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="6" />
          ))}
        </g>
      );
    case 'spiky':
      return <path d="M15 31l3-11 5 5 4-9 5 7 5-7 4 9 5-5 3 11c-4-4-10-6-17-6s-13 2-17 6z" fill={color} />;
    default:
      return null;
  }
}

function Eyes({ kind }: { kind: string }) {
  switch (kind) {
    case 'happy':
      return (
        <g fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round">
          <path d="M22 38q3-4 6 0" />
          <path d="M36 38q3-4 6 0" />
        </g>
      );
    case 'wink':
      return (
        <g>
          <circle cx="25" cy="37" r="2.3" fill={INK} />
          <path d="M36 37h6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'wide':
      return (
        <g>
          <circle cx="25" cy="37" r="3.6" fill="#fff" />
          <circle cx="39" cy="37" r="3.6" fill="#fff" />
          <circle cx="25.6" cy="37.6" r="2" fill={INK} />
          <circle cx="39.6" cy="37.6" r="2" fill={INK} />
        </g>
      );
    default:
      return (
        <g fill={INK}>
          <circle cx="25" cy="37" r="2.3" />
          <circle cx="39" cy="37" r="2.3" />
        </g>
      );
  }
}

function Mouth({ kind }: { kind: string }) {
  switch (kind) {
    case 'grin':
      return <path d="M25 45q7 7 14 0z" fill={INK} />;
    case 'small':
      return <path d="M29 46q3 2 6 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
    case 'open':
      return <ellipse cx="32" cy="47" rx="3" ry="3.4" fill={INK} />;
    default:
      return <path d="M25 45q7 6 14 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
  }
}

/** A person's picture: the face they picked, else their Google photo, else their initials. */
export function PersonAvatar({ name, avatar, imageUrl, className = 'size-9 text-[13px]' }: { name: string; avatar: string | null; imageUrl: string | null; className?: string }) {
  if (avatar) return <AvatarFace seed={avatar} className={className} />;
  if (imageUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt="" referrerPolicy="no-referrer" className={`${className} shrink-0 rounded-full object-cover`} />;
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-full bg-surface-2 font-semibold`} aria-hidden>
      {initials(name)}
    </span>
  );
}
