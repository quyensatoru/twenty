// One slot a member wants in a week. `hours` only applies to a variable-length
// template (the extra night): the segment starts at the template's start time.
export type DesiredSlot = { templateId: string; date: string; hours?: number };
