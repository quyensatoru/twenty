import { RestApiClient } from 'twenty-client-sdk/rest';
import { getApplicationVariable } from 'twenty-sdk/front-component';

import { RECORD_PAGE_BASE_URL_VARIABLE } from '../../constants/application-variable-names';

// The sandbox has an opaque origin and cannot open a tab itself, so record
// links are plain anchors built from the configured origin or the API origin.
const readRecordPageBaseUrl = (): string => {
  const configured = getApplicationVariable(RECORD_PAGE_BASE_URL_VARIABLE);

  if (typeof configured === 'string' && configured.trim() !== '') {
    return configured.trim().replace(/\/+$/, '');
  }

  try {
    return new URL(new RestApiClient().resolveUrl('/')).origin;
  } catch {
    return '';
  }
};

export const buildRecordPageUrl = (objectNameSingular: string, recordId: string): string =>
  `${readRecordPageBaseUrl()}/object/${objectNameSingular}/${recordId}`;

export const buildCrispConversationPageUrl = (conversationId: string): string =>
  buildRecordPageUrl('crispConversation', conversationId);

export const buildDeveloperIssuePageUrl = (issueId: string): string =>
  buildRecordPageUrl('issue', issueId);
