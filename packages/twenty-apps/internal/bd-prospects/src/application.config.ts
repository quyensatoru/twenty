import { defineApplication, FieldType } from 'twenty-sdk/define';

import {
  ENRICH_ENABLED_VARIABLE,
  ENRICH_HOUR_VARIABLE,
  LEAD_HUB_API_TOKEN_VARIABLE,
  LEAD_HUB_API_URL_VARIABLE,
  RECORD_PAGE_BASE_URL_VARIABLE,
  SERPER_API_KEY_VARIABLE,
} from './constants/application-variable-names';
import {
  ENRICH_ENABLED_VARIABLE_UID,
  ENRICH_HOUR_VARIABLE_UID,
  LEAD_HUB_API_TOKEN_VARIABLE_UID,
  LEAD_HUB_API_URL_VARIABLE_UID,
  RECORD_PAGE_BASE_URL_VARIABLE_UID,
  SERPER_API_KEY_VARIABLE_UID,
} from './constants/universal-identifiers';

export const APPLICATION_UNIVERSAL_IDENTIFIER =
  '64711277-a8e0-4272-97b1-55ce1a2a97b4';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: 'BD Prospects',
  description:
    'High-Value Prospects area for the BD team: Advanced/Plus shops, cross-app upsell candidates and deal pipeline.',
  applicationVariables: {
    [RECORD_PAGE_BASE_URL_VARIABLE]: {
      universalIdentifier: RECORD_PAGE_BASE_URL_VARIABLE_UID,
      description:
        'CRM frontend URL for Support Inbox links. Set when the frontend and API have different origins; otherwise defaults to the API URL.',
      isSecret: false,
    },
    [SERPER_API_KEY_VARIABLE]: {
      universalIdentifier: SERPER_API_KEY_VARIABLE_UID,
      description:
        'Serper API key from serper.dev > API Keys, used by the LinkedIn enrichment batch to find company pages.',
      isSecret: true,
    },
    [ENRICH_ENABLED_VARIABLE]: {
      universalIdentifier: ENRICH_ENABLED_VARIABLE_UID,
      description:
        'Whether the LinkedIn batch runs. Turn off without touching its schedule, e.g. while Serper credits run low.',
      type: FieldType.BOOLEAN,
      isSecret: false,
      value: true,
    },
    [ENRICH_HOUR_VARIABLE]: {
      universalIdentifier: ENRICH_HOUR_VARIABLE_UID,
      description:
        'New prospects drain every run, but already-checked ones are only re-checked during this UTC hour. Vietnam time is UTC+7, so 4 means 11:00 ICT.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: 4,
    },
    [LEAD_HUB_API_URL_VARIABLE]: {
      universalIdentifier: LEAD_HUB_API_URL_VARIABLE_UID,
      description:
        'Base URL of the Lead Hub Data API, without a trailing slash. The sync reads /calls and /leads under it.',
      isSecret: false,
      value: 'https://leads.insight-snap.app/api/data/v1',
    },
    [LEAD_HUB_API_TOKEN_VARIABLE]: {
      universalIdentifier: LEAD_HUB_API_TOKEN_VARIABLE_UID,
      description:
        'Lead Hub Data API token (lhb_..., from Passbolt). Leave empty to pause the Lead Hub sync.',
      isSecret: true,
    },
  },
});
