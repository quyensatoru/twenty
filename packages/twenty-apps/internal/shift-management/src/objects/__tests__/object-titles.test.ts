import { FieldType } from 'twenty-sdk/define';
import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_NAME } from '../../constants/shift-setting-name';
import appReview from '../app-review.object';
import bonusDispute from '../bonus-dispute.object';
import bonusItem from '../bonus-item.object';
import bonusMonth from '../bonus-month.object';
import crispResponseWait from '../crisp-response-wait.object';
import monthlyTimesheet from '../monthly-timesheet.object';
import shiftActivityLog from '../shift-activity-log.object';
import shiftMember from '../shift-member.object';
import shiftNotification from '../shift-notification.object';
import shiftRequest from '../shift-request.object';
import shiftSetting from '../shift-setting.object';
import shiftTemplate from '../shift-template.object';
import shiftWeekSubmission from '../shift-week-submission.object';
import shift from '../shift.object';
import specialDay from '../special-day.object';

const OBJECTS = [
  appReview,
  bonusDispute,
  bonusItem,
  bonusMonth,
  crispResponseWait,
  monthlyTimesheet,
  shift,
  shiftActivityLog,
  shiftMember,
  shiftNotification,
  shiftRequest,
  shiftSetting,
  shiftTemplate,
  shiftWeekSubmission,
  specialDay,
];

const readTitleField = (object: (typeof OBJECTS)[number]) =>
  object.config.fields?.find(
    (field) =>
      field.universalIdentifier ===
      object.config.labelIdentifierFieldMetadataUniversalIdentifier,
  );

describe('object titles', () => {
  it.each(OBJECTS.map((object) => [object.config.nameSingular, object]))(
    '%s is titled by a text field it declares, never by its id',
    (_nameSingular, object) => {
      expect(object.success).toBe(true);
      expect(readTitleField(object)?.type).toBe(FieldType.TEXT);
    },
  );

  it.each([
    ['appReview', appReview, 'storeName'],
    ['shiftActivityLog', shiftActivityLog, 'summary'],
    ['shiftNotification', shiftNotification, 'title'],
  ])(
    '%s reuses its %s column as the title',
    (_nameSingular, object, fieldName) => {
      expect(readTitleField(object)?.name).toBe(fieldName);
    },
  );

  it.each([
    ['crispResponseWait', crispResponseWait],
    ['monthlyTimesheet', monthlyTimesheet],
    ['shiftMember', shiftMember],
    ['shiftRequest', shiftRequest],
    ['shiftSetting', shiftSetting],
    ['shiftWeekSubmission', shiftWeekSubmission],
  ])('%s gets its title from a name column', (_nameSingular, object) => {
    expect(readTitleField(object)).toMatchObject({
      name: 'name',
      isNullable: false,
    });
  });

  it('gives the single settings row its title through the column default', () => {
    expect(readTitleField(shiftSetting)?.defaultValue).toBe(
      `'${SHIFT_SETTING_NAME}'`,
    );
  });
});
