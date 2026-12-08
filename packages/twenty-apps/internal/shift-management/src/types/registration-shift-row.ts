import { type ShiftRow } from './shift-row';

export type RegistrationShiftRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'shiftTemplateId'
  | 'templateCode'
  | 'templateName'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'source'
  | 'savedAt'
  | 'previousStartTime'
  | 'previousEndTime'
  | 'isLateCancel'
  | 'originShiftId'
  | 'cancelledAt'
  | 'cancelledViaRequest'
>;
