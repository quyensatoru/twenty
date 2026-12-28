import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type BonusItemKind,
  type BonusItemRow,
} from '../../../types/bonus-rows';
import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import {
  BONUS_ITEM_KINDS,
  computeUpsellAmount,
  getBonusItemMonth,
  getTrialEndDate,
  isViolationKind,
  VIOLATION_ITEM_KINDS,
} from '../../../utils/bonus-item-rules.util';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextArea } from '../../components/shift-text-area';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  ALL_APPS,
  readAppLabel,
  REVIEW_APP_FILTER_VALUES,
} from '../../utils/app-label.util';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { readLineKindLabel } from './bonus-labels';
import { formatMoney } from './utils/bonus-view.util';

export type BonusItemPreset = Partial<
  Pick<
    BonusItemRow,
    'kind' | 'memberId' | 'occurredOn' | 'shiftId' | 'manualAmount'
  >
>;

type BonusItemModalProps = {
  overview: BonusScreenOverview;
  // The item being corrected, or null for a new one.
  item: BonusItemRow | null;
  group: 'BONUS' | 'VIOLATION';
  preset?: BonusItemPreset;
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>, itemMonth: string) => void;
};

type Form = {
  kind: BonusItemKind;
  memberId: string;
  occurredOn: string;
  appName: string;
  shopDomain: string;
  chatUrl: string;
  note: string;
  oldPlanPrice: string;
  newPlanPrice: string;
  trialEndsOn: string;
  reviewId: string;
  quantity: string;
  manualAmount: string;
};

const APP_OPTIONS = REVIEW_APP_FILTER_VALUES.filter(
  (value) => value !== ALL_APPS,
).map((value) => ({ value, label: readAppLabel(value) }));

const toText = (value: number | null | undefined): string =>
  value === null || value === undefined ? '' : String(value);

const readNumber = (text: string): number | null => {
  const value = Number(text.trim().replace(',', '.'));

  return text.trim() === '' || !Number.isFinite(value) ? null : value;
};

const readWholeAmount = (text: string): number | null =>
  readNumber(text.replace(/[.,\s]/g, ''));

export const BonusItemModal = ({
  overview,
  item,
  group,
  preset = {},
  isBusy,
  onClose,
  onSubmit,
}: BonusItemModalProps) => {
  const kinds = group === 'BONUS' ? BONUS_ITEM_KINDS : VIOLATION_ITEM_KINDS;
  const source = item ?? preset;
  const [form, setForm] = useState<Form>(() => {
    const occurredOn = source.occurredOn ?? getTodayIct();

    return {
      kind: source.kind ?? kinds[0],
      memberId: source.memberId ?? '',
      occurredOn,
      appName: item?.appName ?? 'BLOY',
      shopDomain: item?.shopDomain ?? '',
      chatUrl: item?.chatUrl ?? '',
      note: item?.note ?? '',
      oldPlanPrice: toText(item?.oldPlanPrice ?? 0),
      newPlanPrice: toText(item?.newPlanPrice),
      trialEndsOn:
        item === null
          ? getTrialEndDate('BLOY', occurredOn)
          : (item.trialEndsOn ?? ''),
      reviewId: item?.reviewId ?? '',
      quantity: toText(item?.quantity ?? 1),
      manualAmount: toText(source.manualAmount),
    };
  });

  const change = (patch: Partial<Form>) =>
    setForm((current) => {
      const next = { ...current, ...patch };
      const isTrialStale =
        patch.appName !== undefined || patch.occurredOn !== undefined;

      return isTrialStale && next.occurredOn !== ''
        ? {
            ...next,
            trialEndsOn: getTrialEndDate(next.appName, next.occurredOn),
          }
        : next;
    });

  const isUpsell = form.kind === 'UPSELL';
  const isAbsence = form.kind === 'ABSENCE';
  const isViolation = isViolationKind(form.kind);
  const isBadReview =
    form.kind === 'BAD_REVIEW_DELETED' || form.kind === 'BAD_REVIEW_UPDATED';
  const oldPlanPrice = readNumber(form.oldPlanPrice);
  const newPlanPrice = readNumber(form.newPlanPrice);
  const manualAmount = readWholeAmount(form.manualAmount);
  const quantity = readNumber(form.quantity);

  const readAmount = (): number => {
    switch (form.kind) {
      case 'UPSELL':
        return computeUpsellAmount({
          oldPlanPrice,
          newPlanPrice,
          config: overview.config,
        });
      case 'TESTIMONIAL':
        return overview.config.testimonialAmount;
      case 'BAD_REVIEW_DELETED':
      case 'BAD_REVIEW_UPDATED':
        return overview.config.badReviewHandlingAmount;
      case 'ABSENCE':
        return -(manualAmount ?? 0);
      default:
        return -overview.config.processViolationDeduction * (quantity ?? 0);
    }
  };

  const isIncomplete =
    form.occurredOn === '' ||
    (overview.canManage && form.memberId === '') ||
    (!overview.canManage && form.chatUrl.trim() === '') ||
    (isUpsell &&
      (form.shopDomain.trim() === '' ||
        oldPlanPrice === null ||
        newPlanPrice === null ||
        newPlanPrice <= oldPlanPrice)) ||
    (form.kind === 'TESTIMONIAL' && form.shopDomain.trim() === '') ||
    (isBadReview && form.reviewId === '') ||
    (isAbsence && (manualAmount ?? 0) <= 0) ||
    (isViolation && !isAbsence && (quantity ?? 0) < 1);

  const itemMonth =
    form.occurredOn === ''
      ? overview.month
      : (getBonusItemMonth({
          kind: form.kind,
          occurredOn: form.occurredOn,
          trialEndsOn: form.trialEndsOn === '' ? null : form.trialEndsOn,
        }) ?? overview.month);

  const submit = () =>
    onSubmit(
      {
        id: item?.id ?? null,
        kind: form.kind,
        memberId: form.memberId,
        occurredOn: form.occurredOn,
        appName: isAbsence ? null : form.appName,
        shopDomain: form.shopDomain,
        chatUrl: form.chatUrl,
        note: form.note,
        oldPlanPrice,
        newPlanPrice,
        trialEndsOn:
          isUpsell && form.trialEndsOn !== '' ? form.trialEndsOn : null,
        reviewId: form.reviewId,
        shiftId: source.shiftId ?? null,
        quantity: quantity ?? 1,
        manualAmount,
      },
      itemMonth,
    );

  const handlers = useRef({ change, submit, onClose });

  handlers.current = { change, submit, onClose };

  const renderText = (
    field: 'shopDomain' | 'chatUrl' | 'oldPlanPrice' | 'newPlanPrice',
    label: string,
    placeholder: string,
    hint?: string,
  ) => (
    <ShiftField key={field} label={label} hint={hint}>
      <ShiftTextInput
        ariaLabel={label}
        placeholder={placeholder}
        value={form[field]}
        onChange={(value) => handlers.current.change({ [field]: value })}
      />
    </ShiftField>
  );

  const title =
    group === 'VIOLATION'
      ? t('Log a deduction')
      : overview.canManage
        ? t('Add a bonus item')
        : t('Submit a bonus');

  return (
    <ShiftModal
      title={item === null ? title : t('Edit the item')}
      subtitle={
        overview.canManage
          ? t('What you enter counts right away.')
          : t('A manager checks the chat, then it counts.')
      }
      width={480}
      onClose={() => handlers.current.onClose()}
      footer={
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            flex: 1,
            gap: 8,
          }}
        >
          <span style={{ color: SHIFT_TOKENS.textSecondary, flex: 1 }}>
            {t('Amount: {amount}', { amount: formatMoney(readAmount()) })}
            {itemMonth === overview.month ? null : (
              <span
                key="month"
                style={{ color: SHIFT_TOKENS.orange, display: 'block' }}
              >
                {t('Counts in {month}', {
                  month: formatMonthHeading(itemMonth),
                })}
              </span>
            )}
          </span>
          <ShiftButton onClick={() => handlers.current.onClose()}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || isIncomplete}
            onClick={() => handlers.current.submit()}
          >
            {overview.canManage ? t('Save') : t('Send for approval')}
          </ShiftButton>
        </div>
      }
    >
      <ShiftField label={t('Kind')}>
        <ShiftSelect
          ariaLabel={t('Kind')}
          value={form.kind}
          options={kinds.map((kind) => ({
            value: kind,
            label: readLineKindLabel(kind),
          }))}
          onChange={(kind) => handlers.current.change({ kind })}
        />
      </ShiftField>
      {overview.canManage ? (
        <ShiftField key="member" label="CS">
          <ShiftSelect
            ariaLabel="CS"
            value={form.memberId}
            options={[
              { value: '', label: t('Choose a CS') },
              ...overview.people.map((person) => ({
                value: person.memberId,
                label: person.memberName ?? '—',
              })),
            ]}
            onChange={(memberId) => handlers.current.change({ memberId })}
          />
        </ShiftField>
      ) : null}
      {isBadReview ? (
        <ShiftField
          key="review"
          label={t('Bad review')}
          hint={
            overview.badReviewOptions.length === 0
              ? t('No bad review in the last year.')
              : undefined
          }
        >
          <ShiftSelect
            ariaLabel={t('Bad review')}
            value={form.reviewId}
            options={[
              { value: '', label: t('Choose the bad review') },
              ...overview.badReviewOptions.map((review) => ({
                value: review.id,
                label: [
                  `${review.originalRating ?? review.rating ?? '?'}★`,
                  review.storeName ?? review.shopDomain ?? '—',
                  review.publishedAt === null
                    ? ''
                    : formatDayMonth(getTodayIct(new Date(review.publishedAt))),
                ].join(' · '),
              })),
            ]}
            onChange={(reviewId) => handlers.current.change({ reviewId })}
          />
        </ShiftField>
      ) : null}
      {isBadReview || isAbsence ? null : (
        <ShiftField key="app" label={t('App')}>
          <ShiftSelect
            ariaLabel={t('App')}
            value={form.appName}
            options={APP_OPTIONS}
            onChange={(appName) => handlers.current.change({ appName })}
          />
        </ShiftField>
      )}
      {isUpsell || form.kind === 'TESTIMONIAL'
        ? renderText(
            'shopDomain',
            t('Store domain'),
            'store-name.myshopify.com',
          )
        : null}
      {isUpsell ? (
        <div
          key="prices"
          style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}
        >
          {renderText('oldPlanPrice', t('Old plan ($/month)'), '0')}
          {renderText('newPlanPrice', t('New plan ($/month)'), '49')}
        </div>
      ) : null}
      <div
        key="dates"
        style={{
          display: 'grid',
          gap: 12,
          gridTemplateColumns: isUpsell ? '1fr 1fr' : '1fr',
        }}
      >
        <ShiftField label={isUpsell ? t('Upgraded on') : t('Date')}>
          <ShiftTextInput
            type="date"
            ariaLabel={isUpsell ? t('Upgraded on') : t('Date')}
            value={form.occurredOn}
            onChange={(occurredOn) => handlers.current.change({ occurredOn })}
          />
        </ShiftField>
        {isUpsell ? (
          <ShiftField
            key="trial"
            label={t('Trial ends on')}
            hint={t(
              'Paid in the month the trial ends. Leave empty if there is no trial.',
            )}
          >
            <ShiftTextInput
              type="date"
              ariaLabel={t('Trial ends on')}
              value={form.trialEndsOn}
              onChange={(trialEndsOn) =>
                handlers.current.change({ trialEndsOn })
              }
            />
          </ShiftField>
        ) : null}
      </div>
      {isViolation && !isAbsence ? (
        <ShiftField key="quantity" label={t('Number of times')}>
          <ShiftTextInput
            ariaLabel={t('Number of times')}
            value={form.quantity}
            onChange={(value) => handlers.current.change({ quantity: value })}
          />
        </ShiftField>
      ) : null}
      {isAbsence ? (
        <ShiftField
          key="manual"
          label={t('Pay of the missed shift (100%)')}
          hint={t('Filled from the shift pay in Settings when it is set.')}
        >
          <ShiftTextInput
            ariaLabel={t('Pay of the missed shift (100%)')}
            suffix="đ"
            value={form.manualAmount}
            onChange={(value) =>
              handlers.current.change({ manualAmount: value })
            }
          />
        </ShiftField>
      ) : null}
      {isAbsence
        ? null
        : renderText(
            'chatUrl',
            overview.canManage ? t('Chat link') : t('Chat link (required)'),
            'https://',
          )}
      <ShiftField label={t('Note')}>
        <ShiftTextArea
          ariaLabel={t('Note')}
          rows={2}
          value={form.note}
          onChange={(note) => handlers.current.change({ note })}
        />
      </ShiftField>
    </ShiftModal>
  );
};
