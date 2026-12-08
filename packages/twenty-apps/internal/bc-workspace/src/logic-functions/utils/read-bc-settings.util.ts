import {
  AI_DECISION_MODEL_VARIABLE,
  AI_ISSUE_DETECTION_ENABLED_VARIABLE,
  AI_ISSUE_THRESHOLD_VARIABLE,
  AI_WRITER_MODEL_VARIABLE,
  BASE_CURRENCY_VARIABLE,
  CRISP_PLUGIN_IDENTIFIER_VARIABLE,
  CRISP_PLUGIN_KEY_VARIABLE,
  CHATWOOT_API_TOKEN_VARIABLE,
  CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE,
  CUSTOMER_CONFIRM_ENABLED_VARIABLE,
  CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE,
  GEMINI_API_KEY_VARIABLE,
  GEMINI_BASE_URL_VARIABLE,
  INGEST_SECRET_VARIABLE,
  NO_REPLY_HOURS_VARIABLE,
  REPORTING_TIMEZONE_VARIABLE,
  REVIEW_ATTRIBUTION_DAYS_VARIABLE,
  UPSELL_ATTRIBUTION_DAYS_VARIABLE,
} from '../../constants/application-variable-names';

export type GeminiSettings = {
  baseUrl: string;
  apiKey: string;
  decisionModel: string;
  writerModel: string;
  issueThreshold: number;
};

export type CrispPluginSettings = {
  identifier: string;
  key: string;
  chatwootApiToken: string;
};

export type CustomerConfirmSettings = {
  isEnabled: boolean;
  cooldownHours: number;
  maxAgeMinutes: number;
};

export type BcSettings = {
  ingestSecret: string;
  reportingTimezone: string;
  isAiIssueDetectionEnabled: boolean;
  noReplyHours: number;
  reviewAttributionDays: number;
  upsellAttributionDays: number;
  baseCurrency: string;
  gemini: GeminiSettings;
  crisp: CrispPluginSettings;
  customerConfirm: CustomerConfirmSettings;
};

const readPositiveNumber = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);

  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const readString = (name: string, fallback: string): string => {
  const value = process.env[name];

  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : fallback;
};

const readProbability = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);

  return Number.isFinite(value) && value > 0 && value < 1 ? value : fallback;
};

export const readBcSettings = (): BcSettings => ({
  ingestSecret: readString(INGEST_SECRET_VARIABLE, ''),
  reportingTimezone: readString(REPORTING_TIMEZONE_VARIABLE, 'Asia/Ho_Chi_Minh'),
  isAiIssueDetectionEnabled:
    readString(AI_ISSUE_DETECTION_ENABLED_VARIABLE, 'true') !== 'false',
  noReplyHours: readPositiveNumber(NO_REPLY_HOURS_VARIABLE, 72),
  reviewAttributionDays: readPositiveNumber(REVIEW_ATTRIBUTION_DAYS_VARIABLE, 60),
  upsellAttributionDays: readPositiveNumber(UPSELL_ATTRIBUTION_DAYS_VARIABLE, 90),
  baseCurrency: readString(BASE_CURRENCY_VARIABLE, 'USD'),
  gemini: {
    baseUrl: readString(GEMINI_BASE_URL_VARIABLE, '').replace(/\/+$/, ''),
    apiKey: readString(GEMINI_API_KEY_VARIABLE, ''),
    decisionModel: readString(AI_DECISION_MODEL_VARIABLE, 'gemini-decision-1'),
    writerModel: readString(AI_WRITER_MODEL_VARIABLE, 'gemini-2.5-flash-lite'),
    issueThreshold: readProbability(AI_ISSUE_THRESHOLD_VARIABLE, 0.7),
  },
  crisp: {
    identifier: readString(CRISP_PLUGIN_IDENTIFIER_VARIABLE, ''),
    key: readString(CRISP_PLUGIN_KEY_VARIABLE, ''),
    chatwootApiToken: readString(CHATWOOT_API_TOKEN_VARIABLE, ''),
  },
  customerConfirm: {
    isEnabled: readString(CUSTOMER_CONFIRM_ENABLED_VARIABLE, 'false') === 'true',
    cooldownHours: readPositiveNumber(CUSTOMER_CONFIRM_COOLDOWN_HOURS_VARIABLE, 6),
    maxAgeMinutes: readPositiveNumber(CUSTOMER_CONFIRM_MAX_AGE_MINUTES_VARIABLE, 30),
  },
});

export const isGeminiConfigured = (gemini: GeminiSettings): boolean =>
  gemini.baseUrl.length > 0 && gemini.apiKey.length > 0;

export const isCrispPluginConfigured = (crisp: CrispPluginSettings): boolean =>
  (crisp.identifier.length > 0 && crisp.key.length > 0) ||
  crisp.chatwootApiToken.length > 0;
