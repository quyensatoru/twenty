import { useEffect, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { PERFORMANCE_FHRT_ROUTE_PATH } from '../../../constants/route-paths';
import {
  type PerformanceFhrt,
  type PerformanceFhrtMonth,
} from '../../../types/performance';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { getAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  BODY_CELL_STYLE,
  BonusSection,
  HEADER_CELL_STYLE,
} from '../bonus/bonus-layout';
import { formatFhrtSeconds, formatMoney } from '../bonus/utils/bonus-view.util';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; fhrt: PerformanceFhrt };

const LEFT = { textAlign: 'left', paddingLeft: 16 } as const;

const RankTable = ({ month }: { month: PerformanceFhrtMonth }) => (
  <div style={{ overflowX: 'auto' }}>
    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead>
        <tr>
          <th style={{ ...HEADER_CELL_STYLE, ...LEFT }}>{t('Rank')}</th>
          <th style={{ ...HEADER_CELL_STYLE, ...LEFT }}>CS</th>
          {['MIDA', 'BLOY', t('Average FHRT'), t('Amount')].map((label) => (
            <th key={label} style={{ ...HEADER_CELL_STYLE, paddingRight: 16 }}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {month.entries.map((entry) => (
          <tr key={entry.memberId}>
            <td style={{ ...BODY_CELL_STYLE, ...LEFT, fontWeight: 600 }}>
              {entry.rank ?? '—'}
            </td>
            <td style={{ ...BODY_CELL_STYLE, ...LEFT }}>
              <span
                style={{ alignItems: 'center', display: 'inline-flex', gap: 8 }}
              >
                {entry.memberName ?? '—'}
                {entry.isBc ? (
                  <ShiftTag key="bc" label="BC" tone="blue" />
                ) : null}
              </span>
            </td>
            <td style={{ ...BODY_CELL_STYLE, paddingRight: 16 }}>
              {formatFhrtSeconds(entry.midaSeconds)}
            </td>
            <td style={{ ...BODY_CELL_STYLE, paddingRight: 16 }}>
              {formatFhrtSeconds(entry.bloySeconds)}
            </td>
            <td
              style={{ ...BODY_CELL_STYLE, fontWeight: 600, paddingRight: 16 }}
            >
              {formatFhrtSeconds(entry.averageSeconds)}
            </td>
            <td
              style={{
                ...BODY_CELL_STYLE,
                color:
                  (entry.amount ?? 0) > 0
                    ? SHIFT_TOKENS.greenText
                    : SHIFT_TOKENS.textTertiary,
                paddingRight: 16,
              }}
            >
              {entry.amount === null || entry.amount === 0
                ? '—'
                : formatMoney(entry.amount)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const HistoryTable = ({ months }: { months: PerformanceFhrtMonth[] }) => {
  const nameById = new Map(
    months.flatMap((month) =>
      month.entries.map((entry) => [entry.memberId, entry.memberName] as const),
    ),
  );

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={{ ...HEADER_CELL_STYLE, ...LEFT }}>CS</th>
            {months.map((month) => (
              <th
                key={month.month}
                style={{ ...HEADER_CELL_STYLE, paddingRight: 16 }}
              >
                {formatMonthHeading(month.month)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...nameById].map(([memberId, memberName]) => (
            <tr key={memberId}>
              <td style={{ ...BODY_CELL_STYLE, ...LEFT }}>
                {memberName ?? '—'}
              </td>
              {months.map((month) => (
                <td
                  key={month.month}
                  style={{ ...BODY_CELL_STYLE, paddingRight: 16 }}
                >
                  {formatFhrtSeconds(
                    month.entries.find((entry) => entry.memberId === memberId)
                      ?.averageSeconds ?? null,
                  ) || '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const FhrtScreen = ({ onOpenPayout }: { onOpenPayout: () => void }) => {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [monthValue, setMonthValue] = useState<string | null>(null);

  const loadFhrt = async () => {
    setLoad({ status: 'loading' });

    try {
      setLoad({
        status: 'ready',
        fhrt: await getAppRoute<PerformanceFhrt & { success: true }>(
          PERFORMANCE_FHRT_ROUTE_PATH,
        ),
      });
    } catch (error) {
      setLoad({ status: 'error', message: readErrorText(error) });
    }
  };

  useEffect(() => {
    void loadFhrt();
  }, []);

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ loadFhrt, onOpenPayout });

  handlers.current = { loadFhrt, onOpenPayout };

  if (load.status === 'loading') {
    return <ShiftStateMessage key="loading" message={t('Loading…')} />;
  }

  if (load.status === 'error') {
    return (
      <ShiftStateMessage
        key="error"
        message={load.message}
        action={
          <ShiftButton
            variant="primary"
            onClick={() => void handlers.current.loadFhrt()}
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const { months, canManage } = load.fhrt;
  const enterButton = canManage ? (
    <ShiftButton key="enter" onClick={() => handlers.current.onOpenPayout()}>
      {t('Enter FHRT in Payout')}
    </ShiftButton>
  ) : null;
  const selected =
    months.find((month) => month.month === monthValue) ?? months[0];

  if (selected === undefined) {
    return (
      <ShiftStateMessage
        key="empty"
        message={t('No FHRT has been entered yet.')}
        action={enterButton}
      />
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
          {t('First human response time')}
        </h1>
        <div style={{ width: 170 }}>
          <ShiftSelect
            ariaLabel={t('Month')}
            value={selected.month}
            options={months.map((month) => ({
              value: month.month,
              label: formatMonthHeading(month.month),
            }))}
            onChange={setMonthValue}
          />
        </div>
        {selected.isClosed ? null : (
          <ShiftTag key="open" label={t('Provisional')} tone="yellow" />
        )}
        <div style={{ flex: 1 }} />
        {enterButton}
      </div>
      <BonusSection
        title={t('Ranking of {month}', {
          month: formatMonthHeading(selected.month),
        })}
        hint={t(
          'Average = (MIDA + BLOY) / 2. The top 3 under 60 seconds are paid; equal times share a rank.',
        )}
      >
        <RankTable month={selected} />
      </BonusSection>
      <BonusSection title={t('Average FHRT by month')}>
        <HistoryTable months={months} />
      </BonusSection>
    </div>
  );
};
