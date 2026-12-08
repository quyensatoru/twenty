const STATUS_GROUPS: Record<string, string[] | null> = {
  OPEN: ['PENDING', 'OPEN_FOR_COVER'],
  DONE: ['APPROVED', 'REJECTED', 'CANCELLED'],
  ALL: null,
};
const REQUEST_TYPES: readonly string[] = [
  'LEAVE',
  'SWAP',
  'ATTENDANCE_FIX',
  'CLAIM',
];

export type RequestsQuery =
  | { ok: true; clauses: Record<string, unknown>[] }
  | { ok: false; error: string };

// The manager's tabs (Chờ duyệt = OPEN, Đã xử lý = DONE, Tất cả = ALL) and
// type filter, as filter clauses.
export const readRequestsQuery = (
  parameters: Record<string, string | undefined>,
): RequestsQuery => {
  const statusGroup = parameters.status ?? 'ALL';
  const type = parameters.type;

  if (!(statusGroup in STATUS_GROUPS)) {
    return { ok: false, error: 'status must be OPEN, DONE or ALL.' };
  }

  if (type !== undefined && type !== '' && !REQUEST_TYPES.includes(type)) {
    return {
      ok: false,
      error: 'type must be LEAVE, SWAP, ATTENDANCE_FIX or CLAIM.',
    };
  }

  const statuses = STATUS_GROUPS[statusGroup];

  return {
    ok: true,
    clauses: [
      ...(statuses === null ? [] : [{ status: { in: statuses } }]),
      ...(type === undefined || type === ''
        ? []
        : [{ requestType: { eq: type } }]),
    ],
  };
};
