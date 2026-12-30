import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { PARTNER_TYPE_OPTIONS } from '../../constants/partner-options';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import { type BdContactType, type BdMember } from '../../utils/bd-contact';
import { createContact, type NewContact } from '../../utils/create-contact';
import { type LinkedContact } from '../../utils/linked-contact';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { BdButton } from './bd-button';
import { BdSidePanel } from './bd-layout';
import { BdMenu } from './bd-menu';
import { findOption } from './bd-tag';
import { BdFormField, BdTextField } from './bd-text-field';
import { BD_TOKENS, spacing } from './bd-theme';
import { validateEmail, validateWebsite } from './contact-details';
import { OwnerMenu } from './owner-menu';

type TextKey = 'name' | 'website' | 'contactName' | 'email' | 'linkedinUrl';
type FormErrors = Partial<Record<TextKey, string | null>>;

const getFormFields = (
  type: BdContactType,
): { key: TextKey; label: string; isRequired: boolean }[] =>
  type === 'partner'
    ? [
        { key: 'name', label: t('Company'), isRequired: true },
        { key: 'website', label: t('Website'), isRequired: false },
        { key: 'contactName', label: t('Contact'), isRequired: false },
        { key: 'email', label: t('Email'), isRequired: false },
        { key: 'linkedinUrl', label: t('LinkedIn'), isRequired: false },
      ]
    : [
        { key: 'website', label: t('Store domain'), isRequired: true },
        { key: 'name', label: t('Shop name'), isRequired: false },
        { key: 'email', label: t('Email'), isRequired: false },
        { key: 'linkedinUrl', label: t('LinkedIn'), isRequired: false },
      ];

type AddContactPanelProps = {
  type: BdContactType;
  members: BdMember[];
  currentMemberId: string | null;
  isFullWidth: boolean;
  onClose: () => void;
  onAdded: (contact: LinkedContact) => void;
};

export const AddContactPanel = ({
  type,
  members,
  currentMemberId,
  isFullWidth,
  onClose,
  onAdded,
}: AddContactPanelProps) => {
  const { isSaving, save } = useSave();
  const [form, setForm] = useState<NewContact>({
    name: '',
    website: '',
    contactName: '',
    email: '',
    linkedinUrl: '',
    category: null,
    ownerId: currentMemberId,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const fields = getFormFields(type);
  const categoryOptions =
    type === 'partner' ? PARTNER_TYPE_OPTIONS : SHOPIFY_PLAN_OPTIONS;
  const categoryLabel = type === 'partner' ? t('Type') : t('Shopify plan');
  const title = type === 'partner' ? t('Add partner') : t('Add merchant');

  const validate = (): FormErrors => {
    const missing = Object.fromEntries(
      fields.flatMap(({ key, label, isRequired }) =>
        isRequired && form[key].trim() === ''
          ? [[key, t('{field} is required', { field: label })]]
          : [],
      ),
    );

    return {
      website: validateWebsite(form.website.trim()),
      email: validateEmail(form.email.trim()),
      linkedinUrl: validateWebsite(form.linkedinUrl.trim()),
      ...missing,
    };
  };

  const handleSave = async () => {
    const nextErrors = validate();

    setErrors(nextErrors);

    if (Object.values(nextErrors).some((error) => typeof error === 'string')) {
      return;
    }

    let id = '';
    const isSaved = await save(
      async () => {
        id = await createContact(createBdClient(), type, form);
      },
      type === 'partner' ? t('Partner added') : t('Merchant added'),
    );

    if (isSaved) {
      onAdded({ type, id, name: form.name.trim() || form.website.trim() });
    }
  };

  return (
    <BdSidePanel
      isFullWidth={isFullWidth}
      ariaLabel={title}
      title={title}
      onClose={onClose}
      footer={
        <>
          <BdButton
            variant="solid"
            color="accent"
            loading={isSaving}
            disabled={isSaving}
            onClick={() => void handleSave()}
          >
            {title}
          </BdButton>
          <BdButton variant="ghost" color="neutral" onClick={onClose}>
            {t('Cancel')}
          </BdButton>
        </>
      }
    >
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: spacing(3) }}
      >
        {fields.map(({ key, label, isRequired }, index) => (
          <BdFormField
            key={key}
            label={label}
            isRequired={isRequired}
            error={errors[key] ?? null}
          >
            <BdTextField
              value={form[key]}
              ariaLabel={label}
              hasError={typeof errors[key] === 'string'}
              shouldAutoFocus={index === 0}
              onChange={(value) => {
                setForm((current) => ({ ...current, [key]: value }));
                setErrors((current) => ({ ...current, [key]: null }));
              }}
              onEnter={() => void handleSave()}
            />
          </BdFormField>
        ))}
        <BdFormField label={categoryLabel}>
          <BdMenu
            ariaLabel={categoryLabel}
            value={form.category}
            menuWidth={320}
            options={categoryOptions.map(({ value, label, color }) => ({
              value,
              label: t(label),
              color,
            }))}
            onSelect={(category) =>
              setForm((current) => ({ ...current, category }))
            }
          >
            {form.category === null ? (
              <span style={{ color: BD_TOKENS.textTertiary }}>
                {t('Not set')}
              </span>
            ) : (
              t(findOption(categoryOptions, form.category)?.label ?? '')
            )}
          </BdMenu>
        </BdFormField>
        <BdFormField label={t('Owner')}>
          <OwnerMenu
            variant="field"
            ownerId={form.ownerId}
            ownerName={
              members.find(({ id }) => id === form.ownerId)?.name ?? null
            }
            members={members}
            onChange={(ownerId) =>
              setForm((current) => ({ ...current, ownerId }))
            }
          />
        </BdFormField>
      </div>
    </BdSidePanel>
  );
};
