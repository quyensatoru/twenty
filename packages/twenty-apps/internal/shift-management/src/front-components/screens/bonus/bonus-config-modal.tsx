import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BonusConfig } from '../../../types/bonus-config';
import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftCheckbox } from '../../components/shift-checkbox';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatMonthHeading } from '../../utils/format-month-heading.util';

type NumberKey = Exclude<keyof BonusConfig, 'bcMemberIds'>;

type Group = {
  title: string;
  isKpi: boolean;
  fields: { key: NumberKey; label: string }[];
};

const readGroups = (): Group[] => [
  {
    title: t('5★ review KPI per CS (empty: no KPI)'),
    isKpi: true,
    fields: [
      { key: 'kpiBloy', label: 'BLOY Loyalty' },
      { key: 'kpiMida', label: 'MIDA Heatmap' },
      { key: 'kpiFraud', label: 'MIDA Fraud' },
    ],
  },
  {
    title: t('5★ review amount'),
    isKpi: false,
    fields: [
      { key: 'reviewShortAmount', label: t('Under 150 characters') },
      { key: 'reviewMediumAmount', label: t('150 to 350 characters') },
      { key: 'reviewLongAmount', label: t('Over 350 characters') },
      { key: 'bcReviewAmount', label: t('BC, any length') },
    ],
  },
  {
    title: t('Other bonuses'),
    isKpi: false,
    fields: [
      { key: 'topFhrtFirstAmount', label: t('Top 1 FHRT') },
      { key: 'topFhrtSecondAmount', label: t('Top 2 FHRT') },
      { key: 'topFhrtThirdAmount', label: t('Top 3 FHRT') },
      { key: 'upsellPerDollarAmount', label: t('Upsell, per $1') },
      { key: 'upsellMaxAmount', label: t('Upsell cap per customer') },
      { key: 'testimonialAmount', label: t('Testimonial') },
      { key: 'badReviewHandlingAmount', label: t('Bad review handling') },
    ],
  },
  {
    title: t('Deductions'),
    isKpi: false,
    fields: [
      { key: 'fourStarDeduction', label: t('4★ review') },
      { key: 'threeStarDeduction', label: t('3★ review') },
      { key: 'twoStarDeduction', label: t('2★ review') },
      { key: 'oneStarDeduction', label: t('1★ review') },
      { key: 'processViolationDeduction', label: t('Chat mistake') },
      {
        key: 'attendanceViolationDeduction',
        label: t('Late check-in / no check-out'),
      },
    ],
  },
];

const formatDigits = (value: number | null): string =>
  value === null ? '' : String(value).replace(/\B(?=(\d{3})+$)/g, '.');

const readDigits = (text: string): number | null => {
  const digits = text.replace(/[.,\s]/g, '');

  return /^\d+$/.test(digits) ? Number(digits) : null;
};

export const BonusConfigModal = ({
  overview,
  canEdit,
  isBusy,
  onClose,
  onSubmit,
}: {
  overview: BonusScreenOverview;
  canEdit: boolean;
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (config: BonusConfig) => void;
}) => {
  const groups = readGroups();
  const [texts, setTexts] = useState<Partial<Record<NumberKey, string>>>({});
  const [bcMemberIds, setBcMemberIds] = useState(overview.config.bcMemberIds);

  const isInvalid = (key: NumberKey, isKpi: boolean): boolean => {
    const text = texts[key];

    return (
      text !== undefined &&
      readDigits(text) === null &&
      !(isKpi && text.trim() === '')
    );
  };
  const hasInvalid = groups.some((group) =>
    group.fields.some((field) => isInvalid(field.key, group.isKpi)),
  );

  const change = (key: NumberKey, text: string) =>
    setTexts((current) => ({ ...current, [key]: text }));
  const toggleBc = (memberId: string, isBc: boolean) =>
    setBcMemberIds((current) =>
      isBc
        ? [...current, memberId]
        : current.filter((entry) => entry !== memberId),
    );
  const submit = () =>
    onSubmit({
      ...overview.config,
      ...Object.fromEntries(
        Object.entries(texts).map(([key, text]) => [key, readDigits(text)]),
      ),
      bcMemberIds,
    });
  const handlers = useRef({ change, toggleBc, submit, onClose });

  handlers.current = { change, toggleBc, submit, onClose };

  return (
    <ShiftModal
      title={t('KPI & amounts')}
      subtitle={t(
        'Used from {month} until a later month changes them. Earlier months stay as they are.',
        { month: formatMonthHeading(overview.month) },
      )}
      width={640}
      onClose={() => handlers.current.onClose()}
      footer={
        <>
          <ShiftButton onClick={() => handlers.current.onClose()}>
            {canEdit ? t('Cancel') : t('Close')}
          </ShiftButton>
          {canEdit ? (
            <ShiftButton
              key="save"
              variant="primary"
              isDisabled={isBusy || hasInvalid}
              onClick={() => handlers.current.submit()}
            >
              {t('Save')}
            </ShiftButton>
          ) : null}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontWeight: 600 }}>{t('BC members')}</span>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {t('Paid a flat amount per 5★ review, without KPI or FHRT.')}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {overview.people.map((person) => (
            <div
              key={person.memberId}
              style={{ alignItems: 'center', display: 'flex', gap: 6 }}
            >
              <ShiftCheckbox
                ariaLabel={`BC ${person.memberName ?? ''}`}
                isDisabled={!canEdit}
                checked={bcMemberIds.includes(person.memberId)}
                onChange={(isBc) =>
                  handlers.current.toggleBc(person.memberId, isBc)
                }
              />
              <span>{person.memberName ?? '—'}</span>
            </div>
          ))}
        </div>
      </div>
      {groups.map((group) => (
        <div
          key={group.title}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <span style={{ fontWeight: 600 }}>{group.title}</span>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
            }}
          >
            {group.fields.map((field) => (
              <ShiftField key={field.key} label={field.label}>
                {canEdit ? (
                  <ShiftTextInput
                    key="input"
                    ariaLabel={field.label}
                    suffix={group.isKpi ? undefined : 'đ'}
                    value={
                      texts[field.key] ??
                      formatDigits(overview.config[field.key])
                    }
                    isInvalid={isInvalid(field.key, group.isKpi)}
                    onChange={(text) =>
                      handlers.current.change(field.key, text)
                    }
                  />
                ) : (
                  <span key="value">
                    {formatDigits(overview.config[field.key]) || '—'}
                  </span>
                )}
              </ShiftField>
            ))}
          </div>
        </div>
      ))}
    </ShiftModal>
  );
};
