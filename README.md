# MyHsoft — Quản lý Bệnh nhân Chuyên khoa Ung thư

Ứng dụng web tối giản, tốc độ cao dành cho **Bác sĩ Nội trú Ung thư** để quản lý và tra cứu hồ sơ bệnh nhân nhanh trong 5–10 giây khi đi buồng, giao ban và hội chẩn tiểu ban (tối ưu cho cả máy tính và điện thoại một tay).

## Tính năng chính

- **Chế độ xem nhanh (Quick Card View) & Tìm kiếm tức thì**: Tìm không dấu theo tên, mã BN, chẩn đoán, TNM, phác đồ, phòng/giường; lọc 1 chạm theo 7 trạng thái điều trị, *Ưu tiên/Cờ đỏ*, và *Việc hôm nay*.
- **Hồ sơ chi tiết quét trong 5–10 giây**:
  1. Hành chính, Khoa/Phòng/Giường, 7 trạng thái màu, gắn sao / cờ đỏ, cân nặng/chiều cao.
  2. Chẩn đoán Ung thư: Vị trí nguyên phát, Giải phẫu bệnh, Độ mô học, `cTNM`/`pTNM`/`ypTNM`, Giai đoạn I–IV, Dòng điều trị, Dấu ấn sinh học / HMMD (ER, PR, HER2, Ki-67, PD-L1, EGFR, ALK, KRAS, MSI...), ECOG/KPS, Bệnh nền & Cảnh báo dị ứng.
  3. **Timeline điều trị trực quan**: Phẫu thuật (diện cắt R0–R2, hạch), Hóa chất/Toàn thân (`+1 chu kỳ` 1 chạm, RECIST CR/PR/SD/PD), Xạ trị (3D-CRT/IMRT/VMAT, Gy/fx, `+1 buổi` 1 chạm).
  4. **Cận lâm sàng nổi bật**: Biểu đồ mini xu hướng (Sparkline) cho Tumor Markers (CEA, CA 19-9, AFP, PSA, CA-125...), bảng Huyết học & Sinh hóa tự động highlight chỉ số bất thường (ANC, Hb, PLT, Creatinine, AST/ALT, Bilirubin), tóm tắt CĐHA (CT/MRI/PET-CT).
  5. **Vấn đề hiện tại & Ghi chú đi buồng**: Ghi chú đi buồng ghim cố định sửa trong 1 chạm; theo dõi triệu chứng & độc tính theo độ **CTCAE**.
  6. **Kế hoạch tiếp theo (Checklist)** có ngày hẹn, tự nhắc quá hạn / đến hạn hôm nay.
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
