import { describe, expect, it } from 'vitest';

import { CURRENT_RECORD_FILTER_VALUE } from '../../constants/current-record-filter-value';
import partnerCalls from '../../views/partner-calls.view';
import partnerOutreaches from '../../views/partner-outreaches.view';
import prospectCalls from '../../views/prospect-calls.view';
import prospectOutreaches from '../../views/prospect-outreaches.view';
import partnerPage from '../partner-record.page-layout';
import prospectPage from '../prospect-record.page-layout';
import {
  PARTNER_ON_CALL_FIELD_UID,
  PARTNER_ON_OUTREACH_FIELD_UID,
  PROSPECT_ON_CALL_FIELD_UID,
  PROSPECT_ON_OUTREACH_FIELD_UID,
} from '../../constants/universal-identifiers';

const getTableViewIds = (page: typeof partnerPage) =>
  (page.config.tabs ?? [])
    .flatMap((tab) => tab.widgets ?? [])
    .flatMap(({ configuration }) =>
      configuration.configurationType === 'FIELD' ? [configuration.viewId] : [],
    );

describe('tables on the record pages', () => {
  it.each([
    [partnerPage, partnerOutreaches, PARTNER_ON_OUTREACH_FIELD_UID],
    [partnerPage, partnerCalls, PARTNER_ON_CALL_FIELD_UID],
    [prospectPage, prospectOutreaches, PROSPECT_ON_OUTREACH_FIELD_UID],
    [prospectPage, prospectCalls, PROSPECT_ON_CALL_FIELD_UID],
  ])('lists only the records of the open page', (page, view, fieldUid) => {
    expect(getTableViewIds(page)).toContain(view.config.universalIdentifier);
    expect(view.config.filters).toEqual([
      expect.objectContaining({
        fieldMetadataUniversalIdentifier: fieldUid,
        value: CURRENT_RECORD_FILTER_VALUE,
      }),
    ]);
  });
});
