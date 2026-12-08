import { type SegmentDraft } from '../utils/plan-takeover-split.util';
import { type PlannedNotification } from './planned-notification';

export type RequestPatch = {
  entity: 'shift' | 'shiftRequest';
  id: string;
  data: Record<string, unknown>;
  // What changed, for the activity log.
  summary: string;
  oldValue: Record<string, unknown>;
};

// Every write a request decision makes, in order, plus who hears about it.
// `touchedDates` are the shift dates written, for the locked-month check.
export type RequestPlan = {
  patches: RequestPatch[];
  creates: SegmentDraft[];
  notifications: PlannedNotification[];
  touchedDates: string[];
};
