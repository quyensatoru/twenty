import { t } from 'twenty-sdk/front-component';
import { IconEdit, IconPlus } from 'twenty-ui/icon';

import { type SettingsMemberEntry } from '../../../types/settings-member-entry';
import { type SettingsTemplate } from '../../../types/settings-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readMemberRoleLabel } from './settings-labels';
import {
  SettingsCell,
  SettingsEmptyRow,
  SettingsSection,
  SettingsTable,
  SettingsWarning,
} from './settings-layout';
import {
  findMattermostDuplicate,
  listMemberFixedTemplates,
  readMemberDisplayName,
  readMemberRowKey,
  sortMembers,
} from './utils/member-form.util';
import { formatShortWindow } from './utils/template-table.util';

type MembersSectionProps = {
  members: SettingsMemberEntry[];
  templates: SettingsTemplate[];
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (memberRowId: string) => void;
};

export const MembersSection = ({
  members,
  templates,
  canEdit,
  onAdd,
  onEdit,
}: MembersSectionProps) => {
  const columnCount = canEdit ? 6 : 5;

  const renderMattermostCell = (member: SettingsMemberEntry) => {
    if (member.warnings.includes('DUPLICATE_MATTERMOST')) {
      const owner = findMattermostDuplicate(members, {
        mattermostUserId: member.mattermostUserId,
        workspaceMemberId: member.memberId,
      });

      return (
        <SettingsWarning
          key="duplicate"
          tone="red"
          text={t('Same ID as {name}', {
            name: owner === null ? '?' : readMemberDisplayName(owner),
          })}
        />
      );
    }

    if (member.warnings.includes('NO_MATTERMOST')) {
      return <SettingsWarning key="missing" text={t('Not linked')} />;
    }

    return member.mattermostUserId === null ? (
      <span key="none" style={{ color: SHIFT_TOKENS.textTertiary }}>
        —
      </span>
    ) : (
      <span key="linked" style={{ color: SHIFT_TOKENS.greenText }}>
        {t('Linked')}
      </span>
    );
  };

  return (
    <SettingsSection
      title={t('Members & roles · CS team')}
      actions={
        canEdit ? (
          <ShiftButton
            key="add-member"
            startIcon={<IconPlus size={14} />}
            onClick={onAdd}
          >
            {t('Add member')}
          </ShiftButton>
        ) : null
      }
    >
      <SettingsTable
        minWidth={760}
        headers={[
          t('Member'),
          t('Role'),
          t('Name on Chatwoot'),
          'Mattermost',
          t('Fixed shifts'),
          ...(canEdit ? [''] : []),
        ]}
      >
        {members.length === 0 ? (
          <SettingsEmptyRow colSpan={columnCount} text={t('No members yet.')} />
        ) : (
          sortMembers(members).map((member) => {
            const name = readMemberDisplayName(member);
            const fixedTemplates = listMemberFixedTemplates(
              member.memberId,
              templates,
            );

            return (
              <tr
                key={readMemberRowKey(member)}
                style={{ opacity: member.isActive ? 1 : 0.6 }}
              >
                <SettingsCell>
                  <span
                    style={{
                      alignItems: 'center',
                      display: 'inline-flex',
                      fontWeight: 500,
                      gap: 8,
                    }}
                  >
                    <ShiftAvatar
                      name={name}
                      seed={member.memberId ?? member.id}
                    />
                    {name}
                    {member.isActive ? null : (
                      <ShiftTag key="left" label={t('Left')} tone="gray" />
                    )}
                  </span>
                </SettingsCell>
                <SettingsCell>
                  <ShiftTag
                    label={readMemberRoleLabel(member.memberRole)}
                    tone={member.memberRole === 'CS' ? 'gray' : 'blue'}
                  />
                </SettingsCell>
                <SettingsCell>
                  {member.warnings.includes('NO_CRISP_NAME') ? (
                    <SettingsWarning key="missing" text={t('No Chatwoot name')} />
                  ) : (
                    <span key="name">{member.crispName ?? '—'}</span>
                  )}
                </SettingsCell>
                <SettingsCell>{renderMattermostCell(member)}</SettingsCell>
                <SettingsCell
                  style={{
                    color: SHIFT_TOKENS.textPrimary,
                    whiteSpace: 'normal',
                  }}
                >
                  {fixedTemplates.length === 0
                    ? '—'
                    : fixedTemplates
                        .map(
                          (template) =>
                            `${template.name} ${formatShortWindow(template)}`,
                        )
                        .join(', ')}
                </SettingsCell>
                {canEdit ? (
                  <SettingsCell
                    key="edit"
                    style={{ textAlign: 'right', width: 1 }}
                  >
                    {member.memberId === null ? null : (
                      <ShiftButton
                        variant="ghost"
                        ariaLabel={t('Edit {name}', { name })}
                        title={t('Edit')}
                        startIcon={<IconEdit size={14} />}
                        onClick={() => onEdit(member.id)}
                      />
                    )}
                  </SettingsCell>
                ) : null}
              </tr>
            );
          })
        )}
      </SettingsTable>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t(
          'One CS team for all 4 apps; each CS uses one Chatwoot name on all 4 websites. Workspace admins with no member row here are Admin.',
        )}
      </span>
    </SettingsSection>
  );
};
