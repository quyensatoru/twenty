import { t } from 'twenty-sdk/front-component';

import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import { type BonusMemberSheet } from '../../../types/bonus-sheet';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { BODY_CELL_STYLE, HEADER_CELL_STYLE } from './bonus-layout';
import {
  countMemberLines,
  formatFhrtSeconds,
  type MemberLineCounts,
} from './utils/bonus-view.util';

const readFhrtLabel = (member: BonusMemberSheet): string => {
  switch (member.fhrtState) {
    case 'NOT_REQUIRED':
      return t('Not checked');
    case 'MISSING':
      return t('Not entered');
    case 'PASSED':
      return t('Passed');
    case 'FAILED':
      return t('Not passed');
  }
};

const readCountColumns = (): {
  key: keyof MemberLineCounts;
  label: string;
}[] => [
  { key: 'bloy', label: '5★ Loyalty' },
  { key: 'mida', label: '5★ Heatmap' },
  { key: 'fraud', label: '5★ Fraud' },
  { key: 'otherApp', label: t('5★ other app') },
  { key: 'badReviews', label: t('Reviews under 5★') },
  { key: 'violations', label: t('Mistakes') },
];

// The counts the amounts above come from, to check them against.
export const BonusReconcileTable = ({
  overview,
}: {
  overview: BonusScreenOverview;
}) => {
  const columns = readCountColumns();
  const rows = overview.members.map((member) => ({
    member,
    counts: countMemberLines(overview.lines, member.memberId),
  }));

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>CS</th>
            {columns.map((column) => (
              <th key={column.key} style={HEADER_CELL_STYLE}>
                {column.label}
              </th>
            ))}
            <th style={HEADER_CELL_STYLE}>{t('Average FHRT')}</th>
            <th style={HEADER_CELL_STYLE}>{t('FHRT under 5 minutes')}</th>
            <th style={HEADER_CELL_STYLE}>{t('Shopify policy violation')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ member, counts }) => (
            <tr key={member.memberId}>
              <td
                style={{
                  ...BODY_CELL_STYLE,
                  fontWeight: 500,
                  textAlign: 'left',
                }}
              >
                {member.memberName ?? '—'}
              </td>
              {columns.map((column) => (
                <td key={column.key} style={BODY_CELL_STYLE}>
                  {counts[column.key] || '—'}
                </td>
              ))}
              <td style={BODY_CELL_STYLE}>
                {formatFhrtSeconds(member.averageSeconds) || '—'}
              </td>
              <td
                style={{
                  ...BODY_CELL_STYLE,
                  color:
                    member.fhrtState === 'FAILED'
                      ? SHIFT_TOKENS.redText
                      : SHIFT_TOKENS.textPrimary,
                }}
              >
                {readFhrtLabel(member)}
              </td>
              <td
                style={{
                  ...BODY_CELL_STYLE,
                  color: member.isPolicyViolation
                    ? SHIFT_TOKENS.redText
                    : SHIFT_TOKENS.textTertiary,
                }}
              >
                {member.isPolicyViolation ? t('Yes') : '—'}
              </td>
            </tr>
          ))}
          <tr>
            <td
              style={{ ...BODY_CELL_STYLE, fontWeight: 600, textAlign: 'left' }}
            >
              {t('Total')}
            </td>
            {columns.map((column) => (
              <td
                key={column.key}
                style={{ ...BODY_CELL_STYLE, fontWeight: 600 }}
              >
                {rows.reduce(
                  (total, { counts }) => total + counts[column.key],
                  0,
                )}
              </td>
            ))}
            <td colSpan={3} style={BODY_CELL_STYLE} />
          </tr>
        </tbody>
      </table>
    </div>
  );
};
