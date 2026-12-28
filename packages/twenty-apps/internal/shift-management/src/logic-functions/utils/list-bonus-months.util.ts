import { BONUS_MONTH_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type BonusMonthRow } from '../../types/bonus-rows';
import { listAllPages } from './list-all-pages.util';

// All of them, oldest first: a month takes its amounts from the earlier ones.
export const listBonusMonths = (client: ApiClient): Promise<BonusMonthRow[]> =>
  listAllPages<BonusMonthRow>({
    client,
    queryName: 'bonusMonths',
    filter: {},
    orderBy: [{ month: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: BONUS_MONTH_SELECTION,
  });

export const findClosedMonth = async (
  client: ApiClient,
  months: (string | null)[],
): Promise<string | null> =>
  (await listBonusMonths(client)).find(
    (row) => row.closedAt !== null && months.includes(row.month),
  )?.month ?? null;
