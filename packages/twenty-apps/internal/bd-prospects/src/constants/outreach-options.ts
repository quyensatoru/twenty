export const OUTREACH_CHANNEL_OPTIONS = [
  {
    id: 'e53d2413-ac2b-4edb-9748-f5b2b4c891cb',
    value: 'EMAIL',
    label: 'Email',
    position: 0,
    color: 'blue',
  },
  {
    id: 'c0a29e1b-5e62-41f9-ac12-28fb9bdcae7a',
    value: 'LINKEDIN',
    label: 'LinkedIn',
    position: 1,
    color: 'sky',
  },
] as const;

export const OUTREACH_KIND_OPTIONS = [
  {
    id: 'f7c7da8c-6764-47f4-9356-3f7456c522fd',
    value: 'FIRST_CONTACT',
    label: 'First contact',
    position: 0,
    color: 'blue',
  },
  {
    id: '42dc70b7-43b9-4321-9d21-90bc1b6cae96',
    value: 'FOLLOW_UP',
    label: 'Follow-up',
    position: 1,
    color: 'turquoise',
  },
  {
    id: '33b26971-582e-4317-b6b4-0803982840b9',
    value: 'REPLY',
    label: 'Reply',
    position: 2,
    color: 'green',
  },
  {
    id: 'daf6112a-578f-4b5d-9629-9c65dda3e9be',
    value: 'OUR_ANSWER',
    label: 'Our answer',
    position: 3,
    color: 'purple',
  },
  {
    id: '0bb0372b-6665-4ed8-b0c9-9491cffab3ee',
    value: 'INBOUND',
    label: 'Inbound',
    position: 4,
    color: 'gray',
  },
  {
    id: '2cf0616b-5c66-480f-8397-47dd16364b8b',
    value: 'BOUNCE',
    label: 'Bounced',
    position: 5,
    color: 'red',
  },
] as const;

export type OutreachChannel =
  (typeof OUTREACH_CHANNEL_OPTIONS)[number]['value'];
export type OutreachKind = (typeof OUTREACH_KIND_OPTIONS)[number]['value'];
