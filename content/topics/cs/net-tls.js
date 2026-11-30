BK.topic({
  id: "net-tls",
  track: "cs",
  section: "cs-net",
  title: "TLS & mTLS",
  goal: "Giải thích TLS handshake, chuỗi chứng chỉ và khi nào cần mTLS",
  needs: ["net-tcp-deep"],
  tldr: {
    t: "TLS cho kết nối **bí mật, toàn vẹn, xác thực**. TLS 1.3 xong trong **1 RTT**: Diffie-Hellman tạo khoá phiên, chứng chỉ chứng minh danh tính. **mTLS**: client cũng đưa chứng chỉ.",
    why: "Khoá phiên từ Diffie-Hellman tạm thời nên lộ private key sau này không giải mã được phiên cũ (https://www.rfc-editor.org/rfc/rfc8446#section-1.2). Diffie-Hellman không biết bên kia là ai, nên cần chứng chỉ.",
  },
  story: {
    problem: "Service A gửi API key qua mạng nội bộ; máy bị chiếm đọc được key và gọi B như A.",
    idea: "**mTLS** cấp mỗi service một chứng chỉ, danh tính chứng minh bằng private key, không bằng chuỗi bí mật trong header.",
    tradeoff: "Cần PKI: CA nội bộ, cấp, xoay vòng, thu hồi chứng chỉ; thường giao cho service mesh.",
  },
  table: {
    head: ["Bước TLS 1.3", "Ai gửi gì", "Để làm gì"],
    rows: [
      {
        cells: ["1. ClientHello", "Client: cipher suite, `key_share`, SNI", "Gửi sẵn khoá, tiết kiệm một vòng"],
        why: "Gửi sẵn `key_share` nên TLS 1.3 cần 1 RTT, TLS 1.2 cần 2 (https://www.rfc-editor.org/rfc/rfc8446#section-2). SNI đi dạng rõ, người giữa thấy tên miền.",
      },
      {
        cells: ["2. ServerHello", "Server: cipher đã chọn, `key_share`", "Hai bên có shared secret, từ đây mã hoá"],
        why: "Mọi tin handshake sau ServerHello đều được mã hoá, kể cả chứng chỉ.",
      },
      {
        cells: ["3. Certificate + CertificateVerify", "Server: chuỗi chứng chỉ, chữ ký lên handshake", "Chứng minh giữ private key"],
        why: "Chứng chỉ ai cũng copy được; chỉ chữ ký lên toàn bộ handshake mới chứng minh sở hữu key (https://www.rfc-editor.org/rfc/rfc8446#section-4.4.3).",
      },
      {
        cells: ["4. Finished", "Cả hai: MAC trên transcript", "Phát hiện handshake bị sửa"],
        why: "Kẻ giữa xoá bớt cipher suite thì transcript hai bên khác nhau, Finished không khớp.",
      },
      {
        cells: ["(mTLS) CertificateRequest", "Server đòi; client gửi chứng chỉ và ký", "Server xác thực client"],
        why: "Server MAY đòi chứng chỉ client (https://www.rfc-editor.org/rfc/rfc8446#section-4.3.2); client gửi thì MUST kèm `CertificateVerify`.",
      },
    ],
  },
  points: [
    {
      t: "**Chuỗi chứng chỉ**: leaf, rồi intermediate, tới CA gốc có sẵn trong trust store; CA gốc có thể không gửi (https://www.rfc-editor.org/rfc/rfc8446#section-4.4.2).",
      why: "Lỗi hay gặp: server quên gửi intermediate. Trình duyệt đã cache vẫn chạy, curl hay service backend thì báo lỗi (https://www.rfc-editor.org/rfc/rfc5280#section-6.1).",
    },
    {
      t: "**Kiểm tên miền là bước riêng**: so với **subjectAltName**, không dùng Common Name (https://www.rfc-editor.org/rfc/rfc9525).",
      why: "Bỏ kiểm tên thì chứng chỉ hợp lệ của domain kẻ tấn công cũng qua. Python phải bật `check_hostname` (https://docs.python.org/3/library/ssl.html).",
    },
    {
      t: "**TLS 1.3 so với 1.2**: chỉ còn AEAD, bỏ RSA và DH tĩnh nên luôn có forward secrecy, mã hoá handshake, thêm 0-RTT.",
      why: "Mỗi thứ bị bỏ từng là nguồn lỗ hổng. Python từ 3.10 đặt TLS 1.2 làm tối thiểu mặc định.",
    },
    {
      t: "**0-RTT có thể bị replay** giữa các kết nối (https://www.rfc-editor.org/rfc/rfc8446#section-8). Chỉ dùng cho request idempotent, không cho `POST /payments`.",
    },
    {
      t: "**Khi nào cần mTLS**: service-to-service kiểu zero trust, API B2B, thiết bị IoT. Không hợp cho người dùng trình duyệt; ở đó dùng session hay OAuth.",
      why: "mTLS xác thực service, quyền chi tiết vẫn ở tầng ứng dụng. Istio cấp và xoay vòng chứng chỉ tự động, không sửa code (https://istio.io/latest/docs/concepts/security/).",
    },
    {
      t: "**TLS termination** thường ở LB hoặc CDN. Từ LB vào app: plaintext trong mạng riêng, re-encrypt, hoặc mTLS.",
      why: "Kết thúc ở LB thì app không thấy chứng chỉ client. mTLS tới app cần LB pass-through L4 hoặc chuyển thông tin qua header tin được.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: context TLS phía client và phía server mTLS (Python `ssl`)",
      code: {
        lang: "python",
        lines: [
          "import ssl",
          "",
          "def client_ctx(ca_file=None):",
          ["    ctx = ssl.create_default_context(cafile=ca_file)", "Mặc định `CERT_REQUIRED` + `check_hostname=True`."],
          ["    ctx.minimum_version = ssl.TLSVersion.TLSv1_3", "Chỉ nhận TLS 1.3; bỏ dòng này nếu còn server cũ."],
          "    return ctx",
          "",
          "def mtls_server_ctx(cert, key, client_ca):",
          "    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)",
          ["    ctx.load_cert_chain(cert, key)", "PEM chứa leaf **và** intermediate."],
          ["    ctx.load_verify_locations(client_ca)", "CA nội bộ để kiểm chứng chỉ client."],
          ["    ctx.verify_mode = ssl.CERT_REQUIRED", "Bắt client đưa chứng chỉ: đây là mTLS."],
          "    return ctx",
          "",
          "ctx = client_ctx()",
          ["print(ctx.verify_mode == ssl.CERT_REQUIRED, ctx.check_hostname)", "In True True"],
        ],
      },
    },
  ],
  tips: [
    "Vẽ handshake thành 3 mũi tên và nói mỗi phần chống gì: `key_share` chống nghe lén, chứng chỉ chống giả server, Finished chống sửa handshake.",
    "Nói **mTLS** thì chuẩn bị: ai cấp chứng chỉ, hạn bao lâu, xoay vòng và thu hồi thế nào.",
  ],
  cards: [
    ["TLS 1.3 tốn mấy RTT, vì sao ít hơn 1.2?", "1 RTT. Client gửi sẵn `key_share`; TLS 1.2 cần 2 RTT."],
    ["Có Diffie-Hellman rồi, sao còn cần chứng chỉ?", "DH không biết bên kia là ai, kẻ giữa có thể DH với cả hai phía. Chứng chỉ + CertificateVerify chứng minh giữ private key."],
    ["Vài client báo lỗi chứng chỉ, trình duyệt thì không. Nghi gì?", "Server không gửi intermediate; trình duyệt đã cache, client khác thì không."],
  ],
  diagrams: [
    {
      src: "content/svg/net-tls-13-handshake.svg",
      caption: "TLS 1.3 xong trong 1 RTT vì ClientHello gửi sẵn key_share; mọi tin sau ServerHello đều mã hoá, phần mTLS chỉ có khi server đòi chứng chỉ client.",
      source: "https://www.rfc-editor.org/rfc/rfc8446#section-2",
    },
  ],
  related: ["lb"],
});
