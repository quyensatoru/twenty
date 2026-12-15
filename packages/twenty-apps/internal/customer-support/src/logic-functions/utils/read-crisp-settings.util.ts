import {
  CHATWOOT_API_TOKEN_VARIABLE,
  CHATWOOT_WEBHOOK_SECRET_VARIABLE,
  CRISP_PLAN_DATA_ENABLED_VARIABLE,
  CRISP_PLUGIN_IDENTIFIER_VARIABLE,
  CRISP_PLUGIN_KEY_VARIABLE,
  CRISP_SHARED_WEBSITE_APP_NAMES,
  CRISP_SYNC_ENABLED_VARIABLE,
  CRISP_WEBHOOK_SECRET_VARIABLE,
  CRISP_WEBSITE_APP_NAMES,
  type CrispWebsiteAppName,
  getChatwootAccountIdVariable,
  getChatwootInboxIdsVariable,
  getCrispWebsiteIdVariable,
} from '../../constants/crisp';

// Set once the product answers in S+ Chat; inboxIds empty means every inbox
// of the account.
export type ChatwootWebsite = {
  accountId: number;
  inboxIds: number[];
};

export type CrispWebsite = {
  appName: string;
  websiteId: string;
  chatwoot?: ChatwootWebsite;
};

export type ChatwootSettings = {
  apiToken: string;
  webhookSecret: string;
};

export type CrispSettings = {
  enabled: boolean;
  planDataEnabled: boolean;
  identifier: string;
  key: string;
  webhookSecret: string;
  chatwoot: ChatwootSettings;
  websites: CrispWebsite[];
};

const readVariable = (
  env: Record<string, string | undefined>,
  name: string,
): string => (env[name] ?? '').trim();

const readChatwootWebsite = (
  env: Record<string, string | undefined>,
  appName: string,
): ChatwootWebsite | undefined => {
  const accountId = Number(
    readVariable(env, getChatwootAccountIdVariable(appName)),
  );

  if (!Number.isInteger(accountId) || accountId <= 0) {
    return undefined;
  }

  const inboxIds = readVariable(env, getChatwootInboxIdsVariable(appName))
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((inboxId) => Number.isInteger(inboxId) && inboxId > 0);

  return { accountId, inboxIds };
};

export const readCrispSettings = (
  env: Record<string, string | undefined> = process.env,
): CrispSettings => ({
  enabled: readVariable(env, CRISP_SYNC_ENABLED_VARIABLE) !== 'false',
  planDataEnabled:
    readVariable(env, CRISP_PLAN_DATA_ENABLED_VARIABLE) === 'true',
  identifier: readVariable(env, CRISP_PLUGIN_IDENTIFIER_VARIABLE),
  key: readVariable(env, CRISP_PLUGIN_KEY_VARIABLE),
  webhookSecret: readVariable(env, CRISP_WEBHOOK_SECRET_VARIABLE),
  chatwoot: {
    apiToken: readVariable(env, CHATWOOT_API_TOKEN_VARIABLE),
    webhookSecret: readVariable(env, CHATWOOT_WEBHOOK_SECRET_VARIABLE),
  },
  // A product sharing another's website may be configured with the same id;
  // the first product keeps it, and the session flags tell the two apart.
  websites: CRISP_WEBSITE_APP_NAMES.map((appName): CrispWebsite => {
    const chatwoot = readChatwootWebsite(env, appName);

    return {
      appName,
      websiteId: readVariable(env, getCrispWebsiteIdVariable(appName)),
      ...(chatwoot === undefined ? {} : { chatwoot }),
    };
  }).filter(
    (website, index, websites) =>
      website.websiteId.length > 0 &&
      websites.findIndex(
        (candidate) => candidate.websiteId === website.websiteId,
      ) === index,
  ),
});

// Each website needs the credentials of the side it is on.
export const isCrispApiConfigured = (settings: CrispSettings): boolean =>
  settings.websites.length > 0 &&
  settings.websites.every((website) =>
    website.chatwoot === undefined
      ? settings.identifier.length > 0 && settings.key.length > 0
      : settings.chatwoot.apiToken.length > 0,
  );

export const canWritePlanData = (settings: CrispSettings): boolean =>
  settings.enabled &&
  settings.planDataEnabled &&
  isCrispApiConfigured(settings);

// The website a Chatwoot delivery belongs to, from its account and inbox.
export const findChatwootWebsite = (
  settings: CrispSettings,
  accountId: number | undefined,
  inboxId: number | undefined,
): CrispWebsite | undefined =>
  settings.websites.find(
    (website) =>
      website.chatwoot !== undefined &&
      website.chatwoot.accountId === accountId &&
      (website.chatwoot.inboxIds.length === 0 ||
        (inboxId !== undefined && website.chatwoot.inboxIds.includes(inboxId))),
  );

export const findCrispWebsite = (
  settings: CrispSettings,
  websiteId: string | undefined,
): CrispWebsite | undefined =>
  settings.websites.find((website) => website.websiteId === websiteId);

// The products whose chats land in this website: its own and the ones
// answering in it.
export const listWebsiteAppNames = (website: CrispWebsite): string[] => [
  website.appName,
  ...(CRISP_SHARED_WEBSITE_APP_NAMES[website.appName as CrispWebsiteAppName] ??
    []),
];

// Every product with chats in the configured websites, including the ones
// answering in another product's website.
export const listCrispAppNames = (settings: CrispSettings): string[] => [
  ...new Set(settings.websites.flatMap(listWebsiteAppNames)),
];
