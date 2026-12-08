BK.topic({
  id: "signing-key-rotation",
  track: "sd",
  section: "sd-core",
  title: "Signing Key Rotation & JWKS",
  goal: "Xoay khoá ký token mà không làm rớt request, và gỡ khoá nhanh khi khoá bị lộ",
  needs: ["auth", "secrets-management"],
  tldr: {
    t: "Xoay khoá ký theo thứ tự: **publish khoá mới vào JWKS trước**, chờ cache của verifier làm mới, mới ký bằng khoá mới, **giữ khoá cũ** tới khi token cuối ký bằng nó hết hạn.",
    why: "Mỗi token mang `kid` trong header để verifier chọn khoá trong JWKS (JSON Web Key Set). OIDC Core §10.1.1 để issuer tự chọn lúc dùng khoá mới và yêu cầu JWKS SHOULD giữ khoá vừa thôi dùng thêm một thời gian (https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys).",
  },
  story: {
    problem: "Issuer tạo khoá mới và ký ngay; service cache JWKS cũ mà không tự tải lại sẽ từ chối token mới.",
    idea: "Tách ba mốc publish, bắt đầu ký, gỡ khoá; giữa hai mốc chờ đủ lâu cho cache và token cũ hết hạn.",
    tradeoff: "Một vòng xoay kéo dài bằng cache cộng TTL token; khoá bị lộ thì phải chấp nhận rớt token để gỡ ngay.",
  },
  diagrams: [
    {
      src: "content/svg/signing-key-rotation-timeline.svg",
      caption: "Xoay khoá ký theo ba mốc publish, bắt đầu ký, gỡ; mỗi khoảng chờ dài hơn cache JWKS hoặc TTL token dài nhất.",
      source: "https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys",
    },
  ],
  sections: [
    {
      title: "Xoay khoá định kỳ",
      intro: "Năm bước phía issuer; phía verifier xem Authentication & Authorization. Đảo hai bước là có lúc verifier không có khoá để kiểm token.",
      flow: true,
      points: [
        {
          t: "**Sinh và publish khoá mới** — thêm vào JWKS với `kid` mới, chưa dùng để ký.",
          why: "Auth0 luôn công bố cả khoá hiện tại và khoá kế tiếp trong discovery document (https://auth0.com/docs/get-started/tenant-settings/signing-keys/rotate-signing-keys). Entra ID cũng luôn có nhiều hơn một khoá hợp lệ, vì một khoá sắp xoay và khoá khác thay nó (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover).",
        },
        {
          t: "**Chờ cache verifier làm mới** — thời gian chờ không ngắn hơn chu kỳ làm mới JWKS dài nhất của verifier.",
          why: "Microsoft khuyên verifier làm mới khoá mỗi giờ ở nền. Verifier có tự tải lại khi gặp `kid` lạ, nhưng bị chặn tần suất (Microsoft: không quá một lần mỗi 5 phút), nên không nên dựa vào đường này (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover). Con số chờ cụ thể là suy luận từ chu kỳ cache, không có chuẩn nào ấn định.",
        },
        {
          t: "**Chuyển sang ký bằng khoá mới** — token mới mang `kid` mới, token cũ vẫn kiểm bằng khoá cũ.",
          why: "Theo OIDC Core §10.1.1, issuer báo việc đổi khoá chỉ bằng giá trị `kid`; verifier thấy `kid` lạ thì quay lại `jwks_uri` để tải lại.",
        },
        {
          t: "**Giữ khoá cũ trong JWKS** ít nhất bằng TTL dài nhất của token ký bằng nó, cộng clock skew.",
          why: "Token ký bằng khoá cũ vẫn hợp lệ tới khi khoá cũ bị thu hồi (https://auth0.com/docs/get-started/tenant-settings/signing-keys/rotate-signing-keys). Tính theo `exp` là suy luận: chuẩn chỉ nói giữ trong một khoảng hợp lý. Nếu issuer ký cả loại token sống lâu hơn bằng cùng khoá thì mốc là TTL của loại đó.",
        },
        {
          t: "**Gỡ khoá cũ khỏi JWKS** — verifier làm mới cache xong thì token ký bằng khoá cũ bị từ chối.",
          why: "Auth0 chỉ cho thu hồi khoá đã thôi dùng, nghĩa là phải xoay trước rồi mới thu hồi, và khoá đã thu hồi không dùng lại được (https://auth0.com/docs/get-started/tenant-settings/signing-keys/revoke-signing-keys). Verifier cache khoá theo `kid` có thể còn nhận khoá cũ tới khi entry hết hạn; với xoay định kỳ điều này vô hại vì token cũ đã hết hạn.",
        },
      ],
    },
    {
      title: "Xoay định kỳ hay xoay khẩn cấp",
      table: {
        head: ["", "Định kỳ", "Khẩn cấp (khoá bị lộ)"],
        rows: [
          ["Publish khoá mới trước", "Có, chờ cache làm mới", "Có, nhưng không chờ"],
          ["Gỡ khoá cũ", "Khi token cuối hết hạn", "Ngay lập tức"],
          {
            cells: ["Token đang sống", "Vẫn hợp lệ tới `exp`", "Bị từ chối, user phải đăng nhập lại"],
            why: "Khoá lộ thì kẻ tấn công ký được token mới với `exp` tuỳ ý, nên mọi token ký bằng khoá đó đều không còn tin được.",
          },
          {
            cells: ["Cache của verifier", "Tự làm mới theo chu kỳ", "Phải ép tải lại JWKS"],
            why: "Thuật toán mẫu của Microsoft cache từng khoá theo `kid` với TTL 24 giờ, gia hạn mỗi lần làm mới (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover). Khoá đã gỡ khỏi JWKS vẫn có thể được chấp nhận tới khi entry hết hạn, nên cần một kênh ép verifier tải lại, ví dụ deploy lại.",
          },
        ],
      },
    },
    {
      title: "Phía verifier và vận hành",
      points: [
        {
          t: "**Verifier nhận mọi khoá trong JWKS** và chọn theo `kid`; không giả định chỉ có một khoá hay thứ tự khoá.",
          why: "Microsoft ghi rõ thứ tự khoá trong JSON không mang nghĩa, và số khoá có thể đổi theo thời gian (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover).",
        },
        {
          t: "**Không hardcode public key** vào config hay image; lấy từ `jwks_uri` của issuer.",
          why: "Khoá có thể bị xoay khẩn cấp bất kỳ lúc nào, không báo trước. App chỉ hỗ trợ một khoá hoặc cập nhật khoá bằng tay bị Microsoft đánh giá là kém an toàn và kém tin cậy hơn (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover).",
        },
        {
          t: "**Tải JWKS lỗi thì giữ bản tốt cuối cùng**, chỉ ghi log, không xoá cache.",
          why: "Thuật toán của Microsoft tiếp tục chạy bằng cấu hình tốt cuối cùng khi không tải được bản mới (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover). Xoá cache lúc IdP chập chờn biến sự cố của IdP thành sự cố của mọi service.",
        },
        {
          t: "**Tách khoá cho ID token và access token không thay được** việc kiểm `typ` và `aud`.",
          why: "RFC 9068 §5: resource server phải nhận chữ ký từ mọi khoá issuer publish, nên lộ một khoá là giả được mọi loại token. Chặn nhầm loại token bằng `typ` là `at+jwt` và `aud` riêng (https://www.rfc-editor.org/rfc/rfc9068).",
        },
        {
          t: "**Trust bundle của workload tự xoay**: SPIFFE trust bundle chứa public key cho cả X.509-SVID và JWT-SVID.",
          why: "Nội dung trust bundle được xoay thường xuyên và workload lấy bản mới qua Workload API, không cần cấu hình tay (https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/). Xem Service-to-Service Authentication.",
        },
        {
          t: "**Diễn tập xoay khoá ở môi trường dev** trước khi làm ở production.",
          why: "Auth0 khuyên thử xoay trên tenant dev trước (https://auth0.com/docs/get-started/tenant-settings/signing-keys/rotate-signing-keys). Microsoft có script ép app dùng từng khoá để kiểm app có tự xoay được không (https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover).",
        },
      ],
    },
  ],
  tips: [
    "Thời gian chờ: publish trước tối thiểu một chu kỳ cache JWKS; giữ khoá cũ tối thiểu bằng TTL token dài nhất.",
  ],
  cards: [
    [
      "Vì sao không ký bằng khoá mới ngay khi vừa tạo?",
      "Verifier có thể còn cache JWKS cũ chưa có `kid` mới. Nếu nó không tự tải lại, hoặc tải lại bị chặn tần suất, token mới bị từ chối.",
    ],
    [
      "Khi nào được gỡ khoá cũ khỏi JWKS?",
      "Khi token cuối ký bằng nó đã hết hạn, cộng clock skew. Gỡ sớm hơn thì token còn hạn bị từ chối.",
    ],
    [
      "Khoá ký bị lộ thì làm gì?",
      "Ký ngay bằng khoá mới, gỡ khoá lộ khỏi JWKS, ép verifier tải lại; chấp nhận token đang sống bị từ chối.",
    ],
  ],
});
