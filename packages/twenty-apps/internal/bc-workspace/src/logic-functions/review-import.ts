import { defineLogicFunction } from 'twenty-sdk/define';

import { REVIEW_IMPORT_ROUTE_PATH } from '../constants/route-paths';
import { REVIEW_IMPORT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type VipClientRecord } from '../types/bc-records';
import { importShopifyReviewEmails } from './utils/import-shopify-review-emails.util';
import { listAllRecords } from './utils/list-all-records.util';
import { VIP_CLIENT_SELECTION } from './utils/record-selections';
import { assertCanManageSettings } from './utils/resolve-bc-scope.util';
import { runBcRoute } from './utils/run-bc-route.util';

const handler = async () =>
  runBcRoute(async ({ client, scope }) => {
    assertCanManageSettings(scope);

    const vipClients = await listAllRecords<VipClientRecord>({
      client,
      pluralName: 'vipClients',
      selection: VIP_CLIENT_SELECTION,
    });

    return importShopifyReviewEmails({ client, vipClients });
  });

export default defineLogicFunction({
  universalIdentifier: REVIEW_IMPORT_LOGIC_FUNCTION_UID,
  name: 'bc-review-import',
  description:
    'Route: records the Shopify App Store review emails already in Crisp as reviews of the VIP clients they name.',
  timeoutSeconds: 300,
  httpRouteTriggerSettings: {
    path: REVIEW_IMPORT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
