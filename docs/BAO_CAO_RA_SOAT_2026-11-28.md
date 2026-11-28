# BÁO CÁO RÀ SOÁT – KIỂM THỬ – SỬA LỖI GIAO DIỆN (28/11/2026)

**Nhánh:** `audit/full-review-2026-11-28` · **Commit:** `7a363a74`
**Phạm vi phiên này:** tái hiện và sửa lỗi sidebar/khung quản trị + rà lại trang Danh sách đoàn sinh; chạy lại các kiểm tra nền (build, typecheck, lint, unit test, audit phụ thuộc); đối chiếu tuân thủ dữ liệu cá nhân.
**Kế thừa:** báo cáo `docs/BAO_CAO_RA_SOAT_VA_KE_HOACH_2026-11-25.md` (đã rà 43 endpoint, 33/35 kịch bản API, 25/25 kịch bản đồng bộ admin ↔ portal, 13 trang admin + 8 trang portal). Phiên này **không chạy lại toàn bộ** các kịch bản đó.

---

## 1. KẾT LUẬN NGẮN

Dự án **chạy ổn định ở mức có điều kiện**:

- Build/typecheck/lint/unit test đều đạt; API khởi động, DB kết nối, đăng nhập admin hoạt động.
- Lỗi sidebar bạn báo **đã tái hiện được bằng số đo và đã sửa ở layout dùng chung** (`AppShell.vue`), không vá riêng trang danh sách.
- Chưa thể kết luận "hoàn thành Definition of Done" vì: (a) DB dev hiện **rỗng dữ liệu nghiệp vụ** (0 đoàn sinh, 0 lớp) nên phần lớn chức năng chỉ kiểm được ở mức API/khung giao diện; (b) còn 59 lỗ hổng npm (1 critical) và 1 lỗ hổng NuGet; (c) còn thiếu hạng mục tuân thủ phải làm bằng code (đồng ý/photo consent, trang chính sách, quy trình xoá dữ liệu).

---

## 2. CÁCH KIỂM CHỨNG TRONG PHIÊN NÀY (bằng chứng thật)

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| SQL Server + DB | `sqlcmd -S . -d GiaoLyDB_Vision2` | Kết nối được; `Students = 0`, `ClassRooms = 0`, `Users = 3` |
| API | `Jwt__Key=<random> dotnet run --project GiaoLy.API` | `/health` → `{"status":"Healthy"}`; `/api/v1/public/news` → 200 |
| web-admin dev | `pnpm run dev` (cổng 3000) | Trang `/dang-nhap` → 200; đăng nhập admin thành công |
| Unit test backend | `dotnet test GiaoLy.Tests` | **92/92 pass**, 10 s |
| Typecheck admin | `pnpm run typecheck` | **exit 0** |
| Lint admin | `pnpm run lint` | **0 error**, 6 warning style có sẵn (`vue/max-attributes-per-line`, `vue/no-v-html`) |
| Build admin | `pnpm run build` | **thành công**, 48.3 s, **2.39 MB (576 kB gzip)** |
| Đo giao diện | Playwright (Chromium) 1440×900, 1366×768, 1280×800, 1024×768, 768×1024, 414×896, 360×740 | 0 px tràn ngang ở cả 7 kích thước; sidebar `position: fixed`, cao đúng viewport |
| Ảnh bằng chứng | `docs/screenshots/audit/recheck/` | `sidebar-*`, `list-*`, `nav-scrolled-bottom.png`, `mobile-drawer.png` |
| Audit phụ thuộc (trước vá) | `pnpm audit --prod` × 2 app; `dotnet list package --vulnerable --include-transitive` | admin **59** (1 critical, 23 high), portal **50** (1 critical, 23 high); NuGet `AngleSharp 0.17.1` mức Moderate |
| Audit phụ thuộc (sau vá) | `pnpm audit --prod` × 2 app | admin **4** (2 low, 2 moderate), portal **6** (3 low, 3 moderate) — **0 critical/high** |
| Smoke giao diện sau vá | Playwright: `/admin`, `/admin/doan-sinh`, `/admin/tin-tuc`, `/admin/vai-tro`, `/admin/nhat-ky` | tất cả render đúng, **0 lỗi console mới** (chỉ còn 401 có sẵn ở lần refresh đầu) |

> Dữ liệu giả: tạo 60 hồ sơ qua API để danh sách đủ dài (3 trang) và đo cuộn; **đã xoá sạch** sau khi đo (kiểm tra lại `Students = 0`, `Guardians = 0`). Không đụng dữ liệu thật.

---

## 3. LỖI ĐÃ SỬA

### 3.1 Sidebar/navbar thừa khoảng trống và bị cắt mục (lỗi bạn báo)

**Tái hiện (trước khi sửa), 1366×768, trang `/admin/doan-sinh` có 60 dòng:**

| Số đo | Giá trị |
|---|---|
| Chiều cao trang | 2230 px |
| `aside` | `position: sticky`, cao 768 px |
| `nav` | nội dung **1050 px** trong khung **667 px** |
| Mục cuối (`Tác vụ nền`) | đáy ở **1139 px** — nằm ngoài màn hình |
| Scrollbar nhìn thấy | **không** (scrollbar overlay của Windows/Chromium tự ẩn) |

**Nguyên nhân gốc (2 lớp):**

1. `AppShell.vue` đặt sidebar `lg:sticky lg:top-0 lg:h-dvh` **bên trong cột flex cao hơn màn hình**. Sticky chỉ đúng khi không có ancestor tạo vùng cuộn; nếu trình duyệt/zoom/extension làm sticky không hiệu lực, sidebar dừng ở vị trí luồng và để lại **cột trống 260 px** suốt phần còn lại của trang — đúng hiện tượng "thừa khoảng trống lớn khi cuộn xuống".
2. 25 mục điều hướng + 7 tiêu đề nhóm không thể vừa khung 667 px; vùng `nav` có `overflow-y-auto` nhưng **không có dấu hiệu cuộn**, nên 7 mục cuối (Báo cáo → Tác vụ nền) bị cắt mà người dùng không biết.

**Cách sửa (`layer/app/components/AppShell.vue`, `layer/app/assets/css/main.css`):**

- Sidebar chuyển sang `fixed inset-y-0 left-0 h-dvh`, bỏ hoàn toàn phụ thuộc `sticky`; nội dung bù lề `lg:pl-[260px]`. Trang chỉ còn **một vùng cuộn là document** → không thể xuất hiện cột trống khi cuộn.
- Thu gọn nhịp dọc của nav (`space-y-1`, mục `py-1`, tiêu đề nhóm 11 px, `pb-12`) để nhiều mục vừa màn hình hơn.
- Thêm gradient mờ + nhãn **"Còn mục phía dưới"** ở đáy sidebar, chỉ hiện khi nav thật sự tràn và **tự ẩn** khi cuộn tới cuối (đo bằng `scrollHeight/scrollTop/clientHeight` + `ResizeObserver`).
- Thanh cuộn mảnh, màu sáng cho `.admin-nav` (Firefox: `scrollbar-width`; Chromium/Edge: `::-webkit-scrollbar`).

**Đo lại sau khi sửa:**

| Kích thước | `aside.position` | Chiều cao aside | Tràn ngang | Ghi chú |
|---|---|---|---|---|
| 1440×900 | fixed | 900 px | 0 | nav cuộn hết: mục cuối `Tác vụ nền` đáy **708 px** < 768; nhãn gợi ý biến mất |
| 1366×768 | fixed | 768 px | 0 | `nav.scrollTop` tối đa 291 px, cuộn tới được mục cuối |
| 1280×800 | fixed | 800 px | 0 | |
| 1024×768 | fixed | 768 px | 0 | sidebar hiện (breakpoint `lg`) |
| 768×1024 | — (off-canvas) | 1024 px | 0 | bảng hiện, không có cột trống bên trái |
| 414×896 / 360×740 | off-canvas | — | 0 | bảng ẩn, hiện thẻ |
| Mobile 375 | — | — | 0 | mở menu: `left = 0`; đóng: `left = -260`; backdrop đóng đúng |

### 3.2 Trang Danh sách đoàn sinh — bổ sung còn thiếu

Đã có từ phiên trước: header dính, bảng `table-fixed` không tràn, thẻ cho mobile, phân trang số trang, empty/error state. Phiên này bổ sung:

| Hạng mục | Trước | Sau |
|---|---|---|
| Xoá bộ lọc | không có | nút "Xoá bộ lọc" chỉ hiện khi có lọc |
| Số kết quả | không có | "60 kết quả" cạnh bộ lọc |
| Số dòng/trang | cố định 20 | chọn 20 / 50 / 100, đổi thì về trang 1 |
| Hồ sơ thiếu phụ huynh | "–" | "Chưa cập nhật" (in nghiêng, màu nhạt) |
| Hàng xen kẽ | chỉ hover | thêm `even:bg-…` |

**Kiểm chứng:** ảnh `docs/screenshots/audit/recheck/list-1440x900.png`, `list-360x740.png`; typecheck/lint/build đạt sau thay đổi.

### 3.3 Bổ sung sau rà soát: quan sát đúng phần tử + topbar dính

| Vấn đề | Trước | Sau |
|---|---|---|
| `ResizeObserver` | Gắn vào chính `<nav>` — phần tử `flex-1` cao cố định, nên **không** phát sự kiện khi thêm/bớt mục hay thu/mở nhóm; nhãn "Còn mục phía dưới" có thể sai trạng thái | Gắn vào `<div ref="navContentEl">` bọc toàn bộ nội dung nav; đo lại phản ứng đúng ở cả 3 trạng thái bên dưới |
| Nhãn gợi ý | Đè lên mục cuối của nav | Thanh riêng dưới nav (`shrink-0`), không che mục nào |
| Topbar | Cuộn khỏi màn hình | `sticky top-0 z-30`; chiều cao thực đo bằng `ResizeObserver` và ghi vào biến `--admin-topbar-h` |
| Header bảng | `top: 0` nên sẽ bị topbar che | `top: var(--admin-topbar-h, 0px)` — dính ngay dưới topbar, không hard-code |

**Số đo tại 1366×768 (nav 918 px nội dung / 640 px khung khi có thanh gợi ý):**

| Trạng thái | Nhãn gợi ý | `scrollHeight / clientHeight` |
|---|---|---|
| Mở tất cả nhóm (mặc định) | **hiện** | 918 / 640 |
| Thu gọn tất cả nhóm | **ẩn** | 667 / 667 |
| Mở lại | **hiện lại** | 918 / 640 |

**Topbar/header bảng sau khi cuộn 900 px:** `topbar top = 0`, cao **57 px**, `--admin-topbar-h = 57px`, `th position = sticky`, `th.top = 57` (nằm ngay dưới topbar, không bị che). Ảnh: `docs/screenshots/audit/recheck/sticky-topbar-1366.png`.

**Kiểm tra lại:** `pnpm run typecheck` = 0, `pnpm run lint` = 0 error (6 warning style có sẵn), `pnpm run build` = thành công 42.8 s, 2.39 MB (576 kB gzip). Dữ liệu giả 40 hồ sơ đã xoá (`Students = 0`).

---

## 4. LỖI CÒN TỒN ĐỌNG (đã xác nhận bằng bằng chứng)

| ID | Mô tả | Bằng chứng | Mức | Ghi chú |
|---|---|---|---|---|
| SEC-01 | ~~59 lỗ hổng npm (1 critical, 23 high) / 50 (1 critical, 23 high)~~ **đã vá bằng `pnpm.overrides`** trong `pnpm-workspace.yaml` | `pnpm audit --prod` sau vá | Thấp (còn lại) | Còn 4 (admin) và 6 (portal) mức low/moderate, không critical/high; xem mục 10 |
| SEC-02 | `AngleSharp 0.17.1` (transitive của `HtmlSanitizer`) | `dotnet list package --vulnerable` | Trung bình | Cần nâng `HtmlSanitizer`/ghim `AngleSharp ≥ 1.1` |
| UI-10 | Mỗi lần mở trang khi chưa đăng nhập gọi `POST /auth/refresh` → 401, console ghi 1 lỗi | Playwright console: `Failed to load resource: 401`; `AuthController.Refresh` trả 401 khi thiếu cookie | Thấp | Đề xuất trả 204 khi không có cookie |
| A11Y-01 | Footer portal có "Quy Chế Sinh Hoạt", "Bảo Vệ Thiếu Nhi" trỏ `to="#"` | `web-portal/app/components/layout/FooterSection.vue` | Trung bình (tuân thủ) | Chưa có trang chính sách thật |
| DATA-01 | DB dev **rỗng** đoàn sinh/lớp; dashboard và danh sách hiện 0 | SQL `COUNT(*)` | Cao (vận hành) | Cần seed/khôi phục dữ liệu trước khi nghiệm thu nghiệp vụ |
| CONSENT-01 | `hasPhotoConsent` bị gán cứng `false` khi tạo đoàn sinh, không có ô đồng ý | `layer/app/pages/admin/doan-sinh/them.vue:235` | **Cao** (tuân thủ) | Không thể ghi nhận đồng ý hình ảnh |
| PERF-01 | `/students/unassigned` trả mảng phẳng, trang tự cắt trang + tải toàn bộ để đếm | `layer/app/pages/admin/doan-sinh/index.vue` | Thấp | Nên phân trang phía server |
| UI-11 | Danh sách chưa có chọn nhiều dòng/thao tác hàng loạt, chưa sắp xếp theo cột | đọc template | Trung bình | Cần API sort/bulk đã có `sortBy`; bulk cần endpoint |
| UI-12 | Toolbar chưa sticky khi cuộn danh sách dài | đo giao diện | Thấp | Cân nhắc cùng header bảng |

Các lỗi giao diện nhỏ đã sửa ở phiên trước (UI-08 badge vai trò, UI-09 tiêu đề trại) vẫn giữ nguyên trong code hiện tại.

---

## 5. BẢNG CHỨC NĂNG (mức kiểm chứng của phiên này)

| ID | Chức năng | Trước | Sau | Ghi chú |
|---|---|---|---|---|
| F01 | Đăng nhập admin | ✅ | ✅ | Playwright đăng nhập thật, chuyển trang đúng |
| F02 | Khung quản trị / sidebar | ❌ | ✅ | Đo 7 kích thước, 0 tràn, nav cuộn tới mục cuối |
| F03 | Danh sách đoàn sinh (giao diện, tìm/lọc/phân trang) | ⚠️ | ✅ (UI) | Có dữ liệu giả 60 dòng; **chưa** kiểm với dữ liệu thật |
| F04 | Thêm/sửa/xoá/khôi phục đoàn sinh | ⛔ | ⛔ | Chỉ API đã được kiểm ở báo cáo 25/11; chưa thao tác UI phiên này |
| F05 | Nhập/xuất Excel | ⛔ | ⛔ | Chưa chạy với file thật |
| F06 | Portal công khai (tin tức, thông báo, tài liệu) | ✅ (25/11) | ⛔ | Không chạy lại phiên này |
| F07 | Portal phụ huynh / IDOR | ✅ (25/11) | ⛔ | Không chạy lại phiên này |
| F08 | Phân quyền, audit log, masking | ✅ (25/11) | ⛔ | Code hiện diện (`AuditLogsController`, `MaskedField`) |

> Không đánh ✅ cho những gì phiên này không chạy. Báo cáo 25/11 có bằng chứng chi tiết cho F04–F08.

---

## 6. BẢNG TUÂN THỦ DỮ LIỆU CÁ NHÂN (rà soát kỹ thuật — KHÔNG phải tư vấn pháp lý)

Văn bản đối chiếu (tra cứu ngày 28/11/2026):

- **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15**, hiệu lực 01/01/2026 — Điều 3 (nguyên tắc), Điều 4 (quyền chủ thể), Điều 24 (dữ liệu trẻ em), Điều 5 khoản 4 (miễn đánh giá rủi ro khi đã có đánh giá tác động).
- **Nghị định 356/2025/NĐ-CP**, hiệu lực 01/01/2026, thay thế NĐ 13/2023/NĐ-CP — chi tiết đồng ý, đánh giá tác động, thông báo vi phạm (Điều 9 khoản 3 dẫn chiếu nội dung thông báo tại Điều 28; mốc **72 giờ** với dữ liệu nhạy cảm lĩnh vực tài chính/ngân hàng).
- **Luật Trẻ em 2016** (trẻ em là người dưới 16 tuổi) và quy định bảo vệ trẻ em trên môi trường mạng.
- Luật An toàn thông tin mạng 2015, Luật An ninh mạng 2018 (cần cập nhật văn bản sửa đổi mới nhất trước khi kết luận).

| ID | Hạng mục | Đối chiếu | Hiện trạng | Rủi ro | Việc cần làm | Sửa bằng code? | Cần luật sư |
|---|---|---|---|---|---|---|---|
| C1 | Thông báo mục đích & quyền chủ thể trước khi thu thập | Đ91/2025 Điều 3, 4 | ❌ Không có trang Chính sách/Điều khoản; footer để `#` | **Cao** | Tạo 2 trang tĩnh tiếng Việt + link footer/đăng ký | Có | Có |
| C2 | Đồng ý hợp lệ, kiểm chứng được (thời điểm, phiên bản, rút lại) | Đ91/2025; NĐ356 | ❌ Không có màn hình/lưu consent | **Cao** | Bảng `Consents` + UI + API rút đồng ý | Có | Có |
| C3 | Dữ liệu trẻ em: người đại diện theo pháp luật thay mặt; từ đủ 07 tuổi cần cả trẻ + người đại diện khi công bố đời sống riêng tư | Đ91/2025 **Điều 24** | ❌ Chưa có xác minh tuổi/đồng ý phụ huynh | **Cao** | Luồng đồng ý phụ huynh khi tạo hồ sơ/đăng ảnh | Có | Có |
| C4 | Đồng ý hình ảnh trẻ em | Đ91/2025 Điều 24; Luật Trẻ em | ❌ `hasPhotoConsent` luôn `false`, không UI | **Cao** | Checkbox + ngày/người đồng ý + chặn hiển thị ảnh khi chưa đồng ý | Có | Có |
| C5 | Quyền truy cập/chỉnh sửa/xoá/hạn chế xử lý | Đ91/2025 Điều 4 | ⚠️ Có sửa hồ sơ + xoá mềm; **không** có yêu cầu xoá/xuất dữ liệu tự phục vụ | Cao | Form yêu cầu + quy trình xử lý trong thời hạn luật định | Có | Có |
| C6 | Đánh giá tác động xử lý dữ liệu (DPIA), nhân sự phụ trách | Đ91/2025; NĐ356 | ❌ Chưa có hồ sơ | Cao | Lập hồ sơ, bổ nhiệm đầu mối | Không (giấy tờ) | Có |
| C7 | Thông báo vi phạm dữ liệu | NĐ356 (Điều 9 khoản 3 → Điều 28); Đ91/2025 | ❌ Chưa có quy trình/mẫu thông báo | Cao | Quy trình ứng cứu + mẫu thông báo | Một phần (log, cảnh báo) | Có |
| C8 | Nhật ký truy cập dữ liệu cá nhân | Đ91/2025 (bảo vệ dữ liệu) | ✅ Có `AuditLogs` + trang Nhật ký | Thấp | Rà loại dữ liệu ghi log (không ghi dữ liệu nhạy cảm) | Đã có | Không |
| C9 | Che dữ liệu nhạy cảm trên UI | Nguyên tắc tối thiểu | ⚠️ Có `MaskedField` cho SĐT; chưa áp cho CCCD/địa chỉ | Trung bình | Áp masking theo quyền cho trường nhạy cảm | Có | Không |
| C10 | Lưu trữ/xoá thật (backup, log, file upload) | Đ91/2025 nguyên tắc lưu trữ | ❌ Xoá mềm vô thời hạn; chưa có chính sách thời hạn lưu | Cao | Job xoá/ẩn danh + chính sách thời hạn | Có | Có |
| C11 | Chia sẻ bên thứ ba / chuyển dữ liệu xuyên biên giới | Đ91/2025 (hồ sơ chuyển dữ liệu; mốc 60 ngày theo hướng dẫn) | ⛔ Chưa xác định nơi đặt máy chủ/dịch vụ | Cao | Kiểm kê dịch vụ, hồ sơ nếu có | Không | Có |
| C12 | An toàn trẻ em trên môi trường mạng (không lộ địa chỉ/SĐT, không chat công khai) | Luật Trẻ em 2016 | ⚠️ Portal không công khai SĐT; **chưa** có cơ chế báo cáo | Trung bình | Nút báo cáo/hỗ trợ | Có | Có |
| C13 | Bản quyền font/ảnh/icon/thư viện | Luật SHTT | ⚠️ Dùng Google Fonts, icon Lucide/Simple Icons, ảnh minh hoạ | Trung bình | Kiểm kê giấy phép, ghi công | Không | Có |
| C14 | Cookie/theo dõi | NĐ 356/2025 (đồng ý) | ✅ Không thấy analytics/pixel trong mã | Thấp | Giữ nguyên; nếu thêm thì phải có banner | — | Không |

---

## 7. KẾ HOẠCH ƯU TIÊN (chờ bạn duyệt trước khi làm tiếp)

1. **P0 – Bảo mật & pháp lý rõ ràng:** ~~nâng phụ thuộc để hết critical/high (SEC-01)~~ **đã xong**; còn NuGet `AngleSharp`/`HtmlSanitizer` (SEC-02) và phần code tuân thủ: đồng ý + photo consent + trang Chính sách/Điều khoản (C1–C4).
2. **P0 – Dữ liệu vận hành:** khôi phục/seed dữ liệu thật cho DB dev trước khi nghiệm thu nghiệp vụ; tách DB e2e.
3. **P1 – Chức năng:** chạy lại F04–F08 trên dữ liệu thật; bổ sung chọn nhiều dòng/thao tác hàng loạt + sắp xếp cột; sticky toolbar.
4. **P1 – Quyền chủ thể dữ liệu:** luồng yêu cầu xoá/xuất dữ liệu + thời hạn phản hồi (C5), chính sách lưu trữ + job ẩn danh (C10).
5. **P2 – Vận hành/tuân thủ giấy tờ:** DPIA, đầu mối bảo vệ dữ liệu, quy trình thông báo vi phạm, kiểm kê bên thứ ba (C6, C7, C11).
6. **P3 – Chất lượng:** sửa 401 console (UI-10), phân trang `/students/unassigned`, ảnh/bundle portal, E2E trên DB riêng.

---

## 7bis. ĐỢT 4 — VÁ PHỤ THUỘC (đã làm trong phiên này)

Áp dụng trong `web-admin/pnpm-workspace.yaml` và `web-portal/pnpm-workspace.yaml` (pnpm 11 đọc `overrides` ở đây, không đọc `pnpm` trong `package.json`). Chỉ nâng **cùng major**, patch/minor:

| Gói | Từ | Lên | Lỗi |
|---|---|---|---|
| shell-quote | 1.10.0 | 1.11.0 | critical |
| node-forge | 1.4.0 | 1.4.3 | high (21 advisory) |
| nanoid | 3.3.12/3.3.16 | 3.3.20 | high |
| brace-expansion | 5.0.6/5.0.8 | 5.0.13 | high |
| source-map-js | 1.2.1 | 1.2.2 | high |
| prosemirror-view | 1.41.8/1.42.2 | 1.42.3 | high |
| @tiptap/core | <3.30.5 | 3.30.5 | high |
| undici | <7.30.1 | 7.30.1 | high |
| vite | <8.1.6 | 8.1.6 | high |
| tar | <7.5.18 | 7.5.21 | critical |
| postcss | <8.5.18 | 8.5.23 | high |
| browserslist (portal) | <4.28.7 | 4.28.7 | high |
| zod (admin, trực tiếp) | 4.4.3 | 4.6.6 | high |

**Kiểm chứng:** `pnpm install` thành công ở cả hai app; `pnpm audit --prod` còn **4** (admin) và **6** (portal), không critical/high. Typecheck/lint/build admin đạt; typecheck/build portal đạt (22.7 MB / 5.32 MB gzip). Khởi động lại dev server admin với `node_modules` mới: 5 trang render đúng, 0 lỗi console mới.

> Chưa xử lý: các mức **low/moderate** còn lại (`minimatch` cần major 11, `@nuxt/schema` cần nâng Nuxt, `valibot`, `esbuild`, `serialize-javascript`, `@babel/core`) — để đợt nâng Nuxt riêng vì có rủi ro vỡ API.

## 8. CÂU HỎI CẦN BẠN TRẢ LỜI

1. Tổ chức vận hành là gì (xứ đoàn trực thuộc giáo xứ / pháp nhân nào) và ai là **bên kiểm soát dữ liệu** chịu trách nhiệm trước pháp luật?
2. Hệ thống có lưu **dữ liệu sức khoẻ** (dị ứng, bệnh lý), **hình ảnh trẻ**, **CCCD** không? Có thu thập dữ liệu tín ngưỡng không?
3. Máy chủ/DB/dịch vụ (email, lưu ảnh, CDN…) đặt **trong nước hay nước ngoài**?
4. Có cần xuất bản trang **Chính sách bảo vệ dữ liệu cá nhân** và **Điều khoản sử dụng** ngay trong đợt này không (nội dung pháp lý do bạn/bộ phận pháp chế cung cấp)?
5. Với đồng ý của phụ huynh: lấy **đồng ý điện tử** (checkbox + log) có đủ theo quy trình nội bộ, hay cần bản giấy scan?
6. Có cần tôi **khôi phục dữ liệu dev** (seed) để chạy lại toàn bộ F04–F08, hay dùng DB staging riêng?

---

## 9. CHƯA THỂ KIỂM CHỨNG

- **Toàn bộ chức năng nghiệp vụ (F04–F08)** trong phiên này: DB rỗng dữ liệu, không thao tác thêm/sửa/xoá, nhập Excel, chứng chỉ QR, bảng điểm.
- **Đồng bộ admin ↔ portal:** không chạy lại; kết quả 25/25 là của báo cáo 25/11.
- **Trình duyệt khác Chromium** (Firefox/Safari/Edge thật) và chế độ tối: chưa chụp/đo.
- **Thiết bị thật** (mobile/tablet), trình đọc màn hình, kiểm thử bàn phím đầy đủ.
- **Tải/độ bền:** chưa chạy load test.
- **Pháp lý:** mọi kết luận ở mục 6 cần luật sư/bộ phận pháp chế xác nhận; tôi không thay thế tư vấn pháp lý.
