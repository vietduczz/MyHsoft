# MyHsoft — Quản lý Bệnh nhân Chuyên khoa Ung thư

Ứng dụng web tối giản, tốc độ cao dành cho **Bác sĩ Nội trú Ung thư** để quản lý và tra cứu hồ sơ bệnh nhân nhanh trong 5–10 giây khi đi buồng, giao ban và hội chẩn tiểu ban (tối ưu cho cả máy tính và điện thoại một tay).

## Tính năng chính

- **Màn hình chính dạng Bảng Database Bệnh nhân**: Xem toàn bộ danh sách theo các cột rõ ràng (Bệnh nhân/Vị trí, Trạng thái, Chẩn đoán/TNM/ECOG, Điều trị, Vấn đề hiện tại, Ghi chú nhanh, Kế hoạch/Việc hôm nay), có nút **Thêm** và **Làm mới** (kèm **Hoàn tác**) trực tiếp trên từng mục và nút **Chi tiết** mở trang riêng của từng ca.
- **Hồ sơ từng bệnh nhân dạng 2 cột dễ quét mắt (không ẩn sau tab)**: Cột trái ghim tóm tắt Chẩn đoán, TNM, Dấu ấn phân tử và XN máu gần nhất; cột phải gom toàn bộ không gian đi buồng hằng ngày (*Ghi chú nhanh*, *Vấn đề hiện tại + CTCAE*, *Việc cần làm hôm nay*, *Kế hoạch tiếp theo* — đều có nút **Thêm** & **Làm mới**), nối tiếp ngay bên dưới là *Quá trình điều trị* (`+1 CK` / `+1 buổi`) và *Cận lâm sàng chi tiết* (Sparkline Tumor Markers, bảng XN, CĐHA).
- **Tiện ích thực chiến Ung thư**:
  - **Copy tóm tắt giao ban / hội chẩn tiểu ban 1 chạm**.
  - **Bộ tính nhanh gắn sẵn chỉ số bệnh nhân**: BSA (Mosteller + tổng liều theo mg/m²), CrCl (Cockcroft–Gault hỗ trợ µmol/L & mg/dL) & liều Carboplatin AUC (Calvert), ANC kèm phân độ CTCAE v5.0, quy đổi Morphine tương đương (OME/MEDD).
- **Tự động đọc & điền dữ liệu từ File (PDF / Ảnh / Dán text)**:
  - **Chạy trực tiếp trên máy (Miễn phí, Offline)**: Đọc PDF (`pdfjs-dist`), OCR ảnh tiếng Việt/Anh (`Tesseract.js`) + bộ trích xuất Regex chuyên khoa Ung thư.
  - **Gemini AI Vision (Tùy chọn)**: Nhập Gemini API Key cá nhân trong phần *Cài đặt* (chỉ lưu cục bộ trong `localStorage`) để bóc tách chính xác phiếu chụp mờ / GPB / CĐHA phức tạp.
- **Local-first & Sao lưu**: Mở dùng ngay không cần đăng nhập, hỗ trợ Dark Mode, PWA (thêm ra màn hình chính điện thoại), xuất/nhập **JSON** và xuất **CSV** (chuẩn UTF-8 BOM cho Excel tiếng Việt).

## Chạy cục bộ

```bash
npm install
npm run dev
```

## Kiểm thử & Build

```bash
npm test
npm run build
```

## Triển khai tự động lên GitHub Pages

Repository đã kèm workflow `.github/workflows/deploy.yml`. Sau khi push lên nhánh `main`, vào **Settings → Pages → Source: GitHub Actions** trên GitHub để nhận đường dẫn web tĩnh `https://vietduczz.github.io/MyHsoft/`.
