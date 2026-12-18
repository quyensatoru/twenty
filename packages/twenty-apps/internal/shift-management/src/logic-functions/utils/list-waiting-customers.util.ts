import {
  CRISP_RESPONSE_WAIT_SELECTION,
  CRISP_SHIFT_SELECTION,
} from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../../types/crisp-shift-row';
import {
  buildWaitingCustomers,
  type CrispWaitingCustomer,
} from '../../utils/build-crisp-overview.util';
import { fetchMemberNames } from './fetch-member-names.util';
import { listAllPages } from './list-all-pages.util';
import { listShiftsByIds } from './list-shifts-by-ids.util';

export const listWaitingNow = (
  client: ApiClient,
  appName: string | null,
): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { level: { eq: 'PENDING' } },
        { endedAt: { is: 'NULL' } },
        { ignoredAt: { is: 'NULL' } },
        ...(appName === null ? [] : [{ appName: { eq: appName } }]),
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

export const listWaitingCustomers = async (
  client: ApiClient,
  now: Date,
): Promise<CrispWaitingCustomer[]> => {
  const waitingNow = await listWaitingNow(client, null);

  if (waitingNow.length === 0) {
    return [];
  }

  const [shifts, memberNameById] = await Promise.all([
    listShiftsByIds<CrispShiftRow>({
      client,
      shiftIds: waitingNow.flatMap((wait) => wait.shiftIds ?? []),
      selection: CRISP_SHIFT_SELECTION,
    }),
    fetchMemberNames(
      client,
      waitingNow.flatMap((wait) => wait.memberIds ?? []),
    ),
  ]);

  return buildWaitingCustomers({
    waitingNow,
    shiftById: new Map(shifts.map((shift) => [shift.id, shift])),
    memberNameById,
    now,
  });
};
