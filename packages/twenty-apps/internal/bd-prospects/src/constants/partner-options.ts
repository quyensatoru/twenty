// The statuses BD already uses on the Leads_Partner sheet, plus the two steps
// before a reply, so an import needs no mapping by hand.
export const PARTNER_STATUS_OPTIONS = [
  {
    id: '69c79593-238d-4aee-aa87-6893afb12d8f',
    value: 'NOT_CONTACTED',
    label: 'Not contacted',
    position: 0,
    color: 'gray',
  },
  {
    id: 'cb9fddca-a01b-4a06-baad-2c80aef5cd6f',
    value: 'CONTACTED',
    label: 'Contacted',
    position: 1,
    color: 'blue',
  },
  {
    id: '39a0dfce-9be0-4797-a7f6-e54adeb7c783',
    value: 'INTERESTED',
    label: 'Interested',
    position: 2,
    color: 'turquoise',
  },
  {
    id: '5d0b195b-2f6e-4268-bb4c-29ee39f4d84b',
    value: 'MEETING',
    label: 'Meeting',
    position: 3,
    color: 'purple',
  },
  {
    id: '283886c4-d85c-43d9-bf0e-52dcc731bd91',
    value: 'PROPOSAL',
    label: 'Proposal',
    position: 4,
    color: 'orange',
  },
  {
    id: '32b1388a-7c2c-471e-a4b2-de094ed0c903',
    value: 'WON',
    label: 'Won',
    position: 5,
    color: 'green',
  },
  {
    id: '7381f7fd-157e-4865-a5a3-46d4ae077074',
    value: 'SOFT_NO',
    label: 'Soft no',
    position: 6,
    color: 'yellow',
  },
  {
    id: '7414fd9b-a3cf-4297-83cb-d3fd34240dd2',
    value: 'NOT_INTERESTED',
    label: 'Not interested',
    position: 7,
    color: 'red',
  },
] as const;

export type PartnerStatus = (typeof PARTNER_STATUS_OPTIONS)[number]['value'];

export const PARTNER_DEFAULT_STATUS: PartnerStatus = 'NOT_CONTACTED';

// A soft no asked to be contacted later, so it stays open.
export const PARTNER_CLOSED_STATUSES: PartnerStatus[] = [
  'WON',
  'NOT_INTERESTED',
];

export const PARTNER_TYPE_OPTIONS = [
  {
    id: '2cdcc3f2-7a80-4e02-882b-04306609af4f',
    value: 'AGENCY',
    label: 'Agency',
    position: 0,
    color: 'blue',
  },
  {
    id: 'b1a6e95b-8517-491f-8b1d-a09f8b63f479',
    value: 'TECH_PARTNER',
    label: 'Tech partner',
    position: 1,
    color: 'purple',
  },
  {
    id: '1d3d2be4-a368-40ad-9693-745a25dc73fb',
    value: 'AFFILIATE',
    label: 'Affiliate',
    position: 2,
    color: 'green',
  },
  {
    id: 'dcbbad9c-84f7-4607-b27b-25dde691a99f',
    value: 'OTHER',
    label: 'Other',
    position: 3,
    color: 'gray',
  },
] as const;

export type PartnerType = (typeof PARTNER_TYPE_OPTIONS)[number]['value'];
