BK.topic({
  id: "sec-crypto-primitives",
  track: "cs",
  section: "cs-security",
  title: "Hash, MAC, Encryption & Signature",
  goal: "Chọn đúng hash, HMAC, mã hoá hay chữ ký số cho từng việc",
  tldr: {
    t: "Phân biệt bằng **ai giữ key**. Hash không key, HMAC dùng key chung, encryption giấu nội dung, chữ ký dùng private key. Mật khẩu cần hash **chậm**.",
    why: "Hash chỉ phát hiện thay đổi (https://csrc.nist.gov/pubs/fips/180-4/upd1/final); chữ ký còn xác thực người ký (https://csrc.nist.gov/pubs/fips/186-5/final). Dùng nhầm khối là lỗ hổng.",
  },
  story: {
    problem: "Webhook kiểm `sha256(body)`: kẻ tấn công gửi body giả kèm hash của chính nó và được chấp nhận.",
    idea: "Cần giấu thì mã hoá, cần chứng minh nguồn thì MAC hoặc chữ ký, chỉ cần kiểm lại thì hash.",
    tradeoff: "Quản lý key sai vẫn hỏng, và tự viết thuật toán gần như luôn sai (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).",
  },
  diagrams: [
    {
      src: "content/svg/sec-crypto-primitives-hash-vs-hmac.svg",
      caption: "Kẻ tấn công tự tính được `sha256` của body giả nên webhook kiểm hash bị lừa, còn HMAC cần key chung mà kẻ tấn công không có.",
      source: "https://www.rfc-editor.org/rfc/rfc2104",
    },
  ],
  table: {
    head: ["Khối", "Key", "Bảo đảm", "Không bảo đảm", "Dùng cho"],
    rows: [
      {
        cells: ["Hash (SHA-256, SHA-3)", "Không", "Phát hiện thay đổi", "Ai tạo; bí mật nội dung", "Checksum, dedup, cache key"],
        why: "Kẻ sửa dữ liệu cũng tính lại được hash. MD5 và SHA-1 có điểm yếu va chạm (https://docs.python.org/3/library/hashlib.html); NIST loại SHA-1 trước 31/12/2030 (https://www.nist.gov/news-events/news/2022/12/nist-retires-sha-1-cryptographic-algorithm).",
      },
      {
        cells: ["MAC (HMAC-SHA256)", "Một key chung", "Không bị sửa, đến từ bên có key", "Bên nào gửi; bí mật nội dung", "Webhook, cookie ký, JWT HS256"],
        why: "Không có key thì không tính được tag đúng (https://www.rfc-editor.org/rfc/rfc2104). JWT HS256 cần key ít nhất 256 bit (https://www.rfc-editor.org/rfc/rfc7518#section-3.2).",
      },
      {
        cells: ["Mã hoá đối xứng (AES-GCM, ChaCha20-Poly1305)", "Một key chung", "Bí mật + toàn vẹn (AEAD)", "Chống replay; quản lý key", "Dữ liệu lưu trữ, trường nhạy cảm"],
        why: "AES key 128, 192 hoặc 256 bit (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.197-upd1.pdf). Dùng chế độ có xác thực như GCM, không dùng ECB (https://csrc.nist.gov/pubs/sp/800/38/d/final).",
      },
      {
        cells: ["Mã hoá bất đối xứng (RSA-OAEP, HPKE)", "Public mã hoá, private giải", "Chỉ người giữ private key đọc", "Ai gửi", "Trao key cho bên chưa chung bí mật"],
        why: "RSA-OAEP chỉ mã hoá message ngắn hơn key (https://www.rfc-editor.org/rfc/rfc8017#section-7.1.1), nên dùng lai. OWASP khuyên dùng HPKE; nếu buộc dùng RSA thì key ít nhất 2048 bit (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).",
      },
      {
        cells: ["Digital signature (Ed25519, ECDSA, RSA-PSS)", "Private ký, public kiểm", "Không sửa, đúng người ký, không chối", "Bí mật nội dung", "JWT RS256, ký bản phát hành"],
        why: "Bên kiểm chỉ có public key nên không giả được chữ ký. DSA cũ không còn được tạo chữ ký mới (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-5.pdf).",
      },
    ],
  },
  points: [
    {
      t: "**Mật khẩu: hash chậm, có salt**: Argon2id, scrypt, bcrypt hoặc PBKDF2 với tham số OWASP khuyên.",
      why: "SHA-256 quá nhanh, kẻ có DB thử được rất nhiều lần. Tham số OWASP: Argon2id ≥ 19 MiB, t=2, p=1; scrypt N=2¹⁷, r=8, p=1; bcrypt cost ≥ 10 (chỉ 72 byte); PBKDF2-HMAC-SHA256 600 000 vòng (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Tham số đổi theo thời gian, đọc lại cheat sheet khi chọn.",
    },
    {
      t: "**So MAC bằng `hmac.compare_digest`**, không dùng `==`.",
      why: "Hàm này so trong thời gian không phụ thuộc nội dung (https://docs.python.org/3/library/hmac.html). `==` dừng ở byte khác đầu tiên, nên thời gian trả lời lộ tag (timing attack).",
    },
    {
      t: "**MAC không chống replay**: ký kèm timestamp và id sự kiện, từ chối request cũ.",
      why: "MAC chỉ chứng minh ai tạo, không chứng minh tạo lúc nào. Code ký, kiểm và chống replay: xem Webhook: ký và kiểm ở phía nhận.",
    },
    {
      t: "**JWT HS256 hay RS256**: HS256 thì mọi service kiểm đều **ký** được; RS256/ES256 thì chỉ auth server giữ private key.",
      why: "Bảng thuật toán JWS ở https://www.rfc-editor.org/rfc/rfc7518#section-3.1. Nhiều service kiểm token thì dùng chữ ký, để một service bị chiếm không phát hành được token.",
    },
    {
      t: "**Một key AES-GCM không lặp nonce**: lặp một lần có thể bị giả mạo.",
      why: "Với IV 96 bit ngẫu nhiên, mỗi key mã hoá tối đa 2³² lần (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-38d.pdf). Nhiều instance tự đếm nonce có thể trùng. Envelope encryption: DEK mã hoá dữ liệu, KEK bọc DEK và phải lưu tách khỏi DEK (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).",
    },
    {
      t: "**Ngẫu nhiên bảo mật dùng `secrets`**, không dùng `random`.",
      why: "`random` dùng Mersenne Twister, hoàn toàn tất định: quan sát đủ đầu ra thì đoán được giá trị kế tiếp, nên không dùng cho token hay key (https://docs.python.org/3/library/random.html). `secrets` dùng nguồn ngẫu nhiên bảo mật nhất của hệ điều hành; tài liệu cho rằng 32 byte là đủ cho trường hợp thường gặp (https://docs.python.org/3/library/secrets.html).",
    },
    "**Encoding không phải encryption**: base64 ai cũng giải được. Payload JWT được ký nhưng **không** mã hoá.",
  ],
  sections: [
    {
      title: "Hệ cũ: nâng cấp hash mật khẩu và thêm pepper",
      intro: "Hệ cũ hay còn `md5(pw)` hoặc bcrypt với work factor thấp. Server chỉ có mật khẩu gốc lúc người dùng đăng nhập, nên việc nâng cấp xoay quanh lúc đó.",
      points: [
        {
          t: "**Lưu thuật toán cùng hash**: chuỗi theo định dạng PHC (Password Hashing Competition) như `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>` tự mô tả cách tạo ra nó.",
          why: "Work factor (còn gọi là cost) là độ tốn công để tính một hash. OWASP khuyên lưu thuật toán và work factor cùng mật khẩu theo định dạng chuẩn như PHC string, để trong thời gian chuyển đổi hệ chạy được cả hash cũ lẫn mới (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#upgrading-legacy-hashes). Chuỗi ghi lần lượt thuật toán, phiên bản, tham số, salt và hash, nên khi kiểm tra mật khẩu, code đọc tiền tố để biết gọi thuật toán nào.",
        },
        {
          t: "**Hash lại khi đăng nhập**: kiểm tra bằng thuật toán cũ; nếu đúng, tính hash mới bằng Argon2id rồi ghi đè hash cũ.",
          why: "argon2-cffi có `check_needs_rehash(hash)` để biết hash có được tạo bằng tham số hiện tại không, và khuyên kiểm tra sau mỗi lần xác thực thành công. Đó là lúc duy nhất server có mật khẩu gốc (https://argon2-cffi.readthedocs.io/en/stable/api.html#argon2.PasswordHasher.check_needs_rehash). Cách này cũng dùng để tăng work factor: OWASP khuyên chờ người dùng đăng nhập lần tới rồi hash lại với work factor mới (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#work-factors).",
        },
        {
          t: "**Bọc hash cũ ngay**: với tài khoản lâu không đăng nhập, lưu `argon2id(md5(pw))` mà không cần mật khẩu gốc.",
          why: "OWASP gọi đây là cách dùng hash cũ làm input cho thuật toán mạnh hơn, ví dụ `bcrypt(md5($password))`. Hash lồng nhiều lớp có thể dễ bị bẻ hơn, nên ở lần đăng nhập kế tiếp vẫn phải thay bằng hash tính thẳng từ mật khẩu. Cách còn lại là xoá hash của các tài khoản lâu không dùng và bắt người dùng đặt lại mật khẩu khi quay lại. Cách này an toàn nhưng làm phiền người dùng và đội hỗ trợ (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#upgrading-legacy-hashes).",
        },
        {
          t: "**Chọn work factor bằng cách đo**: thử trên chính server của ứng dụng, giữ thời gian tính một hash dưới một giây.",
          why: "OWASP nói không có work factor lý tưởng chung, phải thử nghiệm trên server thật. Theo quy tắc chung, một lần tính hash nên mất dưới một giây, vì work factor quá cao sẽ làm chậm ứng dụng. Lợi thế của work factor là tăng dần được khi phần cứng mạnh lên (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#work-factors).",
        },
        {
          t: "**Pepper là secret dùng chung cho mọi mật khẩu**, cất trong secrets vault hoặc HSM, không nằm trong DB chứa hash.",
          why: "Khác salt (riêng từng mật khẩu, lưu cạnh hash), pepper nằm ngoài DB nên kẻ chỉ lấy được DB sẽ thiếu một đầu vào và không thể thử đoán mật khẩu. Có hai cách dùng: thêm pepper vào mật khẩu trước khi hash, hoặc hash như thường rồi tính HMAC của kết quả với pepper làm key (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#peppering).",
        },
        {
          t: "**Đổi pepper buộc người dùng đặt lại mật khẩu**, vì không tính lại được hash khi thiếu mật khẩu gốc.",
          why: "OWASP ghi rõ: pepper bị lộ thì phải đổi, mà đổi pepper cần biết mật khẩu của người dùng, nên mọi tài khoản được bảo vệ bằng pepper cũ phải đặt lại mật khẩu (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#peppering).",
        },
      ],
    },
    {
      title: "Ví dụ: thư viện chuẩn Python (hashlib, secrets)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, secrets",
          "",
          ["print(hashlib.sha256(b\"hello\").hexdigest()[:16])", "Hash: cùng input luôn cùng output."],
          "",
          ["key = secrets.token_bytes(32)", "Key 256 bit từ CSPRNG; ký và kiểm HMAC xem Webhook: ký và kiểm ở phía nhận."],
          "print(len(key))",
          "",
          ["salt = secrets.token_bytes(16)", "Salt riêng mỗi mật khẩu."],
          ["pw_hash = hashlib.scrypt(b\"correct horse\", salt=salt, n=2**17, r=8, p=1, maxmem=256 * 1024 * 1024, dklen=32)", "Cần 128 MiB, vượt mặc định 32 MiB nên nâng `maxmem`."],
          "print(len(pw_hash), secrets.token_urlsafe(32)[:10])",
        ],
      },
    },
    {
      title: "Ví dụ: AEAD và chữ ký bằng thư viện `cryptography` (cài từ PyPI)",
      code: {
        lang: "python",
        lines: [
          "import os",
          "from cryptography.hazmat.primitives.ciphers.aead import AESGCM",
          "from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey",
          "from cryptography.exceptions import InvalidSignature, InvalidTag",
          "",
          "key = AESGCM.generate_key(bit_length=256)",
          ["nonce = os.urandom(12)", "96 bit, không dùng lại với cùng key."],
          ["ct = AESGCM(key).encrypt(nonce, b\"card=4111...\", b\"user:42\")", "Associated data: không mã hoá nhưng được xác thực."],
          "try:",
          "    AESGCM(key).decrypt(nonce, ct, b\"user:43\")",
          "except InvalidTag:",
          ["    print(\"sai associated data → từ chối\")", "AEAD phát hiện ciphertext bị chuyển ngữ cảnh."],
          "",
          "priv = Ed25519PrivateKey.generate()",
          "sig = priv.sign(b\"release-1.2.3.tar.gz sha256=...\")",
          ["pub = priv.public_key()", "Chỉ phát public key cho bên kiểm."],
          "pub.verify(sig, b\"release-1.2.3.tar.gz sha256=...\")",
          "try:",
          "    pub.verify(sig, b\"release-6.6.6.tar.gz sha256=...\")",
          "except InvalidSignature:",
          "    print(\"chữ ký không khớp → từ chối\")",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi vì sao mật khẩu hash chứ không mã hoá: mã hoá đảo ngược được, lộ key là lộ mọi mật khẩu.",
      why: "Hash một chiều nên kẻ có DB chỉ còn cách đoán thử, và hash chậm làm mỗi lần đoán đắt (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).",
    },
    {
      t: "Thiết kế thì nói rõ **key nằm đâu, ai giữ**.",
      why: "Secret HMAC nằm ở cả hai bên, private key chỉ ở người ký, key dữ liệu (DEK) được bọc bằng key khác (KEK) lưu riêng (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).",
    },
  ],
  cards: [
    ["Vì sao kiểm webhook bằng `sha256(body)` là sai?", "Không có key: kẻ tấn công tính được hash của body giả. Dùng HMAC với secret chung."],
    ["MAC khác chữ ký số ở đâu?", "MAC: key chung, ai kiểm cũng ký được. Chữ ký: private key ký, public key kiểm, bên kiểm không giả được."],
    ["Dùng lại nonce trong AES-GCM thì sao?", "Một lần lặp với cùng key đã có thể bị giả mạo; quan trọng gần ngang giữ bí mật key."],
  ],
});
