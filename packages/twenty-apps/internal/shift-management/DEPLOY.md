# Deploy lên production

App này không nằm trong build của server. Nó được đẩy lên một Twenty server đang chạy bằng CLI
`twenty`, từ một máy có source của app (máy dev hoặc runner CI). Server production không cần
checkout repo.

Nếu đây là lần chuyển từ nhánh fork (khi `shift`, `shiftTemplate`, `specialDay` còn là standard
object) sang app, **đọc `MIGRATION.md` và `../CUTOVER.md` trước** — dữ liệu phải được re-parent
trước khi deploy, `apply` thẳng vào production sẽ tạo bảng rỗng song song.

## 1. Điều kiện phía server

| Thứ cần có | Vì sao |
| --- | --- |
| `LOGIC_FUNCTION_TYPE=LOCAL` trong env của server **và** worker | Mặc định biến này chỉ là `LOCAL` khi `NODE_ENV=development`; ngoài ra là `DISABLED` (`config-variables.ts`). Để `DISABLED` thì **toàn bộ app không dùng được**: mọi màn hình đọc và ghi đều đi qua route (logic function). |
| Worker đang chạy | Hai cron chạy trên worker: `cs-shift-minute-tick` mỗi phút (nhắc ca, báo chưa check-in, tự đóng ca, mở tuần, tổng hợp tháng, báo cáo tuần) và `cs-shift-crisp-sync` mỗi 5 phút (lượt chờ Crisp, review App Store). Không có worker thì không có nhắc nhở, không tự đóng ca và không có số liệu Crisp. |
| `SERVER_URL` là URL public HTTPS | Front component gọi route qua REST client theo URL này; Mattermost gọi lệnh `!shift` vào `<SERVER_URL>/s/cs-shift/mattermost-command`. |
| App `customer-support` đã `apply` **từ cùng commit này** | Role runtime đọc `crispConversation` / `crispMessage` của app đó, kể cả field mới `crispMessage.isAutomated`. Production đã có bản cũ của `customer-support` thì vẫn phải `apply` lại nó từ nhánh này trước `shift-management`: thiếu field là mọi lần chạy `cs-shift-crisp-sync` lỗi `Cannot query field isAutomated` (không có lượt chờ, cảnh báo rep chậm, review; chỉ thấy `success: false` trong log). Tin cũ đọc `isAutomated = false`; lần sync đầu nhìn lại 24h, nên tin tự động trước lúc apply chỉ bị tính là trả lời trong khung đó. |

Không cần feature flag nào.

Bản này thêm field `shift.generationKey` và một **unique index** trên nó (chống sinh trùng ca cố định
khi cron và một lần đọc cùng mở tuần, và chống hai người nhận cùng một ghế trống). Cả hai chỉ có sau
`apply`; ca cũ để `generationKey` trống, không đụng nhau.

Ca (`shift`) chỉ được huỷ (`status = CANCELLED`), **không bao giờ xoá**: index unique vẫn giữ key
của dòng đã xoá mềm, nên đừng xoá ca bằng tay trên giao diện Twenty hay qua API.

**Nếu production đang chạy bản cũ hơn repo:** deploy code server trước, rồi chạy đúng thứ tự này
(xem `packages/twenty-server/docs/UPGRADE_COMMANDS.md`):

```bash
yarn install
npx nx build twenty-shared --skip-nx-cache
node dist/command/command.js upgrade
node dist/command/command.js cache:flush     # bắt buộc, migration không tự invalidate cache
```

Kiểm tra bằng `node dist/command/command.js upgrade:status` trước khi cài app: mọi workspace phải
`Up to date`.

## 2. Cài app

Trên máy có source:

```bash
cd packages/twenty-apps/internal/shift-management
yarn install

# đăng nhập bằng user (mở browser) — dùng cho cả dev:function:exec sau này
yarn twenty remote:add --as prod --url https://crm.example.com

# hoặc không tương tác, dùng cho CI:
yarn twenty remote:add --as prod --url https://crm.example.com --api-key "$TWENTY_API_KEY"

yarn twenty apply --remote prod     # lần đầu: apply, không phải plan (xem dưới)
```

`--remote` là option toàn cục của CLI, dùng được với mọi lệnh. `yarn twenty remote:use prod` đặt
remote mặc định nếu không muốn gõ lại.

### Hai cái bẫy của CLI

**Đừng đặt tên remote là `local`.** `getRemotes()` luôn nhét sẵn tên `local` vào danh sách kể cả khi
`~/.twenty/config.json` rỗng, nên `remote:add --as local` luôn rơi vào nhánh re-authenticate: nhánh
này đọc URL đã lưu và **bỏ qua `--url` bạn truyền vào**, rơi về mặc định `http://localhost:2020`.
Dùng bất kỳ tên nào khác (`dev`, `prod`, `staging`) là hết.

**Lần cài đầu tiên phải dùng `apply`, `plan` sẽ fail.** App chưa có application registration trên
server nên `plan` chết với `No registration found for "<uid>". Create one first with
createApplicationRegistration.` `apply` tự đăng ký rồi mới sync. Từ lần deploy thứ hai trở đi `plan`
chạy bình thường và nên chạy trước mỗi `apply`.

Trước khi `apply`, chạy:

```bash
npx tsc -p tsconfig.json --noEmit
yarn test
yarn lint
```

**Lần deploy sau:** lặp lại `plan` rồi `apply`. `apply` mặc định **xoá** entity không còn trong
source. Nếu có ai đó tạo tay object/field trong namespace của app, thêm `--no-delete`. `--force` bỏ
qua câu hỏi xác nhận — chỉ dùng trong CI khi đã đọc kỹ output của `plan`.

## 3. Cấu hình biến

Settings → Apps → CS Shift → Variables. Biến nào để trống chỉ tắt đúng tính năng cần nó; chuông
thông báo trong CRM luôn chạy.

| Biến | Bật tính năng |
| --- | --- |
| `MATTERMOST_BASE_URL` | URL server Mattermost mà server CRM gọi tới, không có `/` cuối. Cần cho mọi tin Mattermost. |
| `MATTERMOST_BOT_TOKEN` | Token của bot gửi nhắc ca, cảnh báo cho từng thành viên và group CTV. Trống thì tắt mọi tin Mattermost. |
| `MATTERMOST_CTV_CHANNEL_ID` | Kênh group CTV nhận tin chung (ca trống, đoạn ca cần người nhận thay). Trống thì chỉ bỏ các tin group. |
| `MATTERMOST_COMMAND_TOKEN` | Token của outgoing webhook `!shift` (mục 4.3). Trống thì lệnh `!shift` trả 403. |
| `CRM_BASE_URL` | Origin của CRM, không có `/` cuối, dùng cho link trong tin Mattermost. Trống thì tin gửi không kèm link. |

Màn Cài đặt › Kết nối chỉ hiện biến nào đã đặt, không hiện giá trị.

## 4. Việc phải làm tay sau khi cài

### 4.1 Khoá quyền truy cập trực tiếp — **bắt buộc**

Settings → Roles → **mọi role không phải Admin** của workspace → gỡ quyền đọc/ghi trên mọi object
của app: **Shift**, **Shift Template**, **Special Day**, **Shift Member**, **Shift Setting**,
**Shift Week Submission**, **Shift Request**, **Crisp Response Wait**, **Monthly Timesheet**,
**Shift Activity Log**, **App Review**, **Shift Notification**. Giao diện tiếng Việt hiện tên đã
dịch (Ca làm, Khung ca, Ngày lễ, Thành viên CS Shift, …).

Mọi màn hình đi qua route `/cs-shift/*`, route chạy bằng role `Shift Management runtime` và tự kiểm
quyền theo `shiftMember.memberRole` (Admin, Quản lý, CS). Member còn quyền đọc/ghi thẳng object thì gọi
GraphQL là đọc được giờ công của đồng nghiệp và sửa được chấm công mà không để lại activity log.

### 4.2 Bot Mattermost

1. System Console → Integrations → Bot Accounts: bật bot account, tạo bot, copy token vào
   `MATTERMOST_BOT_TOKEN`.
2. Thêm bot vào **team** và vào **kênh group CTV** (`MATTERMOST_CTV_CHANNEL_ID`). Thiếu bước này thì
   mọi tin group kết thúc `FAILED`, chỉ còn chuông CRM.
3. CRM nằm trong mạng nội bộ thì Mattermost cần `AllowedUntrustedInternalConnections` cho host của
   callback ở mục 4.3.

### 4.3 Outgoing webhook cho `!shift`

Mattermost → Integrations → Outgoing Webhooks → Add:

- Content type: `application/json`
- Channel: kênh CS dùng để chấm công; trigger word: `!shift`
- Callback URL: `<SERVER_URL>/s/cs-shift/mattermost-command`
- Copy token Mattermost cấp vào biến `MATTERMOST_COMMAND_TOKEN`.

Mattermost đăng câu trả lời của lệnh **công khai trong kênh**, không phải tin riêng. Mỗi CS phải có
`Mattermost user ID` ở Cài đặt › Thành viên thì lệnh mới nhận ra người gõ.

**Tắt outgoing webhook `!shift` của hệ thống SM cũ** cùng lúc. Để cả hai thì CS nhận hai câu trả lời
và SM cũ vẫn ghi chấm công riêng.

### 4.4 Thứ tự chuyển sang CS Shift

1. `apply` lại app `customer-support` từ commit này, rồi `shift-management`.
2. Vào CS Shift bằng tài khoản Admin workspace → Cài đặt → **Khởi tạo mặc định** (khung ca, ngày lễ,
   quy tắc mặc định; không sửa gì đã có).
3. Cài đặt › Thành viên: thêm **mọi CS và quản lý** trước khi báo team mở trang, kèm **Tên trên
   Crisp** và **Mattermost user ID** của từng người (thiếu tên Crisp thì phản hồi chỉ quy theo ca;
   thiếu Mattermost ID thì người đó không nhận tin riêng và không dùng được `!shift`). Người chưa
   có dòng `shiftMember` (trừ Admin workspace) bị 403 ở mọi route và thấy màn "Không có quyền".
   Admin workspace mà cũng trực ca thì đặt role **Admin** trên dòng thành viên của mình: một dòng
   đang hoạt động luôn thắng quyền Admin workspace, nên để role CS là người đó chỉ còn quyền CS.
4. Cài đặt › Khung ca, **trước Chủ nhật đăng kí đầu tiên**:
   - đặt **CS cố định** cho từng khung T2–T6. "Khởi tạo mặc định" để trống danh sách này, nên chưa
     điền thì tuần mới không sinh ca cố định nào: độ phủ báo trống mọi ca ngày thường và mọi CS
     thiếu xa 29h;
   - đặt **danh sách được phép** cho Đêm (thêm). Để trống là ai cũng đăng kí được (sai AC-6);
   - tắt các khung ca cũ mã `SAE-*` để tuần mới không sinh ca từ chúng.
5. Chọn ngày chuyển: đăng kí chỉ mở cho tuần sau, nên các ca cuối tuần của tuần đang chạy do quản lý
   gán ở Lịch ca › Gán CS (hoặc CS bấm Nhận thay ở tab Đơn từ, xem dưới).
6. Review → **Đồng bộ ngay** một lần để đọc review cũ từ Crisp; sau đó cron tự đồng bộ.

### 4.5 Những gì nên báo team

- Mục **CS Shift** trên sidebar hiện với **mọi** thành viên workspace: SDK không ẩn được mục menu
  theo người. Ai không có dòng thành viên CS Shift mở vào chỉ thấy màn "Không có quyền".
- Ghế bắt buộc còn trống của tuần đang chạy hiện trong "Ca team đang cần người thay" (tab Đơn từ);
  CS bấm Nhận thay là nhận cả ghế qua đường duyệt thường (vướng quy tắc như trực 8h liền thì chờ
  duyệt). "Nhắc team nhận ca" của tuần đang chạy dẫn thẳng tới tab đó.
- Ca đã bắt đầu mà chưa check-in vẫn xin nghỉ được ("Không vào được ca này"): ca bị huỷ ngay, tính
  huỷ sát giờ (0h), quản lý được báo.
- Đơn xin nghỉ chưa duyệt khi tới giờ ca: ca vẫn thuộc người xin, quản lý nhận tin nhắc duyệt thay
  vì ca bị đánh Trống.
- Giờ công ca lễ tính theo bảng Ngày lễ lúc tổng hợp; sửa ngày lễ cũng cập nhật hệ số của các ca
  ngày đó (trừ tháng đã khoá).
- Tổng hợp tháng chỉ xác nhận / khiếu nại được sau khi tháng kết thúc.

Ca cũ có `startsAt` / `endsAt` trống (tạo trước bản này) bị bỏ qua ở cron, độ phủ ca và phản hồi
Crisp; chúng vẫn hiện trong record index.

## 5. Kiểm tra sau deploy

```bash
yarn twenty dev:function:logs --remote prod
yarn twenty dev:function:exec -n cs-shift-crisp-sync --remote prod
```

`cs-shift-crisp-sync` idempotent, chạy tay an toàn; kết quả phải là `success: true` kèm số tin đã
đọc (`messages`). Cron của app chạy nhờ job `cron:trigger:start-cron-trigger` của server (đăng kí
bởi `cron:register:all`): trong vòng 2 phút `dev:function:logs` phải có một lần chạy
`cs-shift-minute-tick`. `dev:function:exec`
cần remote đăng nhập bằng user; API key không đủ quyền. Tên function **không phải tên file**: xem
`name` trong từng file dưới `src/logic-functions/`.

Trên UI, sidebar có mục **CS Shift**. Admin / Quản lý thấy các tab Lịch ca · Chấm công · Phản hồi
Crisp · Đơn từ · Review · Tổng hợp tháng · Cài đặt; CS thấy Ca của tôi · Đăng kí ca · Lịch team ·
Chấm công (chỉ xem) · Phản hồi Crisp · Review · Đơn từ · Tổng hợp tháng (dòng của mình).

## 6. Gỡ

```bash
yarn twenty app:uninstall --remote prod
```

Xoá luôn mọi object và dữ liệu của app (ca, chấm công, đơn, bảng công tháng, lượt chờ Crisp, review,
thông báo, activity log) cùng field app thêm vào `workspaceMember`. **Export bảng công trước** nếu
cần giữ lịch sử chấm công — đây là dữ liệu tính lương.
