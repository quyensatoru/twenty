import { BONUS_CONFIG_DEFAULTS } from '../constants/bonus-config-defaults';
import { type BonusConfig, type BonusConfigPatch } from '../types/bonus-config';
import { type BonusMemberInput } from '../types/bonus-rows';
import { isPlainRecord } from './is-plain-record.util';

const KPI_KEYS: readonly string[] = ['kpiBloy', 'kpiMida', 'kpiFraud'];
const MAX_FHRT_SECONDS = 86_400;

type Result<TValue> =
  | { ok: true; value: TValue }
  | { ok: false; error: string };

const isWholeAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isSameValue = (left: unknown, right: unknown): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

// Keeps only what differs from the earlier months, so a later change to them
// still reaches every key this month never touched.
export const readBonusConfigPatch = (
  value: unknown,
  inherited: BonusConfig,
): Result<BonusConfigPatch> => {
  if (!isPlainRecord(value)) {
    return { ok: false, error: 'config must be an object.' };
  }

  const patch: Record<string, unknown> = {};

  for (const key of Object.keys(BONUS_CONFIG_DEFAULTS)) {
    const entry = value[key];

    if (entry === undefined) {
      continue;
    }

    const isValid =
      key === 'bcMemberIds'
        ? Array.isArray(entry) && entry.every((id) => typeof id === 'string')
        : isWholeAmount(entry) || (KPI_KEYS.includes(key) && entry === null);

    if (!isValid) {
      return { ok: false, error: 'Amounts must be whole numbers from 0.' };
    }

    if (!isSameValue(entry, inherited[key as keyof BonusConfig])) {
      patch[key] = entry;
    }
  }

  return { ok: true, value: patch as BonusConfigPatch };
};

const isSeconds = (value: unknown): value is number | null =>
  value === null ||
  (typeof value === 'number' && value > 0 && value <= MAX_FHRT_SECONDS);

export const readBonusMemberInputs = (
  value: unknown,
): Result<Record<string, BonusMemberInput>> => {
  if (!isPlainRecord(value)) {
    return { ok: false, error: 'memberInputs must be an object.' };
  }

  const inputs: Record<string, BonusMemberInput> = {};

  for (const [memberId, entry] of Object.entries(value)) {
    if (
      !isPlainRecord(entry) ||
      !isSeconds(entry.midaSeconds) ||
      !isSeconds(entry.bloySeconds) ||
      typeof entry.isPolicyViolation !== 'boolean'
    ) {
      return { ok: false, error: 'FHRT must be a time above 0 seconds.' };
    }

    inputs[memberId] = {
      midaSeconds: entry.midaSeconds,
      bloySeconds: entry.bloySeconds,
      isPolicyViolation: entry.isPolicyViolation,
    };
  }

  return { ok: true, value: inputs };
};
