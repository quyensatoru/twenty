import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { CS_SHIFT_MEMBERS_SAVE_ROUTE_PATH } from '../../../constants/route-paths';
import { type SettingsMemberEntry } from '../../../types/settings-member-entry';
import { type ShiftMember } from '../../../types/shift-member';
import { type ShiftRole } from '../../../utils/resolve-shift-role.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { readMemberRoleLabel, SHIFT_ROLE_VALUES } from './settings-labels';
import { SettingsFormError, SettingsWarning } from './settings-layout';
import { SettingsToggleField } from './settings-toggle-field';
import {
  buildMemberForm,
  findMattermostDuplicate,
  type MemberForm,
  readMemberDisplayName,
  readMemberPayload,
} from './utils/member-form.util';

type MemberModalProps = {
  member: SettingsMemberEntry | null;
  members: SettingsMemberEntry[];
  addableWorkspaceMembers: ShiftMember[];
  onClose: () => void;
  onChanged: () => void;
};

type MemberSaveResult = { success: true; unfilledShiftCount: number };

export const MemberModal = ({
  member,
  members,
  addableWorkspaceMembers,
  onClose,
  onChanged,
}: MemberModalProps) => {
  const [form, setForm] = useState<MemberForm>(() => buildMemberForm(member));
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const isNew = member === null;
  const duplicate = form.isActive
    ? findMattermostDuplicate(members, {
        mattermostUserId: form.mattermostUserId,
        workspaceMemberId: form.memberId.length > 0 ? form.memberId : null,
      })
    : null;
  const isLeaving = member !== null && member.isActive && !form.isActive;

  const save = async () => {
    const outcome = readMemberPayload(form, members);

    if (!outcome.ok) {
      setError(t(outcome.error.message, outcome.error.values));
      return;
    }

    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setError(null);

    try {
      const result = await postAppRoute<MemberSaveResult>(
        CS_SHIFT_MEMBERS_SAVE_ROUTE_PATH,
        outcome.payload,
      );

      void enqueueSnackbar({
        variant: 'success',
        message:
          result.unfilledShiftCount > 0
            ? t('Member saved. {count} future shifts became Empty.', {
                count: result.unfilledShiftCount,
              })
            : t('Member saved.'),
      });
      onChanged();
    } catch (saveError) {
      setError(readErrorText(saveError));
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ save });

  handlers.current = { save };

  const renderMemberPicker = () => {
    if (!isNew) {
      return null;
    }

    if (addableWorkspaceMembers.length === 0) {
      return (
        <p
          key="no-addable"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 13, margin: 0 }}
        >
          {t('Everyone in the workspace is already listed.')}
        </p>
      );
    }

    return (
      <ShiftField key="member-picker" label={t('Workspace member')}>
        <ShiftSelect<string>
          ariaLabel={t('Workspace member')}
          value={form.memberId}
          options={[
            { value: '', label: t('Choose a member') },
            ...addableWorkspaceMembers.map((workspaceMember) => ({
              value: workspaceMember.id,
              label:
                workspaceMember.name ??
                workspaceMember.email ??
                workspaceMember.id,
            })),
          ]}
          onChange={(memberId) =>
            setForm((current) => ({ ...current, memberId }))
          }
        />
      </ShiftField>
    );
  };

  return (
    <ShiftModal
      title={isNew ? t('Add member') : t('Edit member')}
      subtitle={isNew ? undefined : readMemberDisplayName(member)}
      onClose={onClose}
      footer={
        <>
          <ShiftButton isDisabled={isBusy} onClick={onClose}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy}
            onClick={() => void handlers.current.save()}
          >
            {t('Save')}
          </ShiftButton>
        </>
      }
    >
      {renderMemberPicker()}
      <ShiftField label={t('Role')}>
        <ShiftSelect<ShiftRole>
          ariaLabel={t('Role')}
          value={form.role}
          options={SHIFT_ROLE_VALUES.map((role) => ({
            value: role,
            label: readMemberRoleLabel(role),
          }))}
          onChange={(role) => setForm((current) => ({ ...current, role }))}
        />
      </ShiftField>
      <ShiftField
        label={t('Name on Chatwoot')}
        hint={t('The operator name shown on Chatwoot, the same on all 4 websites')}
      >
        <ShiftTextInput
          ariaLabel={t('Name on Chatwoot')}
          value={form.crispName}
          onChange={(value) =>
            setForm((current) => ({ ...current, crispName: value }))
          }
        />
      </ShiftField>
      <ShiftField
        label={t('Mattermost user ID')}
        hint={t('The 26-character user ID from Mattermost, not the @username')}
      >
        <ShiftTextInput
          ariaLabel={t('Mattermost user ID')}
          value={form.mattermostUserId}
          isInvalid={duplicate !== null}
          onChange={(value) =>
            setForm((current) => ({ ...current, mattermostUserId: value }))
          }
        />
      </ShiftField>
      {duplicate === null ? null : (
        <SettingsWarning
          key="duplicate"
          tone="red"
          text={t('This Mattermost user id is already linked to {name}.', {
            name: readMemberDisplayName(duplicate),
          })}
        />
      )}
      <SettingsToggleField
        label={t('Active in the CS team')}
        isOn={form.isActive}
        onToggle={() =>
          setForm((current) => ({ ...current, isActive: !current.isActive }))
        }
      />
      {isLeaving ? (
        <SettingsWarning
          key="leaving"
          text={t(
            'Switching off frees the future shifts of this member (they become Empty) and tells the managers.',
          )}
        />
      ) : null}
      {error === null ? null : <SettingsFormError key="error" text={error} />}
    </ShiftModal>
  );
};
