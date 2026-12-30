import { t } from 'twenty-sdk/front-component';

import {
  OUTREACH_KIND_OPTIONS,
  type OutreachKind,
} from '../../constants/outreach-options';
import { readColorScale } from './bd-theme';
import { BdMutedValue } from './bd-table';

const DOT_COLORS: Record<OutreachKind, string> = {
  FIRST_CONTACT: 'blue',
  FOLLOW_UP: 'blue',
  OUR_ANSWER: 'blue',
  REPLY: 'green',
  INBOUND: 'green',
  BOUNCE: 'red',
};

type OutreachDotsProps = { kinds: OutreachKind[] };

export const OutreachDots = ({ kinds }: OutreachDotsProps) => {
  if (kinds.length === 0) {
    return <BdMutedValue>{t('None')}</BdMutedValue>;
  }

  const description = kinds
    .map((kind) =>
      t(OUTREACH_KIND_OPTIONS.find(({ value }) => value === kind)?.label ?? ''),
    )
    .join(', ');

  return (
    <span
      role="img"
      aria-label={description}
      title={description}
      style={{ display: 'inline-flex', gap: 3, verticalAlign: 'middle' }}
    >
      {kinds.map((kind, index) => (
        <span
          key={index}
          style={{
            background: readColorScale(DOT_COLORS[kind]).solid,
            borderRadius: '50%',
            height: 8,
            width: 8,
          }}
        />
      ))}
    </span>
  );
};
