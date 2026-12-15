import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import {
  kv,
  Response,
  type ServerRouteResolverResult,
} from 'twenty-sdk/logic-function';

import { getCrispWebsiteClaimKey } from '../constants/crisp';
import {
  CHATWOOT_WEBHOOK_RESOLVER_LOGIC_FUNCTION_UID,
  CRISP_WEBHOOK_EVENT_LOGIC_FUNCTION_UID,
} from '../constants/universal-identifiers';
import {
  type ChatwootWebhookBody,
  mapChatwootWebhook,
  verifyChatwootSignature,
} from './utils/map-chatwoot-webhook.util';
import { readCrispSettings } from './utils/read-crisp-settings.util';

// The S+ Chat counterpart of crisp-webhook-resolver: the delivery becomes the
// Crisp event it stands for and goes to the same crisp-webhook-event job.
// Chatwoot does not retry a delivery, so the hourly sync covers any it loses.
export const chatwootWebhookResolverHandler = async (
  routePayload: RoutePayload<ChatwootWebhookBody>,
): Promise<ServerRouteResolverResult> => {
  const settings = readCrispSettings();

  if (
    !verifyChatwootSignature({
      secret: settings.chatwoot.webhookSecret,
      timestamp: routePayload.headers?.['x-chatwoot-timestamp'],
      signature: routePayload.headers?.['x-chatwoot-signature'],
      rawBody: routePayload.rawBody,
    })
  ) {
    return new Response(
      { error: 'Invalid S+ Chat signature' },
      { status: 401 },
    );
  }

  const mapped = settings.enabled
    ? mapChatwootWebhook(settings, routePayload.body ?? {})
    : undefined;

  if (mapped === undefined) {
    return new Response({ ignored: true }, { status: 200 });
  }

  const workspaceId = await kv.get<string>(
    getCrispWebsiteClaimKey(mapped.website.websiteId),
    { scope: 'SERVER' },
  );

  if (typeof workspaceId !== 'string' || workspaceId.length === 0) {
    return new Response(
      { error: 'Website is not linked to a workspace yet' },
      { status: 503 },
    );
  }

  return {
    workspaceId,
    targetLogicFunctionUniversalIdentifier:
      CRISP_WEBHOOK_EVENT_LOGIC_FUNCTION_UID,
    payload: {
      event: mapped.event,
      website_id: mapped.website.websiteId,
      data: mapped.data,
    },
  };
};

export default defineLogicFunction({
  universalIdentifier: CHATWOOT_WEBHOOK_RESOLVER_LOGIC_FUNCTION_UID,
  name: 'chatwoot-webhook-resolver',
  description:
    'Public endpoint for the S+ Chat (Chatwoot) account web hook: verifies the signature and queues the matching Crisp event.',
  timeoutSeconds: 15,
  handler: chatwootWebhookResolverHandler,
  serverRouteTriggerSettings: {
    httpMethods: ['POST'],
    forwardedRequestHeaders: [
      'x-chatwoot-timestamp',
      'x-chatwoot-signature',
      'x-chatwoot-delivery',
    ],
  },
});
