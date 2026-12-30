import { t, useLocale } from 'twenty-sdk/front-component';

import { LEAD_STATUS_OPTIONS } from '../../constants/lead-options';
import { type BdLead } from '../../utils/bd-contact';
import { formatInstantDay } from '../utils/format-date';
import { BdSection } from './bd-layout';
import { BdOptionTag } from './bd-tag';
import { BD_TOKENS, spacing } from './bd-theme';

type MerchantLeadsProps = { leads: BdLead[] };

// Lead Hub owns these, so the block only shows them.
export const MerchantLeads = ({ leads }: MerchantLeadsProps) => {
  const locale = useLocale();

  if (leads.length === 0) {
    return null;
  }

  return (
    <BdSection title={t('Lead Hub')}>
      {leads.map((lead) => (
        <div key={lead.id} style={{ padding: `${spacing(1)} 0` }}>
          <div
            style={{
              alignItems: 'center',
              display: 'flex',
              gap: spacing(2),
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontWeight: BD_TOKENS.fontWeightMedium }}>
              {lead.app ?? t('Unknown app')}
            </span>
            <BdOptionTag options={LEAD_STATUS_OPTIONS} value={lead.status} />
          </div>
          <div style={{ color: BD_TOKENS.textTertiary }}>
            {[
              lead.holderName,
              lead.lastContactAt === null
                ? null
                : t('Last contact {date}', {
                    date: formatInstantDay(lead.lastContactAt, locale),
                  }),
              lead.claimedAt === null || lead.lastContactAt !== null
                ? null
                : t('Claimed {date}', {
                    date: formatInstantDay(lead.claimedAt, locale),
                  }),
            ]
              .filter((part) => part !== null)
              .join(' · ')}
          </div>
        </div>
      ))}
    </BdSection>
  );
};
