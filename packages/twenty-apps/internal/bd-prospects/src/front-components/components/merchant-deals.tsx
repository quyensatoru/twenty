import { t } from 'twenty-sdk/front-component';
import { IconSparkles, IconPlus } from 'twenty-ui/icon';

import { UPSELL_DEAL_STAGE_OPTIONS } from '../../constants/pipeline-stages';
import {
  type BdDeal,
  type BdMerchant,
  isDealOpen,
} from '../../utils/bd-contact';
import { type CalendarDay } from '../../utils/calendar-day';
import { createRecordId } from '../../utils/create-record-id';
import {
  createDeal,
  fetchSellableApps,
  getAppsWithoutOpenDeal,
} from '../../utils/deal-apps';
import { updateDeal } from '../../utils/save-contact-changes';
import { useLoad } from '../hooks/use-load';
import { createBdClient } from '../utils/bd-client';
import { BdButton } from './bd-button';
import { BdDatePicker } from './bd-date-picker';
import { BdSection } from './bd-layout';
import { BdMenu } from './bd-menu';
import { BdOptionTag } from './bd-tag';
import { BD_TOKENS, spacing } from './bd-theme';
import { FollowUpDate } from './follow-up-date';

export type SaveChange = (
  write: () => Promise<unknown>,
  successMessage: string,
) => Promise<boolean>;

export const getStageOptions = () =>
  UPSELL_DEAL_STAGE_OPTIONS.map(({ value, label, color }) => ({
    value,
    label: t(label),
    color,
  }));

type MerchantDealsProps = {
  merchant: BdMerchant;
  ownerId: string | null;
  saveChange: SaveChange;
};

export const MerchantDeals = ({
  merchant,
  ownerId,
  saveChange,
}: MerchantDealsProps) => {
  const { result: apps } = useLoad('sellable-apps', () =>
    fetchSellableApps(createBdClient()),
  );
  const availableApps = getAppsWithoutOpenDeal(apps ?? [], merchant);

  const addDeal = (appId: string) => {
    const app = availableApps.find(({ id }) => id === appId);

    if (app !== undefined) {
      void saveChange(
        () =>
          createDeal(createBdClient(), {
            dealId: createRecordId(),
            merchant,
            app,
            ownerId,
          }),
        t('Deal added'),
      );
    }
  };

  return (
    <BdSection
      title={t('Deals')}
      action={
        availableApps.length > 0 && (
          <BdMenu
            variant="plain"
            menuWidth={180}
            ariaLabel={t('Add a deal')}
            value={null}
            options={availableApps.map(({ id, name }) => ({
              value: id,
              label: name,
            }))}
            onSelect={addDeal}
          >
            <span
              style={{
                alignItems: 'center',
                color: BD_TOKENS.textSecondary,
                display: 'inline-flex',
                gap: spacing(1),
              }}
            >
              <IconPlus size={14} />
              {t('Add deal')}
            </span>
          </BdMenu>
        )
      }
    >
      {merchant.deals.length === 0 ? (
        <span style={{ color: BD_TOKENS.textTertiary }}>
          {t('No deal yet. Add one to track its stage and follow-up date.')}
        </span>
      ) : (
        merchant.deals.map((deal) => (
          <DealRow key={deal.id} deal={deal} saveChange={saveChange} />
        ))
      )}
    </BdSection>
  );
};

type DealRowProps = { deal: BdDeal; saveChange: SaveChange };

const DealRow = ({ deal, saveChange }: DealRowProps) => {
  const setStage = (stage: string) =>
    void saveChange(
      () => updateDeal(createBdClient(), deal.id, { stage }),
      t('Stage updated'),
    );
  const setFollowUp = (nextFollowUpAt: CalendarDay | null) =>
    void saveChange(
      () => updateDeal(createBdClient(), deal.id, { nextFollowUpAt }),
      t('Follow-up updated'),
    );

  return (
    <div style={{ padding: `${spacing(1)} 0` }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          gap: spacing(2),
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontWeight: BD_TOKENS.fontWeightMedium }}>
          {deal.appName ?? t('Unknown app')}
        </span>
        <BdMenu
          variant="plain"
          menuWidth={200}
          ariaLabel={t('Change deal stage')}
          value={deal.stage}
          options={getStageOptions()}
          onSelect={setStage}
        >
          <BdOptionTag options={UPSELL_DEAL_STAGE_OPTIONS} value={deal.stage} />
        </BdMenu>
      </div>
      {isDealOpen(deal) && (
        <div
          style={{
            alignItems: 'center',
            color: BD_TOKENS.textTertiary,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          {t('Follow-up')}
          <BdDatePicker
            canClear
            day={deal.nextFollowUpAt}
            onChange={setFollowUp}
            renderTrigger={({ toggle }) => (
              <BdButton
                variant="ghost"
                color="neutral"
                size="sm"
                aria-label={t('Change follow-up date')}
                onClick={toggle}
              >
                <FollowUpDate day={deal.nextFollowUpAt} />
              </BdButton>
            )}
          />
        </div>
      )}
      {deal.isCloseSuggested && isDealOpen(deal) && (
        <div
          style={{
            alignItems: 'center',
            background: BD_TOKENS.backgroundSecondary,
            borderRadius: BD_TOKENS.radiusSmall,
            display: 'flex',
            flexWrap: 'wrap',
            gap: spacing(2),
            marginTop: spacing(1),
            padding: spacing(2),
          }}
        >
          <IconSparkles size={14} color={BD_TOKENS.textTertiary} />
          <span style={{ flex: 1, minWidth: 120 }}>
            {t('This shop now runs {app}.', { app: deal.appName ?? '' })}
          </span>
          <BdButton
            variant="outline"
            color="neutral"
            size="sm"
            onClick={() => setStage('CONVERTED')}
          >
            {t('Mark converted')}
          </BdButton>
        </div>
      )}
    </div>
  );
};
