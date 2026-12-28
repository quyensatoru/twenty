import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BonusPerson } from '../../../types/bonus-screen-overview';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextArea } from '../../components/shift-text-area';
import { ShiftTextInput } from '../../components/shift-text-input';
import {
  ALL_APPS,
  readAppLabel,
  REVIEW_APP_FILTER_VALUES,
} from '../../utils/app-label.util';

const RATINGS = ['5', '4', '3', '2', '1'] as const;

export const BonusReviewModal = ({
  people,
  isBusy,
  onClose,
  onSubmit,
}: {
  people: BonusPerson[];
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) => {
  const [form, setForm] = useState({
    appName: 'BLOY',
    storeName: '',
    shopDomain: '',
    rating: '5',
    body: '',
    publishedOn: getTodayIct(),
    reviewUrl: '',
    csMemberId: '',
  });

  const change = (patch: Partial<typeof form>) =>
    setForm((current) => ({ ...current, ...patch }));
  const submit = () => onSubmit({ ...form, rating: Number(form.rating) });
  const handlers = useRef({ change, submit, onClose });

  handlers.current = { change, submit, onClose };

  const renderText = (
    field: 'storeName' | 'shopDomain' | 'reviewUrl',
    label: string,
    placeholder: string,
    hint?: string,
  ) => (
    <ShiftField label={label} hint={hint}>
      <ShiftTextInput
        ariaLabel={label}
        placeholder={placeholder}
        value={form[field]}
        onChange={(value) => handlers.current.change({ [field]: value })}
      />
    </ShiftField>
  );

  return (
    <ShiftModal
      title={t('Add a review by hand')}
      subtitle={t('For a review whose email never reached the CRM.')}
      width={480}
      onClose={() => handlers.current.onClose()}
      footer={
        <>
          <ShiftButton onClick={() => handlers.current.onClose()}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={
              isBusy || form.storeName.trim() === '' || form.publishedOn === ''
            }
            onClick={() => handlers.current.submit()}
          >
            {t('Save')}
          </ShiftButton>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
        <ShiftField label={t('App')}>
          <ShiftSelect
            ariaLabel={t('App')}
            value={form.appName}
            options={REVIEW_APP_FILTER_VALUES.filter(
              (value) => value !== ALL_APPS,
            ).map((value) => ({ value, label: readAppLabel(value) }))}
            onChange={(appName) => handlers.current.change({ appName })}
          />
        </ShiftField>
        <ShiftField label={t('Stars')}>
          <ShiftSelect
            ariaLabel={t('Stars')}
            value={form.rating}
            options={RATINGS.map((value) => ({ value, label: `${value}★` }))}
            onChange={(rating) => handlers.current.change({ rating })}
          />
        </ShiftField>
      </div>
      {renderText('storeName', t('Store name'), 'Blue Kettle')}
      {renderText('shopDomain', t('Store domain'), 'store-name.myshopify.com')}
      <ShiftField label={t('Published on')}>
        <ShiftTextInput
          type="date"
          ariaLabel={t('Published on')}
          value={form.publishedOn}
          onChange={(publishedOn) => handlers.current.change({ publishedOn })}
        />
      </ShiftField>
      <ShiftField
        label={t('Review text')}
        hint={t('The length decides the amount: {count} characters.', {
          count: form.body.trim().length,
        })}
      >
        <ShiftTextArea
          ariaLabel={t('Review text')}
          rows={3}
          value={form.body}
          onChange={(body) => handlers.current.change({ body })}
        />
      </ShiftField>
      {renderText(
        'reviewUrl',
        t('Review link'),
        'https://apps.shopify.com/partner/reviews/…',
        t('Keeps a late email from adding the same review twice.'),
      )}
      <ShiftField label="CS">
        <ShiftSelect
          ariaLabel="CS"
          value={form.csMemberId}
          options={[
            { value: '', label: t('Choose later') },
            ...people.map((person) => ({
              value: person.memberId,
              label: person.memberName ?? '—',
            })),
          ]}
          onChange={(csMemberId) => handlers.current.change({ csMemberId })}
        />
      </ShiftField>
    </ShiftModal>
  );
};
