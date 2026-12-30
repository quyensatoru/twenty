import { type IconMail } from 'twenty-ui/icon';

import { BD_TOKENS, readColorScale } from './bd-theme';

type ActivityDotProps = {
  Icon: typeof IconMail;
  color: string;
  isPending?: boolean;
};

export const ActivityDot = ({
  Icon,
  color,
  isPending = false,
}: ActivityDotProps) => {
  const { soft, ink, solid } = readColorScale(color);

  return (
    <span
      aria-hidden="true"
      style={{
        alignItems: 'center',
        background: isPending ? BD_TOKENS.background : soft,
        border: isPending ? `1px dashed ${solid}` : 'none',
        borderRadius: '50%',
        boxSizing: 'border-box',
        color: ink,
        display: 'inline-flex',
        flexShrink: 0,
        height: 20,
        justifyContent: 'center',
        width: 20,
      }}
    >
      <Icon size={12} />
    </span>
  );
};
