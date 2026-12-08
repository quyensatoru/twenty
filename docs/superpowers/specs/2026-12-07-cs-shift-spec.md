# CS Shift spec (copy of CRM-12)

Source: https://workspace.mida-app.io/page/3268d987-c8f1-43f6-b9c4-a4c5125a7834#issue-2060dd91-e630-4143-bef0-61a76a6a8174 (copied 2026-12-07). Design canvas: https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D

Decision 2026-12-07: section 8 reviews are read from the Shopify review emails already synced from Crisp (`crispMessage`), not from an App Store API or scraping; no country field.


**Design:** [Toàn bộ canvas CS Shift](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D)
**Design:** [Spec: phân quyền, vòng đời ca, thông báo, dữ liệu](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-Spec)
**Design:** [M6 · Cài đặt ca & quy tắc](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-CaiDat)
**Design:** [C2 · Đăng kí ca tuần sau (CS)](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-DangKi)
**Design:** [M1 · Lịch ca tuần (Quản lý)](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-Main)
**Design:** [C1 · Ca của tôi: check-in / check-out](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-CaCuaToi)
**Design:** [M2 · Chấm công + duyệt chấm công bù](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-ChamCong)
**Design:** [C3 · Xin nghỉ / nhờ người thay (CS)](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-XinNghi)
**Design:** [M3 · Đơn từ (Quản lý)](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-DonTu)
**Design:** [M7 · Tốc độ phản hồi Crisp theo ca](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-PhanHoi)
**Design:** [M4 · Review từ App Store](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-Review)
**Design:** [M5 · Tổng hợp tháng](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-TongHop)
**Design:** [Spec: bảng thông báo](https://claude.ai/artifact/R41d5CWzN8HmikcZTda42D#artboard-Spec)

## 1. Bối cảnh
CS đang đăng kí ca trên Google Sheet "SAE - CS - Đăng ký ca làm việc" và check-in/out bằng lệnh `!shift` trên Mattermost. Quản lý không biết tuần sau đã phủ đủ ca chưa, ai quên check-in/out, ai vào muộn, ai trả lời khách chậm. Task này đưa toàn bộ lên CRM thành module **CS Shift**. Team CS là 1 team chung, mỗi ca trực cho cả 4 app (MIDA Heatmap, MIDA Fraud, BLOY Loyalty, BLOY Subscription): lịch ca, chấm công, đơn từ, bảng công là của cả team, không tách theo app. Chỉ tốc độ trả lời Crisp và review có thêm cột / bộ lọc app để xem theo từng app.

**How it works:**
1. Admin cài khung ca, quy tắc, ngày lễ, thành viên cho team CS.
2. CS đăng kí ca tuần sau trước hạn CN 23:59; ca cố định T2–T6 đã có sẵn.
3. Tới ca, CS check-in / check-out trên CRM (hoặc lệnh Mattermost trong giai đoạn chuyển).
4. Hệ thống tự đánh dấu muộn, quên check-out, vắng; CS gửi đơn khi cần nghỉ hoặc chấm công bù; quản lý duyệt.
5. Hệ thống đo tốc độ trả lời Crisp trên cả 4 app theo ca, và đồng bộ review App Store của cả 4 app để xem.
6. Đầu tháng, hệ thống tổng hợp bảng công; quản lý khoá, CS xác nhận, xuất cho kế toán.

## 2. Chung: điều hướng, phân quyền, dữ liệu, chuyển đổi
### 2.1 Điều hướng
Module **CS Shift** dùng chung cho cả team CS, không có ô chọn app. Màn Phản hồi Crisp và Review có bộ lọc app (Tất cả · MIDA Heatmap · MIDA Fraud · BLOY Loyalty · BLOY Subscription). Tab theo vai trò:
| Vai trò | Tab |
|---|---|
| Quản lý / Admin | Lịch ca · Chấm công · Phản hồi Crisp · Đơn từ · Review · Tổng hợp tháng · Cài đặt |
| CS | Ca của tôi · Đăng kí ca · Lịch team · Phản hồi Crisp · Review · Đơn từ |

### 2.2 Phân quyền
| Việc | Admin | Quản lý | CS |
|---|---|---|---|
| Xem lịch ca cả team | Có | Có | Có |
| Đăng kí / sửa đăng kí của mình | Có | Có | Ca cuối tuần: có, tới hạn CN 23:59. Ca cố định T2–T6: không, dùng đơn |
| Đăng kí ca đêm thêm 00–05 | Gán được | Gán được | Chỉ CS có trong danh sách của khung ca |
| Gán ca, sửa lịch người khác, thêm ca OT | Có | Có | Không |
| Nhận ca trống, nhận thay | Có | Có | Có |
| Check-in / check-out | — | — | Ca của mình |
| Xem chấm công, phản hồi Crisp | Cả team | Cả team | Cả team, chỉ xem |
| Sửa giờ chấm công, bỏ qua lần rep chậm | Có | Có | Không |
| Duyệt đơn | Có | Có | Không |
| Review App Store | Xem | Xem | Xem |
| Tổng hợp tháng | Khoá, mở khoá, xuất | Khoá, mở khoá, xuất | Dòng của mình: xác nhận / khiếu nại |
| Cài đặt | Sửa | Chỉ xem | Không |

Quyền kiểm ở API cho cả route đọc và ghi, không chỉ ẩn nút trên giao diện. Mọi thao tác thay đổi ghi activity log: ai, lúc nào, giá trị cũ → mới.

### 2.3 Dữ liệu
| Object | Field chính |
|---|---|
| ShiftTemplate (Khung ca) | loại (T2–T6 / T7–CN / OT), tên, giờ bắt đầu–kết thúc, số giờ, mã ca, số CS mỗi ca, CS cố định, bắt buộc / tự do, danh sách CS được đăng kí (trống = ai cũng được), giờ tối thiểu – tối đa mỗi lần đăng kí |
| ShiftWeek | tuần, hạn nộp, trạng thái (mở / khoá), CS đã nộp |
| ShiftAssignment (Phân ca) | ngày, khung ca, CS, giờ bắt đầu–kết thúc của đoạn (một ca tách được nhiều đoạn), số giờ, nguồn (cố định / tự đăng kí / nhận thay / OT), hệ số lễ, trạng thái (hiệu lực / đã huỷ), người huỷ, lúc huỷ, giờ cũ → mới, huỷ qua đơn hay không, huỷ sát giờ |
| Attendance (Chấm công) | phân ca, check-in, check-out, nguồn (CRM / Mattermost), trạng thái, phút muộn, giờ tính công, ghi chú bàn giao, người sửa |
| ShiftRequest (Đơn từ) | loại (nghỉ / đổi ca / chấm công bù / nhận ca), người gửi, ca, người thay, khung người thay làm, giờ đề nghị, lý do, trạng thái, người duyệt, lúc duyệt |
| CrispResponseWait (Lượt chờ phản hồi) | app (website Crisp), conversation Crisp, store, lúc khách nhắn, lúc người trả lời, số phút chờ, phân ca được tính, mức (đạt / chậm / quá chậm), người bỏ qua + lý do |
| AppReview | app, id review trên App Store, store, quốc gia, số sao, nội dung, thời gian |
| Holiday | ngày, tên, hệ số (1.5 / 2) |
| MonthlyTimesheet | tháng, CS, số ca, giờ thường, giờ lễ ×1.5, ×2, giờ quy đổi, muộn, quên check-in/out, huỷ sát giờ, rep chậm, rep quá chậm, xác nhận / khiếu nại |

Mọi object có company. Chỉ CrispResponseWait và AppReview có thêm app để lọc; giờ công, ca, đơn từ không tách theo app.

### 2.4 Chuyển từ sheet sang CRM
1. Nhập bảng mã ca, ngày lễ, CS cố định từ tab "Thông tin" của sheet.
2. Nhập 4 tuần gần nhất từ tab "Đăng kí ca" và "Tổng hợp tháng" để đối chiếu.
3. Chạy song song 2 tuần: lệnh `!shift checkin [mã ca]` / `!shift checkout [mã ca]` trên Mattermost vẫn chạy và ghi thẳng vào CRM.
4. Khoá sheet ở chế độ chỉ xem, tắt hệ thống SM cũ.

### 2.5 Giờ và tích hợp
- **Múi giờ:** mọi mốc giờ (ca, hạn nộp, nhắc, ngưỡng muộn, lượt chờ Crisp, tổng hợp tháng) tính theo giờ Việt Nam (GMT+7). Ca qua nửa đêm thuộc ngày của giờ bắt đầu ca.
- **Crisp:** dùng REST API của Crisp; đọc cả 4 website Crisp (mỗi app 1 website), gộp chung để tính theo ca. Website ID và token do quản lý cấp riêng cho dev, không lưu trong task. Cần đọc được tin nhắn (người gửi, thời điểm, loại tin), assign của conversation và danh sách operator.
- **Mattermost:** 1 tài khoản bot gửi tin vào group CTV và tin riêng cho từng CS, đồng thời nhận lệnh `!shift`. Token bot do quản lý cấp riêng.
- **Review App Store:** lấy review của cả 4 app. Kiểm tra Shopify Partner API có trả review không; nếu không, đọc trang review công khai của từng listing trên apps.shopify.com theo handle (4 handle cài ở Cài đặt › Kết nối).
- **Vai trò ban đầu:** Admin đầu tiên của CS Shift do quản trị workspace gán; sau đó Admin tự thêm Quản lý và CS ở Cài đặt › Thành viên.

## 3. Cài đặt khung ca, quy tắc, ngày lễ, thành viên
Màn Cài đặt của team CS, chỉ Admin sửa. Mọi con số trong các mục khác (giờ tối thiểu, hạn nộp, ngưỡng muộn, ngưỡng rep chậm) đọc từ đây, không viết cứng trong code.

### 3.1 Khung ca & mã ca (giá trị khởi tạo)
| Loại | Ca | Giờ | Số giờ | Mã ca | Số CS / ca |
|---|---|---|---|---|---|
| T2–T6 | Đêm | 00:00–05:00 | 5 | TC-TT-D | 1 |
| T2–T6 | Đêm (thêm) | 00:00–05:00 | 2–4 | TC-TT-D | 0–1, chỉ CS trong danh sách |
| T2–T6 | Sáng sớm | 05:00–09:00 | 4 | TC-TT-SS | 1 |
| T2–T6 | Sáng | 09:00–14:00 | 5 | TC-TT-TR | 1 |
| T2–T6 | Chiều | 14:00–19:00 | 5 | TC-TT-C | 1 |
| T2–T6 | Tối | 19:00–24:00 | 5 | TC-TT-T | 2 |
| T7–CN | Đêm / Sáng sớm / Sáng / Chiều / Tối / Tối muộn | 00–04 / 04–08 / 08–12 / 12–16 / 16–20 / 20–24 | 4 | TC-CT-D, TC-CT-SS, TC-CT-S, TC-CT-C, TC-CT-T, TC-CT-TM | 1 |
| OT lễ, Tết | 8 khung 3 giờ | 00–03 … 21–24 | 3 | TC-OT-0/3 … TC-OT-21/24 | — |

Ca T2–T6 có trường **CS cố định**. Mã ca giữ như hệ thống SM để lệnh Mattermost dùng được.

### 3.2 Quy tắc (giá trị mặc định)
| Quy tắc | Mặc định |
|---|---|
| Giờ tối thiểu mỗi tuần | 29 giờ |
| Số ca tối thiểu T2–T6 | 5 |
| Số ca cuối tuần mỗi CS | 1–3 |
| Hạn đăng kí tuần sau | Chủ nhật 23:59 |
| Nhắc CS chưa nộp | Chủ nhật 20:00 |
| Mở nút check-in trước giờ ca | 15 phút |
| Tính vào muộn sau | 5 phút |
| Báo quản lý khi chưa check-in sau | 10 phút |
| Tự đóng ca khi chưa check-out sau | 60 phút |
| Tự duyệt khi nhận ca trống hợp lệ | Bật |
| Bắt buộc xác nhận đã note conversation khi check-out | Bật |
| Huỷ sát giờ nếu trước ca dưới | 48 giờ |
| Báo quản lý khi ca đã đăng kí bị huỷ | Bật |
| Người thay làm một phần ca | Tối thiểu 2 giờ, tối đa cả ca |
| Rep chậm khi khách chờ quá | 5 phút |
| Rep quá chậm khi khách chờ quá | 20 phút |

### 3.3 Ngày lễ
Bảng Ngày · Tên · Hệ số (1.5 hoặc 2). Khởi tạo: 01/09/2026 ×1.5, 02/09/2026 ×2, 24/11/2026 ×2, 01/01/2027 ×2.

### 3.4 Thành viên & quyền
Bảng Thành viên · Vai trò (CS) · Tên trên Crisp · Liên kết Mattermost · Ca cố định. Mỗi CS trực cho cả 4 app; tên trên Crisp dùng chung cho 4 website.

### 3.5 Kết nối
Thẻ trạng thái cho Shopify App Store (4 listing), Crisp (4 website), Mattermost (thông báo, lệnh `!shift`).

## 4. Đăng kí ca tuần sau và lịch ca tuần
Thay tab Đăng kí ca của sheet. CS đăng kí tuần sau trên CRM; quản lý thấy độ phủ ca, giờ từng CS, ai chưa nộp, ca nào bị huỷ.

**How it works:**
1. Tuần sau tự mở đăng kí; ca cố định T2–T6 tự tạo theo CS cố định của khung ca.
2. CS nhận ca cuối tuần còn trống; CS trong danh sách khung Đêm thêm chọn số giờ 2–4h mỗi đêm.
3. Form kiểm quy tắc ngay khi chọn; đủ điều kiện mới nộp được. Sửa được tới hạn CN 23:59.
4. Quản lý xem Lịch ca tuần, nhắc người chưa nộp, gán CS vào ca trống.

### 4.1 Đăng kí ca (CS)
- Khối **Ca cố định T2–T6**: 5 ô hiện giờ và khung giờ, khoá, nhãn **Cố định, không sửa được**, link **Cần nghỉ? Gửi đơn xin nghỉ / nhờ người thay**.
- Khối **Đăng kí thêm · Đêm 00:00 – 05:00**: chỉ hiện với CS có trong danh sách của khung ca; mỗi đêm chọn 2h, 3h hoặc 4h.
- Khối **Cuối tuần**: lưới 6 khung × 2 ngày. Ô của người khác hiện tên; ô trống viền đỏ nét đứt nút **+ Nhận ca này**; ô của mình nền xanh, bấm lại để bỏ.
- Cột phải: tổng giờ / tối thiểu 29h, tách theo ca cố định, đêm thêm, cuối tuần; 3 quy tắc tick xanh hoặc đỏ: đủ 29h, đủ 5 ca T2–T6, cuối tuần 1–3 ca; nút **Cập nhật đăng kí** (lần đầu: **Gửi đăng kí**).
- Bỏ ca cuối tuần đã lưu: hiện cảnh báo đỏ "Bạn đang bỏ ca cuối tuần đã đăng kí. Khi cập nhật, ca thành trống và quản lý nhận thông báo ngay."
- Trạng thái đầu trang: **Đã nộp [ngày] · sửa được tới CN [ngày] 23:59** hoặc **Chưa nộp**.

### 4.2 Lịch ca tuần (Quản lý)
- Chọn tuần, nút **Tuần này**, xem Tuần / Tháng, lọc CS, nút **Thêm ca OT**, **Xem đăng kí tuần [n]**.
- 4 thẻ: Độ phủ ca (đã có người / tổng chỗ bắt buộc), Đang trực, Sự cố chấm công tuần này, Đăng kí tuần sau (CS đã nộp / tổng, hạn).
- Banner đỏ **Huỷ sát giờ** cho mỗi lần huỷ, tới khi quản lý bấm **Đã xem**; banner cam liệt kê ca bắt buộc còn trống với nút **Gán CS**, **Nhắc team nhận ca**.
- Bảng T2–T6 và bảng T7–CN: mỗi ô có tên CS, số giờ, trạng thái (Đúng giờ, Muộn n', Quên checkout, Đang trực, Sắp tới, Trống). Cột hôm nay tô nền.
- Cột phải: giờ đăng kí tuần này của từng CS với vạch 29h; danh sách CS chưa nộp tuần sau và nút **Nhắc qua Mattermost**.
- CS xem tab **Lịch team** cùng màn này ở chế độ chỉ xem.

### 4.3 Huỷ ca đã đăng kí
- Mọi thay đổi làm phân ca đã lưu mất giờ mà không qua đơn đều báo quản lý ngay: bỏ ca cuối tuần, bỏ hoặc giảm giờ đêm thêm, bỏ đoạn đã nhận thay. Bản nháp chưa lưu lần nào thì không tính.
- Còn dưới 48 giờ tới ca: gắn **Huỷ sát giờ**, báo thêm group CTV kèm nút Nhận thay, đếm vào Tổng hợp tháng. Ca đó không được tính công, không trừ hay phạt gì thêm.
- Phân ca bị huỷ không xoá cứng: trạng thái Đã huỷ, người huỷ, lúc huỷ, giờ cũ → mới.

## 5. Check-in, check-out và chấm công
Thay lệnh `!shift` và hệ thống SM. CS check-in / check-out trên CRM; hệ thống tự đánh dấu muộn, quên check-out, vắng; quản lý xem và sửa bản ghi.

**How it works:**
1. Từ 15 phút trước ca, màn Ca của tôi mở nút **Check-in**.
2. Trong ca: hiện thời gian đã trực, thanh tiến độ ca, nút **Check-out**.
3. Bấm Check-out: hiện conversation Crisp còn mở của CS trong ca, ô tick bắt buộc đã note vào Crisp, ô ghi chú bàn giao cho ca sau.
4. Quên check-out: hệ thống tự đóng sau 60 phút; CS gửi đơn chấm công bù; quản lý duyệt trong drawer bản ghi.

### 5.1 Ca của tôi (CS)
| Trạng thái | Hiển thị |
|---|---|
| Trước ca | Đếm ngược tới giờ vào, nút **Check-in** (mở từ 15 phút trước) |
| Đã tới giờ, chưa check-in | Banner cam **Bạn đang muộn n phút**, nút **Check-in ngay**, link **Không vào được ca này** |
| Đang trực | Thời gian đã trực, giờ vào, thời gian còn lại, nút **Check-out** |
| Check-out | Danh sách conversation còn mở (Đã note / Chưa note), ô tick bắt buộc, ô ghi chú bàn giao, nút **Xác nhận check-out** |
| Xong ca | **Đã check-out lúc hh:mm. Ca được tính n giờ.** |

Cột phải: giờ tuần này (đã làm / đăng kí, vạch 29h), ca sắp tới, lịch sử chấm công, link gửi chấm công bù và xin nghỉ. Thẻ bàn giao từ ca trước.

### 5.2 Quy tắc chấm công
- Check-in sau giờ vào quá 5 phút = Vào muộn, ghi số phút; không trừ giờ công.
- Giờ tính công = giờ của đoạn ca được phân (đoạn có thể là một phần ca khi nhận thay).
- Quá 60 phút sau hết ca chưa check-out: tự đóng, Quên check-out, giờ công tạm 0 tới khi duyệt chấm công bù.
- Hết ca không check-in: Vắng không báo, giờ công 0.
- Ca Tối có 2 CS: mỗi người check-in / check-out riêng.

### 5.3 Chấm công (Quản lý, CS xem)
- Dải **Đang trực** (CS, ca, giờ vào, muộn) và ca kế tiếp.
- Lọc: Tất cả · Vào muộn · Quên check-in/out · Vắng không báo · Đã sửa tay; lọc CS, ca.
- Bảng: Ngày · Ca (mã) · CS · Check-in · Check-out · Giờ tính công · Trạng thái · Nguồn (CRM / Mattermost). Nút **Xuất CSV**, **Thêm bản ghi tay** (chỉ quản lý).
- Drawer bản ghi: giờ vào / ra, giờ tự đóng, giờ công tạm, yêu cầu chấm công bù kèm giờ tin cuối trên Crisp, ghi chú quản lý, nút **Duyệt · ra hh:mm**, **Sửa giờ khác**, **Từ chối**, lịch sử của bản ghi.

### 5.4 Lệnh Mattermost
`!shift checkin [mã ca]` và `!shift checkout [mã ca]` ghi vào CRM như bấm nút, Nguồn = Mattermost. Chạy trong 2 tuần chuyển đổi.

## 6. Đơn xin nghỉ, nhận thay một phần ca, nhận ca trống
Thay việc nhắn leader và sửa ô trong sheet khi nghỉ / đổi ca. Mọi thay đổi ca đã chốt đi qua đơn để quản lý duyệt và có lịch sử.

**How it works:**
1. CS bấm **+ Tạo đơn**, chọn loại: **Xin nghỉ**, **Đổi ca**, **Chấm công bù**.
2. Xin nghỉ: chọn ca, lý do, người thay (**Mở cho cả team nhận** hoặc **Đã nhờ được người**). Ca thành Cần người thay.
3. CS khác bấm **Nhận thay**, chọn khung liền trong ca: bước 1 giờ, tối thiểu 2 giờ, tối đa cả ca. Đơn vào Chờ duyệt.
4. Quản lý duyệt: đoạn đã nhận đổi sang tên người thay; phần còn lại vẫn Cần người thay cho người khác nhận tiếp.

### 6.1 CS
- Trang **Đơn từ**: danh sách đơn của tôi (loại, ca, trạng thái), cột **Ca team đang cần người thay** với ô chọn khung làm thay, nút **Nhận thay [n]h**, thanh hiển thị phần đã có người / còn trống.
- Modal **Tạo đơn**: tab Xin nghỉ · Đổi ca · Chấm công bù. Xin nghỉ có ô ca (chỉ ca sắp tới của mình), lý do, chọn người thay, cảnh báo số giờ tuần sau khi nghỉ nếu dưới 29h.
- Chấm công bù: chọn ca, giờ vào / ra đề nghị, lý do.

### 6.2 Quản lý
- Tab Chờ duyệt / Đã xử lý / Tất cả, lọc theo loại.
- Thẻ đơn: loại, người gửi, lúc gửi, còn bao lâu tới ca, ca, lý do, người thay và khung họ làm, phần còn trống; nút **Từ chối**, **Duyệt đổi người** / **Duyệt**, **Sửa giờ** (chấm công bù).
- Cột phải **Ảnh hưởng tới lịch**: lịch trước / sau khi duyệt, cảnh báo trực liền nhiều giờ.

### 6.3 Quy tắc
- Giờ công, check-in / check-out, vào muộn tính theo đoạn của từng người.
- Nhận ca trống hợp lệ tự duyệt; vướng quy tắc (vượt 3 ca cuối tuần, trùng giờ, liền ca) thì vào Chờ duyệt.
- Huỷ qua đơn dùng thông báo của đơn, không gửi thêm thông báo huỷ ca.

## 7. Tốc độ trả lời Crisp theo ca
Quản lý cần biết CS nào trả lời khách chậm trên Crisp, và ca nào có dấu hiệu không trực. Đo trên conversation Crisp của cả 4 website app, gộp chung rồi gán theo ca CS.

**How it works:**
1. Đồng bộ tin nhắn Crisp mỗi 5 phút; tin khách đang chờ được kiểm mỗi phút.
2. Mỗi lần khách gửi tin chưa được trả lời tạo 1 lượt chờ; kết thúc khi người (operator) gửi tin trả lời.
3. Lượt chờ gán cho CS của ca tại lúc khách nhắn (theo phân ca, đã tính nhận thay một phần ca).
4. Phân mức: tới 5 phút là Đạt, quá 5 phút là Rep chậm, quá 20 phút là Rep quá chậm. Ngưỡng đọc từ Cài đặt.

### 7.1 Cách tính
- Khách gửi nhiều tin liền nhau trước khi có trả lời: tính 1 lượt, bắt đầu từ tin đầu tiên.
- Tin bot, tin tự động, note nội bộ không phải là trả lời.
- Tin đến trong một ca, hết ca đó vẫn chưa trả lời: vẫn tính cho ca đó, đồng hồ chạy tới khi có người trả lời.
- Ca có 2 CS: tính cho người được assign conversation; chưa assign thì tính cho cả 2.
- Tin đến khi không ai được phân ca: không tính cho ai, hiện ở mục Ngoài ca.
- Đối chiếu tên operator Crisp với thành viên qua trường Tên trên Crisp ở Cài đặt.

### 7.2 Màn Phản hồi Crisp (Quản lý; CS xem chỉ đọc)
- Đầu trang: chọn tuần, lọc app (Tất cả hoặc 1 app), giờ đồng bộ gần nhất, chú thích 3 mức màu (xanh Đạt, cam Rep chậm, đỏ Rep quá chậm).
- Banner đỏ khi đang có tin khách chờ: store, ca, CS, đã chờ bao lâu, nút **Mở trên Crisp**.
- 4 thẻ: Tin khách cần trả lời trong ca · Thời gian phản hồi (trung vị) và % trong 5 phút · Rep chậm (số, % tin) · Rep quá chậm (số, số ca có).
- Bảng **Theo CS** (Tuần / Tháng): CS · Số ca · Tin cần trả lời · Trung vị · Trong 5' (%) · Rep chậm · Rep quá chậm · thanh phân bố 3 màu.
- Lưới **Theo ca**: hàng khung giờ, cột ngày; mỗi ô có CS, số tin, số lần chậm. Ô đỏ có ít nhất 1 lượt quá 20 phút, ô cam khi rep chậm trên 10% số tin của ca, ô viền nét đứt cho Ngoài ca.
- Cột phải **Rep quá chậm tuần này**: CS, ca, app, store, giờ khách nhắn, giờ trả lời, thời gian chờ, nút **Mở conversation**, **Bỏ qua lần này** (chỉ quản lý, bắt buộc lý do). Link xem danh sách rep chậm.

### 7.3 Trên Ca của tôi (CS)
Thẻ **Phản hồi Crisp ca này**: tin khách đang chờ (store, số phút, nút **Mở Crisp**), số tin khách, rep chậm, rep quá chậm của ca hiện tại.

## 8. Review App Store (chỉ hiển thị)
Team CS và quản lý xem review mới của cả 4 app ngay trong CS Shift. Review chỉ để xem: không gắn cho CS, không tính vào bảng công.

- Đồng bộ review của 4 listing trên Shopify App Store mỗi 30 phút; lọc theo app; nút **Đồng bộ ngay**.
- Thẻ: Review mới trong tháng · Điểm trung bình trong tháng · Review 3★ trở xuống.
- Lọc: Tất cả · 5★ · 4★ · 3★ trở xuống; ô tìm theo store, nội dung; chọn tháng.
- Thẻ review: app, sao, store, quốc gia, thời gian, nội dung, nút **Xem trên App Store**. Review 3★ trở xuống viền đỏ, thêm nút **Tạo issue cho dev**.
- Cột phải: phân bố số review theo sao trong tháng.
- Review 3★ trở xuống: báo quản lý (xem mục Thông báo).

## 9. Tổng hợp tháng và xác nhận bảng công
Thay tab Tổng hợp tháng của sheet và bước CS tự báo tổng giờ cho PO cuối tháng. Hệ thống tự tính; CS chỉ bấm xác nhận.

**How it works:**
1. 00:00 ngày 1: hệ thống tổng hợp tháng trước.
2. Quản lý rà, khoá số liệu.
3. CS xác nhận hoặc khiếu nại dòng của mình (hạn ngày 3).
4. Quản lý xuất bảng công gửi PO / kế toán.

- Thanh 4 bước: Hệ thống tổng hợp · Quản lý rà & khoá · CS xác nhận (n/tổng, hạn) · Gửi PO / kế toán.
- Bảng: CS · Số ca · Giờ thường · Giờ lễ ×1.5 · Giờ lễ ×2 · Giờ quy đổi · Vào muộn (lần, phút) · Quên check-in/out · Huỷ sát giờ (lần, giờ) · Rep chậm >5' · Rep quá chậm >20' · CS xác nhận. Dòng Tổng.
- Giờ quy đổi = giờ thường + giờ lễ × 1.5 + giờ lễ × 2.
- Vào muộn không trừ giờ. Huỷ sát giờ: ca đó không tính công, không trừ gì thêm.
- Nút **Mở khoá**, **Xuất bảng công**. Thẻ khiếu nại có nút xử lý (cộng giờ và mở lại để CS xác nhận, trả lời). Thẻ danh sách CS chưa xác nhận.
- Bấm 1 dòng: xem chi tiết từng tuần, từng ca.

## 10. Thông báo Mattermost và chuông CRM
Gom mọi nhắc việc và cảnh báo của CS Shift vào một chỗ, gửi qua Mattermost (group CTV hoặc tin riêng) và chuông thông báo trong CRM. Giờ nhắc đọc từ Cài đặt.

| Khi nào | Gửi ai | Nội dung |
|---|---|---|
| CN 20:00 | CS chưa nộp đăng kí | Nhắc đăng kí tuần sau, link form |
| CN 23:59 (hết hạn) | Quản lý + group CTV | Ca còn trống, CS dưới 29h |
| T2 08:30 | Quản lý | Độ phủ tuần này; rep chậm, rep quá chậm tuần trước theo CS |
| 15 phút trước ca | CS của ca | Nhắc check-in, ghi chú bàn giao ca trước |
| 10 phút sau giờ vào, chưa check-in | CS + quản lý | Cảnh báo chưa vào ca |
| 5 phút trước hết ca | CS của ca | Nhắc note conversation tồn và check-out |
| 30 phút sau hết ca, chưa check-out | CS | Nhắc lần 2 |
| 60 phút sau hết ca | CS + quản lý | Ca tự đóng, Quên check-out |
| Có đơn mới / đơn được xử lý | Quản lý / người gửi | Loại đơn, ca, kết quả |
| Ca hoặc đoạn ca cần người thay | Group CTV | Ca, khung giờ còn trống, nút Nhận thay |
| Ca đã đăng kí bị huỷ không qua đơn (gửi ngay) | Quản lý; huỷ sát giờ thêm group CTV | CS, ca, ngày, số giờ trống, lúc đăng kí, lúc huỷ, còn bao lâu tới ca, nút Gán CS / Nhắc team nhận ca, nhãn đỏ khi huỷ sát giờ |
| Tin khách trong ca chờ quá 20 phút (gửi ngay) | CS của ca + quản lý | Store, giờ khách nhắn, đã chờ bao lâu, nút Mở trên Crisp |
| Review mới 3★ trở xuống | Quản lý | Số sao, store, nội dung |

Mỗi thông báo trên chuông CRM bấm vào mở đúng màn liên quan. Tin Mattermost gửi tới CS qua tài khoản đã liên kết ở Cài đặt › Thành viên.

## 11. Edge cases
| # | Tình huống | Hành vi |
|---|---|---|
| 1 | Cùng 1 store chat trên Crisp của 2 app trong 1 ca | Mỗi conversation là 1 lượt chờ riêng, đều tính cho CS của ca |
| 2 | Lệnh Mattermost có mã ca không thuộc ca nào của CS hôm đó | Bot trả lời lỗi, không tạo bản ghi chấm công |
| 3 | CS rời team CS giữa tuần | Phân ca tương lai chuyển thành Trống và báo quản lý; dữ liệu cũ giữ nguyên |
| 4 | Sửa giờ khung ca khi tuần hiện tại đã có phân ca | Chỉ áp dụng cho tuần chưa mở đăng kí; tuần đang chạy giữ nguyên |
| 5 | Xoá khung ca đang có phân ca tương lai | Không cho xoá, báo số phân ca đang dùng |
| 6 | Thành viên chưa có tên Crisp | Hiện cảnh báo trên dòng thành viên; lượt chờ chỉ tính theo ca |
| 7 | Quản lý tự sửa ca của CS | Không báo cho chính quản lý, chỉ ghi log |
| 8 | Tuần có ngày lễ | Ô ngày lễ hiện hệ số (×1.5 / ×2) ở đầu cột |
| 9 | CS chưa nộp nhưng có ca cố định | Ca cố định vẫn tính vào độ phủ; CS vẫn nằm trong danh sách chưa nộp |
| 10 | Check-in 2 lần cùng ca (CRM rồi Mattermost) | Giữ lần đầu, lần sau báo đã check-in |
| 11 | Ca qua nửa đêm (Đêm 00–05 bắt đầu 23:59 hôm trước) | Check-in từ 23:45 được tính cho ca 00:00 hôm sau |
| 12 | Check-out sớm hơn giờ kết thúc quá 10 phút | Cho check-out, giờ công tính tới giờ check-out thực tế |
| 13 | Người được nhờ (Đã nhờ được người) không đồng ý | Đơn quay về Mở cho cả team nhận |
| 14 | Người xin nghỉ huỷ đơn khi đã có người nhận | Người nhận được báo; đoạn đã nhận trả lại người xin nghỉ |
| 15 | Hai người nhận chồng giờ trên cùng ca | Người lưu sau bị từ chối, thấy khung còn trống mới |
| 16 | Crisp không trả dữ liệu trong 1 lần đồng bộ | Giữ số cũ, hiện giờ đồng bộ gần nhất; lần sau lấy bù khoảng bị thiếu |
| 17 | Khách nhắn rồi tự đóng conversation | Lượt chờ kết thúc lúc đóng, không tính chậm |
| 18 | Operator trên Crisp chưa gắn với thành viên nào | Lượt chờ vẫn tính theo ca; trả lời của operator đó vẫn kết thúc lượt chờ |
| 19 | Review bị xoá trên App Store | Ẩn khỏi danh sách, giữ bản ghi |
| 20 | Không lấy được dữ liệu App Store | Giữ danh sách cũ, hiện giờ đồng bộ thành công gần nhất |
| 21 | Đơn chấm công bù của tháng trước được duyệt sau khi khoá | Không cho duyệt tới khi mở khoá |
| 22 | CS quá hạn không xác nhận | Dòng hiện Chưa xác nhận; quản lý vẫn xuất được |
| 23 | CS chưa liên kết Mattermost | Chỉ gửi chuông CRM; Cài đặt hiện cảnh báo trên dòng thành viên |
| 24 | Mattermost lỗi khi gửi | Thử lại 1 lần; vẫn lỗi thì chỉ còn chuông CRM và ghi log lỗi |

## 12. Acceptance criteria
- **AC-1 — Chung · Phân quyền theo vai trò:** Khi một user workspace không có vai trò CS, Quản lý hay Admin trong CS Shift mở module hoặc gọi API của module, thì không thấy module trên menu và API trả về 403.
- **AC-2 — Chung · CS chỉ xem dữ liệu người khác:** Khi CS mở Chấm công hoặc Phản hồi Crisp của team và gọi API sửa giờ chấm công của CS khác, thì xem được số liệu cả team nhưng API sửa trả về 403, giao diện không có nút sửa.
- **AC-3 — Chung · Ghi activity log:** Khi quản lý sửa giờ check-out của một ca từ trống thành 24:00, thì activity log có 1 dòng ghi người sửa, thời điểm, giá trị cũ, giá trị mới.
- **AC-4 — Chung · Chạy song song lệnh Mattermost:** Khi CS gõ !shift checkin TC-TT-C trên Mattermost trong giờ ca Chiều của mình, thì bản ghi chấm công trên CRM có giờ check-in đó, cột Nguồn = Mattermost.
- **AC-5 — Chung · Nhập dữ liệu cũ:** Khi chạy bước nhập từ sheet Đăng kí ca, thì CRM có đủ bảng mã ca, ngày lễ, CS cố định và 4 tuần gần nhất; tổng giờ từng CS từng tuần khớp với sheet.
- **AC-6 — Cài đặt · Giới hạn người được đăng kí:** Khi khung Đêm thêm 00–05 có danh sách CS được đăng kí = 1 người, giờ 2–4h, thì chỉ người đó thấy hàng này khi đăng kí; API từ chối người khác và từ chối số giờ 1h hoặc 5h.
- **AC-7 — Đăng kí ca · Ca cố định khoá:** Khi CS có ca cố định Chiều 14–19 mở Đăng kí ca tuần 50 và gọi API đổi ngày T3 thành Nghỉ, thì 5 ô T2–T6 hiện 5h, khoá, không có ô chọn; API trả về 403.
- **AC-8 — Đăng kí ca · Nhận ca cuối tuần:** Khi CS bấm Nhận ca này ở ô T7 12/12 20:00–24:00 đang trống, thì ô đổi thành Ca của bạn, tổng giờ cộng 4h, CS khác thấy ô đã có người.
- **AC-9 — Đăng kí ca · Chặn nộp dưới 29 giờ:** Khi tổng giờ đăng kí là 28h, thì nút Cập nhật đăng kí bị khoá và hiện Thiếu 1h so với tối thiểu 29h.
- **AC-10 — Đăng kí ca · Báo huỷ ca đã đăng kí:** Khi CS bỏ ca T7 05/12 20:00–24:00 đã lưu từ 29/11, lúc 03/12 13:40, không qua đơn, thì quản lý nhận thông báo ngay; Lịch ca tuần có banner đỏ Huỷ sát giờ; ô ca hiện Trống — [tên CS] huỷ 03/12 13:40.
- **AC-11 — Đăng kí ca · Huỷ còn xa không đỏ:** Khi CS bỏ ca đã lưu còn 72 giờ tới giờ bắt đầu, thì quản lý vẫn được báo nhưng không gắn nhãn Huỷ sát giờ và không đếm vào Tổng hợp tháng.
- **AC-12 — Chấm công · Vào muộn:** Khi CS check-in ca 14:00 lúc 14:11, thì bản ghi có trạng thái Muộn 11 phút, giờ tính công vẫn là 5h khi check-out đúng giờ.
- **AC-13 — Chấm công · Bắt buộc note Crisp:** Khi CS bấm Check-out nhưng chưa tick Tôi đã note các conversation tồn đọng vào Crisp, thì nút Xác nhận check-out bị khoá.
- **AC-14 — Chấm công · Tự đóng ca:** Khi ca kết thúc 24:00 mà tới 01:00 CS chưa check-out, thì ca đóng, trạng thái Quên check-out, giờ công tạm 0, quản lý được báo.
- **AC-15 — Chấm công · Duyệt chấm công bù:** Khi quản lý duyệt đơn chấm công bù giờ ra 24:00 cho ca Tối 19:00–24:00 check-in 19:02, thì giờ tính công thành 5h, trạng thái Hoàn thành (sửa tay), log ghi người duyệt.
- **AC-16 — Đơn từ · Nhận thay một phần:** Khi CS khác nhận thay ca 19:00–24:00 và chọn 19:00–22:00 (3h), quản lý duyệt, thì 19:00–22:00 mang tên người thay, 22:00–24:00 vẫn Cần người thay và group CTV được báo lại.
- **AC-17 — Đơn từ · Tối thiểu 2 giờ:** Khi CS chọn nhận thay 1 giờ, thì không có lựa chọn 1 giờ; API từ chối khung dưới 2 giờ.
- **AC-18 — Đơn từ · Nhận ca vướng quy tắc:** Khi CS nhận ca CN 04:00–08:00 liền sau ca CN 00:00–04:00 của chính mình, thì đơn vào Chờ duyệt với cảnh báo trực 8h liên tục.
- **AC-19 — Phản hồi Crisp · Rep đạt:** Khi khách nhắn lúc 14:20 trong ca Chiều và CS trả lời lúc 14:24, thì lượt chờ 4 phút, mức Đạt, tính cho CS ca Chiều.
- **AC-20 — Phản hồi Crisp · Rep chậm:** Khi khách nhắn lúc 14:20 và CS trả lời lúc 14:31, thì lượt chờ 11 phút, mức Rep chậm.
- **AC-21 — Phản hồi Crisp · Rep quá chậm và cảnh báo:** Khi khách nhắn lúc 23:14 trong ca Tối và tới 23:34 chưa có người trả lời, thì lúc 23:34 CS của ca và quản lý nhận tin Mattermost; khi trả lời lúc 23:55, lượt chờ 41 phút, mức Rep quá chậm.
- **AC-22 — Phản hồi Crisp · Người khác trả lời thay:** Khi tin đến trong ca của CS đang trực nhưng một CS khác trả lời, thì lượt chờ vẫn tính cho CS đang trực của ca đó.
- **AC-23 — Phản hồi Crisp · Bỏ qua có lý do:** Khi quản lý bấm Bỏ qua lần này mà không nhập lý do, thì không lưu được; nhập lý do thì lượt chờ không còn tính vào số rep chậm và log ghi người bỏ qua.
- **AC-24 — Review · Không gắn cho CS:** Khi nội dung review có tên Crisp của một CS, thì review không gắn cho CS nào và không xuất hiện trong Tổng hợp tháng.
- **AC-25 — Tổng hợp tháng · Giờ lễ:** Khi CS làm 5h ngày 24/11/2026 (hệ số 2) và 126h ngày thường, thì Giờ thường 126, Giờ lễ ×2 là 5, Giờ quy đổi 136.
- **AC-26 — Tổng hợp tháng · Huỷ sát giờ không phạt thêm:** Khi CS huỷ sát giờ 1 ca 4h trong tháng, thì cột Huỷ sát giờ hiện 1 lần · 4h, ca đó không có trong giờ công, các giờ khác không bị trừ.
- **AC-27 — Thông báo · Chưa check-in:** Khi ca bắt đầu 14:00 và tới 14:10 CS chưa check-in, thì CS và quản lý nhận cảnh báo.
- **AC-28 — Thông báo · Huỷ ca:** Khi CS bỏ ca đã lưu không qua đơn, còn 30 giờ tới ca, thì quản lý nhận ngay thông báo trên chuông CRM và Mattermost có nhãn Huỷ sát giờ; group CTV nhận tin kèm nút Nhận thay.

## 13. Bổ sung từ artboard Spec của design (Owner chốt 03–04/12/2026)

- Đoạn ca chưa có người nhận trước giờ bắt đầu 2 tiếng: báo quản lý và thành Trống.
- Phần còn lại dưới 2h sau khi nhận thay (vd. ca 4h, người thay nhận 3h): không ai tự nhận được, chỉ quản lý gán.
- Hàng đăng kí ca đêm thêm: API không trả hàng này cho người ngoài danh sách của khung ca.
- Quản lý / Admin vẫn gán được người ngoài danh sách khi cần, có ghi activity log.
- Bỏ qua rep chậm dùng khi khách chỉ cảm ơn hoặc chào; không xoá dữ liệu gốc.
- T2 08:30 gửi quản lý: độ phủ tuần này + số lần rep chậm / rep quá chậm tuần trước theo từng CS.
