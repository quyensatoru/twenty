import { describe, expect, it } from 'vitest';

import { type LeadHubCall, type LeadHubLead } from '../lead-hub-api';
import {
  computeCallRecordId,
  getIctDayRange,
  toCallRecord,
  toCallStatus,
  toLeadRecord,
} from '../map-lead-hub-records';

const call = (overrides: Partial<LeadHubCall> = {}): LeadHubCall => ({
  call_id: 'call-1',
  title: 'Demo MIDA',
  status: 'scheduled',
  scheduled_start: '2026-12-29T02:00:00.000Z',
  scheduled_end: '2026-12-29T02:30:00.000Z',
  started_at: null,
  duration_sec: null,
  host_email: 'bd@example.com',
  guest_name: 'Jane Doe',
  guest_email: 'jane@example.com',
  shop: null,
  app: 'mida',
  source: 'booking',
  one_line: null,
  follow_up_plan: [],
  url: 'https://leads.insight-snap.app/calls/call-1',
  updated_at: '2026-12-29T03:00:00.000Z',
  ...overrides,
});

const lead = (overrides: Partial<LeadHubLead> = {}): LeadHubLead => ({
  id: '1024',
  shop: 'example.myshopify.com',
  shop_name: 'Example',
  app: 'mida',
  holder_email: 'bd@example.com',
  status: 'follow_up',
  close_reason: null,
  claimed_at: '2026-12-20T02:00:00.000Z',
  reached_at: null,
  last_contact_at: null,
  replied_at: null,
  reach_later_until: '2027-01-15',
  installed_at: null,
  paid_at: null,
  closed_at: null,
  updated_at: '2026-12-27T03:00:01.000Z',
  ...overrides,
});

const existingCall = {
  id: 'existing',
  status: 'HELD' as const,
  heldAt: '2026-12-29T01:00:00.000Z',
  summary: 'Typed by BD',
  nextStep: '',
  ownerId: 'member-bd',
  prospectId: 'prospect-1',
  partnerId: null,
};

describe('toLeadRecord', () => {
  it('maps a lead with its status, date and links', () => {
    const record = toLeadRecord(lead(), {
      prospectId: 'prospect-1',
      ownerId: 'member-1',
    });

    expect(record).toMatchObject({
      name: 'Example · mida',
      leadHubId: '1024',
      status: 'FOLLOW_UP',
      reachLaterUntil: '2027-01-15',
      prospectId: 'prospect-1',
      ownerId: 'member-1',
    });
  });

  it('keeps the same record id for the same Lead Hub id', () => {
    const links = { prospectId: null, ownerId: null };

    expect(toLeadRecord(lead(), links).id).toBe(
      toLeadRecord(lead({ status: 'paid' }), links).id,
    );
  });

  it('leaves an unknown status empty', () => {
    expect(
      toLeadRecord(lead({ status: 'new_state' }), {
        prospectId: null,
        ownerId: null,
      }).status,
    ).toBeNull();
  });
});

describe('toCallStatus', () => {
  it('maps decisive Lead Hub statuses', () => {
    expect(toCallStatus('joined', 'SCHEDULED')).toBe('HELD');
    expect(toCallStatus('no_show', null)).toBe('NO_SHOW');
    expect(toCallStatus('canceled', 'HELD')).toBe('CANCELLED');
    expect(toCallStatus('rescheduled', null)).toBe('RESCHEDULED');
  });

  it('keeps the outcome BD set when Lead Hub does not know yet', () => {
    expect(toCallStatus('unknown', 'NO_SHOW')).toBe('NO_SHOW');
    expect(toCallStatus('scheduled', 'HELD')).toBe('HELD');
    expect(toCallStatus('scheduled', null)).toBe('SCHEDULED');
  });
});

describe('toCallRecord', () => {
  it('creates a new call with a stable id and the guest', () => {
    const record = toCallRecord(call(), {
      existing: null,
      contact: { prospectId: 'prospect-1' },
      ownerId: null,
    });

    expect(record).toMatchObject({
      id: computeCallRecordId('call-1'),
      name: 'Demo MIDA',
      status: 'SCHEDULED',
      heldAt: '2026-12-29T02:00:00.000Z',
      guestEmail: 'jane@example.com',
      leadHubId: 'call-1',
      prospectId: 'prospect-1',
      ownerId: null,
    });
  });

  it('keeps what BD typed and fills only empty notes', () => {
    const record = toCallRecord(
      call({ one_line: 'Wants heatmaps', follow_up_plan: ['Send a quote'] }),
      { existing: existingCall, contact: null, ownerId: null },
    );

    expect(record.id).toBe('existing');
    expect(record.summary).toBeUndefined();
    expect(record.nextStep).toBe('Send a quote');
    expect(record.status).toBe('HELD');
    expect(record).not.toHaveProperty('ownerId');
    expect(record).not.toHaveProperty('prospectId');
  });

  it('wipes guest data and notes after an erasure', () => {
    const record = toCallRecord(
      call({ title: null, guest_name: null, guest_email: null }),
      { existing: existingCall, contact: null, ownerId: null },
    );

    expect(record).toMatchObject({
      name: 'Lead Hub call',
      guestName: '',
      guestEmail: '',
      summary: '',
      nextStep: '',
    });
  });

  it('falls back to the recording start without a booking', () => {
    const record = toCallRecord(
      call({ scheduled_start: null, started_at: '2026-12-29T05:00:00.000Z' }),
      { existing: null, contact: null, ownerId: null },
    );

    expect(record.heldAt).toBe('2026-12-29T05:00:00.000Z');
  });
});

describe('getIctDayRange', () => {
  it('returns the Vietnam day around an instant', () => {
    expect(getIctDayRange('2026-12-29T18:30:00.000Z')).toEqual({
      start: '2026-12-29T17:00:00.000Z',
      end: '2026-12-30T17:00:00.000Z',
    });
    expect(getIctDayRange('2026-12-29T16:59:00.000Z')).toEqual({
      start: '2026-12-28T17:00:00.000Z',
      end: '2026-12-29T17:00:00.000Z',
    });
  });
});
