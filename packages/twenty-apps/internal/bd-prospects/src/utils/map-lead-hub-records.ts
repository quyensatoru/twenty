import { type CallStatus } from '../constants/call-options';
import {
  LEAD_STATUS_OPTIONS,
  type LeadStatus,
} from '../constants/lead-options';
import { computeUuidV5 } from './compute-uuid-v5';
import { type LeadHubCall, type LeadHubLead } from './lead-hub-api';

// Changing either namespace writes every Lead Hub row a second time.
const LEAD_ID_NAMESPACE = '0fcf5c38-482b-4d44-9f43-d48e1a1b9623';
const CALL_ID_NAMESPACE = '7ccbdeee-d3dd-4cf2-aa49-f1cd606c1662';

const ICT_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const computeLeadRecordId = (leadHubId: string): string =>
  computeUuidV5(LEAD_ID_NAMESPACE, leadHubId);

export const computeCallRecordId = (leadHubId: string): string =>
  computeUuidV5(CALL_ID_NAMESPACE, leadHubId);

const LEAD_STATUS_VALUES = new Set<string>(
  LEAD_STATUS_OPTIONS.map(({ value }) => value),
);

export const toLeadStatus = (status: string): LeadStatus | null => {
  const value = status.trim().toUpperCase();

  return LEAD_STATUS_VALUES.has(value) ? (value as LeadStatus) : null;
};

export const toLeadRecord = (
  lead: LeadHubLead,
  {
    prospectId,
    ownerId,
  }: { prospectId: string | null; ownerId: string | null },
): Record<string, unknown> => {
  const shopLabel = lead.shop_name?.trim() || lead.shop || lead.id;

  return {
    id: computeLeadRecordId(lead.id),
    name: lead.app ? `${shopLabel} · ${lead.app}` : shopLabel,
    leadHubId: lead.id,
    shop: lead.shop ?? '',
    shopName: lead.shop_name ?? '',
    app: lead.app ?? '',
    status: toLeadStatus(lead.status),
    closeReason: lead.close_reason ?? '',
    holderEmail: lead.holder_email ?? '',
    claimedAt: lead.claimed_at,
    reachedAt: lead.reached_at,
    lastContactAt: lead.last_contact_at,
    repliedAt: lead.replied_at,
    reachLaterUntil: lead.reach_later_until,
    installedAt: lead.installed_at,
    paidAt: lead.paid_at,
    closedAt: lead.closed_at,
    leadHubUpdatedAt: lead.updated_at,
    prospectId,
    ownerId,
  };
};

const DECISIVE_CALL_STATUSES: Record<string, CallStatus> = {
  joined: 'HELD',
  no_show: 'NO_SHOW',
  canceled: 'CANCELLED',
  rescheduled: 'RESCHEDULED',
};

// `scheduled` and `unknown` say nothing new, so an outcome BD already set
// stays.
export const toCallStatus = (
  leadHubStatus: string,
  currentStatus: CallStatus | null,
): CallStatus =>
  DECISIVE_CALL_STATUSES[leadHubStatus] ?? currentStatus ?? 'SCHEDULED';

export const getCallInstant = (call: LeadHubCall): string | null =>
  call.scheduled_start ?? call.started_at;

// What Lead Hub sends once the shop asked Shopify to erase its personal data.
export const isErasedCall = (call: LeadHubCall): boolean =>
  call.title === null &&
  call.guest_email === null &&
  call.guest_name === null &&
  call.one_line === null;

export const getIctDayRange = (
  instant: string,
): { start: string; end: string } => {
  const shifted = Date.parse(instant) + ICT_OFFSET_MS;
  const start = shifted - (shifted % DAY_MS) - ICT_OFFSET_MS;

  return {
    start: new Date(start).toISOString(),
    end: new Date(start + DAY_MS).toISOString(),
  };
};

export type ExistingCall = {
  id: string;
  status: CallStatus | null;
  heldAt: string | null;
  summary: string | null;
  nextStep: string | null;
  ownerId: string | null;
  prospectId: string | null;
  partnerId: string | null;
};

export type CallContact = { prospectId: string } | { partnerId: string };

const getCallTitle = (call: LeadHubCall): string => {
  if (call.title !== null && call.title.trim() !== '') {
    return call.title;
  }

  return call.guest_name ? `Call with ${call.guest_name}` : 'Lead Hub call';
};

const isBlank = (value: string | null | undefined) =>
  value === null || value === undefined || value.trim() === '';

export const toCallRecord = (
  call: LeadHubCall,
  {
    existing,
    contact,
    ownerId,
  }: {
    existing: ExistingCall | null;
    contact: CallContact | null;
    ownerId: string | null;
  },
): Record<string, unknown> => {
  const oneLine = call.one_line?.trim() ?? '';
  const followUpPlan = (call.follow_up_plan ?? [])
    .map((step) => step.trim())
    .filter((step) => step !== '')
    .join('\n');
  const isErased = isErasedCall(call);
  const record: Record<string, unknown> = {
    id: existing?.id ?? computeCallRecordId(call.call_id),
    name: getCallTitle(call),
    status: toCallStatus(call.status, existing?.status ?? null),
    heldAt: getCallInstant(call) ?? existing?.heldAt ?? null,
    guestName: call.guest_name ?? '',
    guestEmail: call.guest_email ?? '',
    durationSec: call.duration_sec,
    leadHubId: call.call_id,
    leadHubSource: call.source,
    leadHubUrl: {
      primaryLinkUrl: call.url ?? '',
      primaryLinkLabel: '',
      secondaryLinks: [],
    },
    ...(contact ?? {}),
  };

  if (ownerId !== null) {
    record.ownerId = ownerId;
  } else if (existing === null) {
    record.ownerId = null;
  }

  // What BD typed wins over the API, except after an erasure, which must not
  // leave anything about the guest behind.
  if (isErased) {
    record.summary = '';
    record.nextStep = '';
  } else {
    if (oneLine !== '' && isBlank(existing?.summary)) {
      record.summary = oneLine;
    }

    if (followUpPlan !== '' && isBlank(existing?.nextStep)) {
      record.nextStep = followUpPlan;
    }
  }

  return record;
};
