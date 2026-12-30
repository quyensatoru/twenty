import { type CSSProperties } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type MERCHANT_METRICS } from '../../constants/bd-targets';
import { type BdPeriodType } from '../../utils/bd-period';
import { type BdMetrics } from '../../utils/fetch-bd-metrics';
import { PROSPECT_TOKENS as TOKENS } from './prospect-ui-tokens';

type BdMetricTableProps = {
  metrics: typeof MERCHANT_METRICS;
  periodType: BdPeriodType;
  targetMonthLabel: string;
  current: BdMetrics;
  previous: BdMetrics;
  month: BdMetrics;
};

const formatNumber = (value: number) => value.toLocaleString('en-US');

const CELL_STYLE: CSSProperties = {
  borderBottom: `1px solid ${TOKENS.borderLight}`,
  height: 48,
  padding: '0 12px',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

const HEADER_STYLE: CSSProperties = {
  ...CELL_STYLE,
  background: TOKENS.subtle,
  color: TOKENS.secondary,
  fontSize: 12,
  fontWeight: 500,
  height: 34,
};

const getChange = (current: number, previous: number) => {
  const difference = current - previous;

  if (difference === 0) {
    return { text: '0', color: TOKENS.muted };
  }

  return difference > 0
    ? { text: `+${formatNumber(difference)}`, color: TOKENS.success }
    : { text: `-${formatNumber(-difference)}`, color: TOKENS.danger };
};

export const BdMetricTable = ({
  metrics,
  periodType,
  targetMonthLabel,
  current,
  previous,
  month,
}: BdMetricTableProps) => {
  const isWeek = periodType === 'week';

  return (
    <div
      style={{
        border: `1px solid ${TOKENS.border}`,
        borderRadius: TOKENS.radiusSmall,
        overflowX: 'auto',
      }}
    >
      <table
        style={{
          borderCollapse: 'collapse',
          fontSize: 13,
          fontVariantNumeric: 'tabular-nums',
          tableLayout: 'fixed',
          minWidth: 760,
          width: '100%',
        }}
      >
        <thead>
          <tr>
            <th scope="col" style={{ ...HEADER_STYLE, textAlign: 'left' }}>
              {t('Metric')}
            </th>
            <th scope="col" style={{ ...HEADER_STYLE, width: 100 }}>
              {isWeek ? t('This week') : t('This month')}
            </th>
            <th scope="col" style={{ ...HEADER_STYLE, width: 100 }}>
              {t('Previous')}
            </th>
            <th scope="col" style={{ ...HEADER_STYLE, width: 90 }}>
              {t('Change')}
            </th>
            <th scope="col" style={{ ...HEADER_STYLE, width: 240 }}>
              {`${t('Target for')} ${targetMonthLabel}`}
            </th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(({ key, label, monthlyTarget }) => {
            const change = getChange(current[key], previous[key]);
            const percentage = Math.round((month[key] / monthlyTarget) * 100);
            const isReached = month[key] >= monthlyTarget;

            return (
              <tr key={key}>
                <th
                  scope="row"
                  style={{ ...CELL_STYLE, fontWeight: 400, textAlign: 'left' }}
                >
                  {t(label)}
                </th>
                <td style={{ ...CELL_STYLE, fontSize: 15, fontWeight: 600 }}>
                  {formatNumber(current[key])}
                </td>
                <td style={{ ...CELL_STYLE, color: TOKENS.secondary }}>
                  {formatNumber(previous[key])}
                </td>
                <td style={{ ...CELL_STYLE, color: change.color }}>
                  {change.text}
                </td>
                <td style={CELL_STYLE}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                    }}
                  >
                    <span>
                      {`${formatNumber(month[key])} / ${formatNumber(monthlyTarget)}`}
                    </span>
                    <span
                      style={{
                        color: isReached ? TOKENS.success : TOKENS.secondary,
                      }}
                    >
                      {`${percentage}%`}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    style={{
                      background: TOKENS.tertiary,
                      borderRadius: 2,
                      height: 4,
                      marginTop: 6,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        background: isReached ? TOKENS.success : TOKENS.accent,
                        height: '100%',
                        width: `${Math.min(percentage, 100)}%`,
                      }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
