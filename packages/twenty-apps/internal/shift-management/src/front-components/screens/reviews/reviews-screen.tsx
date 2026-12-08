import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_REVIEWS_ROUTE_PATH,
  CS_SHIFT_REVIEWS_SYNC_NOW_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type ReviewsScreenOverview } from '../../../types/reviews-screen-overview';
import {
  addMonthsToMonthValue,
  getIctMonthValue,
} from '../../../utils/shift-calendar.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { ALL_APPS } from '../../utils/app-label.util';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  ReviewCard,
  ReviewsSideColumn,
  ReviewsSummaryCards,
  ReviewsToolbar,
} from './reviews-sections';
import {
  filterReviews,
  REVIEW_RATING_FILTERS,
  type ReviewRatingFilterValue,
} from './utils/reviews-view.util';

type ReviewsQuery = { month: string; app: string };

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: ReviewsScreenOverview };

type SyncNowResult = {
  success: true;
  reviews: number;
  created: number;
  updated: number;
};

const readRatingFilterLabel = (filter: ReviewRatingFilterValue): string => {
  switch (filter) {
    case 'ALL':
      return t('All');
    case 'LOW':
      return t('3★ and below');
    default:
      return `${filter}★`;
  }
};

export const ReviewsScreen = () => {
  const [query, setQuery] = useState<ReviewsQuery>(() => ({
    month: getIctMonthValue(new Date()),
    app: ALL_APPS,
  }));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [rating, setRating] = useState<ReviewRatingFilterValue>('ALL');
  const [search, setSearch] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);

  // The month and app come from the route; stars and search filter here.
  const loadOverview = async (
    nextQuery: ReviewsQuery,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<
        ReviewsScreenOverview & { success: true }
      >(CS_SHIFT_REVIEWS_ROUTE_PATH, {
        month: nextQuery.month,
        app: nextQuery.app,
      });

      if (requestGeneration.current === generation) {
        setLoad({ status: 'ready', overview: result });
      }
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return;
      }

      if (isRefresh) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      } else {
        setLoad({ status: 'error', message: readErrorText(error) });
      }
    }
  };

  useEffect(() => {
    void loadOverview(query, { isRefresh: false });
  }, []);

  const showQuery = (nextQuery: ReviewsQuery) => {
    setQuery(nextQuery);
    void loadOverview(nextQuery, { isRefresh: false });
  };

  const stepMonth = (months: number) =>
    showQuery({ ...query, month: addMonthsToMonthValue(query.month, months) });

  const selectApp = (app: string) => {
    if (app !== query.app) {
      showQuery({ ...query, app });
    }
  };

  // Reloads after a refusal too: the rows may have changed meanwhile.
  const syncNow = async () => {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);

    try {
      const result = await postAppRoute<SyncNowResult>(
        CS_SHIFT_REVIEWS_SYNC_NOW_ROUTE_PATH,
      );

      void enqueueSnackbar({
        variant: 'success',
        message: t(
          'Synced: {reviews} review emails, {created} new, {updated} updated.',
          {
            reviews: result.reviews,
            created: result.created,
            updated: result.updated,
          },
        ),
      });
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }

    await loadOverview(query, { isRefresh: true });
    busyRef.current = false;
    setIsBusy(false);
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    query,
    loadOverview,
    stepMonth,
    selectApp,
    syncNow,
  });

  handlers.current = { query, loadOverview, stepMonth, selectApp, syncNow };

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
            onClick={() =>
              void handlers.current.loadOverview(handlers.current.query, {
                isRefresh: false,
              })
            }
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const overview = load.overview;
  const reviews = filterReviews({ reviews: overview.reviews, rating, search });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <ReviewsToolbar
        overview={overview}
        app={query.app}
        search={search}
        isBusy={isBusy}
        onSearch={setSearch}
        onApp={(app) => handlers.current.selectApp(app)}
        onStepMonth={(months) => handlers.current.stepMonth(months)}
        onSyncNow={() => void handlers.current.syncNow()}
      />
      <ReviewsSummaryCards overview={overview} />
      <div
        style={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <section
          style={{
            display: 'flex',
            flex: '999 1 720px',
            flexDirection: 'column',
            gap: 12,
            minWidth: 0,
          }}
        >
          <div>
            <ShiftSegmentedControl
              ariaLabel={t('Filter by stars')}
              value={rating}
              options={REVIEW_RATING_FILTERS.map((filter) => ({
                value: filter,
                label: readRatingFilterLabel(filter),
                ...(filter === 'ALL' ? { count: overview.summary.total } : {}),
              }))}
              onChange={setRating}
            />
          </div>
          {reviews.length === 0 ? (
            <div
              key="empty"
              style={{
                border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
                borderRadius: SHIFT_TOKENS.radius,
                color: SHIFT_TOKENS.textSecondary,
                padding: '24px 16px',
                textAlign: 'center',
              }}
            >
              {overview.reviews.length === 0
                ? t('No review this month.')
                : t('No review matches these filters.')}
            </div>
          ) : (
            reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))
          )}
        </section>
        <aside
          style={{
            display: 'flex',
            flex: '1 1 300px',
            flexDirection: 'column',
            gap: 16,
            minWidth: 280,
          }}
        >
          <ReviewsSideColumn overview={overview} />
        </aside>
      </div>
    </div>
  );
};
