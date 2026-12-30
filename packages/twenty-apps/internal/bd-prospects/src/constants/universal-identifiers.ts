// `merchant` is a standard object of this fork, not of upstream Twenty, so the
// published twenty-sdk constants do not carry it. The value comes from
// core.objectMetadata in the workspace and must not be regenerated.
export const MERCHANT_OBJECT_UID = '5d9a58bd-983c-4ca4-9f0a-b53cdec4cfca';
export const APP_OBJECT_UID = '4d71d304-ea37-457c-9422-48812659d75e';
export const CRISP_CONVERSATION_OBJECT_UID =
  '2a82f2e4-67c2-4b1d-85a6-3bcf9fd87673';
export const MERCHANT_CONVERSATIONS_CHANGED_LOGIC_FUNCTION_UID =
  '393f8a59-3f78-4e36-916f-f2f8a45ee4f7';
export const RECORD_PAGE_BASE_URL_VARIABLE_UID =
  '7cf3e2a1-8ca5-4eb2-9efa-f09eb18d8318';
export const SUPPORT_INBOX_PAGE_LAYOUT_UID =
  'b996993c-8898-41b1-adaf-927c6e470f5a';

// Every universalIdentifier the app owns, in one place: a duplicate or a typo
// here silently creates a second entity on install instead of updating the
// existing one, so they are never inlined at the definition site.

export const PROSPECT_OBJECT_UID = '27e6b144-d8cc-4888-a404-83ee1b13c315';
export const EXPORT_PROSPECTS_COMMAND_MENU_ITEM_UID =
  'bb68f446-81cc-4ae4-81c6-ac7c6e02f3ac';
export const EXPORT_PROSPECTS_FRONT_COMPONENT_UID =
  '3607ce9d-c071-48da-9644-c65560af2156';
export const EXPORT_PAGE_LAYOUT_UID = 'e4079a6e-bd15-4c7a-bd54-182a4bf50eca';
export const EXPORT_PAGE_LAYOUT_TAB_UID =
  '21a750d3-25d7-456a-a10c-f45122dddf8c';
export const EXPORT_PAGE_LAYOUT_WIDGET_UID =
  '9da57ae4-15d0-4f74-8e06-988f80eec7ae';
export const UPSELL_DEAL_OBJECT_UID = 'b5675faa-44ec-4be9-b84d-da289df52547';

export const PROSPECT_DOMAIN_FIELD_UID = '9ca60f80-6a7f-4589-92a9-ff99f04e4d66';
export const PROSPECT_SHOP_NAME_FIELD_UID =
  '11610a8b-51df-4e42-9757-2fdf5ba345fb';
export const PROSPECT_SHOPIFY_PLAN_FIELD_UID =
  '412ee573-162e-41f8-9d7b-74ef03c862f1';
// A field's `type` is not a compared property of the manifest sync
// (all-entity-properties-configuration-by-metadata-name.constant.ts), so
// changing ARRAY to MULTI_SELECT in place is silently ignored — only the new
// universalIdentifier below forces the field to be recreated with the new type.
// The ARRAY-era identifier was 'cc410859-20df-4066-a78e-914aba64c466'.
export const PROSPECT_OTHER_APPS_FIELD_UID =
  '6e8eaa85-7121-4c3b-a0a7-69a1cb6bfd31';
export const PROSPECT_OUR_APPS_FIELD_UID =
  '6365236b-7eed-4e5e-a9cb-2df00dffffab';
export const PROSPECT_INDUSTRY_FIELD_UID =
  '2b1895d8-6360-4548-bba5-d713e65efda1';
export const PROSPECT_LAST_SYNCED_AT_FIELD_UID =
  '649a054b-be2f-4ac9-8c42-3361d659a5b1';
export const PROSPECT_EMAIL_FIELD_UID = 'c623cb1f-5288-4fd1-8ba4-68c11378849b';
export const PROSPECT_IMPORTED_AT_FIELD_UID =
  '7196cc24-03e9-4127-aa63-2c2bc27c5621';

// LinkedIn enrichment: the BD-readable column plus the timestamp the batch
// cron uses to pick stale prospects.
export const PROSPECT_LINKEDIN_FIELD_UID =
  'ca1c303b-f240-4224-8c60-bec22a158846';
export const PROSPECT_LINKEDIN_CHECKED_AT_FIELD_UID =
  'e368d1b4-5c1b-4715-a143-a9170e043e67';
export const LINKEDIN_VIEW_FIELD_UID = '568e0144-e158-426d-bd3f-7dd6c7ff159d';

// Crisp enrichment: the BD-readable columns plus the timestamp the daily
// cron uses to pick stale prospects.
export const PROSPECT_CRISP_CHAT_FIELD_UID =
  'd67893e8-1a2c-4294-af0d-4aa50c340683';
export const PROSPECT_CRISP_EMAIL_FIELD_UID =
  '5388cb32-b2a0-43bc-9cc7-c145cb39f3ff';
export const PROSPECT_CRISP_CHECKED_AT_FIELD_UID =
  '1e19812e-5200-49ff-8e7b-c53abd5282a4';
export const CRISP_CHAT_ALL_VIEW_FIELD_UID =
  '199036a9-05d2-457e-bd56-2cc6546b3ab5';
export const CRISP_EMAIL_ALL_VIEW_FIELD_UID =
  '68c578b6-600e-47fa-a219-cadec2e730ac';
export const CRISP_CHAT_NO_DEAL_VIEW_FIELD_UID =
  '6c094a49-9f8b-44f7-b99b-3eaf58de45d0';
export const CRISP_EMAIL_NO_DEAL_VIEW_FIELD_UID =
  'a71ea47f-ac48-493f-9421-ce7ca1bd8fca';

// Secret backing the enrichment search. Never change after the first sync.
export const SERPER_API_KEY_VARIABLE_UID =
  '7b0685f1-1801-4bae-b72f-3311f91c7324';

// Batch switches, editable from Settings without touching the schedule.
export const ENRICH_ENABLED_VARIABLE_UID =
  'ff518c7d-589e-4199-ba33-fa27ee37f694';
export const ENRICH_HOUR_VARIABLE_UID = '3097302f-a63d-41c2-ad09-aaacc3318db4';
export const ENRICH_PROSPECT_LINKEDIN_LOGIC_FUNCTION_UID =
  '161191b3-f31f-450d-80e9-5d630605cc58';
export const ENRICH_PROSPECT_LINKEDIN_MANUAL_LOGIC_FUNCTION_UID =
  '12ab90d1-0f54-4a8d-a2d7-d29dad4ae3c5';

// Keep the existing function identifiers when replacing the Crisp cron.
export const SYNC_CRISP_LOGIC_FUNCTION_UID =
  '70bc6ee8-8b30-436f-8663-7039b36b1409';
export const SYNC_CRISP_MANUAL_LOGIC_FUNCTION_UID =
  '38be7bbc-7195-4680-bc96-55c9ecfca47e';

export const UPSELL_DEAL_NAME_FIELD_UID =
  'e75871fb-83ab-4d0e-ad99-ede911e8adec';
export const TARGET_APP_ON_UPSELL_DEAL_FIELD_UID =
  'c94ff79e-3eee-4dd9-aab5-824e6b9b9ff1';
export const UPSELL_DEALS_ON_APP_FIELD_UID =
  '7f4d7980-c6ef-4f50-9334-e90d12b2c6d2';
export const UPSELL_DEAL_STAGE_FIELD_UID =
  '6b4cc3d1-0e96-40b6-8fa2-a025788442db';
export const UPSELL_DEAL_NEXT_FOLLOW_UP_AT_FIELD_UID =
  '63737f77-7593-48c7-b4c1-5009c7739ea9';
export const UPSELL_DEAL_SUGGESTED_CLOSE_FIELD_UID =
  'fc260b84-9b60-47ad-913c-ae2cc7953172';
export const UPSELL_DEAL_SUGGESTED_CLOSE_AT_FIELD_UID =
  'fc88c837-f778-46cd-9c6f-1bf6b70d1b88';

export const OWNER_ON_PROSPECT_FIELD_UID =
  '3445f8dc-4f6a-464e-ac96-3897ce0a04e9';
export const OWNED_PROSPECTS_ON_MEMBER_FIELD_UID =
  '00058b14-202f-4453-817c-20d2825e0cc0';
export const OWNER_ON_UPSELL_DEAL_FIELD_UID =
  'c0f8b799-9e9d-4259-bc8d-ce132cbfc2cc';
export const OWNED_UPSELL_DEALS_ON_MEMBER_FIELD_UID =
  'dfc7718b-0a24-42dd-8170-4710288257e7';
export const PROSPECT_ON_UPSELL_DEAL_FIELD_UID =
  '8e8cee04-b0a4-4f09-b934-c590155626a3';
export const UPSELL_DEALS_ON_PROSPECT_FIELD_UID =
  'd51cd773-b779-44a2-b02d-999db00b55da';
export const PROSPECT_ON_MERCHANT_FIELD_UID =
  'b94b6134-f66b-4843-9146-c2f91f0ba890';
export const MERCHANTS_ON_PROSPECT_FIELD_UID =
  '4ceaa0d9-2b89-4285-b27d-d39ec4d8ca31';

export const ALL_PROSPECTS_VIEW_UID = '5902df2b-d4b9-417c-ab79-b1f9ecd603f2';
export const PROSPECTS_WITHOUT_DEAL_VIEW_UID =
  '32f05fb9-3f31-4823-829c-53e225f1ddc7';
export const DEALS_PIPELINE_VIEW_UID = 'e92b3158-d563-4654-a24b-8e64a93140ac';
export const DEALS_FOLLOW_UP_VIEW_UID = 'f8db4ff6-dbce-4ff5-bb3f-7b4ee0dc0602';

export const BD_FOLDER_NAV_ITEM_UID = '2dfddda5-e1cd-4143-b78c-bbe576074730';

// `BD` and `BD Manager` used to be declared here. They were handed over to the
// workspace so the team can edit their actions in Settings, which a role owned
// by an application forbids (validate-role-belongs-to-caller-application.util).
// The ids stay recorded so nothing else ever claims them.
// export const BD_ROLE_UID = '3f9b3320-f1ab-4961-ba27-637507127eb1';
// export const BD_MANAGER_ROLE_UID = '76fd131a-a3c8-4e93-a752-09c8bd20137a';

export const SYNC_DEAL_STAGES_ON_CREATE_LOGIC_FUNCTION_UID =
  'ef826050-6d73-4c52-841f-14053a589872';
export const SYNC_DEAL_STAGES_LOGIC_FUNCTION_UID =
  '2af5caf2-d16e-4453-8d4f-a2413a598003';
export const SYNC_DEAL_STAGES_ON_DELETE_LOGIC_FUNCTION_UID =
  'b76dfb0d-bd02-4d9b-bd96-ba749e6c156a';
export const MERCHANT_INSTALL_LOGIC_FUNCTION_UID =
  '62d6b690-f8a3-40df-9f92-06a87fac993a';
export const MERCHANT_CHANGED_LOGIC_FUNCTION_UID =
  '6d7e1e59-6e1b-4be6-82d1-bee9e9719cbf';
export const MERCHANT_UNINSTALL_LOGIC_FUNCTION_UID =
  'f20bf0e4-176d-4029-a15a-3e1b9164ef9e';
export const MERCHANT_DESTROYED_LOGIC_FUNCTION_UID =
  '46a1deee-b739-4f74-a562-e8a6c8233844';
export const SYNC_PROSPECTS_LOGIC_FUNCTION_UID =
  'a7cf0bf8-82fc-4edb-8e9c-43f53e8d549e';
export const SUGGEST_CLOSE_LOGIC_FUNCTION_UID =
  '78cf7c31-8d68-4d7a-b45b-417356eebbb4';
export const IMPORT_PROSPECTS_LOGIC_FUNCTION_UID =
  'fc237fea-86c6-4484-8066-79402ea3ff86';

export const PROSPECT_RECORD_PAGE_LAYOUT_UID =
  '67434a55-f0a2-4d22-8fa4-8c159aa12e4c';

export const IMPORT_WIZARD_FRONT_COMPONENT_UID =
  'f6425885-b989-4e83-b00a-f629e97a770d';
export const IMPORT_PAGE_LAYOUT_UID = '6eb23455-ea6d-4b0f-b6a0-0ca44d98eb8a';
export const IMPORT_PAGE_LAYOUT_TAB_UID =
  '33bd371d-f1d2-46b1-9904-e251b0f9f800';
export const IMPORT_PAGE_LAYOUT_WIDGET_UID =
  'f813098c-ed1a-462a-8793-82876c2f0c38';

export const UPSELL_DEAL_RECORD_PAGE_LAYOUT_UID =
  '27bb24bc-0d07-4722-b89f-caa57ebee817';

// Partners (agencies, tech partners, affiliates)
export const PARTNER_OBJECT_UID = 'baf2160b-9507-49f7-af42-e899ee95c23a';
export const PARTNER_NAME_FIELD_UID = 'ba3b1aa5-e068-479f-9e26-9754b9f5a64c';
export const PARTNER_WEBSITE_FIELD_UID = '7681159f-aed3-417a-b6c7-8deb107844cf';
export const PARTNER_CONTACT_NAME_FIELD_UID =
  '0d63b11f-fc0c-4b5b-b16f-e63cc66e3b59';
export const PARTNER_JOB_TITLE_FIELD_UID =
  'de625c96-1913-4f5f-b598-0b90fda706b3';
export const PARTNER_EMAIL_FIELD_UID = '2ba60d8e-b105-4eb4-86cc-60a27f063d06';
export const PARTNER_LINKEDIN_FIELD_UID =
  '9e567bf5-477f-4da7-b057-2b67e4538db0';
export const PARTNER_TYPE_FIELD_UID = 'd31c27b5-d089-4352-b6e2-33464fbe7fea';
export const PARTNER_STATUS_FIELD_UID = '5b9b834b-45dc-4439-830f-01b0889f4384';
export const PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID =
  '1eee7d92-0570-40b5-8ad9-1591fec8051b';
export const PARTNER_IS_REGISTERED_FIELD_UID =
  '1ac1c402-0bd6-44ca-866d-16b676007c5e';
export const PARTNER_IMPORTED_AT_FIELD_UID =
  '38658216-1d1b-4615-ae0e-14adf2477925';
export const OWNER_ON_PARTNER_FIELD_UID =
  '6581d3f0-6afd-4a40-8855-b155f8e7da69';
export const OWNED_PARTNERS_ON_MEMBER_FIELD_UID =
  'd8e35f85-cb04-4143-85df-5e03e4d9b95b';
export const PARTNER_PIPELINE_VIEW_UID = '2f68876f-d469-4b50-b12e-186c486409a4';
export const PARTNER_FOLLOW_UP_VIEW_UID =
  '11cb1a6d-e855-4e48-96e1-e62344d8d1e1';
export const ALL_PARTNERS_VIEW_UID = 'd1605878-43cb-4e32-a251-26de7cc2560f';
export const PARTNER_RECORD_PAGE_LAYOUT_UID =
  '356a715c-c47b-4e7d-a154-574bffcaee9a';
export const IMPORT_PARTNERS_FRONT_COMPONENT_UID =
  '52bc2b14-c964-4b8c-a0cd-4176f5204355';
export const IMPORT_PARTNERS_PAGE_LAYOUT_UID =
  'e32c0c6c-3a4b-483b-89e1-05618dc314ea';
export const IMPORT_PARTNERS_PAGE_LAYOUT_TAB_UID =
  '48bc3054-c301-493b-977e-3908a1008319';
export const IMPORT_PARTNERS_PAGE_LAYOUT_WIDGET_UID =
  '54856b84-3266-459e-882c-82781927d2b8';

// Calls and meetings
export const CALL_OBJECT_UID = 'f2e24109-1ebb-4677-a44b-1823a60821d9';
export const CALL_NAME_FIELD_UID = 'fc79ad7a-e64f-45d7-96f1-7f5a684319bd';
export const CALL_STATUS_FIELD_UID = 'e0cceeeb-59ea-4a51-87db-5a6f62d39906';
export const CALL_HELD_AT_FIELD_UID = 'ac8cd43f-9850-4c73-9ca3-0c7c3bee9e73';
export const CALL_SUMMARY_FIELD_UID = 'a9bb5b61-0dcf-4588-bf3b-5057a8180733';
export const CALL_NEXT_STEP_FIELD_UID = '586daabe-be78-482c-9726-85449faca6ba';
export const PARTNER_ON_CALL_FIELD_UID = '43e5dddc-8ad0-4910-9c22-08ec4f6892e4';
export const CALLS_ON_PARTNER_FIELD_UID =
  '87d271c3-147c-41dd-9c71-d77aafa7a6a9';
export const PROSPECT_ON_CALL_FIELD_UID =
  '2676261d-2618-42c0-bb78-1c45c522a697';
export const CALLS_ON_PROSPECT_FIELD_UID =
  'cf4c5cbd-0890-4d2c-923b-1a10be26b762';
export const OWNER_ON_CALL_FIELD_UID = '131e4b23-0761-4de6-869a-b4a66c41743e';
export const OWNED_CALLS_ON_MEMBER_FIELD_UID =
  '180ee935-24f5-43fc-bfd7-0306c3d75a2b';
export const ALL_CALLS_VIEW_UID = '0b5f8494-5ef1-4838-beed-32b059cc3bbd';

// Outreach log: synced emails and hand-logged LinkedIn messages
export const OUTREACH_OBJECT_UID = '17dc6321-ba29-4a8d-a4f2-40fa5ced4985';
export const OUTREACH_NAME_FIELD_UID = '64ef80e0-09d2-48bf-9a7c-349bb8fd1b8d';
export const OUTREACH_CHANNEL_FIELD_UID =
  '117409b8-65d1-4916-8cec-2e5f1a6f80a8';
export const OUTREACH_KIND_FIELD_UID = '14fcdd69-d4ed-49ef-9cc5-00c7f20bdd89';
export const OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID =
  'fa989ba7-f8f2-477b-913b-fd7c1c50d3a6';
export const OUTREACH_SENT_AT_FIELD_UID =
  'eebc1d41-0fcc-414f-98e3-bc29a41fe199';
export const OUTREACH_CONTACT_EMAIL_FIELD_UID =
  'b78ff3fd-b4d3-4893-9574-8ba4b786a844';
export const OUTREACH_MESSAGE_ID_FIELD_UID =
  'c46e00bd-d217-4589-a8ff-b1ce40d210a2';
export const OUTREACH_THREAD_ID_FIELD_UID =
  '955d4767-edc8-4da7-8c32-6386a976d82d';
export const PARTNER_ON_OUTREACH_FIELD_UID =
  '4a2b7227-28a9-44dd-9a0e-649f49f8766f';
export const OUTREACHES_ON_PARTNER_FIELD_UID =
  '78255397-4da0-4819-9b62-96a2eefe9421';
export const PROSPECT_ON_OUTREACH_FIELD_UID =
  '9a914e61-6f4e-47d2-b8ec-dca963913f2f';
export const OUTREACHES_ON_PROSPECT_FIELD_UID =
  '1a13ad71-b718-4c3d-9188-046f70aa329c';
export const ALL_OUTREACHES_VIEW_UID = '237f2a72-c157-4c3e-a02e-b7cbecc90eab';
export const SYNC_OUTREACH_EMAILS_LOGIC_FUNCTION_UID =
  'cbfefc99-589d-40ff-9724-6ed9f9d650fa';
export const RESCAN_OUTREACH_EMAILS_LOGIC_FUNCTION_UID =
  '6bedf2da-0929-42d0-ac43-45f057622633';

// Email totals, written by the outreach sync
export const PARTNER_EMAILS_SENT_FIELD_UID =
  '226aa552-9ba6-43c5-a391-403a356a49c9';
export const PARTNER_LAST_EMAILED_AT_FIELD_UID =
  '39c182fe-01e5-4baf-b81f-e854ad27f981';
export const PARTNER_HAS_REPLIED_FIELD_UID =
  '9e3c14c4-5f6f-46c5-81ae-a8991efa6165';
export const PARTNER_LAST_REPLIED_AT_FIELD_UID =
  'c2896c3d-33d5-4378-876d-2ffe5be722d0';
export const PARTNER_HAS_BOUNCED_FIELD_UID =
  '0233f6a9-974e-4fb5-b69c-924f83370d67';
export const PROSPECT_EMAILS_SENT_FIELD_UID =
  '6ea14bc9-c583-4541-936b-9f2a1b59313b';
export const PROSPECT_LAST_EMAILED_AT_FIELD_UID =
  '0ee7c977-2104-4665-8b4f-e62fbb4ff2bc';
export const PROSPECT_HAS_REPLIED_FIELD_UID =
  '2d82e84f-9957-48b5-8ab6-95db8992213f';
export const PROSPECT_LAST_REPLIED_AT_FIELD_UID =
  'c0c3d280-367e-4bd9-82cc-bb9bca461f30';
export const PROSPECT_HAS_BOUNCED_FIELD_UID =
  '4443493f-ba53-4f8d-ab90-9c31f21bc05b';

// Dates the BD dashboard counts by
export const PARTNER_REGISTERED_AT_FIELD_UID =
  '443b270c-847a-4235-9ce1-043609dbb8e3';
export const UPSELL_DEAL_CONVERTED_AT_FIELD_UID =
  '47d2b34f-6a28-4a87-becc-3f074c1d0309';
export const STAMP_PARTNER_REGISTERED_ON_CREATE_LOGIC_FUNCTION_UID =
  'e4be4fa0-5418-43ff-be52-e63c482ec50b';
export const STAMP_PARTNER_REGISTERED_LOGIC_FUNCTION_UID =
  '641e09c6-7768-4721-a926-03705c486379';
export const STAMP_DEAL_CONVERTED_ON_CREATE_LOGIC_FUNCTION_UID =
  '23297e2c-0ad2-4db7-8a3f-b8e88e47a180';
export const STAMP_DEAL_CONVERTED_LOGIC_FUNCTION_UID =
  '67c1b181-9786-4109-abed-216f36c8e92b';

// BD dashboard page
export const DASHBOARD_FRONT_COMPONENT_UID =
  '8bcc7598-4582-4ac2-b9ee-64b42a9b2782';
export const DASHBOARD_PAGE_LAYOUT_UID = '7c5bfcb1-5dc5-4f17-9164-28899d46775b';
export const DASHBOARD_PAGE_LAYOUT_TAB_UID =
  '6deb84b0-a15c-4f33-8a1d-61755915cc96';
export const DASHBOARD_PAGE_LAYOUT_WIDGET_UID =
  '20407ba3-6982-4244-9448-9b0d14f0a1b5';
export const DASHBOARD_NAV_ITEM_UID = '5ae81cf7-27a6-4e83-9c61-cbbab7b5aa79';

// Set when BD answers outside Gmail
export const PARTNER_ANSWERED_AT_FIELD_UID =
  'cf9959a9-03a0-407b-88aa-20581d3b820c';
export const PROSPECT_ANSWERED_AT_FIELD_UID =
  'f0428dc1-c2fa-4817-a8eb-9db353854a98';

// Record pages of our own: one full-page component and a files tab
export const PARTNER_PAGE_FRONT_COMPONENT_UID =
  'a3a0f75d-fcb0-4699-aa4d-4acb11cf7220';
export const PARTNER_RECORD_PAGE_OVERVIEW_TAB_UID =
  '6a61d4c2-5e19-4c95-92d8-2067d1c30eb5';
export const PARTNER_RECORD_PAGE_OVERVIEW_WIDGET_UID =
  '4a823951-35a6-4f7c-9daa-57c8e127c48e';
export const PARTNER_RECORD_PAGE_FILES_TAB_UID =
  'f214bba0-7926-46ae-ae9c-529b651dd818';
export const PARTNER_RECORD_PAGE_TASKS_WIDGET_UID =
  '8bac7347-bb4d-4bfd-bb96-f33437934f45';
export const PARTNER_RECORD_PAGE_FILES_WIDGET_UID =
  'a0164248-5815-41d1-919a-0162921976a3';
export const PARTNER_RECORD_PAGE_TIMELINE_WIDGET_UID =
  'f87a2dd0-4fc0-4e5e-9224-2f3d6e73315e';
export const PROSPECT_PAGE_FRONT_COMPONENT_UID =
  'e66ce6b6-b77b-4c1b-8195-a3c5543c88a8';
export const PROSPECT_RECORD_PAGE_OVERVIEW_TAB_UID =
  '2a30f016-fd39-467b-91da-d3497f052eba';
export const PROSPECT_RECORD_PAGE_OVERVIEW_WIDGET_UID =
  '9e8101f4-dc70-407b-a6c6-c1fa906b4313';
export const PROSPECT_RECORD_PAGE_FILES_TAB_UID =
  '03a40e9f-afdb-40dd-8a4f-cddfb4d3dafc';
export const PROSPECT_RECORD_PAGE_TASKS_WIDGET_UID =
  'd4fdbcbf-320d-4148-852c-30c00f1ac713';
export const PROSPECT_RECORD_PAGE_FILES_WIDGET_UID =
  '294a9f76-8bd6-4596-b975-a1a1ea360598';
export const PROSPECT_RECORD_PAGE_TIMELINE_WIDGET_UID =
  '39272a83-c7f5-427c-972d-3129bc3cb7c4';
export const UPSELL_DEAL_PAGE_FRONT_COMPONENT_UID =
  'fb9faf3b-33fb-4d81-a04a-c91b78519cae';
export const UPSELL_DEAL_RECORD_PAGE_OVERVIEW_TAB_UID =
  '60c1698a-ea26-4318-8485-7b8532aacedd';
export const UPSELL_DEAL_RECORD_PAGE_OVERVIEW_WIDGET_UID =
  'a91375cf-f9fa-4ffe-92e0-bcd0fdaab45f';
export const UPSELL_DEAL_RECORD_PAGE_FILES_TAB_UID =
  '4d7d6c2f-087f-4b0c-a50b-5afe749a09fe';
export const UPSELL_DEAL_RECORD_PAGE_TASKS_WIDGET_UID =
  '98ad7c61-8778-4dcc-b70b-d91a26224f0f';
export const UPSELL_DEAL_RECORD_PAGE_FILES_WIDGET_UID =
  '2a1e55c7-e4e4-494e-b4ac-5d54898c47af';
export const UPSELL_DEAL_RECORD_PAGE_TIMELINE_WIDGET_UID =
  'f50499b9-5667-4707-a6e2-ac9fe6a9f76d';

// BD pages
export const MY_DAY_FRONT_COMPONENT_UID =
  '4a064bbd-bac6-4925-bd6f-81efb4859ced';
export const MY_DAY_LAYOUT_UID = 'ea52e85d-545a-4cc3-a01c-6dd90db86640';
export const MY_DAY_LAYOUT_TAB_UID = 'a6a1e6c9-de59-42cc-83a1-d00886b4c7e9';
export const MY_DAY_LAYOUT_WIDGET_UID = '25b4f5da-beb8-4d9e-bf1c-c0a85d231c41';
export const MY_DAY_NAV_ITEM_UID = '6c231e0c-b737-4087-bcb7-8b4c6db7ee34';
export const MERCHANTS_PAGE_FRONT_COMPONENT_UID =
  'e11c1760-41eb-4071-bf5c-d551d7ec0574';
export const MERCHANTS_PAGE_LAYOUT_UID = 'b9e38b3f-30f0-497e-96e1-00c9572db7dc';
export const MERCHANTS_PAGE_LAYOUT_TAB_UID =
  '83900123-ff2b-423a-860c-64808165cdcb';
export const MERCHANTS_PAGE_LAYOUT_WIDGET_UID =
  'b4591923-adac-4b80-a001-331c779d26de';
export const MERCHANTS_PAGE_NAV_ITEM_UID =
  '8bbf6531-0049-49f2-9784-c3ac0a8212f2';
export const PARTNERS_PAGE_FRONT_COMPONENT_UID =
  '10add180-72cc-48e2-95fc-3c3f011bf465';
export const PARTNERS_PAGE_LAYOUT_UID = 'c92df293-24a9-4533-9ae2-2449ecefc177';
export const PARTNERS_PAGE_LAYOUT_TAB_UID =
  '01f831f8-bcee-48dd-9033-b5d7d9e915c0';
export const PARTNERS_PAGE_LAYOUT_WIDGET_UID =
  'b45afec0-31fa-4c45-bc9a-7043cd849f3d';
export const PARTNERS_PAGE_NAV_ITEM_UID =
  '51d35bb0-a648-4513-ba5c-e4e465497b48';
export const PIPELINE_PAGE_FRONT_COMPONENT_UID =
  'dd1c0721-3d2b-40e3-97d1-7aed239b559b';
export const PIPELINE_PAGE_LAYOUT_UID = '16fd933f-3075-4395-9a6c-28a58b912917';
export const PIPELINE_PAGE_LAYOUT_TAB_UID =
  '65f84e76-a80f-42bb-8b3b-71db5beccd13';
export const PIPELINE_PAGE_LAYOUT_WIDGET_UID =
  '535a9012-c564-478b-a59c-c903acf8f80a';
export const PIPELINE_PAGE_NAV_ITEM_UID =
  '85d4d2b7-fb92-47f2-bb3e-bebffdb25e44';
export const CALLS_PAGE_FRONT_COMPONENT_UID =
  'ff059f8b-1679-4675-a166-62e41a7f800b';
export const CALLS_PAGE_LAYOUT_UID = 'ea6b318a-7634-4b17-9871-1751be59e54d';
export const CALLS_PAGE_LAYOUT_TAB_UID = 'fc3e2905-5259-4748-92db-e2c97a9cb962';
export const CALLS_PAGE_LAYOUT_WIDGET_UID =
  '29855bc2-5351-4c68-8331-7885360e9f97';
export const CALLS_PAGE_NAV_ITEM_UID = '3a31ad95-bbba-40fd-b6ee-a43cfb5e9c32';
export const OUTREACH_PAGE_FRONT_COMPONENT_UID =
  '0a18fba4-7e3a-453d-83fa-0eda0d53027f';
export const OUTREACH_PAGE_LAYOUT_UID = '8d1ec9a9-66ee-43a7-9494-fbcdd4d61339';
export const OUTREACH_PAGE_LAYOUT_TAB_UID =
  '20f0e318-c05a-4a76-bfda-f8a0eb791873';
export const OUTREACH_PAGE_LAYOUT_WIDGET_UID =
  '6ebcb855-c41b-42f0-8b0d-2c1a73a2a7cd';
export const OUTREACH_PAGE_NAV_ITEM_UID =
  'b1f1700c-b8d3-4de7-aaea-c7344db9989f';
export const MORE_PAGE_FRONT_COMPONENT_UID =
  '887d4ca5-42b5-4364-a52c-a2f1c2fcb95a';
export const MORE_PAGE_LAYOUT_UID = '2a1642d7-0953-420c-bb2b-ea11b8fe6dad';
export const MORE_PAGE_LAYOUT_TAB_UID = '21996731-f555-4b3a-8097-44b1742add9f';
export const MORE_PAGE_LAYOUT_WIDGET_UID =
  'aa5d2567-6047-435b-9158-585dd40b4ffa';
export const MORE_PAGE_NAV_ITEM_UID = '20860c7f-b73c-40ba-a158-6a2562e9d8e9';

// Lead Hub: leads and calls read from the Lead Hub Data API
export const LEAD_HUB_API_URL_VARIABLE_UID =
  '7874b710-0691-4fc5-9bef-9bc16c9d4b83';
export const LEAD_HUB_API_TOKEN_VARIABLE_UID =
  '4f296ccf-c371-4a0a-b170-cda5735cb5f6';
export const SYNC_LEAD_HUB_LOGIC_FUNCTION_UID =
  '11f56c26-a166-4c4f-9625-e55537b76c63';
export const SYNC_LEAD_HUB_MANUAL_LOGIC_FUNCTION_UID =
  'e66ab4a9-295f-4053-856c-68f98d3f4a0e';
export const LEAD_OBJECT_UID = '8a8159cf-189e-4de1-b183-38fe148a04bc';
export const LEAD_NAME_FIELD_UID = '2aa07f9a-3288-4046-86e0-8005a99a1b1d';
export const LEAD_LEAD_HUB_ID_FIELD_UID =
  'b0a8e015-f1f7-40e5-a062-0a952922e7fa';
export const LEAD_SHOP_FIELD_UID = '35f533c8-9469-4ec9-b76e-d2c86f0688cc';
export const LEAD_SHOP_NAME_FIELD_UID = '5963a90d-4528-4ec6-800c-2a655f69ba61';
export const LEAD_APP_FIELD_UID = '32f5f406-a964-4552-9fb1-b32d9e931e6d';
export const LEAD_STATUS_FIELD_UID = 'a0f1dda0-97cb-46b6-90d6-0bc8b909d4a9';
export const LEAD_CLOSE_REASON_FIELD_UID =
  'c3cf9f07-514d-4167-ba3f-f139137ad78f';
export const LEAD_HOLDER_EMAIL_FIELD_UID =
  'c30b0001-1a4b-4db6-839a-41f37927df9b';
export const LEAD_CLAIMED_AT_FIELD_UID = 'eb5ad38d-1ffe-4524-8611-6375fdf18d64';
export const LEAD_REACHED_AT_FIELD_UID = '4ac153ab-287d-4b9c-acda-aa2ef1c9011e';
export const LEAD_LAST_CONTACT_AT_FIELD_UID =
  'df9bf058-d4f4-45ab-ae14-bc76f5b046c6';
export const LEAD_REPLIED_AT_FIELD_UID = '775fc4cf-8dbd-44c1-8a4a-757e09da3fdf';
export const LEAD_REACH_LATER_UNTIL_FIELD_UID =
  '94d2eb59-d5ab-455d-b5c0-acdf80e99fea';
export const LEAD_INSTALLED_AT_FIELD_UID =
  '23619d53-514a-415d-a7fc-b58fd2c302d5';
export const LEAD_PAID_AT_FIELD_UID = 'ac5b0c84-dcb8-4667-bdf3-28c110caeda4';
export const LEAD_CLOSED_AT_FIELD_UID = '00423a91-e5c6-4512-b4f7-57bd0a126b0e';
export const LEAD_LEAD_HUB_UPDATED_AT_FIELD_UID =
  'c93f202b-b40e-4806-9351-500d6076e7ff';
export const PROSPECT_ON_LEAD_FIELD_UID =
  '2b77e52c-93e5-4e22-8408-430e15fb847a';
export const LEADS_ON_PROSPECT_FIELD_UID =
  '8d1414c0-dfbf-4b1e-bae3-3c0cc7b073e0';
export const OWNER_ON_LEAD_FIELD_UID = '5593a4c2-f0f8-4bce-968b-90bad93e27db';
export const OWNED_LEADS_ON_MEMBER_FIELD_UID =
  'e23f9e34-acdf-47bc-8182-a0a007e27980';
export const CALL_LEAD_HUB_ID_FIELD_UID =
  'e0db76f1-6673-4fb6-a1c3-b1bd452b638d';
export const CALL_LEAD_HUB_URL_FIELD_UID =
  '2133ff2f-d39e-48a6-a2bb-2578bfa2d200';
export const CALL_LEAD_HUB_SOURCE_FIELD_UID =
  '33b0c13c-1714-47f8-a0a0-26a0a236e809';
export const CALL_GUEST_NAME_FIELD_UID = 'c08427e9-19ef-43dd-af7b-9449079a3368';
export const CALL_GUEST_EMAIL_FIELD_UID =
  '1809eb49-7638-4dd9-a1bb-5b5202c3ece8';
export const CALL_DURATION_SEC_FIELD_UID =
  'da053777-31a3-4fb7-9582-018d0c183a0d';
export const ALL_LEADS_VIEW_UID = '08881567-b2c8-4c16-a193-57c4f5d4039b';
export const LEADS_PAGE_FRONT_COMPONENT_UID =
  'c93bf457-f10a-4979-8188-a8411423e87d';
export const LEADS_PAGE_LAYOUT_UID = 'd7453c7c-5e4c-4e47-959d-ed491f41ba8f';
export const LEADS_PAGE_LAYOUT_TAB_UID = '1d485d43-faa5-4d32-8bc4-e47fca141da9';
export const LEADS_PAGE_LAYOUT_WIDGET_UID =
  '0242ace0-e589-4b93-a498-e01cb3effc40';
export const LEADS_PAGE_NAV_ITEM_UID = 'db294278-271f-4c83-98f3-2e1ba90230b4';
