BK.topic({
  id: "net-tls",
  track: "cs",
  section: "cs-net",
  title: "TLS & mTLS",
  goal: "Giải thích TLS handshake, chuỗi chứng chỉ và khi nào cần mTLS",
  needs: ["net-tcp-deep"],
  tldr: {
    t: "TLS cho kết nối **bí mật, toàn vẹn, xác thực**. TLS 1.3 mất **1 RTT**: Diffie-Hellman tạo khoá phiên, chứng chỉ chứng minh danh tính. mTLS: thêm chứng chỉ client.",
    why: "Khoá phiên từ Diffie-Hellman tạm thời nên lộ private key sau này không giải mã được phiên cũ (https://www.rfc-editor.org/rfc/rfc8446#section-1.2). Diffie-Hellman không biết bên kia là ai, nên cần chứng chỉ.",
  },
  story: {
    problem: "Service A gửi API key qua mạng nội bộ; máy bị chiếm đọc được key và gọi B như A.",
    idea: "**mTLS** cấp mỗi service một chứng chỉ, danh tính chứng minh bằng private key, không bằng chuỗi bí mật trong header.",
    tradeoff: "Cần PKI: CA nội bộ, cấp, xoay vòng, thu hồi chứng chỉ; thường giao cho service mesh.",
  },
  sections: [
    {
      title: "Bắt tay TLS 1.3",
      intro: "Theo thứ tự của RFC 8446: client gửi sẵn khoá, server chọn, đòi chứng chỉ nếu là mTLS, chứng minh danh tính, rồi hai bên kiểm handshake.",
      flow: true,
      points: [
        {
          t: "**ClientHello** — client gửi cipher suite, `key_share` và SNI; gửi sẵn khoá để tiết kiệm một vòng.",
          why: "Gửi sẵn `key_share` nên TLS 1.3 cần 1 RTT, TLS 1.2 cần 2 (https://www.rfc-editor.org/rfc/rfc8446#section-2). SNI đi dạng rõ, người giữa thấy tên miền.",
        },
        {
          t: "**ServerHello** — server gửi cipher đã chọn và `key_share`. Hai bên có shared secret, từ đây mọi tin được mã hoá.",
          why: "Mọi tin handshake sau ServerHello đều được mã hoá, kể cả chứng chỉ.",
        },
        {
          t: "**CertificateRequest (chỉ mTLS)** — server đòi chứng chỉ client ngay trước chứng chỉ của nó, để xác thực được client.",
          why: "Server MAY đòi chứng chỉ client (https://www.rfc-editor.org/rfc/rfc8446#section-4.3.2). Client trả `Certificate` và `CertificateVerify` của mình ngay trước Finished của client.",
        },
        {
          t: "**Certificate và CertificateVerify** — server gửi chuỗi chứng chỉ và chữ ký lên handshake, chứng minh nó giữ private key.",
          why: "Chứng chỉ ai cũng copy được; chỉ chữ ký lên toàn bộ handshake mới chứng minh sở hữu key (https://www.rfc-editor.org/rfc/rfc8446#section-4.4.3).",
        },
        {
          t: "**Finished** — server rồi client gửi MAC tính trên transcript, để phát hiện handshake bị sửa giữa đường.",
          why: "Kẻ giữa xoá bớt cipher suite thì transcript hai bên khác nhau, Finished không khớp (https://www.rfc-editor.org/rfc/rfc8446#section-4.4.4).",
        },
      ],
    },
    {
      title: "Chứng chỉ, phiên bản và mTLS",
      points: [
        {
          t: "**Chuỗi chứng chỉ** đi từ leaf, qua intermediate, tới CA gốc có sẵn trong trust store.",
          why: "Server có thể không gửi CA gốc (https://www.rfc-editor.org/rfc/rfc8446#section-4.4.2). Lỗi hay gặp: server quên gửi intermediate. Trình duyệt đã cache vẫn chạy, curl hay service backend thì báo lỗi (https://www.rfc-editor.org/rfc/rfc5280#section-6.1). Xem PKI & Certificate Lifecycle.",
        },
        {
          t: "**Kiểm tên miền là bước riêng**: so tên với **subjectAltName**, không dùng Common Name.",
          why: "Quy tắc nằm ở RFC 9525 (https://www.rfc-editor.org/rfc/rfc9525). Bỏ kiểm tên thì chứng chỉ hợp lệ của domain kẻ tấn công cũng qua. Python phải bật `check_hostname` (https://docs.python.org/3/library/ssl.html).",
        },
        {
          t: "**TLS 1.3 so với 1.2**: chỉ còn AEAD, bỏ trao khoá bằng RSA và DH tĩnh nên luôn có forward secrecy, mã hoá handshake, thêm 0-RTT.",
          why: "Trao khoá bằng RSA dùng thẳng private key của server, nên lộ key là giải mã được mọi phiên đã ghi lại. RSA vẫn dùng để ký chứng chỉ. Python từ 3.10 đặt TLS 1.2 làm tối thiểu mặc định (https://docs.python.org/3/library/ssl.html).",
        },
        {
          t: "**0-RTT có thể bị replay** giữa các kết nối, nên chỉ dùng cho request idempotent.",
          why: "Kẻ giữa gửi lại được dữ liệu 0-RTT đã bắt, nên `POST /payments` có thể chạy hai lần (https://www.rfc-editor.org/rfc/rfc8446#section-8). Server chống replay thế nào (425 Too Early, hoãn xử lý): xem QUIC: connection ID, 0-RTT, recovery.",
        },
        {
          t: "**Trao đổi khoá hybrid post-quantum** `X25519MLKEM768` chống việc máy tính lượng tử giải mã sau này, đổi lại ClientHello dài thêm hơn 1 KB.",
          why: "Kẻ tấn công có thể lưu traffic đã mã hoá từ hôm nay rồi giải mã khi có máy tính lượng tử, nên dữ liệu cần giữ bí mật nhiều năm đã gặp rủi ro (https://www.ncsc.gov.uk/whitepaper/next-steps-preparing-for-post-quantum-cryptography). ML-KEM là cơ chế đóng gói khoá (KEM: dùng public key bên nhận để gói một bí mật chung) dựa trên bài toán lattice, chuẩn hoá trong FIPS 203 (https://csrc.nist.gov/pubs/fips/203/final). Ghép với X25519 thì khoá phiên vẫn an toàn miễn là còn một thuật toán chưa bị phá (https://www.rfc-editor.org/rfc/rfc9954). `key_share` của client dài 1216 byte thay vì 32 byte, server trả về 1120 byte (https://www.rfc-editor.org/rfc/rfc10024#section-4.1). Vì vậy ClientHello có thể không vừa một packet (https://www.rfc-editor.org/rfc/rfc9954#section-4), nên cần thử load balancer và firewall có đọc SNI trước khi bật.",
        },
        {
          t: "**mTLS** hợp service-to-service kiểu zero trust, API B2B và thiết bị IoT, không hợp người dùng trình duyệt.",
          why: "Với người dùng trình duyệt thì dùng session hay OAuth. mTLS xác thực service, quyền chi tiết vẫn ở tầng ứng dụng. Istio cấp và xoay vòng chứng chỉ tự động, không sửa code (https://istio.io/latest/docs/concepts/security/).",
        },
        {
          t: "**TLS termination** thường ở LB hoặc CDN. Từ LB vào app: plaintext trong mạng riêng, re-encrypt, hoặc mTLS.",
          why: "Kết thúc ở LB thì app không thấy chứng chỉ client. Muốn mTLS tới app thì LB pass-through L4, hoặc chuyển qua header tin được.",
        },
      ],
    },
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
    "Vẽ handshake thành 3 mũi tên: `key_share` chống nghe lén, chứng chỉ chống giả server, Finished chống sửa handshake.",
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
