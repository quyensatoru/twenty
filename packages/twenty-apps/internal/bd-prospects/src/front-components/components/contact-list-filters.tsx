import { t } from 'twenty-sdk/front-component';

import {
  PARTNER_STATUS_OPTIONS,
  PARTNER_TYPE_OPTIONS,
} from '../../constants/partner-options';
import { SELLABLE_APPS } from '../../constants/registered-apps';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import { type BdContactType, type BdMember } from '../../utils/bd-contact';
import {
  ANY,
  type ContactListFilters,
  getNotUsingValue,
  HAS_DEAL,
  HIGH_VALUE_PLANS,
  NO_DEAL,
  NO_OWNER,
} from '../../utils/contact-list-query';
import { BdMenu, type BdMenuOption } from './bd-menu';

type FilterKey = Exclude<keyof ContactListFilters, 'search'>;
type FilterDefinition = {
  key: FilterKey;
  label: string;
  options: BdMenuOption[];
};

const toMenuOptions = (
  options: readonly { value: string; label: string; color: string }[],
): BdMenuOption[] =>
  options.map(({ value, label, color }) => ({
    value,
    label: t(label),
    color,
  }));

export const getOwnerFilterOptions = (members: BdMember[]): BdMenuOption[] => [
  { value: ANY, label: t('Anyone') },
  { value: NO_OWNER, label: t('No owner') },
  ...members.map(({ id, name }) => ({ value: id, label: name })),
];

const getFilterDefinitions = (
  type: BdContactType,
  members: BdMember[],
): FilterDefinition[] => {
  const any = { value: ANY, label: t('Any') };
  const owner: FilterDefinition = {
    key: 'ownerId',
    label: t('Owner'),
    options: getOwnerFilterOptions(members),
  };

  if (type === 'partner') {
    return [
      {
        key: 'status',
        label: t('Status'),
        options: [any, ...toMenuOptions(PARTNER_STATUS_OPTIONS)],
      },
      {
        key: 'partnerType',
        label: t('Type'),
        options: [any, ...toMenuOptions(PARTNER_TYPE_OPTIONS)],
      },
      owner,
    ];
  }

  return [
    {
      key: 'plan',
      label: t('Plan'),
      options: [
        { value: HIGH_VALUE_PLANS, label: t('Advanced and Plus') },
        any,
        ...toMenuOptions(SHOPIFY_PLAN_OPTIONS),
      ],
    },
    {
      key: 'app',
      label: t('Our apps'),
      options: [
        any,
        ...SELLABLE_APPS.map(({ key, label }) => ({
          value: key as string,
          label: t('Uses {app}', { app: label }),
        })),
        ...SELLABLE_APPS.map(({ key, label }) => ({
          value: getNotUsingValue(key),
          label: t('Does not use {app}', { app: label }),
        })),
      ],
    },
    {
      key: 'deal',
      label: t('Deals'),
      options: [
        any,
        { value: HAS_DEAL, label: t('Has a deal') },
        { value: NO_DEAL, label: t('No deal yet') },
      ],
    },
    owner,
  ];
};

type ContactListFilterMenusProps = {
  type: BdContactType;
  filters: ContactListFilters;
  members: BdMember[];
  onChange: (change: Partial<ContactListFilters>) => void;
};

export const ContactListFilterMenus = ({
  type,
  filters,
  members,
  onChange,
}: ContactListFilterMenusProps) => (
  <>
    {getFilterDefinitions(type, members).map(({ key, label, options }) => {
      const selected = options.find(({ value }) => value === filters[key]);

      return (
        <BdMenu
          key={key}
          variant="chip"
          ariaLabel={t('Filter by {field}', { field: label })}
          value={filters[key]}
          isActive={filters[key] !== ANY}
          options={options}
          onSelect={(value) => onChange({ [key]: value })}
        >
          {filters[key] === ANY ? label : `${label}: ${selected?.label ?? ''}`}
        </BdMenu>
      );
    })}
  </>
);
