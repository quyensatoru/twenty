import { t } from 'twenty-sdk/front-component';
import { IconChevronLeft, IconChevronRight, IconRefresh } from 'twenty-ui/icon';

import {
  type ReviewsScreenOverview,
  type ReviewView,
} from '../../../types/reviews-screen-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftStatCard } from '../../components/shift-stat-card';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  readAppLabel,
  REVIEW_APP_FILTER_VALUES,
} from '../../utils/app-label.util';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { readAppFilterLabel } from '../crisp/crisp-sections';
import {
  MY_SHIFT_CARD_STYLE,
  MyShiftSideCard,
} from '../my-shift/my-shift-layout';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import {
  isLowReview,
  readDistributionBars,
  readStars,
} from './utils/reviews-view.util';

const STAR_COLOR = SHIFT_TOKENS.yellow;
const LOW_BORDER_COLOR = 'var(--t-tag-background-red, #f5c2bd)';

type ReviewsToolbarProps = {
  overview: ReviewsScreenOverview;
  app: string;
  search: string;
  isBusy: boolean;
  onSearch: (search: string) => void;
  onApp: (app: string) => void;
  onStepMonth: (months: number) => void;
  onSyncNow: () => void;
};

export const ReviewsToolbar = ({
  overview,
  app,
  search,
  isBusy,
  onSearch,
  onApp,
  onStepMonth,
  onSyncNow,
}: ReviewsToolbarProps) => (
  <div
    style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 12 }}
  >
    <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>{t('Reviews')}</h1>
    <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
      {overview.syncedAt === null
        ? t('Read from the Shopify review emails in Chatwoot · not synced yet')
        : t('Read from the Shopify review emails in Chatwoot · last {time}', {
            time: formatDayMonthTime(overview.syncedAt),
          })}
    </span>
    <div style={{ flex: 1 }} />
    <ShiftTextInput
      ariaLabel={t('Search reviews')}
      placeholder={t('Search by store, content')}
      value={search}
      width={220}
      onChange={onSearch}
    />
    <div style={{ width: 200 }}>
      <ShiftSelect
        ariaLabel={t('Filter by app')}
        value={app}
        options={REVIEW_APP_FILTER_VALUES.map((value) => ({
          value,
          label: readAppFilterLabel(value),
        }))}
        onChange={onApp}
      />
    </div>
    <div style={{ alignItems: 'center', display: 'flex', gap: 4 }}>
      <ShiftButton
        ariaLabel={t('Previous month')}
        startIcon={<IconChevronLeft size={14} />}
        onClick={() => onStepMonth(-1)}
      />
      <span style={{ fontWeight: 500, padding: '0 6px' }}>
        {formatMonthHeading(overview.month)}
      </span>
      <ShiftButton
        ariaLabel={t('Next month')}
        startIcon={<IconChevronRight size={14} />}
        onClick={() => onStepMonth(1)}
      />
    </div>
    {overview.canSync ? (
      <ShiftButton
        key="sync"
        isDisabled={isBusy}
        startIcon={<IconRefresh size={14} />}
        onClick={onSyncNow}
      >
        {t('Sync now')}
      </ShiftButton>
    ) : null}
  </div>
);

export const ReviewsSummaryCards = ({
  overview,
}: {
  overview: ReviewsScreenOverview;
}) => (
  <div
    style={{
      display: 'grid',
      gap: 12,
      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    }}
  >
    <ShiftStatCard
      label={t('New reviews this month')}
      value={overview.summary.total}
    />
    <ShiftStatCard
      label={t('Average rating this month')}
      value={
        overview.summary.averageRating === null ? (
          '—'
        ) : (
          <>
            {overview.summary.averageRating.toFixed(1)}{' '}
            <span style={{ color: STAR_COLOR, fontSize: 14 }}>★</span>
          </>
        )
      }
    />
    <ShiftStatCard
      label={t('Reviews of 3★ and below')}
      value={overview.summary.lowCount}
      valueColor={
        overview.summary.lowCount > 0
          ? SHIFT_TOKENS.redText
          : SHIFT_TOKENS.textPrimary
      }
    />
  </div>
);

export const ReviewCard = ({ review }: { review: ReviewView }) => {
  const isLow = isLowReview(review.rating);

  return (
    <article
      style={{
        ...MY_SHIFT_CARD_STYLE,
        border: `1px solid ${isLow ? LOW_BORDER_COLOR : SHIFT_TOKENS.border}`,
      }}
    >
      <div
        style={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          padding: '14px 16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flex: '999 1 420px',
            flexDirection: 'column',
            gap: 6,
            minWidth: 0,
          }}
        >
          <div
            style={{
              alignItems: 'center',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span
              role="img"
              aria-label={t('{rating} out of 5 stars', {
                rating: review.rating ?? 0,
              })}
              style={{
                color: isLow ? SHIFT_TOKENS.redText : STAR_COLOR,
                fontSize: 14,
                letterSpacing: 1,
              }}
            >
              {readStars(review.rating)}
            </span>
            <span
              style={{
                background: SHIFT_TOKENS.backgroundTertiary,
                borderRadius: SHIFT_TOKENS.radiusSmall,
                fontSize: 12,
                fontWeight: 500,
                padding: '2px 8px',
              }}
            >
              {readAppLabel(review.appName)}
            </span>
            <span style={{ fontWeight: 600 }}>
              {review.storeName ?? review.shopDomain ?? '—'}
            </span>
            <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
              {[
                ...(review.shopDomain !== null && review.storeName !== null
                  ? [review.shopDomain]
                  : []),
                ...(review.publishedAt === null
                  ? []
                  : [formatDayMonthTime(review.publishedAt)]),
                ...(review.isUpdate ? [t('updated')] : []),
              ].join(' · ')}
            </span>
          </div>
          {review.body === null || review.body.trim() === '' ? (
            <span
              key="empty"
              style={{ color: SHIFT_TOKENS.textTertiary, fontStyle: 'italic' }}
            >
              {t('No written review, stars only.')}
            </span>
          ) : (
            <p key="body" style={{ lineHeight: 1.5, margin: 0 }}>
              {review.body}
            </p>
          )}
        </div>
        {review.reviewUrl === null ? null : (
          <ShiftExternalLink
            key="open"
            href={review.reviewUrl}
            label={t('View on the App Store')}
          />
        )}
      </div>
    </article>
  );
};

export const ReviewsSideColumn = ({
  overview,
}: {
  overview: ReviewsScreenOverview;
}) => (
  <>
    <MyShiftSideCard
      title={t('Stars · {month}', {
        month: formatMonthHeading(overview.month),
      })}
    >
      {readDistributionBars(overview.summary.distribution).map((bar) => (
        <div
          key={bar.rating}
          style={{ alignItems: 'center', display: 'flex', gap: 10 }}
        >
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              width: 24,
            }}
          >
            {`${bar.rating}★`}
          </span>
          <div
            style={{
              background: SHIFT_TOKENS.backgroundTertiary,
              borderRadius: 4,
              flex: 1,
              height: 8,
            }}
          >
            <div
              style={{
                background: bar.isLow ? SHIFT_TOKENS.red : STAR_COLOR,
                borderRadius: 4,
                height: 8,
                width: `${bar.percent}%`,
              }}
            />
          </div>
          <span style={{ fontWeight: 500, textAlign: 'right', width: 20 }}>
            {bar.count}
          </span>
        </div>
      ))}
    </MyShiftSideCard>
    <div
      style={{
        background: SHIFT_TOKENS.backgroundTertiary,
        borderRadius: SHIFT_TOKENS.radius,
        fontSize: 12,
        lineHeight: 1.5,
        padding: '12px 14px',
      }}
    >
      {t(
        'Reviews are for reading only. They are never attached to a CS and never count in the monthly timesheet.',
      )}
    </div>
  </>
);
