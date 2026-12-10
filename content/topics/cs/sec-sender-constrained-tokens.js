BK.topic({
  id: "sec-sender-constrained-tokens",
  track: "cs",
  section: "cs-security",
  title: "Token gắn người gửi: DPoP và mTLS",
  goal: "Gắn access token vào khoá của client bằng DPoP hoặc mTLS để token lộ ra không dùng được",
  needs: ["auth", "net-tls"],
  tldr: {
    t: "Bearer token ai cầm cũng dùng được. **Sender-constrained token** gắn vào khoá của client: **DPoP** đòi proof JWT ký mỗi request, **mTLS** đòi đúng chứng chỉ trên kết nối.",
    why: "Token mang claim `cnf` ghi khoá nó thuộc về: `jkt` là thumbprint JWK với DPoP (https://www.rfc-editor.org/rfc/rfc9449), `x5t#S256` là thumbprint chứng chỉ với mTLS (https://www.rfc-editor.org/rfc/rfc8705). Resource server từ chối nếu người gửi không chứng minh được đang giữ private key tương ứng.",
  },
  story: {
    problem: "Access token lọt vào log, proxy hay một service bị chiếm; kẻ cầm nó gọi API như chủ thật tới khi token hết hạn.",
    idea: "Authorization server ghi thumbprint khoá của client vào token; resource server bắt mỗi request chứng minh giữ khoá đó.",
    tradeoff: "Client phải quản lý khoá, resource server phải kiểm thêm, và DPoP cần chống replay proof.",
  },
  diagrams: [
    {
      src: "content/svg/sec-sender-constrained-tokens-dpop.svg",
      caption: "Token mang thumbprint khoá của client trong `cnf.jkt`, nên mỗi request phải kèm proof ký bằng private key và kẻ chỉ trộm token bị từ chối.",
      source: "https://www.rfc-editor.org/rfc/rfc9449",
    },
  ],
  sections: [
    {
      title: "DPoP từ lúc xin token tới lúc gọi API",
      intro: "DPoP chạy ở tầng ứng dụng, dùng header HTTP, nên hợp cả SPA và mobile nơi không có chứng chỉ client.",
      flow: true,
      points: [
        {
          t: "**Client tạo cặp khoá** — giữ private key, không gửi đi đâu.",
          why: "Trong trình duyệt, khoá WebCrypto đặt non-extractable thì token bị lấy trộm một mình là vô dụng (https://www.rfc-editor.org/rfc/rfc9449).",
        },
        {
          t: "**Xin token kèm proof** — header `DPoP` là JWT `typ: dpop+jwt`, có public key trong `jwk`.",
          why: "Proof ký bằng thuật toán bất đối xứng. Payload có `jti` duy nhất, `htm` là method, `htu` là URI không query, `iat` là lúc tạo.",
        },
        {
          t: "**Server gắn token vào khoá** — ghi `cnf.jkt` và trả `token_type` là `DPoP`.",
          why: "`jkt` là JWK SHA-256 Thumbprint theo RFC 7638. Refresh token cấp cho public client cũng bị gắn khoá; confidential client đã bị ràng bởi xác thực client nên không cần.",
        },
        {
          t: "**Gọi API kèm proof mới** — `Authorization: DPoP <token>` cộng header `DPoP` có thêm `ath`.",
          why: "`ath` là base64url của SHA-256 trên chuỗi access token, nên proof chỉ đi được với đúng token đó. Mỗi request một proof, vì `htm`, `htu`, `jti` đổi theo request.",
        },
        {
          t: "**Resource server kiểm** — chữ ký proof, `htm`, `htu`, `iat` còn mới, `ath`, và thumbprint khớp `cnf.jkt`.",
          why: "RFC 9449 §7.1: thiếu một kiểm là không cho truy cập; proof hỏng trả 401 với lỗi `invalid_dpop_proof`. Lưu `jti` để chặn proof dùng lại là tuỳ chọn (§11.1), vì nhiều server sau một endpoint không chung trạng thái.",
        },
      ],
    },
    {
      title: "Chọn DPoP hay token gắn mTLS",
      table: {
        head: ["", "DPoP (RFC 9449)", "mTLS-bound (RFC 8705)"],
        rows: [
          {
            cells: ["Chứng minh giữ khoá", "Proof JWT ký trong header mỗi request.", "Chứng chỉ client trong TLS handshake."],
            why: "Suy luận từ cơ chế: bằng chứng nằm trong handshake của từng kết nối, nên không có proof rời để lấy trộm và gửi lại. Xem TLS & mTLS.",
          },
          {
            cells: ["Claim trong token", "`cnf.jkt`: thumbprint của public key.", "`cnf.x5t#S256`: SHA-256 của chứng chỉ dạng DER."],
            why: "Chứng chỉ lệch thumbprint thì resource server trả 401 với `invalid_token` (https://www.rfc-editor.org/rfc/rfc8705).",
          },
          {
            cells: ["Hợp với", "SPA, mobile, client không có PKI.", "Service-to-service, API B2B đã có PKI."],
            why: "RFC 8705 cho phép chứng chỉ tự ký đăng ký qua `jwks` khi không có CA (`self_signed_tls_client_auth`).",
          },
          {
            cells: ["Điểm yếu", "Phải chống replay proof bằng `iat`, nonce, và nếu được thì `jti`.", "Proxy kết thúc TLS làm mất chứng chỉ client."],
            why: "RFC 8705 để ngoài phạm vi cách proxy chuyển chứng chỉ vào app; tự chuyển qua header thì app phải chỉ tin header từ proxy. Đổi chứng chỉ làm token gắn chứng chỉ cũ hết dùng.",
          },
        ],
      },
    },
    {
      title: "Cần biết khi triển khai",
      points: [
        {
          t: "**RFC 9700 khuyên (SHOULD)** gắn access token vào người gửi bằng mTLS hoặc DPoP.",
          why: "Với refresh token của public client thì bắt buộc (MUST): hoặc sender-constrained, hoặc rotation (https://www.rfc-editor.org/rfc/rfc9700#section-2.2). Xem Authentication & Authorization.",
        },
        {
          t: "**FAPI 2.0 bắt buộc** authorization server chỉ cấp sender-constrained access token, bằng mTLS hoặc DPoP.",
          why: "Client phải hỗ trợ ít nhất một trong hai cách, và xác thực với authorization server bằng mTLS hoặc `private_key_jwt` (https://openid.net/specs/fapi-security-profile-2_0-final.html). Client secret dùng chung không được chấp nhận.",
        },
        {
          t: "**FAPI 2.0 còn bắt buộc PAR và PKCE** ở phía authorization request, tức nửa đầu của luồng trước khi có token.",
          why: "Authorization server phải hỗ trợ PAR có xác thực client, từ chối authorization request không đi qua PAR và chỉ nhận `response_type=code`. Server cũng phải đòi PKCE (Proof Key for Code Exchange, chống dùng lại authorization code bị đánh cắp) với `S256` (https://openid.net/specs/fapi-security-profile-2_0-final.html). PAR được giải thích ở phần kế tiếp; PKCE chi tiết hơn ở bài Authentication & Authorization.",
        },
        {
          t: "**Dùng nonce của server** để proof tạo sẵn không dùng được lâu.",
          why: "Server gửi `DPoP-Nonce`; request thiếu nonce hợp lệ nhận lỗi `use_dpop_nonce` và client thử lại với nonce mới. Không có nonce thì kẻ chiếm client một lúc có thể tạo sẵn proof cho tương lai.",
        },
        {
          t: "**DPoP không chống XSS**: mã độc chạy trong client vẫn ký được proof bằng khoá của app.",
          why: "RFC 9449 coi trường hợp này nằm ngoài phạm vi. DPoP cũng không bảo vệ body request, nên vẫn phải chạy trên HTTPS.",
        },
      ],
    },
    {
      title: "Bảo vệ authorization request: PAR, RAR, JAR",
      intro: "Token gắn với khoá bảo vệ nửa sau của luồng OAuth. Nửa đầu là authorization request đi qua trình duyệt dưới dạng query string, nên dễ bị sửa hoặc lộ.",
      points: [
        {
          t: "**PAR (Pushed Authorization Request)** — client gửi thẳng tham số lên authorization server, trình duyệt chỉ mang `client_id` và `request_uri`.",
          why: "Client POST tham số lên `pushed_authorization_request_endpoint` và xác thực như ở token endpoint, nên server biết client là ai trước khi user tương tác. Server trả `201` kèm `request_uri` và `expires_in` ngắn; client dùng mỗi `request_uri` một lần. Tham số không còn nằm trên URL nên không bị sửa giữa đường, không lộ ra trình duyệt hay log, và không vướng giới hạn độ dài URL. Metadata `require_pushed_authorization_requests` cho biết server bắt buộc PAR (https://www.rfc-editor.org/rfc/rfc9126).",
        },
        {
          t: "**RAR (Rich Authorization Requests)** — `authorization_details` mô tả đúng quyền cần cấp khi `scope` quá chung chung.",
          why: "Đây là mảng JSON, mỗi phần tử có `type`; ví dụ trong RFC là `payment_initiation` chuyển 123,50 EUR tới một IBAN cụ thể, thứ mà một chuỗi scope như `payments` không diễn đạt được. Authorization server hiển thị chi tiết này để user đồng ý và trả lại phần được cấp trong token response. Resource server nhận nó qua claim JWT hoặc introspection và phải kiểm tra lại khi thực thi (https://www.rfc-editor.org/rfc/rfc9396). FAPI 2.0 khuyên dùng RAR khi `scope` không đủ diễn đạt.",
        },
        {
          t: "**JAR (JWT-Secured Authorization Request)** — đóng gói tham số thành request object là JWT do client ký.",
          why: "Chữ ký cho server biết tham số không bị sửa và đúng là do client gửi. Mã hoá thêm bằng JWE thì tham số vẫn được giữ bí mật khi đi qua một bên trung gian giải mã TLS (TLS termination), ví dụ proxy. Server chỉ dùng giá trị trong request object, bỏ qua tham số trùng trên query string (https://www.rfc-editor.org/rfc/rfc9101). Bảng so sánh với FAPI 1.0 trong đặc tả FAPI 2.0 ghi JAR đã được thay bằng PAR.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi \"token bị lộ thì sao\": nói TTL ngắn trước, rồi sender-constrained token để token lộ ra không dùng được.",
  ],
  cards: [
    ["Bearer token khác sender-constrained token ở đâu?", "Bearer ai cầm cũng dùng được. Sender-constrained chỉ dùng được bởi bên chứng minh giữ private key ghi trong `cnf`."],
    ["Vì sao proof DPoP có `ath`?", "`ath` là hash của access token, nên proof chỉ dùng được với đúng token đó."],
    ["Token gắn mTLS gặp vấn đề gì sau load balancer?", "LB kết thúc TLS thì app không thấy chứng chỉ client, nên không so được với `cnf.x5t#S256`."],
  ],
});
