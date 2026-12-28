import { type ApiClient } from '../../types/api-client';
import { type BonusMonthRow } from '../../types/bonus-rows';

export const saveBonusMonthRow = async (
  client: ApiClient,
  {
    month,
    row,
    data,
  }: {
    month: string;
    row: BonusMonthRow | null;
    data: Partial<Omit<BonusMonthRow, 'id' | 'month'>>;
  },
): Promise<string> => {
  if (row !== null) {
    await client.mutation({
      updateBonusMonth: { __args: { id: row.id, data }, id: true },
    });

    return row.id;
  }

  const { createBonusMonth } = (await client.mutation({
    createBonusMonth: { __args: { data: { month, ...data } }, id: true },
  })) as { createBonusMonth: { id: string } };

  return createBonusMonth.id;
};
