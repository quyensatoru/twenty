import { type BonusConfig } from '../types/bonus-config';
import { type BonusMemberInput, type BonusMonthRow } from '../types/bonus-rows';
import {
  type PerformanceFhrtEntry,
  type PerformanceFhrtMonth,
} from '../types/performance';
import { computeAverageSeconds, rankFhrt } from './compute-bonus-month.util';
import { resolveBonusConfig } from './resolve-bonus-config.util';

const readInputs = (
  row: BonusMonthRow,
): [string, Pick<BonusMemberInput, 'midaSeconds' | 'bloySeconds'>][] =>
  row.closedAt !== null && row.snapshot !== null
    ? row.snapshot.members.map((member) => [member.memberId, member])
    : Object.entries(row.memberInputs ?? {});

const buildEntries = (
  row: BonusMonthRow,
  config: BonusConfig,
  memberNameById: Map<string, string | null>,
): PerformanceFhrtEntry[] => {
  const averages = readInputs(row).flatMap(
    ([memberId, { midaSeconds, bloySeconds }]) => {
      const averageSeconds = computeAverageSeconds({
        midaSeconds,
        bloySeconds,
      });

      return averageSeconds === null
        ? []
        : [
            {
              memberId,
              memberName: memberNameById.get(memberId) ?? null,
              isBc: config.bcMemberIds.includes(memberId),
              midaSeconds,
              bloySeconds,
              averageSeconds,
            },
          ];
    },
  );

  return [
    ...rankFhrt(
      averages.filter((entry) => !entry.isBc),
      config,
    ).sort((left, right) => left.averageSeconds - right.averageSeconds),
    ...averages
      .filter((entry) => entry.isBc)
      .map((entry) => ({ ...entry, rank: null, amount: 0 })),
  ];
};

// Every month that has an FHRT, newest first, ranked like the bonus is.
export const buildFhrtMonths = (
  rows: BonusMonthRow[],
  memberNameById: Map<string, string | null>,
): PerformanceFhrtMonth[] => {
  const patches = rows.map((row) => ({
    month: row.month,
    patch: row.configPatch ?? {},
  }));

  return rows
    .map((row) => ({
      month: row.month,
      isClosed: row.closedAt !== null,
      entries: buildEntries(
        row,
        (row.closedAt === null ? null : row.snapshot?.config) ??
          resolveBonusConfig(row.month, patches),
        memberNameById,
      ),
    }))
    .filter((month) => month.entries.length > 0)
    .sort((left, right) => right.month.localeCompare(left.month));
};
