BK.topic({
  id: "sec-crypto-primitives",
  track: "cs",
  section: "cs-security",
  title: "Hash, MAC, Encryption & Signature",
  goal: "Chọn đúng hash, HMAC, mã hoá hay chữ ký số cho từng việc",
  tldr: {
    t: "Phân biệt bằng **ai giữ khoá**. Hash không khoá, HMAC dùng khoá chung, encryption giấu nội dung, chữ ký dùng private key. Mật khẩu cần hash **chậm**.",
    why: "Hash chỉ phát hiện thay đổi (https://csrc.nist.gov/pubs/fips/180-4/upd1/final); chữ ký còn xác thực người ký (https://csrc.nist.gov/pubs/fips/186-5/final). Dùng nhầm khối là lỗ hổng.",
  },
  story: {
    problem: "Webhook kiểm `sha256(body)`: kẻ tấn công gửi body giả kèm hash của chính nó và được chấp nhận.",
    idea: "Cần giấu thì mã hoá, cần chứng minh nguồn thì MAC hoặc chữ ký, chỉ cần kiểm lại thì hash.",
    tradeoff: "Quản lý khoá sai vẫn hỏng, và tự viết thuật toán gần như luôn sai (https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).",
  },
  table: {
    head: ["Khối", "Khoá", "Bảo đảm", "Không bảo đảm", "Dùng cho"],
    rows: [
      {
        cells: ["Hash (SHA-256, SHA-3)", "Không", "Phát hiện thay đổi", "Ai tạo; bí mật nội dung", "Checksum, dedup, cache key"],
        why: "Kẻ sửa dữ liệu cũng tính lại được hash. MD5 và SHA-1 có điểm yếu va chạm (https://docs.python.org/3/library/hashlib.html); NIST loại SHA-1 trước 31/12/2030 (https://www.nist.gov/news-events/news/2022/12/nist-retires-sha-1-cryptographic-algorithm).",
      },
      {
        cells: ["MAC (HMAC-SHA256)", "Một khoá chung", "Không bị sửa, đến từ bên có khoá", "Bên nào gửi; bí mật nội dung", "Webhook, cookie ký, JWT HS256"],
        why: "Không có khoá thì không tính được tag đúng (https://www.rfc-editor.org/rfc/rfc2104). JWT HS256 cần khoá ít nhất 256 bit (https://www.rfc-editor.org/rfc/rfc7518#section-3.2).",
      },
      {
        cells: ["Mã hoá đối xứng (AES-GCM, ChaCha20-Poly1305)", "Một khoá chung", "Bí mật + toàn vẹn (AEAD)", "Chống replay; quản lý khoá", "Dữ liệu lưu trữ, trường nhạy cảm"],
        why: "AES khoá 128, 192 hoặc 256 bit (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.197-upd1.pdf). Dùng chế độ có xác thực như GCM, không dùng ECB (https://csrc.nist.gov/pubs/sp/800/38/d/final).",
      },
      {
        cells: ["Mã hoá bất đối xứng (RSA-OAEP, HPKE)", "Public mã hoá, private giải", "Chỉ người giữ private key đọc", "Ai gửi", "Trao khoá cho bên chưa chung bí mật"],
        why: "RSA-OAEP chỉ mã hoá message ngắn hơn khoá (https://www.rfc-editor.org/rfc/rfc8017#section-7.1.1), nên dùng lai. OWASP khuyên HPKE, RSA ít nhất 2048 bit.",
      },
      {
        cells: ["Digital signature (Ed25519, ECDSA, RSA-PSS)", "Private ký, public kiểm", "Không sửa, đúng người ký, không chối", "Bí mật nội dung", "JWT RS256, ký bản phát hành"],
        why: "Bên kiểm chỉ có public key nên không giả được chữ ký. DSA cũ không còn được tạo chữ ký mới (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-5.pdf).",
      },
    ],
  },
  points: [
    {
      t: "**Hash mật khẩu chậm, có salt**: Argon2id ≥ 19 MiB, 2 vòng, song song 1; scrypt N=2¹⁷, r=8, p=1; bcrypt work factor ≥ 10 (chỉ dùng 72 byte đầu của mật khẩu); PBKDF2-HMAC-SHA256 600 000 vòng (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).",
      why: "SHA-256 quá nhanh, kẻ có DB thử được rất nhiều lần. Tham số đổi theo thời gian, đọc lại cheat sheet khi chọn.",
    },
    {
      t: "**So MAC bằng `hmac.compare_digest`**, không dùng `==` (https://docs.python.org/3/library/hmac.html).",
      why: "`==` dừng ở byte khác đầu tiên, nên thời gian trả lời lộ tag (timing attack).",
    },
    {
      t: "**MAC không chống replay**: ký kèm timestamp và id sự kiện, từ chối request cũ, xử lý idempotent.",
      why: "MAC chỉ chứng minh ai tạo, không chứng minh tạo lúc nào (https://www.rfc-editor.org/rfc/rfc9421#section-7.2.2).",
    },
    {
      t: "**JWT HS256 hay RS256**: HS256 thì mọi service kiểm đều **ký** được; RS256/ES256 thì chỉ auth server giữ private key (https://www.rfc-editor.org/rfc/rfc7518#section-3.1).",
      why: "Nhiều service kiểm token thì dùng chữ ký, để một service bị chiếm không phát hành được token.",
    },
    {
      t: "**Nonce AES-GCM không bao giờ lặp với cùng khoá**: lặp một lần là có thể bị giả mạo. IV 96 bit ngẫu nhiên thì một khoá tối đa 2³² lần mã hoá (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-38d.pdf).",
      why: "Nhiều instance tự đếm nonce có thể trùng. Envelope encryption: DEK mã hoá dữ liệu, KEK bọc DEK và lưu tách riêng.",
    },
    {
      t: "**Ngẫu nhiên bảo mật dùng `secrets`**, không dùng `random`; 32 byte là đủ cho thường gặp (https://docs.python.org/3/library/secrets.html).",
      why: "`random` dùng Mersenne Twister, hoàn toàn tất định (https://docs.python.org/3/library/random.html).",
    },
    "**Encoding không phải encryption**: base64 ai cũng giải được. Payload JWT được ký nhưng **không** mã hoá.",
  ],
  sections: [
    {
      title: "Ví dụ: thư viện chuẩn Python (hashlib, hmac, secrets)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, hmac, secrets, time",
          "",
          ["print(hashlib.sha256(b\"hello\").hexdigest()[:16])", "Hash: cùng input luôn cùng output."],
          "",
          ["key = secrets.token_bytes(32)", "Khoá 256 bit từ CSPRNG."],
          "def sign(body: bytes, ts: int) -> str:",
          ["    msg = str(ts).encode() + b\".\" + body", "Ký kèm timestamp chống replay."],
          "    return hmac.new(key, msg, hashlib.sha256).hexdigest()",
          "",
          "def verify(body: bytes, ts: int, tag: str, max_age=300) -> bool:",
          "    if abs(time.time() - ts) > max_age:",
          "        return False",
          ["    return hmac.compare_digest(sign(body, ts), tag)", "So sánh thời gian hằng."],
          "",
          "ts = int(time.time())",
          "tag = sign(b'{\"event\":\"paid\"}', ts)",
          ["print(verify(b'{\"event\":\"paid\"}', ts, tag), verify(b'{\"event\":\"refund\"}', ts, tag))", "In True False"],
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
          ["nonce = os.urandom(12)", "96 bit, không dùng lại với cùng khoá."],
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
    "Hash **một chiều, không khoá**; encryption có khoá và đảo ngược được. Mật khẩu cần hash chậm có salt, không mã hoá.",
    "Thiết kế thì nói rõ **khoá nằm đâu, ai giữ**: secret HMAC ở cả hai bên, private key chỉ ở người ký, khoá dữ liệu bọc bằng KMS.",
  ],
  cards: [
    ["Vì sao kiểm webhook bằng `sha256(body)` là sai?", "Không có khoá: kẻ tấn công tính được hash của body giả. Dùng HMAC với secret chung."],
    ["MAC khác chữ ký số ở đâu?", "MAC: khoá chung, ai kiểm cũng ký được. Chữ ký: private key ký, public key kiểm, bên kiểm không giả được."],
    ["Dùng lại nonce trong AES-GCM thì sao?", "Một lần lặp với cùng khoá đã có thể bị giả mạo; quan trọng gần ngang giữ bí mật khoá."],
  ],
});
