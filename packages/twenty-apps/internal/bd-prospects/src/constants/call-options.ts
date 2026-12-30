export const CALL_STATUS_OPTIONS = [
  {
    id: '43cafc8a-5b30-47d1-8e9c-67bec0516eeb',
    value: 'SCHEDULED',
    label: 'Scheduled',
    position: 0,
    color: 'blue',
  },
  {
    id: '788913d2-22e4-49b8-96df-46e809c47c9f',
    value: 'HELD',
    label: 'Held',
    position: 1,
    color: 'green',
  },
  {
    id: 'aacfc885-e2dd-42bb-a101-9185bb5ccae3',
    value: 'NO_SHOW',
    label: 'No show',
    position: 2,
    color: 'orange',
  },
  {
    id: 'c63ecc4a-32d2-4f5d-b89d-0defb47b664a',
    value: 'CANCELLED',
    label: 'Cancelled',
    position: 3,
    color: 'gray',
  },
  {
    id: '1b76315f-8a9e-4266-a72e-24c505789a42',
    value: 'RESCHEDULED',
    label: 'Rescheduled',
    position: 4,
    color: 'yellow',
  },
] as const;

export type CallStatus = (typeof CALL_STATUS_OPTIONS)[number]['value'];

export const CALL_DEFAULT_STATUS: CallStatus = 'SCHEDULED';

// Only a call that took place counts towards the meeting target.
export const CALL_HELD_STATUS: CallStatus = 'HELD';
