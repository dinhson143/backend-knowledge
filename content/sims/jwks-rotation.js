BK.sim({
  id: "jwks-rotation",
  title: "Xoay khoá ký JWT: publish k2 trước, ký bằng k2, giữ k1 tới khi token cũ hết hạn",
  topics: ["signing-key-rotation"],
  scenario: "Auth server thay khoá ký `k1` bằng `k2` trong lúc client vẫn cầm token ký bằng `k1` còn hạn; so xoay đúng thứ tự với gỡ `k1` quá sớm.",
  context: "Token mang `kid` trong header để verifier chọn khoá trong JWKS; JWKS nên giữ khoá vừa thôi dùng thêm một thời gian (https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys). Microsoft khuyên verifier làm mới khoá mỗi giờ ở nền, và tải lại khi gặp `kid` lạ không quá một lần mỗi 5 phút (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover).",
  nodes: [
    { id: "auth", x: 110, y: 60, label: "Auth server", s: "ký bằng k1" },
    { id: "jwks", x: 400, y: 60, label: "JWKS", s: "k1" },
    { id: "client", x: 690, y: 60, label: "Client", s: "token kid=k1" },
    { id: "cache", x: 400, y: 240, label: "Cache verifier", s: "k1" },
    { id: "api", x: 690, y: 240, label: "API" },
  ],
  h: 300,
  variants: [
    {
      name: "Xoay đúng thứ tự",
      steps: [
        {
          note: "Auth server sinh `k2` và **publish** vào JWKS nhưng vẫn ký bằng `k1`.",
          msgs: [["auth", "jwks", "thêm kid=k2"]],
          set: { jwks: "k1 (đang ký), k2 (chưa ký)" },
          detail: "Auth0 luôn công bố cả khoá hiện tại và khoá kế tiếp (https://auth0.com/docs/get-started/tenant-settings/signing-keys/rotate-signing-keys).",
        },
        {
          note: "Verifier làm mới cache theo chu kỳ và nhận cả `k1` lẫn `k2`.",
          msgs: [["cache", "jwks", "GET jwks_uri"], ["jwks", "cache", "k1, k2", "ok"]],
          set: { cache: "k1, k2" },
          detail: "Khoảng chờ từ lúc publish tới lúc bắt đầu ký không ngắn hơn chu kỳ làm mới JWKS dài nhất của verifier.",
        },
        {
          note: "Auth server chuyển sang ký bằng `k2`; token mới mang `kid=k2` và được API chấp nhận ngay.",
          msgs: [["auth", "client", "token mới kid=k2"], ["client", "api", "Bearer (kid=k2)"], ["api", "cache", "tìm kid=k2"], ["api", "client", "200", "ok"]],
          set: { auth: "ký bằng k2", client: "token kid=k1 và kid=k2" },
          good: ["api"],
        },
        {
          note: "Token cũ `kid=k1` còn hạn vẫn qua được, vì `k1` còn trong JWKS và cache.",
          msgs: [["client", "api", "Bearer (kid=k1)"], ["api", "cache", "tìm kid=k1"], ["api", "client", "200", "ok"]],
          good: ["api", "client"],
          detail: "Giữ `k1` ít nhất bằng TTL dài nhất của token ký bằng nó, cộng clock skew.",
        },
        {
          note: "Token cuối ký bằng `k1` đã hết hạn, auth server **gỡ** `k1` khỏi JWKS.",
          msgs: [["auth", "jwks", "gỡ kid=k1"], ["cache", "jwks", "GET jwks_uri"], ["jwks", "cache", "k2", "ok"]],
          set: { jwks: "k2", cache: "k2", client: "token kid=k2" },
          good: ["jwks", "cache"],
          lesson: "Tách ba mốc publish, bắt đầu ký, gỡ khoá và chờ đủ cache với TTL ở giữa thì không request nào gặp `kid` mà verifier không có.",
        },
      ],
    },
    {
      name: "Gỡ k1 sớm hơn TTL token",
      steps: [
        {
          note: "Auth server ký bằng `k2` rồi gỡ `k1` ngay, trong khi token `kid=k1` phát ra vài phút trước vẫn còn hạn.",
          msgs: [["auth", "jwks", "gỡ kid=k1", "warn"]],
          set: { auth: "ký bằng k2", jwks: "k2", cache: "k1, k2" },
        },
        {
          note: "Verifier làm mới cache theo chu kỳ, và `k1` biến mất khỏi cache.",
          msgs: [["cache", "jwks", "GET jwks_uri"], ["jwks", "cache", "k2"]],
          set: { cache: "k2" },
          detail: "Verifier cache theo `kid` có thể còn nhận `k1` thêm một lúc, nhưng tới khi entry hết hạn thì lỗi lộ ra.",
        },
        {
          note: "Client gửi token `kid=k1` còn hạn; API không tìm thấy khoá và trả **401**.",
          msgs: [["client", "api", "Bearer (kid=k1)"], ["api", "cache", "tìm kid=k1", "err"], ["api", "client", "401", "err"]],
          set: { api: "từ chối kid=k1" },
          bad: ["api", "client"],
          detail: "Tải lại JWKS khi gặp `kid` lạ cũng vô ích vì `k1` đã bị gỡ ở nguồn. Mọi user cầm token cũ phải đăng nhập lại.",
          lesson: "Gỡ khoá trước khi token cuối ký bằng nó hết hạn biến một lần xoay định kỳ thành sự cố 401 hàng loạt; chỉ chấp nhận cái giá này khi khoá bị lộ.",
        },
      ],
    },
  ],
});
