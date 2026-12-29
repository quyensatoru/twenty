import { type ReactNode, useEffect, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconSettings } from 'twenty-ui/icon';

import {
  REVIEW_MEDIUM_MAX_LENGTH,
  REVIEW_MEDIUM_MIN_LENGTH,
  UPSELL_TRIAL_DAYS_BY_APP,
} from '../../../constants/bonus-rules';
import { PERFORMANCE_RULES_ROUTE_PATH } from '../../../constants/route-paths';
import { type PerformanceRules } from '../../../types/performance';
import { computeUpsellAmount } from '../../../utils/bonus-item-rules.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { getAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  BODY_CELL_STYLE,
  BonusSection,
  HEADER_CELL_STYLE,
} from '../bonus/bonus-layout';
import { formatMoney } from '../bonus/utils/bonus-view.util';
import {
  REVIEW_LINKS,
  TESTIMONIAL_EXAMPLE_URL,
  TESTIMONIAL_STEPS,
} from './testimonial-guide';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rules: PerformanceRules };

type RuleRow = {
  key: string;
  title: string;
  levels: { label: string; amount: string }[];
  notes: string[];
};

const readBonusRows = (rules: PerformanceRules): RuleRow[] => {
  const { amounts, reviewRates } = rules;
  const readUpsellExample = (oldPrice: number, newPrice: number): string =>
    `$${oldPrice} → $${newPrice} = ${formatMoney(
      computeUpsellAmount({
        oldPlanPrice: oldPrice,
        newPlanPrice: newPrice,
        config: amounts,
      }),
    )}`;

  return [
    {
      key: 'fhrt',
      title: t('Top 3 FHRT'),
      levels: [
        { label: 'Top 1', amount: formatMoney(amounts.topFhrtFirstAmount) },
        { label: 'Top 2', amount: formatMoney(amounts.topFhrtSecondAmount) },
        { label: 'Top 3', amount: formatMoney(amounts.topFhrtThirdAmount) },
      ],
      notes: [
        t(
          'The three CS with the lowest first human response time of the month, and under 1 minute.',
        ),
        t('Equal times share the same rank.'),
      ],
    },
    {
      key: 'review',
      title: t('5★ review'),
      levels: [
        {
          label: t('Under {count} characters', {
            count: REVIEW_MEDIUM_MIN_LENGTH,
          }),
          amount: formatMoney(amounts.reviewShortAmount),
        },
        {
          label: t('{from} to {to} characters', {
            from: REVIEW_MEDIUM_MIN_LENGTH,
            to: REVIEW_MEDIUM_MAX_LENGTH,
          }),
          amount: formatMoney(amounts.reviewMediumAmount),
        },
        {
          label: t('Over {count} characters', {
            count: REVIEW_MEDIUM_MAX_LENGTH,
          }),
          amount: formatMoney(amounts.reviewLongAmount),
        },
        {
          label: t('BC, any length'),
          amount: formatMoney(amounts.bcReviewAmount),
        },
      ],
      notes: [
        t('Counted per CS per month. One review counts for one CS only.'),
        t(
          'Reviews of an app are paid only when its 5★ KPI is met (see the KPI table).',
        ),
        t(
          'A BC is paid a flat amount per 5★ review, without KPI or FHRT. Bad reviews are deducted as for a CS.',
        ),
        ...(reviewRates.length < 2
          ? []
          : reviewRates.map((rate) => {
              const values = {
                short: formatMoney(rate.shortAmount),
                medium: formatMoney(rate.mediumAmount),
                long: formatMoney(rate.longAmount),
              };

              return rate.fromMonth === null
                ? t('At first: {short} / {medium} / {long}.', values)
                : t('From {month}: {short} / {medium} / {long}.', {
                    ...values,
                    month: formatMonthHeading(rate.fromMonth),
                  });
            })),
      ],
    },
    {
      key: 'upsell',
      title: t('Upsell'),
      levels: [
        {
          label: t('Per $1 of difference'),
          amount: formatMoney(amounts.upsellPerDollarAmount),
        },
        {
          label: t('Cap per customer'),
          amount: formatMoney(amounts.upsellMaxAmount),
        },
      ],
      notes: [
        t(
          'Paid when the merchant passes the trial ({trials}), for moving from free to a paid plan or to a higher plan.',
          {
            trials: Object.entries(UPSELL_TRIAL_DAYS_BY_APP)
              .map(([app, days]) => t('{app} {days} days', { app, days }))
              .join(', '),
          },
        ),
        t('Examples: {examples}.', {
          examples: [
            readUpsellExample(0, 10),
            readUpsellExample(10, 49),
            readUpsellExample(0, 129),
          ].join('; '),
        }),
        t(
          'Condition: you advised the customer about the feature or the pricing before.',
        ),
      ],
    },
    {
      key: 'testimonial',
      title: t('Testimonial video'),
      levels: [
        {
          label: t('Per video'),
          amount: formatMoney(amounts.testimonialAmount),
        },
      ],
      notes: [t('About 1 minute long, at least 30 seconds.')],
    },
    {
      key: 'handling',
      title: t('Bad review handling (under 5★)'),
      levels: [
        {
          label: t('Bad review deleted'),
          amount: formatMoney(amounts.badReviewHandlingAmount),
        },
        {
          label: t('Bad review raised to 5★'),
          amount: t('{amount} + the 5★ review bonus', {
            amount: formatMoney(amounts.badReviewHandlingAmount),
          }),
        },
      ],
      notes: [
        t(
          'For a review the customer left on their own, or a bad review of another CS.',
        ),
      ],
    },
  ];
};

const readDeductionRows = ({ amounts }: PerformanceRules): RuleRow[] => [
  {
    key: 'bad-review',
    title: t('Bad review (under 5★)'),
    levels: [
      { label: '4★', amount: formatMoney(-amounts.fourStarDeduction) },
      { label: '3★', amount: formatMoney(-amounts.threeStarDeduction) },
      { label: '2★', amount: formatMoney(-amounts.twoStarDeduction) },
      { label: '1★', amount: formatMoney(-amounts.oneStarDeduction) },
    ],
    notes: [
      t(
        'Waived when the customer left the bad review on their own and no CS ever supported them.',
      ),
      t(
        'Raised to 5★ in the same month: the bad review is dropped and the 5★ bonus is paid as usual.',
      ),
      t(
        'Raised to 5★ after the month was closed: the deduction stays in the closed month. The month of the change refunds it and pays the 5★ bonus.',
      ),
    ],
  },
  {
    key: 'process',
    title: t('Chat process'),
    levels: [
      {
        label: t('Not resolved, not followed up, no reaction or reply'),
        amount: t('{amount} / time', {
          amount: formatMoney(-amounts.processViolationDeduction),
        }),
      },
    ],
    notes: [
      t(
        'Chats not resolved as required, or left over 24 hours without a note.',
      ),
      t('Customers who have not left a review are not followed up.'),
      t('No reaction or reply to a message that asks to confirm something.'),
    ],
  },
  {
    key: 'attendance',
    title: t('Attendance'),
    levels: [
      {
        label: t('Late check-in / no check-out'),
        amount: t('{amount} / time', {
          amount: formatMoney(-amounts.attendanceViolationDeduction),
        }),
      },
      {
        label: t('Absent without notice'),
        amount: t('-100% of the pay of that shift'),
      },
    ],
    notes: [
      t(
        'Late check-ins and missing check-outs come from the CS Shift timesheet.',
      ),
      t(
        'Absent without notice: away 1 to 2 hours in the middle of a shift without telling the manager.',
      ),
    ],
  },
];

const BulletList = ({ items }: { items: string[] }) => (
  <ul
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      lineHeight: '20px',
      margin: 0,
      paddingLeft: 18,
    }}
  >
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

const WRAP_CELL_STYLE = {
  ...BODY_CELL_STYLE,
  textAlign: 'left',
  verticalAlign: 'top',
  whiteSpace: 'normal',
} as const;

const RuleTable = ({
  rows,
  amountColor,
}: {
  rows: RuleRow[];
  amountColor: string;
}) => (
  <div style={{ overflowX: 'auto' }}>
    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead>
        <tr>
          {[t('Item'), t('Level and amount'), t('Details')].map((label) => (
            <th
              key={label}
              style={{
                ...HEADER_CELL_STYLE,
                padding: '9px 16px',
                textAlign: 'left',
              }}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td
              style={{
                ...WRAP_CELL_STYLE,
                fontWeight: 600,
                minWidth: 130,
                padding: '12px 16px',
                width: '18%',
              }}
            >
              {row.title}
            </td>
            <td
              style={{
                ...WRAP_CELL_STYLE,
                minWidth: 260,
                padding: '12px 16px',
                width: '34%',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {row.levels.map((level) => (
                  <div
                    key={level.label}
                    style={{
                      display: 'flex',
                      gap: 12,
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>{level.label}</span>
                    <span
                      style={{
                        color: amountColor,
                        fontWeight: 600,
                        textAlign: 'right',
                      }}
                    >
                      {level.amount}
                    </span>
                  </div>
                ))}
              </div>
            </td>
            <td
              style={{
                ...WRAP_CELL_STYLE,
                minWidth: 280,
                padding: '12px 16px',
              }}
            >
              <BulletList items={row.notes} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const KpiTable = ({ rules }: { rules: PerformanceRules }) => (
  <table style={{ borderCollapse: 'collapse', width: '100%' }}>
    <thead>
      <tr>
        <th
          style={{ ...HEADER_CELL_STYLE, paddingLeft: 16, textAlign: 'left' }}
        >
          {t('Month')}
        </th>
        {['Loyalty', 'Heatmap', 'Fraud'].map((label) => (
          <th key={label} style={{ ...HEADER_CELL_STYLE, paddingRight: 16 }}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rules.kpiMonths.map((entry) => {
        const style = {
          ...BODY_CELL_STYLE,
          fontWeight: entry.month === rules.month ? 600 : 400,
        };

        return (
          <tr key={entry.month}>
            <td style={{ ...style, paddingLeft: 16, textAlign: 'left' }}>
              {formatMonthHeading(entry.month)}
            </td>
            {[entry.kpiBloy, entry.kpiMida, entry.kpiFraud].map(
              (kpi, index) => (
                <td key={index} style={{ ...style, paddingRight: 16 }}>
                  {kpi ?? '—'}
                </td>
              ),
            )}
          </tr>
        );
      })}
    </tbody>
  </table>
);

const SectionBody = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      padding: '14px 16px',
    }}
  >
    {children}
  </div>
);

export const RulesScreen = ({ onEdit }: { onEdit: () => void }) => {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });

  const loadRules = async () => {
    setLoad({ status: 'loading' });

    try {
      setLoad({
        status: 'ready',
        rules: await getAppRoute<PerformanceRules & { success: true }>(
          PERFORMANCE_RULES_ROUTE_PATH,
        ),
      });
    } catch (error) {
      setLoad({ status: 'error', message: readErrorText(error) });
    }
  };

  useEffect(() => {
    void loadRules();
  }, []);

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ loadRules, onEdit });

  handlers.current = { loadRules, onEdit };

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
            onClick={() => void handlers.current.loadRules()}
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const { rules } = load;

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
          {t('Bonus and deduction rules')}
        </h1>
        <span style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('Amounts in use in {month}', {
            month: formatMonthHeading(rules.month),
          })}
        </span>
        <div style={{ flex: 1 }} />
        {rules.canManage ? (
          <ShiftButton
            key="edit"
            startIcon={<IconSettings size={14} />}
            onClick={() => handlers.current.onEdit()}
          >
            {t('Change KPI & amounts')}
          </ShiftButton>
        ) : null}
      </div>
      <div
        style={{
          alignItems: 'stretch',
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        }}
      >
        <BonusSection title={t('Conditions to receive a bonus')}>
          <SectionBody>
            <BulletList
              items={[
                t(
                  'Monthly first human response time (FHRT) under 5 minutes. FHRT = (MIDA + BLOY) / 2, read from the chat reports.',
                ),
                t(
                  'The 5★ review KPI can change with the traffic of the month. The PO tells the team at the start of the month when it does.',
                ),
                t(
                  'A month without its own KPI uses the nearest earlier one. Before the first month in the table there is no KPI.',
                ),
              ]}
            />
            <div
              style={{
                background: SHIFT_TOKENS.redSoft,
                borderRadius: SHIFT_TOKENS.radiusSmall,
                color: SHIFT_TOKENS.redText,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '10px 12px',
              }}
            >
              <span style={{ fontWeight: 600 }}>
                {t(
                  'Breaking the Shopify policy on reviews (found by us or by Shopify)',
                )}
              </span>
              <BulletList
                items={[
                  t('Loses the whole bonus of that month or quarter.'),
                  t('Ends the cooperation.'),
                  t('Pays compensation as signed in the contract appendix.'),
                ]}
              />
            </div>
          </SectionBody>
        </BonusSection>
        <BonusSection
          title={t('5★ review KPI by month')}
          hint={t('Minimum 5★ reviews per CS, for each app.')}
        >
          <KpiTable rules={rules} />
        </BonusSection>
      </div>
      <BonusSection title={t('Bonuses')}>
        <RuleTable
          rows={readBonusRows(rules)}
          amountColor={SHIFT_TOKENS.greenText}
        />
      </BonusSection>
      <BonusSection title={t('Deductions')}>
        <RuleTable
          rows={readDeductionRows(rules)}
          amountColor={SHIFT_TOKENS.redText}
        />
      </BonusSection>
      <div
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        }}
      >
        <BonusSection
          title={t('Chats that are not resolved')}
          hint={t('One such chat is one mistake.')}
        >
          <SectionBody>
            <BulletList
              items={[
                t(
                  'A chat may stay open only while a dev works on it or the team is being asked, and with the task or Mattermost link noted in the chat.',
                ),
                t(
                  'It counts only after the whole shift of the CS in charge has passed without a follow-up or a resolve.',
                ),
                t(
                  'Whoever set the reminder is in charge, even if someone else replied last. Without a reminder it is whoever replied last.',
                ),
                t(
                  'A reminder that goes off in the last hour of a shift moves to the next shift of that CS.',
                ),
                t(
                  'It is a mistake when: a reminder went off and nobody followed up; the customer was done or said thanks and the chat was not resolved; a check with the team or a dev was promised without a link in the note; the customer was asked something without a reminder.',
                ),
              ]}
            />
          </SectionBody>
        </BonusSection>
        <BonusSection
          title={t('Disputes')}
          hint={t('When a deduction looks wrong.')}
        >
          <SectionBody>
            <BulletList
              items={[
                t(
                  'Open Payout, find the deduction and press Dispute. The reason is required.',
                ),
                t(
                  'The lead checks every dispute before the 1st of the next month.',
                ),
                t(
                  'A valid dispute drops the deduction. Otherwise the lead writes why it stays.',
                ),
                t(
                  'Once the month is closed, deductions can no longer be disputed.',
                ),
              ]}
            />
          </SectionBody>
        </BonusSection>
      </div>
      <BonusSection
        title={t('How to guide a customer through a testimonial video')}
        hint={t(
          'Ask for the store name and job title. Smile, positive vibe, mention features and results.',
        )}
        actions={
          <ShiftExternalLink
            href={TESTIMONIAL_EXAMPLE_URL}
            label={t('Watch an example')}
          />
        }
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead>
              <tr>
                {[t('Part'), t('Content'), t('Suggested questions')].map(
                  (label) => (
                    <th
                      key={label}
                      style={{
                        ...HEADER_CELL_STYLE,
                        padding: '9px 16px',
                        textAlign: 'left',
                      }}
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {TESTIMONIAL_STEPS.map((step) => (
                <tr key={step.title}>
                  <td
                    style={{
                      ...WRAP_CELL_STYLE,
                      fontWeight: 600,
                      minWidth: 150,
                      padding: '12px 16px',
                    }}
                  >
                    {step.title}
                  </td>
                  <td
                    style={{
                      ...WRAP_CELL_STYLE,
                      minWidth: 200,
                      padding: '12px 16px',
                    }}
                  >
                    <BulletList items={step.details} />
                  </td>
                  <td
                    style={{
                      ...WRAP_CELL_STYLE,
                      minWidth: 280,
                      padding: '12px 16px',
                    }}
                  >
                    {step.questions.length === 0 ? (
                      '—'
                    ) : (
                      <BulletList key="questions" items={step.questions} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </BonusSection>
      <BonusSection title={t('Review links')}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            padding: '14px 16px',
          }}
        >
          {REVIEW_LINKS.map((link) => (
            <ShiftExternalLink
              key={link.href}
              href={link.href}
              label={link.label}
            />
          ))}
        </div>
      </BonusSection>
    </div>
  );
};
