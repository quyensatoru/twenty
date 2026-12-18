import { defineApplication, FieldType } from 'twenty-sdk/define';

import {
  AI_ISSUE_DETECTION_ENABLED_VARIABLE,
  BASE_CURRENCY_VARIABLE,
  GEMINI_BASE_URL_VARIABLE,
  GEMINI_API_KEY_VARIABLE,
  AI_DECISION_MODEL_VARIABLE,
  AI_WRITER_MODEL_VARIABLE,
  AI_ISSUE_THRESHOLD_VARIABLE,
  CRISP_PLUGIN_IDENTIFIER_VARIABLE,
  CRISP_PLUGIN_KEY_VARIABLE,
  CHATWOOT_API_TOKEN_VARIABLE,
  CUSTOMER_CONFIRM_ENABLED_VARIABLE,
  CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE,
  CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE,
  INGEST_SECRET_VARIABLE,
  NO_REPLY_HOURS_VARIABLE,
  RECORD_PAGE_BASE_URL_VARIABLE,
  REPORTING_TIMEZONE_VARIABLE,
  REVIEW_ATTRIBUTION_DAYS_VARIABLE,
  UPSELL_ATTRIBUTION_DAYS_VARIABLE,
} from './constants/application-variable-names';
import {
  AI_ISSUE_DETECTION_ENABLED_VARIABLE_UID,
  APPLICATION_UID,
  BASE_CURRENCY_VARIABLE_UID,
  GEMINI_BASE_URL_VARIABLE_UID,
  GEMINI_API_KEY_VARIABLE_UID,
  AI_DECISION_MODEL_VARIABLE_UID,
  AI_WRITER_MODEL_VARIABLE_UID,
  AI_ISSUE_THRESHOLD_VARIABLE_UID,
  CRISP_PLUGIN_IDENTIFIER_VARIABLE_UID,
  CRISP_PLUGIN_KEY_VARIABLE_UID,
  CHATWOOT_API_TOKEN_VARIABLE_UID,
  CUSTOMER_CONFIRM_ENABLED_VARIABLE_UID,
  CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE_UID,
  CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE_UID,
  INGEST_SECRET_VARIABLE_UID,
  NO_REPLY_HOURS_VARIABLE_UID,
  RECORD_PAGE_BASE_URL_VARIABLE_UID,
  REPORTING_TIMEZONE_VARIABLE_UID,
  REVIEW_ATTRIBUTION_DAYS_VARIABLE_UID,
  UPSELL_ATTRIBUTION_DAYS_VARIABLE_UID,
} from './constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UID,
  displayName: 'BC Workspace',
  description:
    'VIP client dashboard, balanced analytics and personal task management for Business Consultants, with AI issue detection from Chatwoot and usage-based upsell tasks.',
  applicationVariables: {
    [INGEST_SECRET_VARIABLE]: {
      universalIdentifier: INGEST_SECRET_VARIABLE_UID,
      label: 'Ingest secret',
      description:
        'Shared secret the billing, usage and review systems send in the x-bc-ingest-secret header. Ingest routes reject every call while it is empty.',
      isSecret: true,
    },
    [REPORTING_TIMEZONE_VARIABLE]: {
      universalIdentifier: REPORTING_TIMEZONE_VARIABLE_UID,
      label: 'Reporting timezone',
      description:
        'IANA timezone that bounds every reporting day, e.g. Asia/Ho_Chi_Minh.',
      value: 'Asia/Ho_Chi_Minh',
    },
    [AI_ISSUE_DETECTION_ENABLED_VARIABLE]: {
      universalIdentifier: AI_ISSUE_DETECTION_ENABLED_VARIABLE_UID,
      label: 'AI issue detection',
      description:
        'Whether customer Chatwoot messages of VIP clients are classified by AI to open issues and tasks automatically.',
      type: FieldType.BOOLEAN,
      value: true,
    },
    [NO_REPLY_HOURS_VARIABLE]: {
      universalIdentifier: NO_REPLY_HOURS_VARIABLE_UID,
      label: 'No-reply follow-up after (hours)',
      description:
        'Hours without a client reply to a BC message before the client moves to Follow-up and a follow-up task is created.',
      value: '72',
    },
    [REVIEW_ATTRIBUTION_DAYS_VARIABLE]: {
      universalIdentifier: REVIEW_ATTRIBUTION_DAYS_VARIABLE_UID,
      label: 'Review attribution window (days)',
      description:
        'How long before a review a BC review request still earns the credit.',
      value: '60',
    },
    [RECORD_PAGE_BASE_URL_VARIABLE]: {
      universalIdentifier: RECORD_PAGE_BASE_URL_VARIABLE_UID,
      label: 'Front end base URL',
      description:
        'Origin the CRM is browsed at, with no trailing slash, e.g. https://crm.example.com. Links that open a chat or a developer task in a new tab start with it. Left empty they use the API server origin.',
      value: '',
    },
    [UPSELL_ATTRIBUTION_DAYS_VARIABLE]: {
      universalIdentifier: UPSELL_ATTRIBUTION_DAYS_VARIABLE_UID,
      label: 'Upgrade attribution window (days)',
      description:
        'How long before an upgrade a BC upsell outreach still earns the credit.',
      value: '90',
    },
    [BASE_CURRENCY_VARIABLE]: {
      universalIdentifier: BASE_CURRENCY_VARIABLE_UID,
      label: 'Base currency',
      description: 'Currency of plan prices, MRR and collected payments.',
      value: 'USD',
    },
    [GEMINI_BASE_URL_VARIABLE]: {
      universalIdentifier: GEMINI_BASE_URL_VARIABLE_UID,
      label: 'Gemini gateway URL',
      description:
        'Base URL of the Kong Gemini gateway; requests go to <url>/v1beta/... AI issue detection stays off while it or the key is empty.',
    },
    [GEMINI_API_KEY_VARIABLE]: {
      universalIdentifier: GEMINI_API_KEY_VARIABLE_UID,
      label: 'Gemini gateway key',
      description: 'Kong key sent as Authorization: Bearer <key>.',
      isSecret: true,
    },
    [AI_DECISION_MODEL_VARIABLE]: {
      universalIdentifier: AI_DECISION_MODEL_VARIABLE_UID,
      label: 'AI decision model',
      description:
        'Model that decides whether a message is an issue. A gemini-decision-* model uses the Decisions API; any other Gemini model classifies with a JSON prompt.',
      value: 'gemini-decision-1',
    },
    [AI_WRITER_MODEL_VARIABLE]: {
      universalIdentifier: AI_WRITER_MODEL_VARIABLE_UID,
      label: 'AI writer model',
      description: 'Gemini model that writes the title and summary of a detected issue.',
      value: 'gemini-2.5-flash-lite',
    },
    [AI_ISSUE_THRESHOLD_VARIABLE]: {
      universalIdentifier: AI_ISSUE_THRESHOLD_VARIABLE_UID,
      label: 'AI issue threshold',
      description: 'Minimum probability (0 to 1) for the AI to open or match an issue.',
      value: '0.7',
    },
    [CRISP_PLUGIN_IDENTIFIER_VARIABLE]: {
      universalIdentifier: CRISP_PLUGIN_IDENTIFIER_VARIABLE_UID,
      label: 'Crisp plugin identifier',
      description: 'Crisp plugin token identifier used to ask clients to confirm an issue in the chat.',
    },
    [CRISP_PLUGIN_KEY_VARIABLE]: {
      universalIdentifier: CRISP_PLUGIN_KEY_VARIABLE_UID,
      label: 'Crisp plugin key',
      description: 'Crisp plugin token key; needs website:conversation:messages write.',
      isSecret: true,
    },
    [CHATWOOT_API_TOKEN_VARIABLE]: {
      universalIdentifier: CHATWOOT_API_TOKEN_VARIABLE_UID,
      label: 'S+ Chat API token',
      description:
        'Access token of the S+ Chat user the CRM acts as. When set, the confirm prompt goes to S+ Chat for every chat it holds; other chats stay on Crisp.',
      isSecret: true,
    },
    [CUSTOMER_CONFIRM_ENABLED_VARIABLE]: {
      universalIdentifier: CUSTOMER_CONFIRM_ENABLED_VARIABLE_UID,
      label: 'Ask clients to confirm issues',
      description:
        'Whether an AI-detected issue sends the client a Yes/No prompt in Chatwoot; Yes raises the task to High.',
      type: FieldType.BOOLEAN,
      value: false,
    },
    [CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE]: {
      universalIdentifier: CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE_UID,
      label: 'Confirmation prompt cooldown (hours)',
      description: 'Minimum hours between two confirmation prompts in one Chatwoot conversation.',
      value: '6',
    },
    [CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE]: {
      universalIdentifier: CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE_UID,
      label: 'Confirmation prompt max delay (minutes)',
      description: 'No prompt is sent when the client message is older than this.',
      value: '30',
    },
  },
});
