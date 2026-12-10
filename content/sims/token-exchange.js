BK.sim({
  id: "token-exchange",
  title: "Token exchange (RFC 8693): Service A đổi token user lấy token chỉ dùng được ở B",
  topics: ["svc-to-svc-auth"],
  scenario: "Client gọi Service A, A cần gọi Service B thay user; so cách đổi token tại STS với cách chuyển nguyên token user xuống B.",
  context: "A gửi token user tới STS với `grant_type=urn:ietf:params:oauth:grant-type:token-exchange`, `subject_token` và đích B, rồi nhận token mới (https://www.rfc-editor.org/rfc/rfc8693#section-2.1). Resource server MUST từ chối token không có audience của mình (https://www.rfc-editor.org/rfc/rfc9068).",
  nodes: [
    { id: "client", x: 85, y: 160, label: "Client", s: "token aud=A" },
    { id: "a", x: 390, y: 160, label: "Service A", s: "kiểm aud=A" },
    { id: "sts", x: 700, y: 55, label: "STS", s: "chính sách đổi token" },
    { id: "b", x: 700, y: 265, label: "Service B", s: "chỉ nhận aud=B" },
  ],
  h: 320,
  variants: [
    {
      name: "Đổi token tại STS",
      steps: [
        {
          note: "Client gọi A bằng token có `aud` là A; A kiểm chữ ký, `iss` và `aud` như mọi resource server.",
          msgs: [["client", "a", "Bearer token aud=A"]],
          set: { a: "token user hợp lệ" },
          detail: "A chỉ nhận token phát cho chính nó; token phát cho service khác thì từ chối, không đem đi đổi. Microsoft ghi cùng quy tắc cho luồng On-Behalf-Of: app không được đổi token có `aud` của app khác mà phải từ chối nó (https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow).",
        },
        {
          note: "A gửi token user làm `subject_token` tới STS, xin token cho đích B, và tự xác thực bằng `private_key_jwt`.",
          msgs: [["a", "sts", "subject_token, resource=B"], ["a", "sts", "client_assertion (private_key_jwt)"]],
          detail: "RFC 8693 để STS tự chọn có bắt client xác thực không, nhưng cảnh báo bỏ bước này thì ai cầm token bị lộ cũng đổi được qua STS (https://www.rfc-editor.org/rfc/rfc8693#section-2.1). Tham số `actor_token` (token chứng minh danh tính bên đang hành động) là tuỳ chọn.",
        },
        {
          note: "STS áp chính sách rồi cấp token mới: `aud` là B, `sub` là user, `act` là A, scope hẹp hơn.",
          msgs: [["sts", "a", "token aud=B sub=user act=A", "ok"]],
          set: { sts: "cấp cho A, đích B", a: "giữ token aud=B" },
          detail: "STS quyết A có được hành động thay user tới B không; claim `may_act` trong token gốc là một đầu vào (RFC 8693 §4.4). Claim `act` giữ dấu vết service, đó là delegation chứ không phải impersonation.",
        },
        {
          note: "A gọi B bằng token mới; B thấy `aud` là chính nó và quyết quyền theo cả user lẫn A.",
          msgs: [["a", "b", "Bearer token aud=B"], ["b", "a", "200", "ok"]],
          good: ["b", "a"],
          detail: "B viết được luật kiểu \"chỉ `orders` mới được đọc địa chỉ của user\". Cách làm thường gặp: A cache token theo cặp user và đích tới gần `exp`.",
          lesson: "Mỗi hop đổi token lấy `aud` của đúng service kế tiếp, nên token lọt ra ở một service không dùng được ở service khác.",
        },
      ],
    },
    {
      name: "Chuyển nguyên token user",
      steps: [
        {
          note: "Client gọi A bằng token có `aud` là A; A kiểm token hợp lệ.",
          msgs: [["client", "a", "Bearer token aud=A"]],
          set: { a: "token user hợp lệ" },
        },
        {
          note: "A bỏ qua STS và chuyển nguyên token user xuống B; B kiểm `aud`, không thấy chính nó, trả **401**.",
          msgs: [["a", "b", "Bearer token aud=A", "warn"], ["b", "a", "401: aud không phải B", "err"]],
          set: { b: "từ chối aud=A" },
          bad: ["a"],
          detail: "RFC 9068 §4: resource server MUST từ chối token thiếu audience của mình. Microsoft cũng ghi rõ không gửi token phát cho middle tier tới đâu ngoài audience của nó (https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow).",
        },
        {
          note: "Nếu B bỏ qua kiểm `aud` thì B nhận token, và kẻ chiếm được B cầm token đó gọi ngược A thay user.",
          msgs: [["a", "b", "Bearer token aud=A"], ["b", "a", "gọi A bằng token user", "err"]],
          set: { b: "nhận mọi token (sai)", a: "nhận token B gửi lại" },
          bad: ["b", "a"],
          detail: "Token đi qua nhiều service thì chiếm một service là có chìa khoá cho các service kia. Token có nhiều `aud` cũng vậy: RFC 8707 cảnh báo mỗi service trong danh sách audience đều dùng được token đó để gọi các service còn lại (https://www.rfc-editor.org/rfc/rfc8707#section-3).",
          lesson: "Chuyển nguyên token user hoặc bị từ chối khi B kiểm đúng `aud`, hoặc biến mỗi service thành chìa khoá vạn năng khi B không kiểm.",
        },
      ],
    },
  ],
});
