import { useEffect, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
} from 'twenty-ui/icon';

import { PERFORMANCE_REVIEWS_ROUTE_PATH } from '../../../constants/route-paths';
import {
  type MonthlyCounts,
  type PerformanceReviewStats,
  type ReviewCounts,
} from '../../../types/performance';
import { sumMonths } from '../../../utils/build-review-stats.util';
import { getIctMonthValue } from '../../../utils/shift-calendar.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  ALL_APPS,
  readAppLabel,
  REVIEW_APP_FILTER_VALUES,
} from '../../utils/app-label.util';
import { getAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  BODY_CELL_STYLE,
  BonusEmpty,
  BonusSection,
  HEADER_CELL_STYLE,
} from '../bonus/bonus-layout';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; stats: PerformanceReviewStats };

type Query = { year: number; app: string };

type CountRow = { key: string; label: string; months: MonthlyCounts };

const RATINGS = ['5', '4', '3', '2', '1'];

const readLengthRows = (counts: ReviewCounts, prefix: string): CountRow[] => [
  {
    key: 'short',
    label: `${prefix}${t('Under 150 characters')}`,
    months: counts.short,
  },
  {
    key: 'medium',
    label: `${prefix}${t('150 to 350 characters')}`,
    months: counts.medium,
  },
  {
    key: 'long',
    label: `${prefix}${t('Over 350 characters')}`,
    months: counts.long,
  },
];

const addMonths = (rows: MonthlyCounts[]): MonthlyCounts =>
  rows.reduce(
    (total, months) => total.map((count, index) => count + months[index]),
    Array.from({ length: 12 }, () => 0),
  );

const CountCells = ({
  months,
  isStrong = false,
}: {
  months: MonthlyCounts;
  isStrong?: boolean;
}) => (
  <>
    {[...months, sumMonths(months)].map((count, index) => (
      <td
        key={index}
        style={{
          ...BODY_CELL_STYLE,
          color: count === 0 ? SHIFT_TOKENS.textTertiary : 'inherit',
          fontWeight: isStrong || index === months.length ? 600 : 400,
          ...(index === months.length ? { paddingRight: 16 } : {}),
        }}
      >
        {count === 0 ? '—' : count}
      </td>
    ))}
  </>
);

const CountHeader = ({ label }: { label: string }) => (
  <thead>
    <tr>
      <th
        style={{
          ...HEADER_CELL_STYLE,
          minWidth: 190,
          padding: '9px 16px',
          textAlign: 'left',
        }}
      >
        {label}
      </th>
      {Array.from({ length: 12 }, (_, index) => (
        <th key={index} style={HEADER_CELL_STYLE}>
          {t('M{month}', { month: index + 1 })}
        </th>
      ))}
      <th style={{ ...HEADER_CELL_STYLE, paddingRight: 16 }}>
        {t('Whole year')}
      </th>
    </tr>
  </thead>
);

const LABEL_CELL_STYLE = {
  ...BODY_CELL_STYLE,
  padding: '10px 16px',
  textAlign: 'left',
} as const;

const MemberTable = ({ stats }: { stats: PerformanceReviewStats }) => {
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const toggle = (key: string) =>
    setOpenKeys((current) =>
      current.includes(key)
        ? current.filter((entry) => entry !== key)
        : [...current, key],
    );

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <CountHeader label={t('CS · number of 5★')} />
        {stats.members.map((member) => {
          const key = member.memberId ?? 'none';
          const isOpen = openKeys.includes(key);
          const details = [
            ...readLengthRows(member, '5★ · '),
            ...RATINGS.slice(1).map((rating) => ({
              key: rating,
              label: `${rating}★`,
              months: member.ratings[rating],
            })),
          ].filter((row) => sumMonths(row.months) > 0);

          return (
            <tbody key={key}>
              <tr>
                <td style={LABEL_CELL_STYLE}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggle(key)}
                    style={{
                      alignItems: 'center',
                      background: 'transparent',
                      border: 'none',
                      color: SHIFT_TOKENS.textPrimary,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      fontFamily: SHIFT_TOKENS.fontFamily,
                      fontSize: 13,
                      fontWeight: 600,
                      gap: 6,
                      padding: 0,
                    }}
                  >
                    {isOpen ? (
                      <IconChevronDown key="open" size={14} />
                    ) : (
                      <IconChevronRight key="closed" size={14} />
                    )}
                    {member.memberId === null
                      ? t('No CS')
                      : (member.memberName ?? '—')}
                  </button>
                </td>
                <CountCells months={member.ratings['5']} isStrong />
              </tr>
              {isOpen
                ? details.map((row) => (
                    <tr
                      key={row.key}
                      style={{ color: SHIFT_TOKENS.textSecondary }}
                    >
                      <td style={{ ...LABEL_CELL_STYLE, paddingLeft: 36 }}>
                        {row.label}
                      </td>
                      <CountCells months={row.months} />
                    </tr>
                  ))
                : null}
            </tbody>
          );
        })}
      </table>
    </div>
  );
};

const TeamTable = ({ stats }: { stats: PerformanceReviewStats }) => {
  const ratingRows = RATINGS.map((rating) => ({
    key: rating,
    label: `${rating}★`,
    months: stats.team.ratings[rating],
  }));

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <CountHeader label={t('Stars and length')} />
        <tbody>
          {ratingRows.map((row) => (
            <tr key={row.key}>
              <td style={LABEL_CELL_STYLE}>{row.label}</td>
              <CountCells months={row.months} />
            </tr>
          ))}
          <tr key="total">
            <td style={{ ...LABEL_CELL_STYLE, fontWeight: 600 }}>
              {t('Total')}
            </td>
            <CountCells
              months={addMonths(ratingRows.map((row) => row.months))}
              isStrong
            />
          </tr>
          {readLengthRows(stats.team, '').map((row) => (
            <tr key={row.key}>
              <td style={LABEL_CELL_STYLE}>{row.label}</td>
              <CountCells months={row.months} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const ReviewStatsScreen = () => {
  const [query, setQuery] = useState<Query>(() => ({
    year: Number(getIctMonthValue(new Date()).slice(0, 4)),
    app: ALL_APPS,
  }));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const requestGeneration = useRef(0);

  const loadStats = async (nextQuery: Query) => {
    const generation = ++requestGeneration.current;

    setQuery(nextQuery);
    setLoad({ status: 'loading' });

    try {
      const stats = await getAppRoute<
        PerformanceReviewStats & { success: true }
      >(PERFORMANCE_REVIEWS_ROUTE_PATH, {
        year: String(nextQuery.year),
        app: nextQuery.app,
      });

      if (requestGeneration.current === generation) {
        setLoad({ status: 'ready', stats });
      }
    } catch (error) {
      if (requestGeneration.current === generation) {
        setLoad({ status: 'error', message: readErrorText(error) });
      }
    }
  };

  useEffect(() => {
    void loadStats(query);
  }, []);

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ query, loadStats });

  handlers.current = { query, loadStats };

  const change = (patch: Partial<Query>) =>
    void handlers.current.loadStats({ ...handlers.current.query, ...patch });

  const renderBody = () => {
    switch (load.status) {
      case 'loading':
        return <ShiftStateMessage key="loading" message={t('Loading…')} />;
      case 'error':
        return (
          <ShiftStateMessage
            key="error"
            message={load.message}
            action={
              <ShiftButton variant="primary" onClick={() => change({})}>
                {t('Retry')}
              </ShiftButton>
            }
          />
        );
      case 'ready':
        return (
          <div
            key="ready"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <BonusSection
              title={t('Reviews by CS')}
              hint={t('Click a name to see the length and the stars under 5.')}
            >
              {load.stats.members.length === 0 ? (
                <BonusEmpty key="empty" message={t('No review this year.')} />
              ) : (
                <MemberTable key="table" stats={load.stats} />
              )}
            </BonusSection>
            <BonusSection
              title={t('Reviews by month')}
              hint={t('Every review of the team, duplicates left out.')}
            >
              <TeamTable stats={load.stats} />
            </BonusSection>
          </div>
        );
    }
  };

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
          {t('Review statistics')}
        </h1>
        <div style={{ alignItems: 'center', display: 'flex', gap: 4 }}>
          <ShiftButton
            ariaLabel={t('Previous year')}
            startIcon={<IconChevronLeft size={14} />}
            onClick={() => change({ year: handlers.current.query.year - 1 })}
          />
          <span style={{ fontWeight: 500, padding: '0 6px' }}>
            {query.year}
          </span>
          <ShiftButton
            ariaLabel={t('Next year')}
            startIcon={<IconChevronRight size={14} />}
            onClick={() => change({ year: handlers.current.query.year + 1 })}
          />
        </div>
        <div style={{ flex: 1 }} />
        <ShiftSegmentedControl
          ariaLabel={t('Filter by app')}
          value={query.app}
          options={REVIEW_APP_FILTER_VALUES.map((app) => ({
            value: app,
            label: app === ALL_APPS ? t('All') : readAppLabel(app),
          }))}
          onChange={(app) => change({ app })}
        />
      </div>
      {renderBody()}
    </div>
  );
};
