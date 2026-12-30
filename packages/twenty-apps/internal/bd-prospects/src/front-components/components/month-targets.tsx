import { t } from 'twenty-sdk/front-component';

import { MERCHANT_METRICS, PARTNER_METRICS } from '../../constants/bd-targets';
import { DASHBOARD_PAGE_LAYOUT_UID } from '../../constants/universal-identifiers';
import { getBdPeriod } from '../../utils/bd-period';
import { fetchBdMetrics } from '../../utils/fetch-bd-metrics';
import { useLoad } from '../hooks/use-load';
import { createBdClient } from '../utils/bd-client';
import { openStandalonePage } from '../utils/open-standalone-page';
import { BdButton } from './bd-button';
import { BdErrorState, BdSection, BdSkeleton } from './bd-layout';
import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';

export const MonthTargets = () => {
  const period = getBdPeriod('month', 0, new Date());
  const { result, errorMessage, reload } = useLoad(period.start, () =>
    fetchBdMetrics(createBdClient(), period),
  );

  return (
    <BdSection isLast title={t('Targets for {month}', { month: period.label })}>
      {errorMessage !== null && (
        <BdErrorState message={errorMessage} onRetry={reload} />
      )}
      {result === null && errorMessage === null && (
        <BdSkeleton rows={5} rowHeight={36} />
      )}
      {result !== null &&
        [...MERCHANT_METRICS, ...PARTNER_METRICS].map(
          ({ key, label, monthlyTarget }) => {
            const percentage = Math.min(
              100,
              Math.round((result[key] / monthlyTarget) * 100),
            );

            return (
              <div key={key} style={{ marginBottom: spacing(3) }}>
                <div
                  style={{
                    display: 'flex',
                    gap: spacing(2),
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    title={t(label)}
                    style={{
                      ...ELLIPSIS_STYLE,
                      color: BD_TOKENS.textSecondary,
                    }}
                  >
                    {t(label)}
                  </span>
                  <span style={{ flexShrink: 0 }}>
                    {result[key].toLocaleString()} /{' '}
                    {monthlyTarget.toLocaleString()}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={t(label)}
                  aria-valuenow={percentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  style={{
                    background: BD_TOKENS.backgroundTertiary,
                    borderRadius: 2,
                    height: 4,
                    marginTop: spacing(1),
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      background: BD_TOKENS.accent,
                      height: 4,
                      width: `${percentage}%`,
                    }}
                  />
                </div>
              </div>
            );
          },
        )}
      <BdButton
        variant="outline"
        color="neutral"
        size="sm"
        onClick={() => void openStandalonePage(DASHBOARD_PAGE_LAYOUT_UID)}
      >
        {t('Open BD dashboard')}
      </BdButton>
    </BdSection>
  );
};
