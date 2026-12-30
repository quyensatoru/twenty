import { useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { t } from 'twenty-sdk/front-component';
import {
  IconChartBar,
  IconChevronLeft,
  IconChevronRight,
  IconRefresh,
} from 'twenty-ui/icon';

import { MERCHANT_METRICS, PARTNER_METRICS } from '../../constants/bd-targets';
import {
  type BdPeriodType,
  getBdPeriod,
  getTargetMonth,
} from '../../utils/bd-period';
import { type BdMetrics, fetchBdMetrics } from '../../utils/fetch-bd-metrics';
import { type OutreachClient } from '../../utils/outreach-client';
import { BdMetricTable } from './bd-metric-table';
import { ProspectButton } from './prospect-controls';
import {
  ProspectLoadingState,
  ProspectNotice,
  ProspectSection,
  ProspectTransferLayout,
} from './prospect-transfer-layout';

type Results = { current: BdMetrics; previous: BdMetrics; month: BdMetrics };

const PERIOD_TYPES: { value: BdPeriodType; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export const BdDashboardPage = () => {
  const [periodType, setPeriodType] = useState<BdPeriodType>('month');
  const [offset, setOffset] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [results, setResults] = useState<Results | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const now = new Date();
  const period = getBdPeriod(periodType, offset, now);
  const targetMonth = getTargetMonth(period, now);

  useEffect(() => {
    let isStale = false;
    const client = new CoreApiClient() as unknown as OutreachClient;

    const load = async () => {
      setResults(null);
      setErrorMessage(null);

      try {
        const loadedAt = new Date();
        const current = getBdPeriod(periodType, offset, loadedAt);
        const currentMetrics = await fetchBdMetrics(client, current);
        const previous = await fetchBdMetrics(
          client,
          getBdPeriod(periodType, offset - 1, loadedAt),
        );
        const month =
          periodType === 'month'
            ? currentMetrics
            : await fetchBdMetrics(client, getTargetMonth(current, loadedAt));

        if (!isStale) {
          setResults({ current: currentMetrics, previous, month });
        }
      } catch (error) {
        if (!isStale) {
          setErrorMessage(
            error instanceof Error ? error.message : t('Could not load.'),
          );
        }
      }
    };

    void load();

    return () => {
      isStale = true;
    };
  }, [periodType, offset, refreshCount]);

  const selectPeriodType = (value: BdPeriodType) => {
    setPeriodType(value);
    setOffset(0);
  };

  return (
    <ProspectTransferLayout
      title={t('BD dashboard')}
      description={`${periodType === 'week' ? t('Week') : t('Month')} ${period.label}`}
      icon={<IconChartBar size={16} />}
      actions={
        <>
          {PERIOD_TYPES.map(({ value, label }) => (
            <ProspectButton
              key={value}
              variant={value === periodType ? 'primary' : 'secondary'}
              onClick={() => selectPeriodType(value)}
            >
              {t(label)}
            </ProspectButton>
          ))}
          <ProspectButton
            iconOnly
            label={t('Previous period')}
            onClick={() => setOffset(offset - 1)}
          >
            <IconChevronLeft size={16} />
          </ProspectButton>
          <ProspectButton
            iconOnly
            label={t('Next period')}
            isDisabled={offset === 0}
            onClick={() => setOffset(offset + 1)}
          >
            <IconChevronRight size={16} />
          </ProspectButton>
          <ProspectButton
            iconOnly
            label={t('Refresh')}
            onClick={() => setRefreshCount(refreshCount + 1)}
          >
            <IconRefresh size={16} />
          </ProspectButton>
        </>
      }
    >
      {errorMessage !== null && (
        <ProspectNotice tone="danger">{errorMessage}</ProspectNotice>
      )}
      {results === null && errorMessage === null && (
        <ProspectLoadingState label={t('Counting results...')} />
      )}
      {results !== null && (
        <div style={{ display: 'grid', gap: 24 }}>
          {[
            { title: 'Merchants', metrics: MERCHANT_METRICS },
            { title: 'Partners', metrics: PARTNER_METRICS },
          ].map(({ title, metrics }) => (
            <ProspectSection key={title} title={t(title)}>
              <BdMetricTable
                metrics={metrics}
                periodType={periodType}
                targetMonthLabel={targetMonth.label}
                {...results}
              />
            </ProspectSection>
          ))}
        </div>
      )}
    </ProspectTransferLayout>
  );
};
