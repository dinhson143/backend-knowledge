BK.sim({
  id: "live-migration",
  title: "Chuyển kho khi hệ thống vẫn chạy: CDC, backfill, kiểm khớp, cutover",
  topics: ["live-data-migration"],
  scenario: "Chuyển bảng `orders` từ DB cũ sang DB mới trong lúc app vẫn nhận đơn; so thứ tự đúng (mở CDC trước) với thứ tự sai (copy xong mới mở CDC).",
  context: "Chuỗi chuẩn: mở luồng **CDC** tại một điểm trong log nguồn, **backfill** dữ liệu có sẵn, áp CDC tới khi lag gần 0, **kiểm khớp** theo primary key, rồi **cutover** kèm luồng ngược để quay lại được (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html, https://vitess.io/docs/user-guides/migration/move-tables/).",
  nodes: [
    { id: "app", x: 110, y: 150, label: "App", s: "đọc/ghi: Nguồn" },
    { id: "src", x: 360, y: 60, label: "DB nguồn", s: "orders: 3 dòng" },
    { id: "cdc", x: 360, y: 250, label: "CDC", s: "chưa mở" },
    { id: "dst", x: 640, y: 150, label: "DB đích", s: "trống" },
  ],
  h: 310,
  variants: [
    {
      name: "Đúng thứ tự",
      steps: [
        {
          note: "Mở luồng **CDC trước**, ghi lại vị trí bắt đầu trong log của nguồn.",
          msgs: [["cdc", "src", "đọc log từ vị trí 1000"]],
          set: { cdc: "từ vị trí 1000" },
          detail: "Mọi thay đổi sau vị trí 1000 đều nằm trong luồng, kể cả thay đổi xảy ra trong lúc copy. DMS chỉ bắt transaction bắt đầu sau điểm CDC đã chọn, nên transaction mở trước điểm đó mà commit sau có thể bị bỏ sót; chọn điểm bắt đầu cẩn thận (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html).",
        },
        {
          note: "**Backfill** copy 3 dòng có sẵn sang đích theo lô; app vẫn đọc ghi ở nguồn.",
          msgs: [["src", "dst", "copy #1, #2, #3"]],
          set: { dst: "orders: 3 dòng" },
          detail: "App không thấy gì đổi vì routing vẫn trỏ về nguồn. Bảng lớn có thể copy mất hàng giờ tới hàng ngày.",
        },
        {
          note: "Trong lúc copy, app sửa đơn #2 và tạo đơn #4; cả hai thay đổi vào log, CDC áp sang đích.",
          msgs: [["app", "src", "UPDATE #2, INSERT #4"], ["src", "cdc", "log 1001, 1002"], ["cdc", "dst", "áp #2, #4 (idempotent)", "ok"]],
          set: { src: "orders: 4 dòng", dst: "orders: 4 dòng", cdc: "lag ≈ 0" },
          detail: "Áp thay đổi phải idempotent: backfill có thể đã chép bản #2 mới hơn bản trong log. CDC không phải thời gian thực, lag có thể lên vài phút.",
        },
        {
          note: "**Kiểm khớp** so từng dòng nguồn với đích theo primary key: khớp cả 4.",
          msgs: [["src", "dst", "so 4 dòng theo PK"], ["dst", "src", "khớp 4/4", "ok"]],
          good: ["dst"],
          detail: "Validation cần primary key hoặc unique index và tốn thêm tài nguyên ở cả hai bên. Đây là chỗ bắt lỗi chuyển đổi kiểu dữ liệu trước khi người dùng thấy.",
        },
        {
          note: "**Cutover**: app đọc ghi ở đích, mở **luồng ngược** đích → nguồn để quay lại được.",
          msgs: [["app", "dst", "đọc/ghi"], ["dst", "cdc", "luồng ngược"], ["cdc", "src", "áp thay đổi mới", "ok"]],
          set: { app: "đọc/ghi: Đích", cdc: "ngược: đích → nguồn" },
          good: ["app", "dst"],
          detail: "`SwitchTraffic` của Vitess tự tạo luồng ngược nên `ReverseTraffic` quay lại không mất dữ liệu. Chỉ khi hết thời gian theo dõi mới tắt luồng ngược và xoá nguồn; sau đó không còn rollback.",
          lesson: "Mở CDC trước khi copy, kiểm khớp trước khi cutover, và giữ luồng ngược sau cutover: ba điều này biến migrate thành việc quay lại được.",
        },
      ],
    },
    {
      name: "Copy xong mới mở CDC",
      steps: [
        {
          note: "**Backfill** chạy trước khi có CDC; #1, #2, #3 lần lượt được chép sang đích.",
          msgs: [["src", "dst", "copy #1, #2, #3"]],
          set: { dst: "orders: 3 dòng" },
          detail: "Trông giống hệt variant đúng, nhưng không có gì ghi lại thay đổi xảy ra từ lúc này.",
        },
        {
          note: "Copy chưa xong thì app sửa đơn #2 (đã được chép qua) thành `PAID`.",
          msgs: [["app", "src", "UPDATE #2 = PAID"]],
          set: { src: "#2 = PAID", dst: "#2 = PENDING (cũ)" },
          bad: ["dst"],
          detail: "Dòng #2 ở đích vẫn là bản cũ `PENDING`. Không cơ chế nào mang thay đổi này sang đích: dòng #2 đã được chép rồi, còn CDC chưa mở.",
        },
        {
          note: "Copy xong mới mở CDC; luồng chỉ thấy thay đổi **từ giờ**, không thấy UPDATE #2.",
          msgs: [["cdc", "src", "đọc log từ vị trí hiện tại", "warn"]],
          set: { cdc: "lag ≈ 0 (nhưng thiếu #2)" },
          detail: "Lag về 0 nên dashboard trông xanh. Đích đủ số dòng, chỉ sai giá trị.",
        },
        {
          note: "Kiểm khớp theo primary key phát hiện #2 lệch (`PENDING` ≠ `PAID`); không kiểm thì lỗi lọt qua cutover.",
          msgs: [["src", "dst", "so theo PK"], ["dst", "src", "#2 lệch", "err"]],
          bad: ["dst"],
          detail: "Đếm số dòng không bắt được lỗi này; phải so nội dung từng dòng.",
          lesson: "Mở CDC sau khi copy làm mất thay đổi xảy ra trong lúc copy; kiểm khớp từng dòng là lưới an toàn cuối trước cutover.",
        },
      ],
    },
  ],
});
