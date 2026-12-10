BK.sim({
  id: "tus-resume",
  title: "Resumable upload (tus): rớt mạng, hỏi offset, gửi tiếp",
  topics: ["upload-resumable"],
  scenario: "Client upload video 100 MB theo giao thức tus thì rớt mạng giữa chừng; xem client biết gửi tiếp từ đâu mà không gửi lại từ đầu.",
  context: "tus chạy trên HTTP: `POST` tạo upload (extension Creation), `PATCH` gửi byte từ offset, `HEAD` hỏi offset thật mà server đã lưu; mọi request đều kèm header `Tus-Resumable` (https://tus.io/protocols/resumable-upload). Tiến độ do **server** giữ vì client không biết byte nào đã thật sự được ghi.",
  nodes: [
    { id: "client", x: 80, y: 150, label: "Client", s: "video 100 MB" },
    { id: "tus", x: 440, y: 150, label: "tus server", s: "offset: —" },
    { id: "store", x: 700, y: 150, label: "Storage", s: "0 MB" },
  ],
  h: 280,
  variants: [
    {
      name: "Rớt mạng rồi resume",
      steps: [
        {
          note: "Client `POST` kèm `Upload-Length: 100MB`; server trả `201` và URL upload trong `Location`.",
          msgs: [["client", "tus", "POST · Upload-Length"], ["tus", "client", "201 · Location: /files/a1", "ok"]],
          set: { tus: "a1 · offset 0", client: "lưu URL /files/a1" },
          detail: "URL `/files/a1` là định danh để resume, nên app lưu nó cùng metadata của file (ví dụ trong localStorage hoặc DB).",
        },
        {
          note: "Client `PATCH` từ offset 0; server ghi và trả `204` kèm `Upload-Offset: 40MB`.",
          msgs: [["client", "tus", "PATCH · Upload-Offset: 0"], ["tus", "store", "ghi 40 MB"], ["tus", "client", "204 · Upload-Offset: 40MB", "ok"]],
          set: { tus: "a1 · offset 40 MB", store: "40 MB" },
          detail: "Offset trong response là phần server **đã lưu**, không phải phần client đã gửi. Body phải có `Content-Type: application/offset+octet-stream`.",
        },
        {
          note: "Client đang gửi tiếp thì **rớt mạng**; nó đã đẩy ra tới byte 70 MB nhưng không nhận response.",
          msgs: [["client", "tus", "PATCH · Upload-Offset: 40MB", "err"]],
          cut: [["client", "tus"]],
          set: { client: "đã gửi tới ~70 MB?", tus: "a1 · offset 62 MB", store: "62 MB" },
          bad: ["client"],
          detail: "Byte đã rời client có thể chưa tới hoặc chưa được ghi: server cố lưu nhiều nhất có thể nhưng chỉ kịp tới 62 MB. Nếu client tự đoán \"gửi tiếp từ 70 MB\" thì file sẽ thủng 8 MB.",
        },
        {
          note: "Mạng có lại, client gọi `HEAD` và nhận `Upload-Offset: 62MB`.",
          msgs: [["client", "tus", "HEAD /files/a1"], ["tus", "client", "200 · Upload-Offset: 62MB", "ok"]],
          uncut: [["client", "tus"]],
          set: { client: "gửi tiếp từ 62 MB" },
          detail: "Server luôn trả `Upload-Offset` trong response `HEAD`, kể cả khi bằng 0, và kèm `Cache-Control: no-store` để không proxy nào trả offset cũ.",
        },
        {
          note: "Client `PATCH` từ 62 MB tới hết; offset bằng `Upload-Length` là upload xong.",
          msgs: [["client", "tus", "PATCH · Upload-Offset: 62MB"], ["tus", "store", "ghi 38 MB"], ["tus", "client", "204 · Upload-Offset: 100MB", "ok"]],
          set: { tus: "a1 · offset 100 MB ✓", store: "100 MB" },
          good: ["store"],
          detail: "Chỉ gửi lại 38 MB thay vì 100 MB. Upload quá `Upload-Expires` (extension expiration) thì không resume được nữa.",
          lesson: "Sau mọi lần đứt, hỏi server offset thật bằng `HEAD` rồi gửi tiếp từ đó; không bao giờ tin vào số byte client nghĩ mình đã gửi.",
        },
      ],
    },
    {
      name: "Hai tab cùng gửi tiếp",
      steps: [
        {
          note: "Upload đang ở offset 62 MB; hai tab cùng `HEAD` và cùng thấy 62 MB.",
          msgs: [["client", "tus", "HEAD ×2"], ["tus", "client", "Upload-Offset: 62MB ×2", "ok"]],
          set: { tus: "a1 · offset 62 MB", client: "tab A, tab B: từ 62 MB" },
          detail: "Retry chồng nhau xảy ra thật: người dùng mở lại trang, hoặc thư viện retry trong khi request cũ còn treo.",
        },
        {
          note: "Tab A `PATCH` từ 62 MB trước và thành công; offset thành 80 MB.",
          msgs: [["client", "tus", "A: PATCH · Upload-Offset: 62MB"], ["tus", "store", "ghi 18 MB"], ["tus", "client", "204 · 80MB", "ok"]],
          set: { tus: "a1 · offset 80 MB", store: "80 MB" },
        },
        {
          note: "Tab B `PATCH` cũng từ 62 MB; offset lệch nên server trả **`409`** và không đổi dữ liệu.",
          msgs: [["client", "tus", "B: PATCH · Upload-Offset: 62MB"], ["tus", "client", "409 Conflict", "err"]],
          set: { client: "B: HEAD lại → 80 MB" },
          good: ["store"],
          detail: "Server so `Upload-Offset` của request với offset hiện tại; lệch thì từ chối, nên byte đã nhận không bị ghi đè.",
          lesson: "`Upload-Offset` trong mỗi `PATCH` là một điều kiện kiểm tra kiểu optimistic concurrency: retry chồng nhau không làm hỏng file.",
        },
      ],
    },
  ],
});
