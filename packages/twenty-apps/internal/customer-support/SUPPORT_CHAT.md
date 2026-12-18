# S+ Chat (Chatwoot) song song Crisp

Từ 15/12/2026 khung chat của BLOY, EU, MIDA, Fraud chuyển từ Crisp sang S+ Chat
(Chatwoot CE tự host, `https://chat.insight-snap.app`). CRM vẫn giữ mô hình Crisp: record
`crispConversation` / `crispMessage`, khoá là website id Crisp. Adapter đổi dữ liệu Chatwoot
sang đúng hình Crisp, nên sync, AI, dashboard, shift và BC chạy như cũ.

Website nào có `CHATWOOT_ACCOUNT_ID_<APP>` thì đọc/ghi S+ Chat; website chưa cấu hình vẫn đi
Crisp. Gỡ biến là quay về Crisp.

## Định danh

| Crisp | S+ Chat |
|---|---|
| session id của chat import | giữ nguyên (`additional_attributes.crisp_session_id`) |
| session id của chat mới | `cw_<account>_<display_id>` |
| fingerprint tin import | giữ nguyên (`source_id = crisp:<sid>:<fp>`) |
| fingerprint tin CRM gửi | giữ nguyên (`source_id = crm:<fp>`) |
| fingerprint tin khác | `cw<message id>`, file đính kèm `cw<id>_a<n>` |
| session data | custom attribute của contact (bỏ tiền tố `crisp_` của key import) + của conversation + `contact_identifier` = shop domain |
| state | open/snoozed → `unresolved`, pending → `pending`, resolved → `resolved` |

Tin bot của module (`content_attributes.bss_bridge = 'bot'`) và dòng activity bị bỏ, giống
Crisp không lưu `message.show`.

Gửi trả lời / picker từ CRM đi qua route bridge trên S+ Chat (repo chatwoot,
`initializers/zz_crm_bridge.rb`): tên người gửi khớp agent theo email rồi theo tên, không khớp
thì là user của token.

Link hội thoại trong CRM trỏ `https://chat.insight-snap.app/bss/open?website=&session=`: mở
đúng hội thoại S+ Chat, chat chưa có ở S+ Chat thì chuyển về inbox Crisp.

## Triển khai

1. Tạo user API trên S+ Chat (administrator ở account 2 và 3), lấy access token.
2. Biến app **Customer Support**:
   - `CHATWOOT_API_TOKEN` (secret), `CHATWOOT_WEBHOOK_SECRET` (secret)
   - `CHATWOOT_ACCOUNT_ID_BLOY=2`, `CHATWOOT_ACCOUNT_ID_EU=2`, `CHATWOOT_ACCOUNT_ID_MIDA=3`,
     `CHATWOOT_ACCOUNT_ID_FRAUD=3`
   - `CHATWOOT_INBOX_IDS_<APP>` khi hai sản phẩm chung một account (danh sách id, phẩy).
3. Biến app **BC Workspace**: `BC_CHATWOOT_API_TOKEN` (secret, cùng token).
4. Web hook trên account 2 và 3 của S+ Chat, URL
   `<crm>/webhooks/server/556ffabb-59ea-4cc8-9f80-4c4464988941`, secret = `CHATWOOT_WEBHOOK_SECRET`,
   sự kiện `message_created`, `message_updated`, `conversation_created`,
   `conversation_status_changed`, `conversation_updated`.
5. Merge và deploy lúc / sau cutover, khi đã xoá inbox thử nghiệm và import dữ liệu thật.

Chatwoot không gửi lại web hook lỗi; sync theo giờ bù phần bị lỡ.
