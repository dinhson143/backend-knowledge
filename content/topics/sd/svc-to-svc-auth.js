BK.topic({
  id: "svc-to-svc-auth",
  track: "sd",
  section: "sd-core",
  title: "Service-to-Service Authentication",
  goal: "Chứng minh workload nào đang gọi và mang quyền user qua từng hop bằng token đúng audience",
  needs: ["auth", "service-mesh"],
  tldr: {
    t: "Một lời gọi giữa service trả lời hai câu: **workload nào đang gọi** (mTLS, SPIFFE ID, client credentials) và **gọi thay ai** (token exchange). Mỗi token chỉ mang `aud` của đúng service đích.",
    why: "mTLS chứng minh tiến trình giữ private key của chứng chỉ, không nói user nào bấm nút. Token có `aud` hẹp không đem sang service khác dùng được, nên một service bị chiếm không biến thành chìa khoá vạn năng (https://www.rfc-editor.org/rfc/rfc8707).",
  },
  story: {
    problem: "Service A chuyển nguyên token user xuống B, C, D; chiếm được một service là cầm token gọi mọi service còn lại.",
    idea: "Mỗi hop đổi token tại STS: token mới chỉ có `aud` của service kế tiếp, ghi cả user lẫn service đang gọi.",
    tradeoff: "Thêm một lời gọi STS mỗi hop và STS thành phụ thuộc quan trọng; phải cache token theo audience.",
  },
  diagrams: [
    {
      src: "content/svg/svc-to-svc-auth-token-exchange.svg",
      caption: "Token exchange qua một hop: A đổi token user tại STS lấy token chỉ có aud của B, ghi cả user (sub) lẫn service đang gọi (act).",
      source: "https://www.rfc-editor.org/rfc/rfc8693",
    },
  ],
  table: {
    head: ["Cách", "Chứng minh điều gì", "Bí mật nằm đâu", "Mang danh tính user?"],
    rows: [
      {
        cells: ["API key tĩnh", "Bên gọi cầm đúng chuỗi bí mật", "Config hoặc secret store, sống lâu", "Không"],
        why: "Chuỗi không gắn với workload nào: bản bị trộm và bản thật trông giống hệt nhau trong log. Lộ một lần thì dùng được tới khi có người xoay tay.",
      },
      {
        cells: ["Client credentials", "Client đã đăng ký với authorization server", "Client secret, hoặc private key ký assertion", "Không, token chỉ có danh tính service"],
        why: "RFC 6749 §4.4: grant này chỉ dành cho confidential client, và response SHOULD NOT có refresh token (https://www.rfc-editor.org/rfc/rfc6749#section-4.4).",
      },
      {
        cells: ["mTLS với X.509-SVID", "Workload giữ private key của chứng chỉ ngắn hạn", "Workload API cấp và xoay tự động", "Không"],
        why: "SVID là giấy tờ danh tính SPIFFE cấp cho workload. X.509-SVID chứa đúng một SPIFFE ID ở URI SAN; validator gặp nhiều URI SAN phải từ chối (https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md). Workload không cần deploy kèm secret nào để gọi Workload API (https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/).",
      },
      {
        cells: ["Token exchange (RFC 8693)", "Service đang gọi và user gốc", "Token mới đổi tại STS cho từng service đích", "Có: `sub` là user, `act` là service"],
        why: "STS (security token service) nhận token đang có và trả token mới cho đích khác (https://www.rfc-editor.org/rfc/rfc8693).",
      },
    ],
  },
  points: [
    {
      t: "**Danh tính workload khác quyền user**: mTLS cho biết pod `payments` đang gọi, không cho biết user nào được làm gì.",
      why: "Chuẩn X.509-SVID chỉ quy định cấu trúc và cách kiểm chứng chỉ; quyền theo SPIFFE ID do policy của ứng dụng hoặc mesh quyết. Istio tách hai nguồn này: peer mTLS thành `source.principal`, JWT thành `request.auth.principal` (https://istio.io/latest/docs/concepts/security/).",
    },
    {
      t: "**SPIFFE ID** (tên chuẩn của workload) có dạng `spiffe://<trust domain>/<path>`; SPIRE chỉ cấp SVID sau khi xác minh node và workload.",
      why: "SVID (SPIFFE Verifiable Identity Document) là chứng chỉ X.509 hoặc JWT mang SPIFFE ID; SPIRE là bản cài đặt cấp SVID. Bước xác minh (attestation): agent hỏi kernel hoặc kubelet xem process đang gọi là ai, rồi so selector (UID, namespace, service account) với registration entry (https://spiffe.io/docs/latest/spire-about/spire-concepts/). Danh tính suy từ nơi workload chạy, nên không phải deploy kèm secret dài hạn nào.",
    },
    {
      t: "**Ưu tiên X.509-SVID hơn JWT-SVID**; chỉ dùng JWT-SVID khi có proxy L7 hoặc LB chen giữa hai workload.",
      why: "JWT là bearer token: ai chặn được thì gửi lại được (replay). Chứng chỉ chỉ dùng được khi có private key đi kèm. SPIFFE khuyên dùng X.509-SVID bất cứ khi nào có thể (https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/).",
    },
    {
      t: "**Client credentials nên dùng `private_key_jwt`** thay client secret khi authorization server hỗ trợ.",
      why: "`private_key_jwt` là tên phương thức trong OIDC Core §9 (https://openid.net/specs/openid-connect-core-1_0.html#ClientAuthentication): client ký một JWT ngắn hạn, gửi kèm `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`. Theo RFC 7523, `sub` là `client_id`, `aud` phải là authorization server (https://www.rfc-editor.org/rfc/rfc7523). Private key không rời service, còn client secret đi qua mạng ở mỗi lần xin token.",
    },
    {
      t: "**Mỗi service đích một `aud`**: xin token kèm `resource` của đích, và service từ chối token mà `aud` không có chính nó.",
      why: "RFC 8707 cho client nêu `resource`, authorization server SHOULD giới hạn `aud` theo nó. RFC 9068 §4: resource server MUST từ chối token thiếu audience của mình; §5: issuer MUST dùng `aud` khác nhau cho resource khác nhau (https://www.rfc-editor.org/rfc/rfc9068). Một token nhiều `aud` thì các service đó dùng được token của nhau.",
    },
    {
      t: "**Delegation giữ dấu vết service** qua claim `act`; **impersonation** làm service không phân biệt được với user.",
      why: "RFC 8693 §1.1: impersonation nghĩa là A trở thành B trong phạm vi quyền của token. §4.1: `act` lồng nhau ghi chuỗi actor, nhưng kiểm quyền MUST chỉ dựa vào claim cấp ngoài và actor hiện tại; actor trước chỉ để tham khảo (https://www.rfc-editor.org/rfc/rfc8693#section-4.1).",
    },
  ],
  sections: [
    {
      title: "Token exchange qua một hop",
      intro: "Client gọi service A, A cần gọi B thay user. Năm bước sau đổi token của A thành token chỉ dùng được ở B.",
      flow: true,
      points: [
        {
          t: "**Client gọi A** — token có `aud` là A, A kiểm chữ ký, `iss`, `aud` như mọi resource server.",
          why: "A chỉ được nhận token phát cho chính nó. Token phát cho service khác thì từ chối, không đem đi đổi (https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow).",
        },
        {
          t: "**A gọi STS** với `grant_type` token exchange, `subject_token` là token user, `audience` hoặc `resource` là B.",
          why: "`grant_type=urn:ietf:params:oauth:grant-type:token-exchange`; `subject_token` và `subject_token_type` bắt buộc; `actor_token` tuỳ chọn để nêu bên đang hành động (https://www.rfc-editor.org/rfc/rfc8693#section-2.1).",
        },
        {
          t: "**A tự xác thực với STS** bằng `private_key_jwt` hoặc mTLS, không chỉ gửi token user.",
          why: "RFC 8693 để STS tự chọn có bắt client xác thực hay không, nhưng cảnh báo bỏ bước này thì ai cầm được token bị lộ cũng đổi được.",
        },
        {
          t: "**STS áp chính sách** rồi cấp token mới: `aud` là B, `sub` là user, `act` là A, `scope` hẹp hơn.",
          why: "STS quyết định A có được hành động thay user tới B không; claim `may_act` trong token gốc là một đầu vào cho quyết định đó (RFC 8693 §4.4). Quyền xin được là tích Descartes của các scope và các đích; xin quá nhiều đích thì STS trả `invalid_target`.",
        },
        {
          t: "**A gọi B bằng token mới** — B kiểm `aud`, rồi quyết quyền theo cả user lẫn service đang gọi.",
          why: "B thấy cùng lúc user nào và service nào, nên viết được luật kiểu: chỉ `orders` mới được đọc địa chỉ của user. Cách làm thường gặp (không phải yêu cầu của RFC): A cache token theo cặp user và đích tới gần `exp` để không gọi STS ở mọi request.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Chuyển tiếp nguyên token user** xuống service phía sau cho nhanh.",
          why: "Token mang `aud` của service đầu: service sau kiểm đúng `aud` thì phải từ chối, còn nếu nhận thì audience đang quá rộng. Microsoft ghi rõ không gửi token phát cho middle tier tới bất kỳ đâu ngoài audience của nó (https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow).",
        },
        {
          t: "**Bật mesh xong coi như có mTLS** mà chưa đặt chế độ `STRICT`.",
          why: "Policy cấp mesh không đặt mode thì mặc định là `PERMISSIVE`: workload nhận cả mTLS lẫn plaintext (https://istio.io/latest/docs/concepts/security/). `PERMISSIVE` dành cho lúc chuyển đổi; quên chuyển sang `STRICT` thì service ngoài mesh vẫn gọi vào được.",
        },
        {
          t: "**Đọc token ServiceAccount một lần** lúc khởi động rồi giữ trong bộ nhớ.",
          why: "Projected token có `audience` và `expirationSeconds` riêng; kubelet làm mới file khi token quá 80% TTL hoặc quá 24 giờ. App phải tự đọc lại file, ví dụ mỗi 5 phút (https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/).",
        },
        {
          t: "**Coi On-Behalf-Of của Entra ID là RFC 8693** nguyên bản.",
          why: "OBO dùng `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer` kèm `requested_token_use=on_behalf_of`, và chỉ chạy cho user principal; token app-only phải dùng client credentials (https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow).",
        },
      ],
    },
  ],
  tips: [
    "Trả lời theo hai lớp: workload chứng minh mình bằng gì, và quyền user đi qua từng hop bằng token có `aud` nào.",
  ],
  cards: [
    [
      "Có mTLS giữa mọi service rồi, còn cần kiểm quyền không?",
      "Còn. mTLS chỉ cho biết workload nào gọi; vẫn cần policy theo SPIFFE ID và kiểm quyền user ở từng service.",
    ],
    [
      "Vì sao không chuyển nguyên token user xuống service sau?",
      "Token mang `aud` của service đầu nên service sau phải từ chối. Nếu nhận, chiếm một service là gọi được mọi service khác.",
    ],
    [
      "Delegation khác impersonation thế nào trong token exchange?",
      "Delegation: token mới có `act` ghi service đang làm thay user. Impersonation: service mang danh user, bên nhận không phân biệt được.",
    ],
  ],
});
