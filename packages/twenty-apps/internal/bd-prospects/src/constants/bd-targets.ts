import { type BdMetricKey } from '../utils/fetch-bd-metrics';

type BdMetricRow = { key: BdMetricKey; label: string; monthlyTarget: number };

export const MERCHANT_METRICS: BdMetricRow[] = [
  {
    key: 'merchantMessages',
    label: 'Merchants contacted, follow-ups included',
    monthlyTarget: 2200,
  },
  {
    key: 'merchantReplies',
    label: 'Merchants who replied (email or LinkedIn)',
    monthlyTarget: 8,
  },
  {
    key: 'merchantMeetings',
    label: 'Meetings and demos held',
    monthlyTarget: 2,
  },
  { key: 'merchantsOnboarded', label: 'Merchants onboarded', monthlyTarget: 1 },
];

export const PARTNER_METRICS: BdMetricRow[] = [
  {
    key: 'newPartnersContacted',
    label: 'New partners contacted',
    monthlyTarget: 6600,
  },
  { key: 'partnerMeetings', label: 'Meetings held', monthlyTarget: 4 },
  { key: 'partnersRegistered', label: 'Partners registered', monthlyTarget: 2 },
];
