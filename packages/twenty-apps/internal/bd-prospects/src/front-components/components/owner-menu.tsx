import { t } from 'twenty-sdk/front-component';

import { type BdMember } from '../../utils/bd-contact';
import { BdMenu } from './bd-menu';
import { BdAvatar } from './bd-tag';
import { BD_TOKENS } from './bd-theme';

const NO_OWNER = 'none';

type OwnerMenuProps = {
  ownerId: string | null;
  ownerName: string | null;
  members: BdMember[];
  onChange: (ownerId: string | null) => void;
  variant?: 'plain' | 'field';
};

export const OwnerMenu = ({
  ownerId,
  ownerName,
  members,
  onChange,
  variant = 'plain',
}: OwnerMenuProps) => (
  <BdMenu
    variant={variant}
    ariaLabel={t('Change owner')}
    value={ownerId ?? NO_OWNER}
    options={[
      { value: NO_OWNER, label: t('No owner') },
      ...members.map(({ id, name }) => ({
        value: id,
        label: name,
        startElement: <BdAvatar isRound name={name} />,
      })),
    ]}
    onSelect={(value) => onChange(value === NO_OWNER ? null : value)}
  >
    {ownerName === null ? (
      <span style={{ color: BD_TOKENS.textTertiary }}>{t('No owner')}</span>
    ) : (
      ownerName
    )}
  </BdMenu>
);
