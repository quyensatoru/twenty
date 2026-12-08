// A workspace has far fewer templates and special days than these caps; the
// shift cap covers a month of the whole team's roster.
export const TEMPLATE_QUERY_LIMIT = 100;
export const SPECIAL_DAY_QUERY_LIMIT = 200;
export const SHIFT_QUERY_LIMIT = 1000;
export const MEMBER_QUERY_LIMIT = 200;
// The API refuses a page larger than this, so a month of rows is read in pages.
export const QUERY_PAGE_SIZE = 200;
export const QUERY_PAGE_LIMIT = 50;
// The attendance list and its export read every row of the range into memory.
export const MAX_ATTENDANCE_RANGE_DAYS = 62;
// The requests screen shows the newest requests; older ones stay in the data.
export const REQUEST_QUERY_LIMIT = 200;
// How far ahead "Ca team đang cần người thay" looks.
export const OPEN_SEGMENT_LOOKAHEAD_DAYS = 14;
// The first Crisp sync, with no cursor yet, looks back this far.
export const CRISP_SYNC_INITIAL_LOOKBACK_HOURS = 24;
// A row committed late can carry a createdAt just under the cursor. Rows that
// recent are re-read (one page, never moving the cursor); replays are idempotent.
export const CRISP_SYNC_CURSOR_OVERLAP_MINUTES = 10;
// New messages one sync run handles; the rest wait for the next run.
export const CRISP_SYNC_MESSAGE_LIMIT = 2000;
// Every app route shares one 500 requests/60 s budget. A run replays at most
// this many conversations, in batches that each save the cursor, so it stays
// near 100 requests and leaves the rest to the users.
export const CRISP_SYNC_CONVERSATION_BATCH_SIZE = 25;
export const CRISP_SYNC_BATCHES_PER_RUN = 4;
// Conversations per REST message read; each adds a clause to the URL.
export const CRISP_SYNC_CONVERSATIONS_PER_MESSAGE_READ = 10;
// The API takes at most this many records in one create or upsert.
export const RECORD_WRITE_BATCH_SIZE = 200;
// Messages older than this (a conversation imported with its whole history)
// open no wait.
export const CRISP_SYNC_REPLAY_HORIZON_DAYS = 35;
// "Đồng bộ ngay" re-reads the review emails stored this far back.
export const REVIEWS_RESYNC_LOOKBACK_DAYS = 30;
// A review email older than this never sends a low-review notice, so a re-read
// of the last 30 days cannot flood the managers.
export const LOW_REVIEW_NOTIFY_MAX_AGE_HOURS = 48;
// A new review with this many stars or fewer notifies the managers.
export const LOW_REVIEW_MAX_RATING = 3;
// Review ids per `in` filter when looking up stored reviews.
export const REVIEW_LOOKUP_BATCH_SIZE = 100;
// The minute tick settles rows that started up to this far back (a worker down
// for days); older open rows are left for a manager.
export const TICK_ATTENDANCE_LOOKBACK_DAYS = 7;
// Dedupe keys per lookup query of the minute tick.
export const TICK_KEY_LOOKUP_BATCH_SIZE = 50;
// Generation keys per `in` filter when looking up which keys rows already hold.
export const GENERATION_KEY_LOOKUP_BATCH_SIZE = 50;
