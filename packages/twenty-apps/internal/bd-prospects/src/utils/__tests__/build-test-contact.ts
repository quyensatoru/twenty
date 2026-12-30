import { type BdDeal, type BdMerchant, type BdPartner } from '../bd-contact';

const base = {
  website: null,
  email: null,
  linkedinUrl: null,
  ownerId: null,
  ownerName: null,
  emailsSent: 0,
  lastEmailedAt: null,
  hasReplied: false,
  lastRepliedAt: null,
  hasBounced: false,
  answeredAt: null,
  importedAt: null,
};

export const buildTestPartner = (
  overrides: Partial<BdPartner> = {},
): BdPartner => ({
  ...base,
  type: 'partner',
  id: 'partner-1',
  name: 'Northwind',
  contactName: 'Lena',
  jobTitle: null,
  partnerType: 'AGENCY',
  status: 'CONTACTED',
  nextFollowUpAt: null,
  isRegistered: false,
  ...overrides,
});

export const buildTestMerchant = (
  overrides: Partial<BdMerchant> = {},
): BdMerchant => ({
  ...base,
  type: 'prospect',
  id: 'prospect-1',
  name: 'Lumen',
  shopName: 'Lumen',
  shopifyPlan: 'PLUS',
  ourApps: [],
  otherApps: [],
  industry: null,
  crispChatUrl: null,
  crispChatLabel: null,
  crispEmail: null,
  linkedinCheckedAt: null,
  lastSyncedAt: null,
  deals: [],
  leads: [],
  ...overrides,
});

export const buildTestDeal = (overrides: Partial<BdDeal> = {}): BdDeal => ({
  id: 'deal-1',
  appId: 'app-1',
  appName: 'MIDA',
  stage: 'OUTREACHED',
  nextFollowUpAt: null,
  isCloseSuggested: false,
  ...overrides,
});
