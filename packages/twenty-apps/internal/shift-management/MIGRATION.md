# Migration: shift từ standard object sang app

Tài liệu này chỉ nói phần riêng của Shift Management. **Thứ tự tổng thể, lý do không dùng
dump/restore, và quy trình 7 bước nằm ở `../CUTOVER.md`** — đọc file đó trước, file này không lặp
lại.

Shift không chia sẻ object nào với `task-manager` hay `merchant-email-campaigns`, nhưng **phụ thuộc
`customer-support`**: role runtime đọc `crispConversation` / `crispMessage` (kể cả field
`crispMessage.isAutomated` của nhánh này). `apply` lại `customer-support` từ cùng commit trước, rồi
mới tới shift; ngoài điều đó cài lúc nào trong cửa sổ bảo trì cũng được.


## Hai bước chung dễ bị bỏ sót

Cả hai nằm trong `packages/twenty-apps/internal/CUTOVER.md`; ghi lại đây vì bỏ qua chúng thì
`apply` của shift hỏng dù nguyên nhân không nằm ở shift.

**Bước 2b — tính lại universalIdentifier dẫn xuất.** `id`, `createdAt`, `updatedAt`, `deletedAt`,
`position`, `createdBy`, `updatedBy`, `searchVector` và relation hệ thống có UID sinh bằng
`v5(\`fieldMetadata:${objectUid}:${name}\`, applicationUniversalIdentifier)`, với application UID
làm namespace. Re-parent đổi namespace nên phải chạy:

```bash
node packages/twenty-apps/internal/rewrite-derived-identifiers.mjs --apply
```

Trong lần diễn tập, 24 field của shift nằm trong số 106 field phải viết lại.

**Bước 3b — gỡ liên kết chéo mồ côi.** Chín field của twenty-standard
(`attachment.targetIssue`, `timelineActivity.targetMerchant`, …) trỏ sang object đã thuộc app.
Chúng làm metadata graph không hợp lệ, và **sync xác thực toàn bộ graph của workspace**, nên
`apply` của shift dừng với `Field Metadata of type RELATION or MORPH_RELATION with id … has no
relation target object metadata` — dù shift không liên quan gì tới attachment. Chạy
`task-manager/scripts/04-preserve-cross-object-links.sql` rồi xoá chín field đó theo hướng dẫn ở
CUTOVER.md bước 3b.

## Cái gì được chuyển

| Loại | Chi tiết |
| --- | --- |
| Object | `shift`, `shiftTemplate`, `specialDay` |
| Bảng vật lý | `shift` → `_shift`, `shiftTemplate` → `_shiftTemplate`, `specialDay` → `_specialDay` |
| Field | Toàn bộ field của ba object (gồm cả field hệ thống: `id`, `createdAt`, `position`, `searchVector`…) **cộng** field `shifts` app này thêm lên standard object `workspaceMember` |
| Index | 6 index: `shift.date`, `shift.memberId`, `shift.shiftTemplateId`, `shiftTemplate.code`, `shiftTemplate.isActive`, `specialDay.(kind, isActive)` |
| View | 3 INDEX view: `All Shifts`, `All Shift Templates`, `All Special Days`, cùng view field của chúng |

Standard object duy nhất app này đụng vào là `workspaceMember`, và chỉ thêm một field quan hệ.

## Vì sao universalIdentifier trong `src/constants/universal-identifiers.ts` là giá trị của fork

Danh tính metadata là `(workspaceId, universalIdentifier)`; `applicationId` không nằm trong khoá.
Vì thế mọi identifier của object / field / index / view / view field trong file đó **không phải giá
trị mới** — chúng là đúng giá trị bản fork đã ship khi ba object còn là standard
(`standard-object.constant.ts`, `standard-object-fields.constant.ts` trên nhánh
`task-manager-sae-backup`), và identifier của view được tính lại từ đúng scheme tất định của fork
(`getSystemViewUniversalIdentifier` / `getSystemViewFieldUniversalIdentifier` seed bằng
universalIdentifier của twenty-standard application) rồi đóng băng lại trong file.

Nhờ vậy `twenty apply` ở bước 5 thấy metadata đã tồn tại và thuộc về mình → sinh UPDATE/no-op.
**Đổi bất kỳ giá trị nào trong nhóm đó sẽ biến cutover thành rebuild:** apply tạo object mới, bảng
mới rỗng, và `_shift` cũ thành bảng mồ côi.

Ba nhóm identifier trong file đó **là giá trị mới** và không tham gia re-parent:

- `SHIFT_*_INDEX_FIELD_UID` — `core."indexFieldMetadata"` không có cột `universalIdentifier` lẫn
  `applicationId`; đây chỉ là id ở tầng SDK.
- Nav item, page layout, page layout tab, page layout widget, front component — bản fork không có
  dòng nào trong DB cho những thứ này (4 trang shift là React route hardcode). `apply` tạo mới.
- Logic function và role của app — hoàn toàn mới.

## Script

Chạy theo đúng thứ tự, khớp với bước 0 → 3 của `CUTOVER.md`:

```bash
export DATABASE_URL=...
SCHEMA=workspace_xxxxxxxx      # schema của workspace
WORKSPACE_ID=...               # uuid của workspace

psql "$DATABASE_URL" -v schema="$SCHEMA" -f scripts/00-row-counts.sql | tee before.txt
psql "$DATABASE_URL" -v workspace_id="$WORKSPACE_ID" -f scripts/01-create-applications.sql
psql "$DATABASE_URL" -v workspace_id="$WORKSPACE_ID" --single-transaction \
     -f scripts/02-reparent-metadata.sql
psql "$DATABASE_URL" -v schema="$SCHEMA" --single-transaction -f scripts/03-rename-tables.sql
```

`02` và `03` chạy trong một transaction: re-parent nửa chừng để lại object thuộc app nhưng field
vẫn thuộc standard, và standard sync ở bước 4 sẽ xoá đúng những field còn sót đó.

Nhiều workspace thì lặp `01`–`03` cho từng workspace (mỗi workspace có dòng `application` riêng —
unique index là `("universalIdentifier", "workspaceId")`).

`00` chạy lại sau bước 4 và sau bước 5, đối chiếu với `before.txt`. Ba lần phải ra cùng số dòng.

## Điểm riêng của shift cần để ý

**`navigationMenuItem` cố ý không re-parent.** Mục sidebar của bản fork thuộc twenty-standard
application và không còn trong manifest của nó, nên standard sync ở bước 4 sẽ xoá. Đó là kết quả
mong muốn: app khai báo bộ nav item riêng và `apply` tạo lại. Xoá nav item không đụng tới `view` nó
trỏ vào — khoá ngoại đi một chiều.

**Sidebar trống giữa bước 4 và bước 5.** Sau khi deploy server mới nhưng trước khi `apply`, mục
Shifts biến mất khỏi sidebar. Dữ liệu vẫn nguyên trong `_shift`; đừng hoảng và đừng rollback vì
triệu chứng này. Kiểm tra bằng `00-row-counts.sql` (phần "sau khi đổi tên bảng").

**Bước 6 của `CUTOVER.md` là bắt buộc với shift, không phải tuỳ chọn.** Xem `DEPLOY.md` mục 4.1:
bản fork chặn IDOR bằng query hook `shift.findMany` / `shift.findOne`; app không cài được query
hook nên việc đó chuyển vào route, và route chỉ là đường duy nhất khi member **không còn** quyền
đọc/ghi thẳng các object của app.

## Điều không giữ được nguyên vẹn

Ghi ở đây để không ai bất ngờ sau golive.

1. **Đăng kí ca không còn nguyên tử giữa các request.** App không có transaction và không có raw
   SQL. Bản fork kiểm tra trùng và kiểm tra slot `HOLIDAY_OT` độc quyền bên trong pre-query hook,
   cùng transaction với INSERT. Route `/cs-shift/registration/save` và `/cs-shift/schedule/assign`
   đọc một lần rồi ghi, không kiểm lại sau khi ghi; `/cs-shift/requests/claim` kiểm lại sau khi ghi
   (đơn lưu trước thắng). Khung trùng còn lại chỉ vài trăm mili-giây, và quản lý thấy ngay trên Lịch
   ca vì cả hai tên cùng hiện trên một ô. Chấp nhận thay vì dựng khoá phân tán.

2. **Vai trò đọc từ `shiftMember.memberRole` thay vì cờ role.** Bản fork gọi `shouldBypassAppScope` để
   đọc `canUpdateAllObjectRecords`. App không đọc được cờ role: vai trò Admin / Quản lý / CS nằm ở
   object `shiftMember`. Admin workspace (permission flag `WORKSPACE_MEMBERS`) không có dòng nào thì
   là Admin; có dòng đang hoạt động thì role trên dòng đó thắng. **Sau cutover phải thêm dòng
   `shiftMember` cho mọi CS và quản lý**, nếu không họ bị 403. Xem `DEPLOY.md` mục 4.4.

3. **`shift.updateMany` không còn được chặn ở tầng resolver, mà biến mất.** Bản fork có hook chặn
   bulk update của member. App không có route bulk nào, nên đường đó không tồn tại — chặt hơn bản
   cũ, nhưng cũng nghĩa là quản lý muốn sửa hàng loạt phải dùng record index của host (chỉ Admin
   workspace có quyền sau bước 6).

4. **Không còn `upsert` để phải từ chối.** Bản fork phải chặn `upsert` vì nó là đường ghi đè ca của
   người khác. Route `/cs-shift/registration/save` không nhận id ca từ client, nên create luôn là
   INSERT thuần.

5. **Post-hook recompute chạy trong route, không chạy trên mọi `shift.updateOne`.** Bản fork
   recompute sau mọi update, kể cả update từ record index của host. App chỉ tính lại giờ công trong
   route: `/cs-shift/attendance/edit`, `/cs-shift/attendance/add-manual` và lúc duyệt chấm công bù
   (`/cs-shift/requests/decide`). Sửa `checkInAt` trực tiếp trên grid `All Shifts` sẽ **không** tính
   lại `workingMinutes`; sửa qua màn Chấm công thì có.

6. **Query hook đọc (`findMany` / `findOne`) không có bản thay thế ở tầng GraphQL.** Thay thế duy
   nhất là bước 6 của `CUTOVER.md`. Đây là lý do bước đó không được bỏ qua.

## Rollback

Trước bước 4, đảo ngược đúng ba script:

```sql
ALTER TABLE "<schema>"."_shift" RENAME TO "shift";
ALTER TABLE "<schema>"."_shiftTemplate" RENAME TO "shiftTemplate";
ALTER TABLE "<schema>"."_specialDay" RENAME TO "specialDay";

-- applicationId về twenty-standard application của workspace
UPDATE core."objectMetadata" SET "applicationId" = '<twenty_standard_application_id>' WHERE ...;
-- ... lặp cho 7 bảng còn lại trong 02-reparent-metadata.sql

DELETE FROM core."application"
WHERE "universalIdentifier" = 'f933e505-1fbd-425d-8906-5a9d2e3c73a8';
```

rồi deploy lại nhánh fork.

**Thứ tự trong khối trên là bắt buộc.** `SyncableEntity.application` khai báo
`onDelete: 'CASCADE'`, nên xoá dòng `application` khi metadata vẫn còn trỏ vào nó sẽ **xoá luôn
toàn bộ objectMetadata / fieldMetadata / view của shift**, và mất metadata thì bảng `_shift` thành
mồ côi. Re-parent về standard trước, xoá application sau cùng.

Từ bước 4 trở đi, rollback là khôi phục dump của bước 0 — xem `CUTOVER.md`.
