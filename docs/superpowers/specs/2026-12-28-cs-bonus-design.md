# CS Shift: thưởng và khấu trừ CS

Nguồn chuẩn: tab Summary của sheet "[SAE] All reviews + bonus". Hai chỗ Product chốt khác sheet: trần upsell 400.000đ/khách; mức 50.000đ chỉ áp cho check-in muộn và không checkout.

## Mục tiêu
Thay sheet bằng tab **Thưởng** trong CS Shift. Quản lý đi 4 bước trong tháng: Gán review, Duyệt khoản, Khiếu nại, Chốt tháng. CS chỉ thấy phiếu của mình, tự gửi upsell/testimonial/xử lý review xấu và khiếu nại ngay trên dòng bị trừ.

Ngoài phạm vi: tự tính FHRT, tự quét chat 24h chưa resolve, import dữ liệu cũ từ sheet.

## Cách làm đã chọn
- **A (chọn): làm trong app shift-management.** Dùng lại review, chấm công, quyền, khoá tháng.
- B: app riêng. Phải đọc chéo object và lặp lại phần quyền.
- C: đồng bộ sheet. Giữ nguyên lỗi trùng và công thức khó kiểm.

## Quy tắc tính
| Khoản | Mức |
| --- | --- |
| Review 5★ từ 11/2026 | dưới 150 ký tự 20.000; 150 đến 350 là 80.000; trên 350 là 150.000 |
| Review 5★ trước 11/2026 | 20.000 / 50.000 / 100.000 |
| KPI 5★ mỗi CS (Loyalty/Heatmap/Fraud) | 9/2026: 4/6/12; 10/2026: 4/5/9; 11 và 12/2026: 2/5/5 |
| Top 3 FHRT, dưới 60 giây | 1.000.000 / 500.000 / 500.000; bằng điểm cùng hạng |
| Upsell | 6.000 mỗi $1 chênh lệch, làm tròn xuống 1.000, tối đa 400.000/khách |
| Testimonial | 300.000 |
| Xoá hoặc đưa review xấu lên 5★ | 100.000 (đưa lên 5★ có thêm thưởng 5★) |
| Review xấu 4/3/2/1★ | -50.000 / -70.000 / -100.000 / -200.000 |
| Không resolve, không follow up, không react/reply | -20.000 mỗi lần |
| Check-in muộn, không checkout | -50.000 mỗi lần |
| Vắng ca không báo | -100% lương ca đó |
| BC | 200.000 mỗi review 5★; không xét độ dài, KPI, FHRT; review xấu trừ như CS |

- FHRT = (MIDA + BLOY) / 2. Từ 300 giây hoặc vi phạm Shopify Policy: mất toàn bộ thưởng của tháng, vẫn khấu trừ.
- Chưa đạt KPI của app nào thì review app đó không có thưởng. App không có KPI (EU): trả đủ. Tháng chưa có KPI dùng tháng gần nhất trước đó.
- Tháng của upsell là tháng của ngày muộn hơn giữa ngày phát sinh và ngày hết trial. Chỉ tính khoản đã duyệt.
- Review xấu lên 5★ trước khi chốt: không trừ. Sau khi chốt: tháng đã chốt giữ nguyên, tháng khách update hoàn tiền đã trừ và tính thưởng 5★.
- Review trùng: không thưởng, không trừ. "Miễn khấu trừ" dành cho khách chưa từng được CS hỗ trợ.

## Dữ liệu
- `appReview` thêm: csMemberId, bonusDecision (DUPLICATE, NO_CS), isDeductionExempt, originalRating, ratingCountedAt (lúc sao vượt qua mốc 5★), removedAt.
- `bonusItem`: upsell, testimonial, xử lý review xấu, lỗi nhập tay.
- `bonusDispute`: một dòng cho mỗi dòng bị trừ (lineKey unique). ACCEPTED là bỏ khoản trừ.
- `bonusMonth`: mức tiền chỉnh theo tháng, FHRT và vi phạm policy từng người, closedAt và snapshot.

Số của tháng đang mở luôn tính lại từ dữ liệu; tháng đã chốt đọc từ snapshot. Mọi route ghi từ chối tháng đã chốt.

## Điều kiện chốt
Tháng đã kết thúc; mọi review đã gán CS (hoặc đánh dấu trùng / không của CS) và có app; không còn khoản chờ duyệt, ca vắng chưa xử lý, khiếu nại chưa trả lời; đủ FHRT cho mọi CS không phải BC.

## Quyết định tự chọn
- Hoàn tiền trả cho CS đã bị trừ; thưởng 5★ và 100.000 trả cho người xử lý.
- Review xấu bị xoá vẫn trừ CS phụ trách, trừ khi quản lý tick miễn khấu trừ (giống sheet).
- Danh sách BC và mức tiền chỉnh ngay trong tab Thưởng, tháng sau kế thừa tháng trước.
- Review không vào được CRM qua email có thể thêm tay.

## Lỗi review dừng từ 14/12
1. Email qua Chatwoot không còn dòng tiêu đề nên parser bỏ qua. Parser mới đọc được dạng này, suy ra BLOY từ địa chỉ bloy.io; review MIDA để trống app cho quản lý chọn (Heatmap, Fraud, EU dùng chung một địa chỉ).
2. Từ 16/12 không còn email review nào vào CRM. Cần kiểm tra inbox email bên S+ Chat; không sửa được bằng code app này.
