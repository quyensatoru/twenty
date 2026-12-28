import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconPlus } from 'twenty-ui/icon';

import {
  type BonusReviewView,
  type BonusScreenOverview,
} from '../../../types/bonus-screen-overview';
import { type BonusLine } from '../../../types/bonus-sheet';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftCheckbox } from '../../components/shift-checkbox';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  ALL_APPS,
  readAppLabel,
  REVIEW_APP_FILTER_VALUES,
} from '../../utils/app-label.util';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { readStars } from '../reviews/utils/reviews-view.util';
import { readUnpaidTag } from './bonus-labels';
import { BonusAmount, BonusEmpty } from './bonus-layout';
import { isReviewUnsettled } from './utils/bonus-view.util';

export type BonusReviewPatch = Partial<
  Pick<
    BonusReviewView,
    'csMemberId' | 'bonusDecision' | 'appName' | 'isDeductionExempt'
  >
>;

const NOBODY_YET = '';
const FIVE_STARS = 5;
const DECISIONS: readonly string[] = ['DUPLICATE', 'NO_CS'];

const APP_OPTIONS = REVIEW_APP_FILTER_VALUES.filter(
  (value) => value !== ALL_APPS,
);

const toPatch = (value: string): BonusReviewPatch => {
  if (DECISIONS.includes(value)) {
    return { csMemberId: null, bonusDecision: value };
  }

  return {
    csMemberId: value === NOBODY_YET ? null : value,
    bonusDecision: null,
  };
};

const ReviewCard = ({
  review,
  line,
  overview,
  canEdit,
  onSave,
}: {
  review: BonusReviewView;
  line: BonusLine | null;
  overview: BonusScreenOverview;
  canEdit: boolean;
  onSave: (reviewId: string, patch: BonusReviewPatch) => void;
}) => {
  const isBad = review.rating !== null && review.rating < FIVE_STARS;
  const suggested =
    overview.people.find(
      (person) => person.memberId === review.suggestedMemberId,
    ) ?? null;
  const tag = line === null ? null : readUnpaidTag(line);

  return (
    <article style={{ ...MY_SHIFT_CARD_STYLE, gap: 10, padding: '14px 16px' }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <span
          style={{
            color: isBad ? SHIFT_TOKENS.redText : '#e8a33d',
            letterSpacing: 1,
          }}
        >
          {readStars(review.rating)}
        </span>
        <span style={{ fontWeight: 600 }}>
          {review.storeName ?? review.shopDomain ?? '—'}
        </span>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {[
            review.appName === null ? null : readAppLabel(review.appName),
            formatDayMonth(review.bonusDate),
            t('{count} characters', { count: (review.body ?? '').length }),
          ]
            .filter((part) => part !== null)
            .join(' · ')}
        </span>
        {review.removedAt === null ? null : (
          <ShiftTag
            key="removed"
            label={t('Deleted by the customer')}
            tone="gray"
          />
        )}
        {review.originalRating !== null &&
        review.originalRating !== review.rating ? (
          <ShiftTag
            key="raised"
            label={t('was {rating}★', { rating: review.originalRating })}
            tone="blue"
          />
        ) : null}
        <div style={{ flex: 1 }} />
        {tag === null ? null : (
          <ShiftTag key="unpaid" label={tag.label} tone={tag.tone} />
        )}
        {line === null ? null : (
          <BonusAmount key="amount" amount={line.amount} />
        )}
      </div>
      <p
        style={{
          color:
            (review.body ?? '') === ''
              ? SHIFT_TOKENS.textTertiary
              : SHIFT_TOKENS.textPrimary,
          lineHeight: 1.5,
          margin: 0,
        }}
      >
        {review.body ?? t('No written review, stars only.')}
      </p>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        {canEdit ? (
          <>
            <div style={{ width: 240 }}>
              <ShiftSelect
                ariaLabel={t('Who handled {store}', {
                  store: review.storeName ?? '',
                })}
                value={review.bonusDecision ?? review.csMemberId ?? NOBODY_YET}
                options={[
                  { value: NOBODY_YET, label: t('Choose a CS') },
                  ...overview.people.map((person) => ({
                    value: person.memberId,
                    label: person.memberName ?? '—',
                  })),
                  { value: 'DUPLICATE', label: t('Duplicate, do not count') },
                  { value: 'NO_CS', label: t('No CS involved') },
                ]}
                onChange={(value) => onSave(review.id, toPatch(value))}
              />
            </div>
            {suggested !== null && isReviewUnsettled(review) ? (
              <ShiftButton
                key="suggest"
                onClick={() => onSave(review.id, toPatch(suggested.memberId))}
              >
                {t('Named in the review: {name}', {
                  name: suggested.memberName ?? '—',
                })}
              </ShiftButton>
            ) : null}
            {review.appName === null ||
            !APP_OPTIONS.includes(review.appName) ? (
              <div key="app" style={{ width: 200 }}>
                <ShiftSelect
                  ariaLabel={t('App')}
                  value={review.appName ?? ''}
                  options={[
                    {
                      value: review.appName ?? '',
                      label: review.appName ?? t('Choose the app'),
                    },
                    ...APP_OPTIONS.map((value) => ({
                      value,
                      label: readAppLabel(value),
                    })),
                  ]}
                  onChange={(appName) => {
                    if (appName !== '') {
                      onSave(review.id, { appName });
                    }
                  }}
                />
              </div>
            ) : null}
            {isBad && review.csMemberId !== null ? (
              <div
                key="exempt"
                style={{ alignItems: 'center', display: 'flex', gap: 6 }}
              >
                <ShiftCheckbox
                  ariaLabel={t('Do not deduct (not the CS’s fault)')}
                  checked={review.isDeductionExempt}
                  onChange={(isDeductionExempt) =>
                    onSave(review.id, { isDeductionExempt })
                  }
                />
                <span>{t('Do not deduct (not the CS’s fault)')}</span>
              </div>
            ) : null}
          </>
        ) : (
          <span key="assigned" style={{ color: SHIFT_TOKENS.textSecondary }}>
            {overview.people.find(
              (person) => person.memberId === review.csMemberId,
            )?.memberName ?? t('No CS involved')}
          </span>
        )}
        <div style={{ flex: 1 }} />
        {review.reviewUrl === null ? null : (
          <ShiftExternalLink
            key="open"
            href={review.reviewUrl}
            label={t('Open review')}
          />
        )}
      </div>
    </article>
  );
};

export const BonusReviewStep = ({
  overview,
  canEdit,
  onSave,
  onAdd,
  onNext,
}: {
  overview: BonusScreenOverview;
  canEdit: boolean;
  onSave: (reviewId: string, patch: BonusReviewPatch) => void;
  onAdd: () => void;
  onNext: () => void;
}) => {
  const [filter, setFilter] = useState<'TODO' | 'ALL'>('TODO');
  const unsettled = overview.reviews.filter(isReviewUnsettled);
  const visible = filter === 'TODO' ? unsettled : overview.reviews;
  const lineByKey = new Map(overview.lines.map((line) => [line.key, line]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <ShiftSegmentedControl
          ariaLabel={t('Reviews to show')}
          value={filter}
          options={[
            { value: 'TODO', label: t('To assign'), count: unsettled.length },
            { value: 'ALL', label: t('All'), count: overview.reviews.length },
          ]}
          onChange={setFilter}
        />
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {t('One review counts for one CS. Choosing saves right away.')}
        </span>
        <div style={{ flex: 1 }} />
        {canEdit ? (
          <ShiftButton
            key="add"
            startIcon={<IconPlus size={14} />}
            onClick={onAdd}
          >
            {t('Add a review by hand')}
          </ShiftButton>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <section key="empty" style={MY_SHIFT_CARD_STYLE}>
          <BonusEmpty
            message={
              overview.reviews.length === 0
                ? t('No review counts in this month yet.')
                : t('Every review is assigned.')
            }
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              paddingBottom: 16,
            }}
          >
            <ShiftButton variant="primary" onClick={onNext}>
              {t('Next: approve items')}
            </ShiftButton>
          </div>
        </section>
      ) : null}
      {visible.map((review) => (
        <ReviewCard
          key={review.id}
          review={review}
          line={lineByKey.get(`review:${review.id}`) ?? null}
          overview={overview}
          canEdit={canEdit}
          onSave={onSave}
        />
      ))}
    </div>
  );
};
