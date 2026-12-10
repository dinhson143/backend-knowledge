BK.sim({
  id: "idem-retry",
  title: "Client timeout rồi gửi lại: có và không có idempotency key",
  topics: ["idempotency"],
  scenario: "Server trừ 100k xong nhưng response mất trên đường về, client timeout và gửi lại.",
  context: "Client **không phân biệt được** request mất trên đường đi với response mất trên đường về, nên buộc phải gửi lại và server phải tự nhận ra lần trùng. Theo dõi dòng chữ dưới Database: số lần trừ tiền và các key đã lưu (cột `key` có unique constraint).",
  nodes: [
    { id: "client", x: 230, y: 60, label: "Client" },
    { id: "api", x: 110, y: 220, label: "API" },
    { id: "db", x: 690, y: 220, label: "Database", w: 160, s: "charges: 0" },
  ],
  h: 300,
  variants: [
    {
      name: "Không có key",
      steps: [
        {
          note: "Client gửi `POST /charges` 100k.",
          msgs: [["client", "api", "POST /charges 100k"], ["api", "db", "INSERT charge 100k"]],
          set: { db: "charges: 1 (100k)" },
          detail: "Transaction commit thành công, tiền đã trừ.",
        },
        {
          note: "Response **mất** trên đường về, client timeout.",
          msgs: [["api", "client", "201 (mất)", "err"]],
          set: { client: "timeout sau 5s" },
          bad: ["client"],
          detail: "LB đóng kết nối, mạng chập chờn hoặc client hết timeout đúng lúc response về. Client **không biết** charge đã tạo hay chưa.",
        },
        {
          note: "Client gửi lại cùng request.",
          msgs: [["client", "api", "POST /charges 100k (lại)", "warn"], ["api", "db", "INSERT charge 100k", "err"]],
          set: { db: "charges: 2 (200k) ❌" },
          bad: ["db"],
          lesson: "POST không idempotent: gửi lại là chạy lại, không có key thì server không biết đây là lần trùng.",
          detail: "Khách bị trừ **200k** mà không có lỗi nào vì hai request đều hợp lệ khi xét riêng. Lỗi chỉ lộ ra khi khách khiếu nại hoặc khi đối soát.",
        },
      ],
    },
    {
      name: "Có key, không so payload",
      steps: [
        {
          note: "Client gửi `POST /charges` 100k kèm `Idempotency-Key: k1`.",
          msgs: [["client", "api", "POST 100k · key=k1"], ["api", "db", "INSERT key k1 + charge (1 tx)"]],
          set: { db: "charges: 1 · keys: k1→201" },
          detail: "Key, response và charge nằm trong **một transaction**, nên lần retry với `k1` sẽ được nhận ra.",
        },
        {
          note: "Bug ở client: thao tác **mới** 300k lại dùng lại key `k1`.",
          msgs: [["client", "api", "POST 300k · key=k1", "warn"], ["api", "db", "SELECT key k1"], ["db", "api", "có: 201 (100k)", "ok"]],
          detail: "Client copy code và quên sinh key mới. API thấy `k1` và **không so body**, nên coi là retry.",
        },
        {
          note: "API trả lại response cũ, client tưởng đơn 300k đã trừ.",
          msgs: [["api", "client", "201 charge 100k", "err"]],
          bad: ["client"],
          lesson: "Key không kèm fingerprint biến bug của client thành lỗi im lặng: client nhận kết quả của thao tác khác.",
          detail: "DB chưa hề trừ 300k, tệ hơn trừ trùng vì không ai biết. Cách chặn: lưu hash body cùng key, hash khác thì trả lỗi (bản nháp IETF đề xuất `422`).",
        },
      ],
    },
    {
      name: "Key đúng cách",
      steps: [
        {
          note: "Client gửi `POST` 100k kèm `key=k1`, API commit trước dòng key **đang xử lý**.",
          msgs: [["client", "api", "POST 100k · key=k1"], ["api", "db", "INSERT key k1 (processing, hash body); COMMIT"]],
          set: { db: "keys: k1 processing" },
          detail: "Dòng `processing` kèm hash body commit trước nghiệp vụ, unique constraint bảo đảm chỉ một request giành được key. Dòng này phải có hạn để server chết giữa chừng thì client vẫn thử lại được.",
        },
        {
          note: "Bản retry đến lúc lần đầu chưa xong nên nhận `409`.",
          msgs: [["client", "api", "POST 100k · key=k1 (retry sớm)", "warn"], ["api", "db", "INSERT key k1"], ["db", "api", "trùng key: processing", "warn"], ["api", "client", "409 Conflict", "warn"]],
          detail: "Request thứ hai thấy `k1` đang `processing` và nhận `409` theo bản nháp IETF (https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/), nên hai request không cùng trừ tiền. Cách khác: ghi key cùng transaction nghiệp vụ, PostgreSQL bắt request sau chờ request đầu commit rồi trả response đã lưu.",
        },
        {
          note: "Lần đầu trừ tiền, lưu response và COMMIT cùng một transaction; response vẫn mất.",
          msgs: [["api", "db", "BEGIN; INSERT charge; UPDATE k1=201; COMMIT", "ok"], ["api", "client", "201 (mất)", "err"]],
          set: { db: "charges: 1 · keys: k1→201" },
          detail: "Crash trước `COMMIT` thì không có charge và key vẫn `processing`. Hết hạn dòng đó thì retry chạy lại từ đầu an toàn.",
        },
        {
          note: "Client retry với **cùng key và cùng body**, nhận lại response đã lưu.",
          msgs: [["client", "api", "POST 100k · key=k1"], ["api", "db", "SELECT k1"], ["db", "api", "201, hash khớp", "ok"], ["api", "client", "201 (đã lưu)", "ok"]],
          good: ["db"],
          lesson: "At-least-once cộng server nhớ key và response trong cùng transaction cho ra effectively-once.",
          detail: "Hash khớp nên API trả nguyên response đã lưu, DB vẫn chỉ **1 charge**. Server chỉ dọn key sau một thời hạn đã công bố (Stripe API v1 giữ ít nhất 24 giờ: https://docs.stripe.com/api/idempotent_requests), và thời hạn này phải dài hơn khoảng thời gian client còn retry.",
        },
      ],
    },
  ],
});
