import { t } from 'twenty-sdk/front-component';

import { BD_TOKENS, ELLIPSIS_STYLE, readColorScale, spacing } from './bd-theme';

export type BdOption = { value: string; label: string; color: string };

export const findOption = (
  options: readonly BdOption[],
  value: string | null,
): BdOption | undefined => options.find((option) => option.value === value);

type BdOptionTagProps = {
  options: readonly BdOption[];
  value: string | null;
  prefix?: string;
};

export const BdOptionTag = ({ options, value, prefix }: BdOptionTagProps) => {
  const option = findOption(options, value);

  if (option === undefined) {
    return (
      <span style={{ color: BD_TOKENS.textTertiary }}>{t('Not set')}</span>
    );
  }

  const label =
    prefix === undefined ? t(option.label) : `${prefix}: ${t(option.label)}`;
  const { soft, ink } = readColorScale(option.color);

  // Not the twenty-ui Tag: its tooltip crashes on hover in the sandbox.
  return (
    <span
      title={label}
      style={{
        ...ELLIPSIS_STYLE,
        background: soft,
        borderRadius: BD_TOKENS.radiusSmall,
        color: ink,
        display: 'inline-block',
        height: 20,
        lineHeight: '20px',
        maxWidth: '100%',
        padding: `0 ${spacing(2)}`,
        verticalAlign: 'middle',
      }}
    >
      {label}
    </span>
  );
};

const AVATAR_COLORS = [
  'blue',
  'turquoise',
  'purple',
  'orange',
  'green',
  'sky',
  'pink',
  'yellow',
];

const pickColor = (seed: string) => {
  let hash = 0;

  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

type BdAvatarProps = { name: string; size?: number; isRound?: boolean };

export const BdAvatar = ({
  name,
  size = 20,
  isRound = false,
}: BdAvatarProps) => {
  const { soft, ink } = readColorScale(pickColor(name));

  return (
    <span
      aria-hidden="true"
      style={{
        alignItems: 'center',
        background: soft,
        borderRadius: isRound
          ? '50%'
          : size > 24
            ? BD_TOKENS.radius
            : BD_TOKENS.radiusSmall,
        color: ink,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: Math.round(size * 0.5),
        fontWeight: BD_TOKENS.fontWeightMedium,
        height: size,
        justifyContent: 'center',
        lineHeight: 1,
        width: size,
      }}
    >
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
};
