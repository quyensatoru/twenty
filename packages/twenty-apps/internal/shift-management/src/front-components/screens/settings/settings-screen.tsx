import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';
import { IconLock } from 'twenty-ui/icon';

import {
  CS_SHIFT_SEED_DEFAULTS_ROUTE_PATH,
  CS_SHIFT_SETTINGS_ROUTE_PATH,
  CS_SHIFT_SETTINGS_SAVE_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type FormMessage } from '../../../types/form-message';
import { type SettingsOverview } from '../../../types/settings-overview';
import { type ShiftRole } from '../../../utils/resolve-shift-role.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { ConnectionsSection } from './connections-section';
import { HolidayModal } from './holiday-modal';
import { HolidaysSection } from './holidays-section';
import { MemberModal } from './member-modal';
import { MembersSection } from './members-section';
import { RulesSection } from './rules-section';
import {
  type SettingsSectionKey,
  SettingsSectionNav,
} from './settings-section-nav';
import { TemplateModal } from './template-modal';
import { TemplatesSection } from './templates-section';
import {
  listAddableWorkspaceMembers,
  readMemberDisplayName,
} from './utils/member-form.util';
import {
  buildRulesForm,
  isRulesFormChanged,
  readRulesPatch,
  type RuleKey,
  type RulesForm,
} from './utils/rules-form.util';

type SettingsScreenProps = { role: ShiftRole };

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  // `version` counts the loads, so a section can be redrawn from scratch.
  | { status: 'ready'; overview: SettingsOverview; version: number };

type SettingsModal =
  | { kind: 'template'; templateId: string | null }
  | { kind: 'holiday'; holidayId: string | null }
  | { kind: 'member'; memberRowId: string | null };

type SeedResult = {
  success: true;
  created: { templates: number; holidays: number; settingRows: number };
};

export const SettingsScreen = ({ role }: SettingsScreenProps) => {
  // The route refuses every write but an Admin's; a Manager gets no control.
  const canEdit = role === 'ADMIN';
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [activeSection, setActiveSection] =
    useState<SettingsSectionKey>('templates');
  const [modal, setModal] = useState<SettingsModal | null>(null);
  // Null until the first edit, so a reload shows fresh rules unless the Admin
  // is mid-edit; kept here so switching section does not lose the edit.
  const [rulesForm, setRulesForm] = useState<RulesForm | null>(null);
  const [rulesErrors, setRulesErrors] = useState<
    Partial<Record<RuleKey, FormMessage>>
  >({});
  const [isSavingRules, setIsSavingRules] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  // Remounts the rules inputs: a field never re-reads a value it has already
  // shown (useStableFieldValue), so a reset to saved values needs a new key.
  const [rulesResetCount, setRulesResetCount] = useState(0);
  const requestGeneration = useRef(0);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);

  // True when this call's result is the one now shown.
  const loadOverview = async ({
    isRefresh,
  }: {
    isRefresh: boolean;
  }): Promise<boolean> => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<SettingsOverview & { success: true }>(
        CS_SHIFT_SETTINGS_ROUTE_PATH,
      );

      if (requestGeneration.current !== generation) {
        return false;
      }

      setLoad({ status: 'ready', overview: result, version: generation });

      return true;
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return false;
      }

      if (isRefresh) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      } else {
        setLoad({ status: 'error', message: readErrorText(error) });
      }

      return false;
    }
  };

  const resetRulesForm = () => {
    setRulesForm(null);
    setRulesErrors({});
    setRulesResetCount((current) => current + 1);
  };

  useEffect(() => {
    void loadOverview({ isRefresh: false });
  }, []);

  const overview = load.status === 'ready' ? load.overview : null;

  const readRulesForm = (): RulesForm | null =>
    rulesForm ?? (overview === null ? null : buildRulesForm(overview.settings));

  const changeRule = (key: RuleKey, value: string) => {
    if (overview === null) {
      return;
    }

    setRulesForm((current) => ({
      ...(current ?? buildRulesForm(overview.settings)),
      [key]: value,
    }));
    setRulesErrors((current) => ({ ...current, [key]: undefined }));
  };

  const flipRule = (key: RuleKey) => {
    if (overview === null) {
      return;
    }

    setRulesForm((current) => {
      const base = current ?? buildRulesForm(overview.settings);

      return { ...base, [key]: base[key] !== true };
    });
  };

  const cancelRules = () => resetRulesForm();

  const saveRules = async () => {
    const form = readRulesForm();

    if (overview === null || form === null) {
      return;
    }

    const outcome = readRulesPatch(form, overview.settings);

    if (!outcome.ok) {
      setRulesErrors(outcome.errors);
      return;
    }

    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsSavingRules(true);

    try {
      await postAppRoute(CS_SHIFT_SETTINGS_SAVE_ROUTE_PATH, {
        settings: outcome.patch,
      });
      void enqueueSnackbar({ variant: 'success', message: t('Rules saved.') });

      // Without fresh settings an empty form would show the old values; the
      // edit stays and a second save sends the same, already stored, patch.
      if (await loadOverview({ isRefresh: true })) {
        resetRulesForm();
      }
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    } finally {
      busyRef.current = false;
      setIsSavingRules(false);
    }
  };

  const seedDefaults = async () => {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsSeeding(true);

    try {
      const { created } = await postAppRoute<SeedResult>(
        CS_SHIFT_SEED_DEFAULTS_ROUTE_PATH,
      );
      const total = created.templates + created.holidays + created.settingRows;

      void enqueueSnackbar({
        variant: 'success',
        message:
          total === 0
            ? t('Nothing was missing.')
            : t(
                'Added {templates} templates, {holidays} holidays and {settingRows} rules row.',
                created,
              ),
      });
      await loadOverview({ isRefresh: true });
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    } finally {
      busyRef.current = false;
      setIsSeeding(false);
    }
  };

  const closeModal = () => setModal(null);

  const afterModalChange = () => {
    setModal(null);
    void loadOverview({ isRefresh: true });
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    changeRule,
    flipRule,
    cancelRules,
    saveRules,
    seedDefaults,
    closeModal,
    afterModalChange,
  });

  handlers.current = {
    loadOverview,
    changeRule,
    flipRule,
    cancelRules,
    saveRules,
    seedDefaults,
    closeModal,
    afterModalChange,
  };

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
              void handlers.current.loadOverview({ isRefresh: false })
            }
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const { overview: data, version: loadVersion } = load;
  const memberNames = new Map<string, string>([
    ...data.workspaceMembers.map((member): [string, string] => [
      member.id,
      member.name ?? member.email ?? member.id,
    ]),
    ...data.members.flatMap((member): [string, string][] =>
      member.memberId === null
        ? []
        : [[member.memberId, readMemberDisplayName(member)]],
    ),
  ]);
  const readMemberName = (memberId: string) =>
    memberNames.get(memberId) ?? memberId;
  const form = rulesForm ?? buildRulesForm(data.settings);
  const isRulesChanged = isRulesFormChanged(form, data.settings);
  const memberWarningCount = data.members.filter(
    (member) => member.warnings.length > 0,
  ).length;

  const readTemplateMemberOptions = (selectedIds: string[]) => {
    const activeIds = data.members
      .filter((member) => member.isActive && member.memberId !== null)
      .map((member) => member.memberId as string);
    const ids = [...new Set([...activeIds, ...selectedIds])];

    return ids
      .map((id) => ({ id, name: readMemberName(id) }))
      .sort((left, right) => left.name.localeCompare(right.name));
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'templates':
        return (
          <TemplatesSection
            key="templates"
            templates={data.templates}
            canEdit={canEdit}
            readMemberName={readMemberName}
            onAdd={() => setModal({ kind: 'template', templateId: null })}
            onEdit={(templateId) => setModal({ kind: 'template', templateId })}
          />
        );
      case 'rules':
        return (
          <RulesSection
            key={`rules-${rulesResetCount}`}
            templates={data.templates}
            form={form}
            errors={rulesErrors}
            isChanged={isRulesChanged}
            isSaving={isSavingRules}
            canEdit={canEdit}
            readMemberName={readMemberName}
            onChange={(key, value) => handlers.current.changeRule(key, value)}
            onFlip={(key) => handlers.current.flipRule(key)}
            onCancel={() => handlers.current.cancelRules()}
            onSave={() => void handlers.current.saveRules()}
            onEditTemplate={(templateId) =>
              setModal({ kind: 'template', templateId })
            }
          />
        );
      case 'holidays':
        return (
          <HolidaysSection
            key="holidays"
            holidays={data.holidays}
            canEdit={canEdit}
            onAdd={() => setModal({ kind: 'holiday', holidayId: null })}
            onEdit={(holidayId) => setModal({ kind: 'holiday', holidayId })}
          />
        );
      case 'members':
        return (
          <MembersSection
            key={`members-${loadVersion}`}
            members={data.members}
            templates={data.templates}
            canEdit={canEdit}
            onAdd={() => setModal({ kind: 'member', memberRowId: null })}
            onEdit={(memberRowId) => setModal({ kind: 'member', memberRowId })}
          />
        );
      case 'connections':
        return (
          <ConnectionsSection
            key="connections"
            connections={data.connections}
          />
        );
    }
  };

  // Modals mount only for an Admin, keyed by what they edit so a new target
  // starts from a fresh form.
  const renderModal = () => {
    if (!canEdit || modal === null) {
      return null;
    }

    const onClose = () => handlers.current.closeModal();
    const onChanged = () => handlers.current.afterModalChange();

    switch (modal.kind) {
      case 'template': {
        const template =
          data.templates.find(
            (candidate) => candidate.id === modal.templateId,
          ) ?? null;

        return (
          <TemplateModal
            key={`template-${modal.templateId ?? 'new'}`}
            template={template}
            memberOptions={readTemplateMemberOptions([
              ...(template?.fixedMemberIds ?? []),
              ...(template?.allowedMemberIds ?? []),
            ])}
            onClose={onClose}
            onChanged={onChanged}
          />
        );
      }
      case 'holiday':
        return (
          <HolidayModal
            key={`holiday-${modal.holidayId ?? 'new'}`}
            holiday={
              data.holidays.find(
                (candidate) => candidate.id === modal.holidayId,
              ) ?? null
            }
            onClose={onClose}
            onChanged={onChanged}
          />
        );
      case 'member':
        return (
          <MemberModal
            key={`member-${modal.memberRowId ?? 'new'}`}
            member={
              data.members.find(
                (candidate) => candidate.id === modal.memberRowId,
              ) ?? null
            }
            members={data.members}
            addableWorkspaceMembers={listAddableWorkspaceMembers(
              data.workspaceMembers,
              data.members,
            )}
            onClose={onClose}
            onChanged={onChanged}
          />
        );
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 24,
        padding: '20px 24px 48px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: '1 1 200px',
          flexDirection: 'column',
          gap: 16,
          maxWidth: 220,
        }}
      >
        <SettingsSectionNav
          activeSection={activeSection}
          badges={{
            ...(isRulesChanged ? { rules: 'dot' as const } : {}),
            ...(memberWarningCount > 0 ? { members: memberWarningCount } : {}),
          }}
          onSelect={(section) => setActiveSection(section)}
        />
        {canEdit ? (
          <div
            key="seed"
            style={{
              borderTop: `1px solid ${SHIFT_TOKENS.border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 12,
            }}
          >
            <ShiftButton
              isDisabled={isSeeding}
              onClick={() => void handlers.current.seedDefaults()}
            >
              {t('Set up defaults')}
            </ShiftButton>
            <span style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 12 }}>
              {t(
                'Adds the starting templates, holidays and rules that are missing. Nothing that exists changes.',
              )}
            </span>
          </div>
        ) : null}
      </div>
      <div
        style={{
          display: 'flex',
          flex: '999 1 760px',
          flexDirection: 'column',
          gap: 16,
          maxWidth: 1040,
          minWidth: 0,
        }}
      >
        {canEdit ? null : (
          <div
            key="read-only"
            style={{
              alignItems: 'center',
              background: SHIFT_TOKENS.backgroundTertiary,
              borderRadius: SHIFT_TOKENS.radius,
              color: SHIFT_TOKENS.textSecondary,
              display: 'flex',
              fontSize: 12,
              gap: 6,
              padding: '8px 12px',
            }}
          >
            <IconLock size={14} />
            {t('View only. Only an Admin can change Settings.')}
          </div>
        )}
        {renderSection()}
      </div>
      {renderModal()}
    </div>
  );
};
