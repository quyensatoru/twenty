import { type ShiftSettingRow } from '../../types/shift-setting-row';
import {
  buildConnectionStatus,
  type ConnectionStatus,
} from '../../utils/build-connection-status.util';
import { readApplicationVariable } from './read-application-variable.util';
import { readCrispPage } from './read-crisp-records.util';

// crispMessage belongs to the customer-support app; where that app is missing
// the object does not exist and the read throws. Settings still has to load, so
// "no Crisp data" is the answer in that case.
const readLastCrispDataAt = async (): Promise<string | null> => {
  try {
    const { rows } = await readCrispPage<{ createdAt: string | null }>({
      objectName: 'crispMessages',
      orderBy: [{ createdAt: 'DescNullsLast' }],
      limit: 1,
    });

    return rows[0]?.createdAt ?? null;
  } catch {
    return null;
  }
};

export const readConnectionStatus = async (
  settingRow: ShiftSettingRow | null,
): Promise<ConnectionStatus> =>
  buildConnectionStatus({
    readVariable: readApplicationVariable,
    lastCrispDataAt: await readLastCrispDataAt(),
    crispSyncedAt: settingRow?.crispSyncedAt ?? null,
    crispCursorAt: settingRow?.crispCursorAt ?? null,
  });
