// Where the punch came from: the CRM button or the `!shift` command. Written
// to `attendanceSource` on check-in and to the activity log on both.
export type AttendanceActionSource = 'CRM' | 'MATTERMOST';
