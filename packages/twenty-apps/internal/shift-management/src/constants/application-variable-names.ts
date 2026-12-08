// Application variable keys, read from process.env inside a logic function.
// Each one left unset disables only the feature that needs it.

// Mattermost bot: the CTV group post and per-member notifications.
export const MATTERMOST_BASE_URL_VARIABLE = 'MATTERMOST_BASE_URL';
export const MATTERMOST_BOT_TOKEN_VARIABLE = 'MATTERMOST_BOT_TOKEN';
export const MATTERMOST_CTV_CHANNEL_ID_VARIABLE = 'MATTERMOST_CTV_CHANNEL_ID';

// Verifies the token Mattermost sends with the `!shift` command.
export const MATTERMOST_COMMAND_TOKEN_VARIABLE = 'MATTERMOST_COMMAND_TOKEN';

// Origin of the CRM, for the deep links in Mattermost posts.
export const CRM_BASE_URL_VARIABLE = 'CRM_BASE_URL';
