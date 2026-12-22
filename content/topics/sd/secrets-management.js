BK.topic({
  id: "secrets-management",
  track: "sd",
  section: "sd-core",
  title: "Secrets & Key Management",
  goal: "Lưu, cấp và xoay vòng secret an toàn, mã hoá dữ liệu bằng KMS và envelope encryption",
  needs: ["auth", "sec-crypto-primitives"],
  tldr: {
    t: "Secret (mật khẩu DB, API key) nằm trong **secret store tập trung**, cấp theo quyền tối thiểu, xoay vòng định kỳ. Dữ liệu mã hoá bằng **envelope encryption** với KMS.",
    why: "Secret rải trong code, config, env thì không biết ai đọc, không xoay được, lộ một chỗ là lộ mãi (https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).",
  },
  story: {
    problem: "Mật khẩu DB nằm trong file config đã commit lên git; ai từng clone repo đều còn giữ nó.",
    idea: "App xin secret từ store lúc chạy bằng danh tính của nó; khoá gốc nằm trong HSM, không rời ra.",
    tradeoff: "Store thành phụ thuộc quan trọng: nó chết thì app không khởi động; xoay vòng cần app nạp lại secret.",
  },
  diagrams: [
    {
      src: "content/svg/secrets-management-lifecycle.svg",
      caption: "Vòng đời một secret: tạo thẳng vào store, cấp theo danh tính workload, xoay vòng, thu hồi khi lộ và ghi audit mọi lần đọc.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html",
    },
    {
      src: "content/svg/secrets-management-envelope.svg",
      caption: "Envelope encryption: KMS key trong HSM chỉ bọc data key, data key mã hoá dữ liệu ngay ở app, và bản data key đã mã hoá được lưu cạnh ciphertext.",
      source: "https://docs.aws.amazon.com/kms/latest/developerguide/kms-cryptography.html",
    },
  ],
  sections: [
    {
      title: "Vòng đời của một secret",
      flow: true,
      points: [
        "**Tạo** — sinh ngẫu nhiên và lưu thẳng vào store, không qua tay người, không qua chat.",
        {
          t: "**Cấp** — cấp theo danh tính workload với quyền tối thiểu, để lộ một app không lộ hết.",
          why: "OWASP: kỹ sư không được truy cập mọi secret; store phải phân quyền chi tiết.",
        },
        {
          t: "**Xoay vòng** — xoay định kỳ và tự động, để secret bị đánh cắp sớm hết hạn.",
          why: "Dùng **dynamic secret** lease ngắn khi được: mỗi app một credential riêng, hết hạn tự thu hồi.",
        },
        "**Thu hồi** — thu hồi ngay khi lộ hoặc hết dùng; restart app không thu hồi bản đã lộ.",
        {
          t: "**Audit** — ghi ai đọc gì, lúc nào, để điều tra khi có sự cố.",
          why: "Log audit phải có timestamp đúng và chống sửa.",
        },
      ],
    },
    {
      title: "Envelope encryption và vận hành",
      points: [
        {
          t: "**Envelope encryption** — data key mã hoá dữ liệu, KMS key mã hoá data key; bản data key đã mã hoá lưu cạnh dữ liệu.",
          why: "KMS key không bao giờ rời HSM ở dạng rõ; muốn dùng phải gọi KMS (https://docs.aws.amazon.com/kms/latest/developerguide/kms-cryptography.html).",
        },
        {
          t: "Envelope cho phép **đổi khoá rẻ**: chỉ mã hoá lại data key, không mã hoá lại hàng TB dữ liệu.",
          why: "AWS liệt kê lợi ích: bảo vệ data key, mã hoá cùng dữ liệu dưới nhiều khoá mà chỉ re-encrypt data key. Dùng envelope cho từng field ở app, kèm tokenization và BYOK, là bài riêng. Xem Field-Level Encryption & Tokenization.",
        },
        {
          t: "**Lộ key: thu hồi trước** — key lộ trong git thì thu hồi, xoay sang secret mới, cuối cùng mới xoá khỏi code và log.",
          why: "OWASP: \"Keys that were exposed should undergo immediate revocation.\" Xoá commit không đủ, vì bản clone và fork vẫn giữ lịch sử. Xem Security Incident Response. Biết sớm key lộ đang bị dùng: xem Honeytoken & Canary Token.",
        },
        {
          t: "**Xoay mật khẩu DB không downtime**: chiến lược **alternating users** giữ hai user, mỗi lần xoay đổi mật khẩu user đang không dùng.",
          why: "Trong lúc xoay, app lấy secret vẫn nhận credential hợp lệ; sau xoay cả hai user đều dùng được (https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotation-strategy.html).",
        },
        {
          t: "**Single user** đơn giản hơn nhưng có khoảng ngắn credential bị lệch, nên app cần retry có backoff.",
          why: "Trong khoảng đó DB đã đổi mật khẩu mà secret chưa cập nhật. Kết nối đang mở không bị ngắt; chỉ kết nối mới dùng credential mới.",
        },
        {
          t: "**Không đưa secret vào env var hay `ENV`/`ARG` của Dockerfile** khi có cách khác: mount file hoặc nạp từ store vào bộ nhớ.",
          why: "Env var được process con kế thừa và dễ lọt vào log hay crash dump. `ENV`/`ARG` dùng lúc build còn nằm lại trong image cuối (https://docs.docker.com/build/building/secrets/).",
        },
        {
          t: "**CI/CD dùng credential ngắn hạn** qua OIDC federation, chỉ đủ quyền cho đúng secret và môi trường đích.",
          why: "Service account CI lâu dài và rộng quyền là mục tiêu lớn nhất trong pipeline. Bật thêm quét secret trước commit. Push protection của GitHub chặn ngay lượt push có credential, thay vì báo sau khi secret đã vào repo (https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection).",
        },
      ],
    },
  ],
  tips: [
    "Nói rõ ba câu: secret nằm đâu, app lấy bằng danh tính nào, xoay vòng thế nào mà không downtime.",
  ],
  cards: [
    [
      "Envelope encryption là gì, vì sao dùng?",
      "Data key mã hoá dữ liệu, KMS key mã hoá data key. Khoá gốc không rời HSM; đổi khoá chỉ mã hoá lại data key.",
    ],
    [
      "Lộ key trong git thì làm gì trước?",
      "Thu hồi ngay, xoay sang secret mới, rồi mới dọn code, lịch sử và log.",
    ],
    [
      "Xoay vòng mật khẩu DB không downtime?",
      "Alternating users: hai user luân phiên, đổi mật khẩu user không dùng, app luôn có một credential hợp lệ.",
    ],
  ],
});
