BK.topic({
  id: "api-key-lifecycle",
  track: "cs",
  section: "cs-security",
  title: "API Key Lifecycle",
  goal: "Thiết kế API key có prefix, chỉ lưu hash, scope hẹp, xoay không downtime và thu hồi khi lộ",
  needs: ["auth", "secrets-management", "sec-crypto-primitives"],
  tldr: {
    t: "API key tốt có **prefix nhận diện**, chỉ hiện một lần, server chỉ lưu **hash**, scope hẹp; khi xoay cho key cũ và mới **chạy chồng lấn**, khi lộ thì thu hồi ngay.",
    why: "API key là bearer credential: ai cầm chuỗi là dùng được, không có bước chứng minh nào khác. Google Cloud khuyên chuyển sang cách mạnh hơn như IAM và credential ngắn hạn khi có thể (https://docs.cloud.google.com/docs/authentication/api-keys-best-practices). Phía dùng key lưu nó ở đâu: xem Secrets & Key Management.",
  },
  story: {
    problem: "Bảng `api_keys` lưu key dạng rõ; một bản dump DB lộ ra là kẻ tấn công gọi API thay mọi khách hàng.",
    idea: "Chỉ lưu hash, cho key một prefix để scanner nhận ra, mỗi key một scope và vòng đời riêng.",
    tradeoff: "Không lưu bản rõ thì không hiện lại key được; khách làm mất key phải xoay sang key mới.",
  },
  diagrams: [
    {
      src: "content/svg/api-key-lifecycle-rotation.svg",
      caption: "Key chỉ hiện một lần, DB chỉ lưu hash, và khi xoay thì key mới chạy song song tới khi lưu lượng của key cũ về 0.",
      source: "https://docs.stripe.com/keys",
    },
  ],
  sections: [
    {
      title: "Cấu trúc một key",
      table: {
        head: ["Phần", "Vai trò"],
        rows: [
          {
            cells: ["Prefix như `sk_live_`", "Cho người và scanner biết đây là key của ai, loại gì, môi trường nào."],
            why: "Stripe dùng `pk_`, `rk_`, `sk_` cho publishable, restricted, secret key, kèm `live` hoặc `test` (https://docs.stripe.com/keys). GitHub chọn dấu `_` vì nó không thuộc Base64 nên token khó trùng chuỗi ngẫu nhiên; chỉ riêng prefix, GitHub kỳ vọng false positive của secret scanning xuống 0,5% (https://blog.github.com/engineering/platform-security/behind-githubs-new-authentication-token-formats/).",
          },
          {
            cells: ["Phần ngẫu nhiên", "Sinh bằng CSPRNG, đủ dài để không đoán được."],
            why: "Python có module `secrets` cho mục đích này; `random` không dùng được cho bảo mật (https://docs.python.org/3/library/secrets.html). Độ dài cụ thể là lựa chọn thiết kế; ví dụ dưới dùng 32 byte.",
          },
          {
            cells: ["Checksum cuối key", "Cho phép loại chuỗi giả ngay, không cần hỏi DB."],
            why: "GitHub đặt checksum 32 bit (CRC32, mã Base62) ở 6 ký tự cuối token để secret scanning loại token giả mà không tra DB (https://blog.github.com/engineering/platform-security/behind-githubs-new-authentication-token-formats/). Checksum không thay được xác thực: ai cũng tính được CRC32.",
          },
        ],
      },
    },
    {
      title: "Vòng đời của một key",
      flow: true,
      points: [
        {
          t: "**Cấp** — sinh key, hiện cho khách đúng một lần, ghi lại ai tạo, scope và hạn.",
          why: "Stripe chỉ hiện secret key live một lần lúc tạo và không khôi phục được key đã mất (https://docs.stripe.com/keys). AWS cũng chỉ trả secret access key lúc tạo (https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html).",
        },
        {
          t: "**Lưu hash, không lưu bản rõ** — DB chỉ giữ SHA-256 của key và vài ký tự đầu để hiển thị.",
          why: "NIST SP 800-63B-4 §3.1.2.2 yêu cầu look-up secret lưu dạng hash bằng hàm hash được duyệt; chỉ secret ngắn hơn 112 bit mới phải salt và dùng password hashing (https://pages.nist.gov/800-63-4/sp800-63b.html). Key ngẫu nhiên 32 byte vượt xa mức đó, nên áp lý luận này cho API key là suy luận của bài, không phải câu chữ của NIST.",
        },
        {
          t: "**Xác thực mỗi request** — kiểm prefix và checksum, hash key rồi tra theo hash.",
          why: "Tra theo hash có index nên nhanh, và DB lộ ra chỉ lộ hash. Gửi key trong header, không đặt trong query string; Google Cloud khuyên tránh truyền key qua query parameter (https://docs.cloud.google.com/docs/authentication/api-keys-best-practices).",
        },
        {
          t: "**Xoay vòng chồng lấn** — key mới chạy song song key cũ, đổi client, chờ key cũ hết lưu lượng rồi tắt.",
          why: "Stripe để cả hai key chạy tới 7 ngày khi xoay trên Dashboard và khuyên chỉ cho key cũ hết hạn khi lưu lượng của nó về 0 vài giờ hoặc vài ngày (https://docs.stripe.com/keys). AWS khuyên kiểm last used của key cũ, deactivate thay vì xoá ngay, chờ chắc mọi app đã đổi rồi mới xoá (https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html).",
        },
        {
          t: "**Thu hồi** — key lộ hoặc người giữ key rời team thì xoay hoặc vô hiệu ngay, không chờ hết hạn.",
          why: "Stripe liệt kê các trường hợp xoay: mất key, key bị lộ, thành viên rời đi hoặc đổi vai trò, policy định kỳ (https://docs.stripe.com/keys). Tắt key không xoá được những gì kẻ tấn công đã làm; tra audit log theo key id để biết phạm vi.",
        },
      ],
    },
    {
      title: "Giới hạn thiệt hại khi key lộ",
      table: {
        head: ["Biện pháp", "Làm gì"],
        rows: [
          {
            cells: ["Scope hẹp", "Mỗi key chỉ có quyền cho đúng việc của tích hợp đó."],
            why: "Stripe không khuyên dùng secret key toàn quyền cho tích hợp mới mà dùng restricted key với quyền tự chọn (https://docs.stripe.com/keys).",
          },
          {
            cells: ["Giới hạn nguồn gọi", "Chỉ nhận request từ dải IP, ASN hoặc quốc gia đã khai báo."],
            why: "Access policy của Stripe chặn request ngoài dải đã khai và báo cho chủ key (https://docs.stripe.com/keys). Google Cloud gọi đây là thêm restriction cho key (https://docs.cloud.google.com/docs/authentication/api-keys-best-practices).",
          },
          {
            cells: ["Một key cho một ứng dụng", "Không dùng chung key giữa nhiều app, người hoặc môi trường."],
            why: "Key riêng cho phép thu hồi một key mà không làm hỏng app khác, và audit log biết chính xác app nào gọi (https://docs.cloud.google.com/docs/authentication/api-keys-best-practices).",
          },
          {
            cells: ["Xoá key không dùng", "Định kỳ tìm key không có lưu lượng và xoá."],
            why: "Google Cloud khuyên chỉ giữ key đang dùng để thu nhỏ bề mặt tấn công (https://docs.cloud.google.com/docs/authentication/api-keys-best-practices).",
          },
        ],
      },
    },
    {
      title: "Phát hiện key bị lộ",
      points: [
        {
          t: "**Đăng ký secret scanning partner program** để GitHub gửi key của bạn tìm thấy ở repo công khai về endpoint của bạn.",
          why: "Nhà cung cấp gửi regex cho từng loại key; GitHub POST các chuỗi khớp tới endpoint, kèm header `Github-Public-Key-Signature` để kiểm nguồn (https://docs.github.com/en/code-security/secret-scanning/secret-scanning-partnership-program/secret-scanning-partner-program). Prefix rõ ràng làm regex khớp chính xác.",
        },
        {
          t: "**Coi mọi key nhận được qua báo cáo là đã lộ** rồi tự thu hồi hoặc báo khách ngay.",
          why: "GitHub khuyên coi mọi secret họ báo là công khai và đã bị lộ (https://docs.github.com/en/code-security/secret-scanning/secret-scanning-partnership-program/secret-scanning-partner-program). Quyết thu hồi tự động hay báo khách là chính sách của bạn.",
        },
        {
          t: "**Push protection chặn key trước khi vào repo**, nhưng mặc định người có quyền ghi vẫn bypass được.",
          why: "Push protection cho user bật mặc định trên GitHub.com với repo công khai; bản cấp repository mặc định tắt, và mỗi lần bypass sinh alert cùng audit log (https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection).",
        },
      ],
    },
    {
      title: "Ví dụ: cấp và kiểm key (Python)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, hmac, secrets, zlib",
          "",
          "PREFIX = \"myapp_live_\"",
          "ALPHABET = \"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz\"",
          "",
          "def b62(n, width):",
          "    s = \"\"",
          "    while n:",
          "        n, r = divmod(n, 62)",
          "        s = ALPHABET[r] + s",
          "    return s.rjust(width, \"0\")",
          "",
          "def issue():",
          ["    body = secrets.token_urlsafe(32).replace(\"-\", \"x\").replace(\"_\", \"y\")", "32 byte từ CSPRNG"],
          ["    check = b62(zlib.crc32(body.encode()), 6)", "checksum 6 ký tự cuối"],
          "    key = PREFIX + body + check",
          ["    digest = hashlib.sha256(key.encode()).hexdigest()", "chỉ lưu giá trị này"],
          ["    return key, {\"sha256\": digest, \"scopes\": [\"orders:read\"]}", "key trả khách một lần"],
          "",
          "def looks_valid(key):",
          "    if not key.startswith(PREFIX):",
          "        return False",
          "    body, check = key[len(PREFIX):-6], key[-6:]",
          "    return b62(zlib.crc32(body.encode()), 6) == check",
          "",
          "def verify(key, row):",
          ["    if not looks_valid(key):", "loại chuỗi giả trước khi tra DB"],
          "        return False",
          "    digest = hashlib.sha256(key.encode()).hexdigest()",
          "    return hmac.compare_digest(digest, row[\"sha256\"])",
          "",
          "key, row = issue()",
          "n = len(PREFIX)",
          "tampered = key[:n] + (\"A\" if key[n] != \"A\" else \"B\") + key[n + 1:]",
          ["print(looks_valid(key), verify(key, row))", "True True"],
          ["print(looks_valid(tampered), verify(tampered, row))", "False False"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Được hỏi thiết kế API key: nói prefix, hiện một lần, lưu hash, scope, xoay chồng lấn, thu hồi, secret scanning.",
      why: "Chỉ trả lời \"lưu key trong DB\" bỏ qua hai câu người phỏng vấn hay hỏi tiếp: DB lộ thì sao, và xoay key thế nào để client không gián đoạn.",
    },
  ],
  cards: [
    ["Vì sao API key hash bằng SHA-256 mà mật khẩu phải dùng Argon2id?", "Key ngẫu nhiên đủ dài nên không dò được; mật khẩu do người chọn, entropy thấp, cần hàm hash chậm."],
    ["Prefix và checksum giúp gì?", "Prefix cho scanner nhận ra loại key; checksum loại chuỗi giả ngay mà không cần tra DB."],
    ["Xoay key không làm rớt request thế nào?", "Cấp key mới chạy song song, chuyển client, chờ key cũ hết lưu lượng, deactivate rồi mới xoá."],
  ],
});
