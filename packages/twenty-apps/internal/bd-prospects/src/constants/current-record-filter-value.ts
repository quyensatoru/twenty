// Without this filter a table on a record page lists every record in the workspace.
export const CURRENT_RECORD_FILTER_VALUE = JSON.stringify({
  selectedRecordIds: [],
  isCurrentRecordSelected: true,
});
