import { useState } from 'react';
import { AppPath, navigate, t } from 'twenty-sdk/front-component';
import {
  IconChevronRight,
  IconFileExport,
  IconFileImport,
  IconTable,
} from 'twenty-ui/icon';

import {
  EXPORT_PAGE_LAYOUT_UID,
  IMPORT_PAGE_LAYOUT_UID,
  IMPORT_PARTNERS_PAGE_LAYOUT_UID,
} from '../../constants/universal-identifiers';
import { openStandalonePage } from '../utils/open-standalone-page';
import { BdHeading } from './bd-layout';
import { BdThemeRoot } from './bd-theme-root';
import { BD_TOKENS, spacing, THIN_SCROLLBAR_STYLE } from './bd-theme';

const openTable = (objectNamePlural: string) =>
  void navigate(AppPath.RecordIndexPage, { objectNamePlural });

export const MorePage = () => {
  const groups = [
    {
      title: t('Import and export'),
      links: [
        {
          Icon: IconFileImport,
          title: t('Import partners'),
          description: t('Paste rows from the partner sheet or a CSV.'),
          onOpen: () =>
            void openStandalonePage(IMPORT_PARTNERS_PAGE_LAYOUT_UID),
        },
        {
          Icon: IconFileImport,
          title: t('Import merchants'),
          description: t('Add stores from a CSV, merged by domain.'),
          onOpen: () => void openStandalonePage(IMPORT_PAGE_LAYOUT_UID),
        },
        {
          Icon: IconFileExport,
          title: t('Export merchants'),
          description: t('Pick filters and columns, then download the file.'),
          onOpen: () => void openStandalonePage(EXPORT_PAGE_LAYOUT_UID),
        },
      ],
    },
    {
      title: t('Original tables'),
      links: [
        {
          Icon: IconTable,
          title: t('Partner table'),
          description: t('Edit many partners at once, saved views.'),
          onOpen: () => openTable('bdPartners'),
        },
        {
          Icon: IconTable,
          title: t('Merchant table'),
          description: t('Edit many merchants at once, saved views.'),
          onOpen: () => openTable('prospects'),
        },
        {
          Icon: IconTable,
          title: t('Deal table'),
          description: t('Every upsell deal, with its board and views.'),
          onOpen: () => openTable('upsellDeals'),
        },
        {
          Icon: IconTable,
          title: t('Call table'),
          description: t('Correct or delete a logged call.'),
          onOpen: () => openTable('bdCalls'),
        },
        {
          Icon: IconTable,
          title: t('Message table'),
          description: t('Correct or delete a logged message.'),
          onOpen: () => openTable('bdOutreaches'),
        },
      ],
    },
  ];

  return (
    <BdThemeRoot>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: spacing(6),
          ...THIN_SCROLLBAR_STYLE,
        }}
      >
        <div style={{ maxWidth: 640 }}>
          {groups.map(({ title, links }) => (
            <section
              key={title}
              aria-label={title}
              style={{ marginBottom: spacing(6) }}
            >
              <BdHeading>{title}</BdHeading>
              <div style={{ marginTop: spacing(2) }}>
                {links.map((link) => (
                  <MoreLink key={link.title} {...link} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </BdThemeRoot>
  );
};

type MoreLinkProps = {
  Icon: typeof IconTable;
  title: string;
  description: string;
  onOpen: () => void;
};

const MoreLink = ({ Icon, title, description, onOpen }: MoreLinkProps) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        alignItems: 'center',
        background: isHovered ? BD_TOKENS.backgroundSecondary : 'transparent',
        border: 'none',
        borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
        color: BD_TOKENS.textPrimary,
        cursor: 'pointer',
        display: 'flex',
        fontFamily: BD_TOKENS.fontFamily,
        fontSize: BD_TOKENS.fontSizeMd,
        gap: spacing(3),
        minHeight: 52,
        padding: `${spacing(1)} ${spacing(2)}`,
        textAlign: 'left',
        width: '100%',
      }}
    >
      <Icon size={16} color={BD_TOKENS.textTertiary} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontWeight: BD_TOKENS.fontWeightMedium,
          }}
        >
          {title}
        </span>
        <span style={{ color: BD_TOKENS.textTertiary }}>{description}</span>
      </span>
      <IconChevronRight size={16} color={BD_TOKENS.textTertiary} />
    </button>
  );
};
