# Performance: thay hẳn sheet "[SAE] All reviews + bonus"

Yêu cầu của Product: một mục riêng tên Performance dưới CS Shift, có đủ quy định, cách tính thưởng và khấu trừ như tab Summary, để bỏ hoàn toàn sheet. Duyệt ngày 29/12/2026 (cách A: nhập cả dữ liệu cũ).

## Cách làm
- Trang mới trong app shift-management, dùng lại quyền và phần tính tiền đã có. Tab Thưởng chuyển hẳn sang đây; link thông báo cũ `#tab=bonus` tự chuyển sang trang mới.
- Không chọn: giữ cả hai nơi (hai chỗ cùng tính tiền), hoặc app riêng (phải đọc chéo object và lặp lại phần quyền).

| Tab | Nội dung | Thay cho tab sheet |
| --- | --- | --- |
| Bảng thưởng | 4 bước chốt tháng, bảng đối chiếu theo CS | Total bonus, Thưởng khác, Khấu trừ, All reviews |
| Quy định | điều kiện, KPI từng tháng, mức thưởng/trừ, quy định chat và khiếu nại, hướng dẫn testimonial, link review | Summary, Cài đặt |
| Thống kê review | theo CS, tháng, sao, độ dài; lọc app và năm | Review count |
| FHRT | xếp hạng tháng, lịch sử các tháng | FHRT tracking |

- Mức tiền và KPI ở tab Quy định đọc từ đúng cấu hình đang dùng để tính.
- CS xem được quy định, thống kê review và số giây FHRT của cả nhóm; tiền thì chỉ thấy của mình.

## Dữ liệu cũ
- `scripts/import-bonus-sheet.ts` đọc file .xlsx tải từ sheet. Mặc định chỉ in kế hoạch, `--apply` mới ghi. Chạy lại không tạo trùng. File sheet không đưa vào repo.
- Tháng đến 11/2026 được ghi thành tháng đã chốt với `isImported`: giữ số tiền của sheet, không tính lại, không mở lại được. Script đối chiếu với bảng Total bonus đang chọn trong sheet và dừng nếu lệch.
- Khoản của tháng 12/2026 vào như khoản thường đã duyệt.
- CS đã nghỉ được lưu bằng id `former:<tên>`. CS trong danh sách hiện tại mà không khớp được với thành viên CRM thì script không ghi, phải chỉ rõ bằng `--member`.
- Review cũ không có mã Shopify. Khi có email của review đó, phần đồng bộ nhận lại dòng đã nhập theo shop và app thay vì tạo dòng mới.

## Ngoài phạm vi
Tự quét chat quá 24h chưa resolve; tự lấy FHRT.
