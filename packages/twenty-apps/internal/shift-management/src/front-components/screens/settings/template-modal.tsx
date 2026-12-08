import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_TEMPLATES_DELETE_ROUTE_PATH,
  CS_SHIFT_TEMPLATES_SAVE_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type SettingsTemplate } from '../../../types/settings-overview';
import { type TemplateDayKind } from '../../../utils/validate-template-change.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { MemberChecklist } from './member-checklist';
import { readDayKindLabel } from './settings-labels';
import { SettingsFormError } from './settings-layout';
import { SettingsToggleField } from './settings-toggle-field';
import {
  buildTemplateForm,
  readTemplatePayload,
  type TemplateForm,
  toggleMemberId,
} from './utils/template-form.util';

type TemplateModalProps = {
  template: SettingsTemplate | null;
  memberOptions: { id: string; name: string }[];
  onClose: () => void;
  onChanged: () => void;
};

const DAY_KINDS: readonly TemplateDayKind[] = [
  'WEEKDAY',
  'WEEKEND',
  'HOLIDAY_OT',
];

const GRID_STYLE = {
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
} as const;

export const TemplateModal = ({
  template,
  memberOptions,
  onClose,
  onChanged,
}: TemplateModalProps) => {
  const [form, setForm] = useState<TemplateForm>(() =>
    buildTemplateForm(template),
  );
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const templateId = template?.id ?? null;

  const setField = <TKey extends keyof TemplateForm>(
    key: TKey,
    value: TemplateForm[TKey],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const flipField = (key: 'isRequired' | 'isActive' | 'isVariableLength') =>
    setForm((current) => ({ ...current, [key]: !current[key] }));

  const save = async () => {
    const outcome = readTemplatePayload(form, templateId);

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
      await postAppRoute(CS_SHIFT_TEMPLATES_SAVE_ROUTE_PATH, outcome.payload);
      void enqueueSnackbar({
        variant: 'success',
        message: t('Template saved.'),
      });
      onChanged();
    } catch (saveError) {
      setError(readErrorText(saveError));
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (templateId === null || busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setError(null);

    try {
      await postAppRoute(CS_SHIFT_TEMPLATES_DELETE_ROUTE_PATH, {
        id: templateId,
      });
      void enqueueSnackbar({
        variant: 'success',
        message: t('Template deleted.'),
      });
      onChanged();
    } catch (deleteError) {
      setError(readErrorText(deleteError));
      setIsConfirmingDelete(false);
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ save, remove });

  handlers.current = { save, remove };

  const footer = isConfirmingDelete ? (
    <>
      <span
        key="confirm-text"
        style={{
          alignSelf: 'center',
          color: SHIFT_TOKENS.textSecondary,
          flex: 1,
        }}
      >
        {t('Delete this template?')}
      </span>
      <ShiftButton
        key="confirm-cancel"
        isDisabled={isBusy}
        onClick={() => setIsConfirmingDelete(false)}
      >
        {t('Cancel')}
      </ShiftButton>
      <ShiftButton
        key="confirm-delete"
        variant="danger"
        isDisabled={isBusy}
        onClick={() => void handlers.current.remove()}
      >
        {t('Delete')}
      </ShiftButton>
    </>
  ) : (
    <>
      {templateId === null ? null : (
        <ShiftButton
          key="delete"
          variant="ghost"
          isDisabled={isBusy}
          onClick={() => setIsConfirmingDelete(true)}
        >
          {t('Delete')}
        </ShiftButton>
      )}
      <div key="spacer" style={{ flex: 1 }} />
      <ShiftButton key="cancel" isDisabled={isBusy} onClick={onClose}>
        {t('Cancel')}
      </ShiftButton>
      <ShiftButton
        key="save"
        variant="primary"
        isDisabled={isBusy}
        onClick={() => void handlers.current.save()}
      >
        {t('Save')}
      </ShiftButton>
    </>
  );

  return (
    <ShiftModal
      title={templateId === null ? t('Add template') : t('Edit template')}
      subtitle={
        templateId === null
          ? undefined
          : t(
              'Shifts already created keep their times; a change applies from the next week generated.',
            )
      }
      width={560}
      onClose={onClose}
      footer={footer}
    >
      <div style={GRID_STYLE}>
        <ShiftField label={t('Type')}>
          <ShiftSelect<TemplateDayKind>
            ariaLabel={t('Type')}
            value={form.dayKind}
            options={DAY_KINDS.map((dayKind) => ({
              value: dayKind,
              label: readDayKindLabel(dayKind),
            }))}
            onChange={(dayKind) => setField('dayKind', dayKind)}
          />
        </ShiftField>
        <ShiftField label={t('Shift code')}>
          <ShiftTextInput
            ariaLabel={t('Shift code')}
            value={form.code}
            placeholder="TC-TT-S"
            onChange={(value) => setField('code', value)}
          />
        </ShiftField>
        <ShiftField label={t('Shift name')}>
          <ShiftTextInput
            ariaLabel={t('Shift name')}
            value={form.name}
            onChange={(value) => setField('name', value)}
          />
        </ShiftField>
        <ShiftField label={t('CS per shift')}>
          <ShiftTextInput
            ariaLabel={t('CS per shift')}
            value={form.headcount}
            onChange={(value) => setField('headcount', value)}
          />
        </ShiftField>
        <ShiftField label={t('Start time')}>
          <ShiftTextInput
            ariaLabel={t('Start time')}
            value={form.startTime}
            placeholder="HH:mm"
            onChange={(value) => setField('startTime', value)}
          />
        </ShiftField>
        <ShiftField label={t('End time')} hint={t('24:00 = midnight')}>
          <ShiftTextInput
            ariaLabel={t('End time')}
            value={form.endTime}
            placeholder="HH:mm"
            onChange={(value) => setField('endTime', value)}
          />
        </ShiftField>
      </div>
      <SettingsToggleField
        label={t('Must be covered')}
        hint={t('Off: an optional shift, like the extra night shift')}
        isOn={form.isRequired}
        onToggle={() => flipField('isRequired')}
      />
      <SettingsToggleField
        label={t('Flexible length')}
        hint={t(
          'The CS picks whole hours from the start time, between the minimum and the maximum',
        )}
        isOn={form.isVariableLength}
        onToggle={() => flipField('isVariableLength')}
      />
      {form.isVariableLength ? (
        <div key="hour-range" style={GRID_STYLE}>
          <ShiftField label={t('Minimum hours')}>
            <ShiftTextInput
              ariaLabel={t('Minimum hours')}
              value={form.minHours}
              onChange={(value) => setField('minHours', value)}
            />
          </ShiftField>
          <ShiftField label={t('Maximum hours')}>
            <ShiftTextInput
              ariaLabel={t('Maximum hours')}
              value={form.maxHours}
              onChange={(value) => setField('maxHours', value)}
            />
          </ShiftField>
        </div>
      ) : null}
      <SettingsToggleField
        label={t('In use')}
        hint={t('Off: no new shifts are generated from this template')}
        isOn={form.isActive}
        onToggle={() => flipField('isActive')}
      />
      {form.dayKind === 'WEEKDAY' ? (
        <ShiftField
          key="fixed-members"
          label={t('Fixed CS')}
          hint={t('Assigned automatically every Mon–Fri week')}
        >
          <MemberChecklist
            options={memberOptions}
            selectedIds={form.fixedMemberIds}
            emptyText={t('No active members yet.')}
            onToggle={(memberId) =>
              setForm((current) => ({
                ...current,
                fixedMemberIds: toggleMemberId(
                  current.fixedMemberIds,
                  memberId,
                ),
              }))
            }
          />
        </ShiftField>
      ) : null}
      <ShiftField
        label={t('Members allowed to register')}
        hint={t('None ticked = everyone')}
      >
        <MemberChecklist
          options={memberOptions}
          selectedIds={form.allowedMemberIds}
          emptyText={t('No active members yet.')}
          onToggle={(memberId) =>
            setForm((current) => ({
              ...current,
              allowedMemberIds: toggleMemberId(
                current.allowedMemberIds,
                memberId,
              ),
            }))
          }
        />
      </ShiftField>
      {error === null ? null : <SettingsFormError key="error" text={error} />}
    </ShiftModal>
  );
};
