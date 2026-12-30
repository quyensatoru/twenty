export const LEAD_STATUS_OPTIONS = [
  {
    id: 'da17d6c8-b7f5-4137-adba-ede5a5231f2b',
    value: 'CLAIMED',
    label: 'Claimed',
    position: 0,
    color: 'sky',
  },
  {
    id: '8d484156-0a2d-459f-8d31-44f5ad5be1a8',
    value: 'REACHED',
    label: 'Reached',
    position: 1,
    color: 'blue',
  },
  {
    id: '99c144e2-8482-437e-9ea2-27221a5ece2f',
    value: 'FOLLOW_UP',
    label: 'Follow up',
    position: 2,
    color: 'blue',
  },
  {
    id: 'ee4d9967-9e65-477f-b4c3-2fbd818fa10f',
    value: 'INTERESTED',
    label: 'Interested',
    position: 3,
    color: 'purple',
  },
  {
    id: '9a30b6a3-1c71-4c31-8b2b-be44545f0b2f',
    value: 'CALLED',
    label: 'Called',
    position: 4,
    color: 'purple',
  },
  {
    id: '16fb1c44-0c44-47b2-8943-99a65969b71b',
    value: 'REACH_LATER',
    label: 'Reach later',
    position: 5,
    color: 'yellow',
  },
  {
    id: 'bd778601-2810-43c3-8c54-36316b620fbe',
    value: 'INSTALLED',
    label: 'Installed',
    position: 6,
    color: 'turquoise',
  },
  {
    id: 'cfa51f80-1083-4c59-a5be-da493ae2cb02',
    value: 'TRIAL',
    label: 'Trial',
    position: 7,
    color: 'turquoise',
  },
  {
    id: '96e4e97a-1dd5-4a4e-a7e1-bf74fca4b0e5',
    value: 'PAID',
    label: 'Paid',
    position: 8,
    color: 'green',
  },
  {
    id: '4aaa22e8-d6ea-43ac-8ca5-3abde1c11784',
    value: 'RELEASED',
    label: 'Released',
    position: 9,
    color: 'gray',
  },
  {
    id: 'cafa2cbc-6ca7-4597-9167-7f70d76ef7e6',
    value: 'NO_RESPONSE',
    label: 'No response',
    position: 10,
    color: 'gray',
  },
  {
    id: 'c573a7c5-a133-46d5-9195-a3f2efe4db67',
    value: 'NOT_INTERESTED',
    label: 'Not interested',
    position: 11,
    color: 'orange',
  },
  {
    id: '3ac8fce8-ffff-45e7-b418-e342f6894984',
    value: 'NEVER_REACH_AGAIN',
    label: 'Never reach again',
    position: 12,
    color: 'red',
  },
] as const;

export type LeadStatus = (typeof LEAD_STATUS_OPTIONS)[number]['value'];

export const OPEN_LEAD_STATUSES: LeadStatus[] = [
  'CLAIMED',
  'REACHED',
  'FOLLOW_UP',
  'INTERESTED',
  'CALLED',
  'REACH_LATER',
];

export const INSTALLED_LEAD_STATUSES: LeadStatus[] = [
  'INSTALLED',
  'TRIAL',
  'PAID',
];

export const CLOSED_LEAD_STATUSES: LeadStatus[] = [
  'RELEASED',
  'NO_RESPONSE',
  'NOT_INTERESTED',
  'NEVER_REACH_AGAIN',
];
