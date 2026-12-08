import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconEdit, IconPlus } from 'twenty-ui/icon';

import { type SettingsTemplate } from '../../../types/settings-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readDayKindLabel } from './settings-labels';
import {
  SETTINGS_MONO_STYLE,
  SettingsCell,
  SettingsEmptyRow,
  SettingsSection,
  SettingsTable,
} from './settings-layout';
import {
  describeTemplateStaffing,
  formatTemplateHeadcount,
  formatTemplateHours,
  formatTemplateTime,
  groupTemplates,
  summarizeHolidayOt,
  type TemplateGroup,
} from './utils/template-table.util';

type TemplatesSectionProps = {
  templates: SettingsTemplate[];
  canEdit: boolean;
  readMemberName: (memberId: string) => string;
  onAdd: () => void;
  onEdit: (templateId: string) => void;
};

const readStaffingText = (
  template: SettingsTemplate,
  readMemberName: (memberId: string) => string,
): { text: string; isMuted: boolean } => {
  const staffing = describeTemplateStaffing(template);

  switch (staffing.kind) {
    case 'FIXED':
      return {
        text: staffing.memberIds.map(readMemberName).join(', '),
        isMuted: false,
      };
    case 'ALLOWED':
      return {
        text: t('Only {names} may register', {
          names: staffing.memberIds.map(readMemberName).join(', '),
        }),
        isMuted: false,
      };
    case 'UNASSIGNED':
      return { text: t('No fixed CS yet'), isMuted: true };
    case 'FREE':
      return { text: t('Open registration'), isMuted: false };
  }
};

export const TemplatesSection = ({
  templates,
  canEdit,
  readMemberName,
  onAdd,
  onEdit,
}: TemplatesSectionProps) => {
  const [isHolidayOtOpen, setIsHolidayOtOpen] = useState(false);
  const groups = groupTemplates(templates);
  const columnCount = canEdit ? 8 : 7;

  const renderTemplateRow = (
    template: SettingsTemplate,
    groupLabel: string,
  ) => {
    const staffing = readStaffingText(template, readMemberName);

    return (
      <tr key={template.id} style={{ opacity: template.isActive ? 1 : 0.6 }}>
        <SettingsCell style={{ color: SHIFT_TOKENS.textSecondary }}>
          {groupLabel}
        </SettingsCell>
        <SettingsCell style={{ fontWeight: 500 }}>
          <span
            style={{ alignItems: 'center', display: 'inline-flex', gap: 6 }}
          >
            {template.name}
            {template.isActive ? null : (
              <ShiftTag key="off" label={t('Off')} tone="gray" />
            )}
          </span>
        </SettingsCell>
        <SettingsCell style={{ ...SETTINGS_MONO_STYLE, fontSize: 13 }}>
          {formatTemplateTime(template)}
        </SettingsCell>
        <SettingsCell>{formatTemplateHours(template)}</SettingsCell>
        <SettingsCell style={SETTINGS_MONO_STYLE}>{template.code}</SettingsCell>
        <SettingsCell>{formatTemplateHeadcount(template)}</SettingsCell>
        <SettingsCell
          style={{
            color: staffing.isMuted
              ? SHIFT_TOKENS.textTertiary
              : SHIFT_TOKENS.textPrimary,
            whiteSpace: 'normal',
          }}
        >
          {staffing.text}
        </SettingsCell>
        {canEdit ? (
          <SettingsCell key="edit" style={{ textAlign: 'right', width: 1 }}>
            <ShiftButton
              variant="ghost"
              ariaLabel={t('Edit {name}', { name: template.name })}
              title={t('Edit')}
              startIcon={<IconEdit size={14} />}
              onClick={() => onEdit(template.id)}
            />
          </SettingsCell>
        ) : null}
      </tr>
    );
  };

  const renderGroup = (group: TemplateGroup) => {
    const label = readDayKindLabel(group.kind);
    const rows = (isFirstLabelled: boolean) =>
      group.templates.map((template, index) =>
        renderTemplateRow(
          template,
          index === 0 && isFirstLabelled ? label : '',
        ),
      );

    if (group.kind !== 'HOLIDAY_OT') {
      return rows(true);
    }

    const summary = summarizeHolidayOt(group.templates);

    if (summary === null) {
      return rows(true);
    }

    return [
      <tr key="holiday-ot-summary">
        <SettingsCell style={{ color: SHIFT_TOKENS.textSecondary }}>
          {label}
        </SettingsCell>
        <SettingsCell
          colSpan={columnCount - 1}
          style={{ whiteSpace: 'normal' }}
        >
          <span style={{ fontWeight: 500 }}>
            {summary.hoursEach === null
              ? t('{count} windows', { count: summary.count })
              : t('{count} windows of {hours}h', {
                  count: summary.count,
                  hours: summary.hoursEach,
                })}
          </span>{' '}
          <span style={{ color: SHIFT_TOKENS.textSecondary }}>
            · {summary.firstWindow} … {summary.lastWindow} ·{' '}
            <span style={SETTINGS_MONO_STYLE}>{summary.firstCode}</span> …{' '}
            <span style={SETTINGS_MONO_STYLE}>{summary.lastCode}</span>
          </span>
          <button
            key={isHolidayOtOpen ? 'hide' : 'show'}
            type="button"
            onClick={() => setIsHolidayOtOpen((current) => !current)}
            style={{
              background: 'none',
              border: 'none',
              color: SHIFT_TOKENS.accent,
              cursor: 'pointer',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 13,
              marginLeft: 8,
              padding: 0,
            }}
          >
            {isHolidayOtOpen ? t('Hide') : t('View')}
          </button>
        </SettingsCell>
      </tr>,
      ...(isHolidayOtOpen ? rows(false) : []),
    ];
  };

  return (
    <SettingsSection
      title={t('Templates & shift codes')}
      note={t(
        'Codes stay as in the current SM system so the Mattermost command keeps working',
      )}
      actions={
        canEdit ? (
          <ShiftButton
            key="add-template"
            startIcon={<IconPlus size={14} />}
            onClick={onAdd}
          >
            {t('Add template')}
          </ShiftButton>
        ) : null
      }
    >
      <SettingsTable
        minWidth={760}
        headers={[
          t('Type'),
          t('Shift'),
          t('Time'),
          t('Hours'),
          t('Shift code'),
          t('CS per shift'),
          t('Fixed CS'),
          ...(canEdit ? [''] : []),
        ]}
      >
        {groups.length === 0 ? (
          <SettingsEmptyRow
            colSpan={columnCount}
            text={
              canEdit
                ? t(
                    'No templates yet. Press "Set up defaults" to add the starting rota.',
                  )
                : t('No templates yet.')
            }
          />
        ) : (
          groups.flatMap(renderGroup)
        )}
      </SettingsTable>
    </SettingsSection>
  );
};
