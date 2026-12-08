import { readInitials } from '../screens/settings/utils/member-form.util';

const AVATAR_TONES = [
  { background: '#fde7d9', color: '#9a3412' },
  { background: '#e3effd', color: '#1e4f9c' },
  { background: '#e8f6ee', color: '#166534' },
  { background: '#f3e8fd', color: '#6b21a8' },
  { background: '#fdf2d6', color: '#854d0e' },
  { background: '#e0f4f6', color: '#0f5e6b' },
] as const;

// A stable colour per member, so a face keeps its colour across reloads.
const readAvatarTone = (seed: string) => {
  const sum = [...seed].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );

  return AVATAR_TONES[sum % AVATAR_TONES.length];
};

type ShiftAvatarProps = { name: string; seed: string };

export const ShiftAvatar = ({ name, seed }: ShiftAvatarProps) => (
  <span
    aria-hidden
    style={{
      ...readAvatarTone(seed),
      alignItems: 'center',
      borderRadius: '50%',
      display: 'inline-flex',
      flex: 'none',
      fontSize: 9,
      fontWeight: 700,
      height: 20,
      justifyContent: 'center',
      width: 20,
    }}
  >
    {readInitials(name)}
  </span>
);
