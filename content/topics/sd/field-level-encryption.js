BK.topic({
  id: "field-level-encryption",
  track: "sd",
  section: "sd-core",
  title: "Field-Level Encryption & Tokenization",
  goal: "Mã hoá từng field nhạy cảm ở app, thay số thẻ bằng token và chọn BYOK hay HYOK",
  needs: ["secrets-management"],
  tldr: {
    t: "**Field-level encryption** (mã hoá tầng ứng dụng): app mã hoá field nhạy cảm trước khi ghi, nên DB, backup, log chỉ thấy ciphertext. **Tokenization** thay giá trị bằng token, bản gốc nằm trong vault.",
    why: "OWASP nói chọn tầng mã hoá theo threat model, và nên giữ key ở nơi khác dữ liệu (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html). Encryption at rest của RDS giải mã trong suốt cho mọi client hợp lệ, nên không che dữ liệu trước người có quyền query (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html).",
  },
  story: {
    problem: "DB đã bật encryption at rest, nhưng DBA, file dump, log query và job analytics vẫn đọc được số thẻ dạng rõ.",
    idea: "App mã hoá hoặc token hoá field nhạy cảm trước khi ghi; chỉ service thật sự cần mới được giải mã.",
    tradeoff: "Mất query, sort, index trên field đó; mỗi lần đọc thêm một lần gọi KMS hoặc vault.",
  },
  diagrams: [
    {
      src: "content/svg/field-level-encryption-envelope.svg",
      caption: "Envelope encryption cho một field: KMS sinh data key, app mã hoá kèm encryption context, lưu chung một cột, kiểm context khi đọc.",
      source: "https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html",
    },
  ],
  table: {
    head: ["Tầng", "Ai vẫn đọc được dạng rõ", "Chặn được"],
    rows: [
      {
        cells: ["Disk, volume, encryption at rest của DB", "Mọi user và process có quyền query DB", "Mất ổ đĩa, snapshot hay backup bị lấy ra ngoài"],
        why: "RDS mã hoá storage, log, automated backup, read replica và snapshot; sau đó giải mã trong suốt, client không phải sửa gì (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html). Vì giải mã tự động, người hay app có quyền SQL vẫn thấy dạng rõ.",
      },
      {
        cells: ["Field-level ở app", "Chỉ service có quyền giải mã data key", "DBA, file dump, log query, SQL injection đọc bảng"],
        why: "Ciphertext tạo ở app nên DB không bao giờ giữ dạng rõ. Quyền giải mã nằm ở key policy và IAM của KMS key, tách khỏi quyền SQL.",
      },
      {
        cells: ["Tokenization", "Chỉ hệ tokenization và bên được phép de-tokenize", "Lộ bảng chỉ chứa token; thu hẹp phạm vi PCI DSS"],
        why: "PCI SSC: token phải vô giá trị nếu bị lấy cắp, và hệ chỉ lưu token bị xâm nhập thì kẻ tấn công không dùng được (https://listings.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf).",
      },
    ],
  },
  sections: [
    {
      title: "Ghi và đọc một field mã hoá",
      intro: "Dùng envelope encryption cho từng field. Cơ chế envelope nằm ở bài khác. Xem Secrets & Key Management.",
      flow: true,
      points: [
        {
          t: "**Lấy data key** — keyring gọi KMS sinh data key; SDK tự làm, app không cầm key gốc.",
          why: "AWS Encryption SDK mặc định dùng một data key riêng cho mỗi message, rồi mã hoá data key bằng wrapping key trong keyring (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html). Data key caching giảm số lần gọi KMS nhưng AWS khuyên chỉ bật khi cần cho hiệu năng (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/data-key-caching.html).",
        },
        {
          t: "**Mã hoá kèm encryption context** — gắn bảng, cột và id bản ghi làm dữ liệu xác thực đi kèm.",
          why: "Encryption context là cặp tên-giá trị không bí mật, gắn bằng mật mã vào ciphertext nên giải mã phải đúng context đó. Nhờ vậy ciphertext chép sang dòng khác không giải mã được. Context nằm dạng rõ trong header và có thể hiện trong CloudTrail, nên không đặt PII vào đó (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html).",
        },
        {
          t: "**Lưu một encrypted message** — ciphertext, data key đã mã hoá và context nằm chung một cột.",
          why: "Encrypted message của SDK chứa dữ liệu mã hoá, các bản data key đã mã hoá, algorithm ID và context. Không phải lưu data key ở chỗ riêng (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html).",
        },
        {
          t: "**Đọc: giải mã rồi kiểm context** — so context trả về với context mong đợi trước khi dùng plaintext.",
          why: "Tài liệu SDK yêu cầu hàm decrypt của app kiểm context trong kết quả chứa context lúc mã hoá rồi mới trả plaintext (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html). Quyền `kms:Decrypt` chỉ cấp cho service cần đọc field đó.",
        },
      ],
    },
    {
      title: "Tìm kiếm trên field đã mã hoá",
      points: [
        {
          t: "**Blind index (beacon)** — lưu thêm HMAC cắt ngắn của plaintext để tìm bằng so khớp chính xác.",
          why: "AWS Database Encryption SDK gọi đây là beacon: HMAC của plaintext, cố ý cắt ngắn để nhiều giá trị trùng một beacon. SDK lọc kết quả trùng giả sau khi giải mã (https://docs.aws.amazon.com/database-encryption-sdk/latest/devguide/searchable-encryption.html).",
        },
        {
          t: "**Beacon lộ phân bố dữ liệu** — giá trị phổ biến tạo beacon phổ biến, nên cắt ngắn đổi bảo mật lấy hiệu năng.",
          why: "Beacon ngắn hơn và nhiều partition hơn thì lộ ít hơn nhưng nhiều kết quả giả hơn. AWS khuyên không dựng beacon riêng cho hai field tương quan như thành phố và mã bưu chính. Beacon chỉ áp cho bản ghi ghi mới, không map được dữ liệu cũ (https://docs.aws.amazon.com/database-encryption-sdk/latest/devguide/searchable-encryption.html).",
        },
      ],
    },
    {
      title: "Ví dụ: blind index bằng HMAC (Python 3, chỉ thư viện chuẩn)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, hmac, secrets",
          "",
          ["index_key = secrets.token_bytes(32)", "Key riêng cho index, khác key mã hoá; thực tế lấy từ KMS."],
          "",
          "def beacon(value: str, bits: int = 16) -> int:",
          ["    tag = hmac.new(index_key, value.strip().lower().encode(), hashlib.sha256).digest()", "Chuẩn hoá trước khi hash để tìm không phân biệt hoa thường."],
          ["    return int.from_bytes(tag, \"big\") >> (256 - bits)", "Giữ 16 bit đầu: nhiều email trùng beacon, che phân bố."],
          "",
          "print(beacon(\"An@Example.com\") == beacon(\"an@example.com \"))",
          ["print(0 <= beacon(\"x@example.com\") < 2**16)", "In True hai lần."],
        ],
      },
    },
    {
      title: "Tokenization theo PCI DSS",
      points: [
        {
          t: "**Ba cách sinh token** — mã hoá đảo được, hash một chiều có salt bí mật, hoặc số ngẫu nhiên tra qua bảng.",
          why: "PCI SSC liệt kê ba cách này; dù cách nào, biết token cũng không được tính ngược ra PAN (số thẻ). Token sinh bằng mã hoá đảo được thực chất là PAN đã mã hoá, có thể vẫn chịu yêu cầu PCI DSS (https://listings.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf).",
        },
        {
          t: "**Vault là mục tiêu lớn nhất** — card data vault giữ cả PAN lẫn token, nên có thể cần kiểm soát vượt mức PCI DSS.",
          why: "Supplement nói lộ vault có thể làm lộ cả hệ tokenization. Key sinh token và de-tokenize không được ra khỏi hệ tokenization (https://listings.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf).",
        },
        {
          t: "**De-tokenize được là trong phạm vi** — thành phần đổi được token lấy PAN thuộc phạm vi PCI DSS, nên chỉ cấp cho đúng service.",
          why: "Mọi thành phần lấy được PAN từ token phải nằm trong môi trường tuân thủ PCI DSS, và hệ tokenization phải tách mạng khỏi phần ngoài phạm vi. Merchant không cần lấy lại PAN thì môi trường của họ giữ được ngoài phạm vi (https://listings.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf).",
        },
        {
          t: "**Tách hash khỏi số cắt ngắn** — có cả hash và bản cắt ngắn của cùng PAN là ghép lại được PAN.",
          why: "Supplement cảnh báo có cả bản hash và bản cắt ngắn của cùng PAN thì dựng lại PAN khá dễ. Dữ liệu xác thực nhạy cảm như CVV2 và PIN không được token hoá để lưu. Bản supplement là năm 2011, đánh số yêu cầu theo PCI DSS cũ (https://listings.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf).",
        },
      ],
    },
    {
      title: "Ai giữ key: mặc định, BYOK hay HYOK",
      table: {
        head: ["Tiêu chí", "KMS key thường", "BYOK (import key material)", "HYOK (external key store)"],
        rows: [
          {
            cells: ["Key material ở đâu", "Sinh và dùng trong HSM của KMS", "Bạn sinh, KMS giữ một bản sao", "Nằm trong key manager của bạn, ngoài AWS"],
            why: "BYOK: tạo KMS key không có key material rồi import của bạn vào (https://docs.aws.amazon.com/kms/latest/developerguide/importing-keys.html). HYOK: mọi phép mã hoá, giải mã chạy trong external key manager qua XKS proxy do bạn vận hành (https://docs.aws.amazon.com/kms/latest/developerguide/keystore-external.html).",
          },
          {
            cells: ["Ai chịu availability và độ bền key", "AWS", "Bạn giữ bản gốc; AWS chạy bản sao", "Bạn, gồm cả latency mỗi lần gọi"],
            why: "Với imported key material, bạn vẫn chịu trách nhiệm cho key material (https://docs.aws.amazon.com/kms/latest/developerguide/importing-keys.html). Với external key store, bạn chịu bảo mật, độ tin cậy, độ bền và hiệu năng; AWS khuyên chọn region có RTT tới key manager từ 35 ms trở xuống (https://docs.aws.amazon.com/kms/latest/developerguide/keystore-external.html).",
          },
          {
            cells: ["Thu hồi", "Lên lịch xoá key, chờ 7–30 ngày", "Xoá key material ngay, import lại được sau", "Ngắt proxy là AWS mất quyền giải mã"],
            why: "Xoá KMS key cần chờ 7 đến 30 ngày và không khôi phục được; imported key material đặt được hạn và xoá tay rồi import lại (https://docs.aws.amazon.com/kms/latest/developerguide/importing-keys.html). Ngắt external key store làm ciphertext không giải mã được tới khi nối lại, trừ data key dịch vụ đang cache (https://docs.aws.amazon.com/kms/latest/developerguide/keystore-external.html).",
          },
          {
            cells: ["Khi nào chọn", "Hầu hết workload", "Phải chứng minh nguồn entropy hoặc giữ bản gốc ngoài AWS", "Quy định bắt key và phép tính nằm ngoài AWS"],
            why: "AWS viết rằng với đa số khách hàng, rủi ro availability và latency của external key store lớn hơn lợi ích bảo mật cảm nhận được. External key store không hỗ trợ automatic rotation, key bất đối xứng, HMAC, multi-Region key (https://docs.aws.amazon.com/kms/latest/developerguide/keystore-external.html).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Không thay kiểm soát truy cập** — service có quyền giải mã bị chiếm thì field mã hoá vẫn lộ.",
      why: "Field-level encryption dời ranh giới tin cậy từ quyền SQL sang quyền `kms:Decrypt`. Log truy cập KMS key trong CloudTrail cho thấy ai giải mã, nhưng không chặn được service hợp lệ bị lạm dụng.",
    },
    {
      t: "**Bật key commitment** — mỗi ciphertext chỉ giải mã ra đúng một plaintext.",
      why: "Từ bản 2.0 AWS Encryption SDK mặc định `RequireEncryptRequireDecrypt`; cần đọc ciphertext cũ chưa có commitment thì dùng `RequireEncryptAllowDecrypt`. Key commitment thêm khoảng 30 byte mỗi message và AWS khuyên chỉ tắt khi thật sự phải (https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/concepts.html).",
    },
    {
      t: "**Mã hoá ở edge** — CloudFront field-level encryption mã hoá tới 10 field của POST bằng public key ngay khi request vào.",
      why: "Field giữ dạng mã hoá qua mọi tầng tới origin; chỉ thành phần có private key, như service thanh toán, mới giải mã được. Cần HTTPS và origin hỗ trợ chunked encoding (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/field-level-encryption.html).",
    },
    {
      t: "**Xoá key để xoá dữ liệu** — mỗi user một key; xoá key thì mọi ciphertext của user đó thành vô dụng.",
      why: "Kỹ thuật này gọi là crypto-shredding. Nó chỉ xoá được dữ liệu đã mã hoá bằng key đó; bản sao dạng rõ (plaintext) trong cache hay warehouse vẫn cần luồng xoá riêng. Chi tiết: xem Event Versioning & Crypto-Shredding.",
    },
  ],
  tips: [
    "Bị hỏi \"DB đã encrypt at rest, đủ chưa?\": nói rõ at rest chỉ chống mất đĩa; người có quyền query vẫn đọc được.",
    "Thanh toán thẻ: đề xuất tokenization để phần lớn hệ thống chỉ giữ token và ra khỏi phạm vi PCI DSS.",
  ],
  cards: [
    [
      "Vì sao encryption context giúp chống chép ciphertext sang bản ghi khác?",
      "Context gắn bằng mật mã vào ciphertext; giải mã với context của dòng khác sẽ thất bại.",
    ],
    [
      "Blind index cắt ngắn để làm gì, và trả giá gì?",
      "Để nhiều giá trị trùng một beacon, che phân bố dữ liệu; đổi lại nhiều kết quả giả phải lọc sau khi giải mã.",
    ],
    [
      "HYOK khác BYOK ở điểm nào?",
      "BYOK: KMS giữ bản sao key bạn import. HYOK: key và phép mã hoá ở ngoài AWS; bạn chịu availability và latency.",
    ],
  ],
});
