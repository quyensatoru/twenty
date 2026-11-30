import {
  defineLogicFunction,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/define';
import { type DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { ON_CRISP_MESSAGE_UPDATED_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type BcIssueRecord } from '../types/bc-records';
import {
  isConfirmPicker,
  readConfirmPickerAnswer,
  readConfirmPickerIssueId,
} from '../utils/customer-confirm.util';
import { type CrispMessageNode } from './utils/automation-crisp.util';
import { createAppClient } from './utils/create-app-client.util';
import { applyCustomerAnswer } from './utils/issue-lifecycle.util';
import { BC_ISSUE_SELECTION } from './utils/record-selections';
import { findFirstRecord } from './utils/record-store.util';

const handler = async (
  event: DatabaseEventPayload<ObjectRecordUpdateEvent<CrispMessageNode>>,
) => {
  const after = event.properties.after;

  if (after === undefined || !isConfirmPicker(after.messageType, after.content)) {
    return { outcome: 'ignored' };
  }

  const issueId = readConfirmPickerIssueId(after.content);
  const answer = readConfirmPickerAnswer(after.content);

  if (issueId === null || answer === null) {
    return { outcome: 'ignored', reason: 'no answer selected' };
  }

  const client = createAppClient();
  const issue = await findFirstRecord<BcIssueRecord>({
    client,
    objectNamePlural: 'bcIssues',
    filter: { id: { eq: issueId } },
    selection: BC_ISSUE_SELECTION,
  });

  if (issue === null) {
    return { outcome: 'ignored', reason: 'issue not found' };
  }

  const result = await applyCustomerAnswer({ client, issue, answer });

  return { outcome: result.outcome, issueId, answer };
};

export default defineLogicFunction({
  universalIdentifier: ON_CRISP_MESSAGE_UPDATED_LOGIC_FUNCTION_UID,
  name: 'on-crisp-message-updated',
  description:
    'Records a VIP client\'s answer to the Crisp confirmation prompt on the issue; Yes raises the issue task to High.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: {
    eventName: 'crispMessage.updated',
    updatedFields: ['content'],
  },
  handler,
});
