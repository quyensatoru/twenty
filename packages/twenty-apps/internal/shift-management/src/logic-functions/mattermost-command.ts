import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { MATTERMOST_COMMAND_TOKEN_VARIABLE } from '../constants/application-variable-names';
import { CS_SHIFT_MATTERMOST_COMMAND_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_MATTERMOST_COMMAND_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { parseShiftCommand } from '../utils/parse-shift-command.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { forbidden } from './utils/http-response.util';
import { isValidCommandToken } from './utils/is-valid-command-token.util';
import { readApplicationVariable } from './utils/read-application-variable.util';
import { runShiftCommand } from './utils/run-shift-command.util';

// The fields of Mattermost's outgoing-webhook payload this route reads.
type MattermostCommandBody = {
  token?: unknown;
  user_id?: unknown;
  text?: unknown;
};

const FAILURE_REPLY =
  'Có lỗi khi xử lý lệnh. Hãy thử lại sau hoặc chấm công trên CRM.';

// `!shift checkin|checkout [mã ca]` from a Mattermost outgoing webhook. The
// route is public, so the shared token is the only gate: a wrong or missing
// token, or no configured token at all, is a real HTTP 403. Everything after
// that answers `{ text }` with HTTP 200, a refusal included, so Mattermost
// posts the reason back to the member.
const handler = async (event: RoutePayload<MattermostCommandBody>) => {
  const { token, user_id: userId, text } = event.body ?? {};

  if (
    !isValidCommandToken(
      token,
      readApplicationVariable(MATTERMOST_COMMAND_TOKEN_VARIABLE),
    )
  ) {
    return forbidden('Forbidden.');
  }

  const command = parseShiftCommand(text);

  if ('error' in command) {
    return { text: command.error };
  }

  try {
    return {
      text: await runShiftCommand(createAppClient(), {
        mattermostUserId: typeof userId === 'string' ? userId.trim() : '',
        action: command.action,
        code: command.code,
        now: new Date(),
      }),
    };
  } catch (error) {
    console.error(`Mattermost command failed: ${readErrorMessage(error)}`);

    return { text: FAILURE_REPLY };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_MATTERMOST_COMMAND_LOGIC_FUNCTION_UID,
  name: 'cs-shift-mattermost-command',
  description:
    'Route: the !shift checkin / checkout command from a Mattermost outgoing webhook.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_MATTERMOST_COMMAND_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: false,
  },
  handler,
});
