BK.topic({
  id: "content-defined-chunking",
  track: "sd",
  section: "sd-tech",
  title: "Content-Defined Chunking & Dedup",
  goal: "Cắt file theo nội dung bằng rolling hash để dedup và delta sync chỉ gửi phần đổi",
  needs: ["pattern-blobs"],
  tldr: {
    t: "**Content-defined chunking** (CDC, cắt chunk theo nội dung) cắt ở chỗ **rolling hash** của cửa sổ byte thoả điều kiện. Chèn byte chỉ đổi một, hai chunk, nên **dedup** vẫn khớp phần còn lại.",
    why: "Borg giải thích: hash của mỗi vị trí chỉ phụ thuộc cửa sổ byte ngay trước nó, nên ranh giới giữ nguyên chỗ so với nội dung khi chèn hay xoá byte ở chỗ khác (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html). Chunk cố định thì mọi ranh giới sau chỗ chèn đều lệch.",
  },
  story: {
    problem: "Chèn một byte đầu file làm lệch mọi chunk cố định phía sau, nên sync gửi lại gần như cả file.",
    idea: "Cắt ở nơi nội dung quyết định, không theo offset; ranh giới trượt theo nội dung khi file bị chèn.",
    tradeoff: "Tốn CPU tính hash từng byte, chunk to nhỏ không đều, và dedup chung giữa user có thể lộ thông tin.",
  },
  diagrams: [
    {
      src: "content/svg/content-defined-chunking-insert.svg",
      caption: "Chèn một byte làm lệch mọi chunk cố định phía sau nhưng chỉ đổi một chunk khi cắt theo nội dung; bên dưới là năm bước cắt và dedup.",
      source: "https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf",
    },
  ],
  sections: [
    {
      title: "Cắt và dedup một file",
      intro: "Năm bước từ byte của file tới danh sách chunk cần gửi. Rolling hash chỉ dùng để cắt; dedup dùng hash mạnh.",
      flow: true,
      points: [
        {
          t: "**Trượt cửa sổ** — tính rolling hash của W byte cuối tại mỗi vị trí, cập nhật O(1) khi thêm một byte và bỏ một byte.",
          why: "Hash thường phải hash lại cả cửa sổ ở mỗi byte, tốn khoảng W lần cỡ file; rolling hash làm chi phí gần như không phụ thuộc W (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html). Công thức rolling giống Rabin-Karp. Xem String Matching: KMP & Rabin-Karp.",
        },
        {
          t: "**Cắt khi hash khớp mẫu** — k bit thấp của hash bằng một giá trị chọn trước thì đặt ranh giới; chunk trung bình khoảng 2^k byte.",
          why: "LBFS dùng Rabin fingerprint trên cửa sổ 48 byte, cắt khi 13 bit thấp bằng giá trị chọn trước, nên chunk kỳ vọng 8 KB với dữ liệu ngẫu nhiên (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf).",
        },
        {
          t: "**Chặn min và max** — bỏ ranh giới quá gần ranh giới trước, ép cắt khi chunk chạm cỡ tối đa.",
          why: "Không chặn thì dữ liệu xấu có thể cắt mỗi 48 byte hoặc không cắt bao giờ; một dải toàn số 0 không bao giờ sinh ranh giới Rabin. LBFS đặt min 2 KB, max 64 KB; ép cắt có thể làm lệch đồng bộ giữa hai phiên bản (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf).",
        },
        {
          t: "**Hash mạnh từng chunk** — SHA-256 hoặc MAC của nội dung chunk làm id; chunk cùng id coi là cùng dữ liệu.",
          why: "Borg chỉ dùng buzhash để chọn chỗ cắt, còn tiêu chí dedup là hash hay MAC mạnh trên nội dung chunk (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html). LBFS giả định SHA-1 không va chạm nhưng vẫn tính lại hash trước khi dùng chunk.",
        },
        {
          t: "**Chỉ gửi chunk chưa có** — client gửi danh sách id, server trả id thiếu; phiên bản file là manifest các id theo thứ tự.",
          why: "Khi ghi, LBFS gửi `CONDWRITE` mang hash thay vì dữ liệu; server thiếu chunk thì trả `HASHNOTFOUND` để client gửi byte. Khi đọc, `GETHASH` trả danh sách hash để client chỉ tải chunk chưa có (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf). Upload phần thiếu có thể dùng multipart. Xem Resumable upload và presigned URL.",
        },
      ],
    },
    {
      title: "Ba cách tìm phần giống nhau",
      table: {
        head: ["Cách", "Cắt ở đâu", "Chèn 1 byte giữa file", "Ví dụ dùng"],
        rows: [
          {
            cells: ["Chunk cố định", "Mỗi N byte một chunk.", "Mọi chunk sau chỗ chèn đổi hash.", "Dropbox `content_hash` chia block 4 MB."],
            why: "Dropbox tính `content_hash` bằng cách chia file thành block 4 MB, SHA-256 từng block rồi SHA-256 chuỗi hash ghép lại (https://docs.dropboxapi.com/dropbox-api/docs/technical-reference/content-hash). Borg cũng có chunker `fixed`, cắt ở các offset cách đều, ví dụ mỗi 4 MiB (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html).",
          },
          {
            cells: ["Content-defined chunking", "Nơi rolling hash của cửa sổ byte thoả điều kiện.", "Thường chỉ một, hai chunk đổi.", "LBFS, restic, Borg."],
            why: "LBFS cho thấy chèn chữ vào giữa chunk chỉ tạo một chunk mới; chèn đúng đoạn chứa ranh giới thì tách thành hai chunk mới (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf). restic ghi rõ cách này vẫn đúng khi chèn hay xoá byte ở vị trí bất kỳ.",
          },
          {
            cells: ["rsync", "Bên nhận chia block cố định; bên gửi dò mọi offset.", "Chỉ gửi byte mới, phần còn lại là tham chiếu block.", "Đồng bộ một file giữa hai máy."],
            why: "Bên nhận gửi checksum rolling 32 bit và checksum MD4 của từng block. Bên gửi tìm block khớp ở mọi offset rồi gửi tham chiếu block hoặc byte mới, trong một round trip (https://rsync.samba.org/tech_report/node2.html). Thuật toán so một cặp file A và B, không giữ index chunk chung.",
          },
        ],
      },
    },
    {
      title: "Tham số chunk của hệ thật",
      table: {
        head: ["Hệ", "Rolling hash, cửa sổ", "Min, trung bình, max"],
        rows: [
          {
            cells: ["LBFS (2001)", "Rabin fingerprint, 48 byte.", "2 KB, khoảng 8 KB, 64 KB."],
            why: "LBFS thử nhiều cỡ cửa sổ và thấy 48 byte cho kết quả tốt, dù ảnh hưởng của cỡ cửa sổ không lớn (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf).",
          },
          {
            cells: ["restic", "Rabin fingerprint, 64 byte.", "512 KiB, khoảng 1 MiB, 8 MiB."],
            why: "File dưới 512 KiB không bị chia. Polynomial được chọn ngẫu nhiên lúc tạo repository và lưu trong file `config` (https://restic.readthedocs.io/en/stable/100_references.html).",
          },
          {
            cells: ["Borg (`buzhash`)", "Buzhash, 4095 byte.", "512 KiB, khoảng 2 MiB, 8 MiB."],
            why: "Mặc định `CHUNK_MIN_EXP = 19`, `CHUNK_MAX_EXP = 23`, `HASH_MASK_BITS = 21`, `HASH_WINDOW_SIZE = 4095`; đổi bằng `--chunker-params` (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html).",
          },
        ],
      },
    },
    {
      title: "Chèn một byte: CDC so với chunk cố định (Python 3.9+)",
      code: {
        lang: "python",
        lines: [
          "import hashlib",
          "import random",
          "",
          "random.seed(7)",
          ["data = random.randbytes(200_000)", "`randbytes` có từ Python 3.9."],
          ["WINDOW, MASK, MIN, MAX = 48, (1 << 11) - 1, 512, 8192", "11 bit: ranh giới trung bình mỗi khoảng 2 KB sau MIN."],
          "B, MOD = 257, 1 << 32",
          ["POW = pow(B, WINDOW, MOD)", "Không dùng `hash()` của Python: kết quả đổi theo process."],
          "",
          "def cdc(buf):",
          "    chunks, start, h = [], 0, 0",
          "    for i, x in enumerate(buf):",
          ["        h = (h * B + x) % MOD", "Thêm byte mới vào hash."],
          "        if i >= WINDOW:",
          ["            h = (h - buf[i - WINDOW] * POW) % MOD", "Bỏ byte rời khỏi cửa sổ: hash chỉ phụ thuộc 48 byte cuối."],
          "        size = i - start + 1",
          ["        if (size >= MIN and h & MASK == MASK) or size >= MAX:", "Cắt theo nội dung, trong khoảng MIN tới MAX."],
          "            chunks.append(buf[start:i + 1])",
          "            start = i + 1",
          "    return chunks + ([buf[start:]] if start < len(buf) else [])",
          "",
          "def fixed(buf, n=2048):",
          "    return [buf[i:i + n] for i in range(0, len(buf), n)]",
          "",
          "def ids(chunks):",
          "    return [hashlib.sha256(c).hexdigest() for c in chunks]",
          "",
          "edited = data[:100_000] + b\"X\" + data[100_000:]",
          "for name, split in [(\"cdc\", cdc), (\"fixed\", fixed)]:",
          "    old, new = ids(split(data)), ids(split(edited))",
          "    assert b\"\".join(split(edited)) == edited",
          ["    print(name, len(old), \"chunks, new:\", len(set(new) - set(old)))", "cdc 79 chunks, new: 1 / fixed 98 chunks, new: 50"],
        ],
      },
    },
    {
      title: "Bẫy khi dedup",
      points: [
        {
          t: "**Chunk nhỏ tốn metadata**: dedup tốt hơn nhưng mỗi chunk thêm một id trong index và một dòng manifest.",
          why: "LBFS nêu trường hợp xấu nhất: cắt quá dày thì index to bằng file và gửi hash tốn băng thông như gửi file (https://pdos.csail.mit.edu/papers/lbfs:sosp01/lbfs.pdf). LBFS chặn bằng cỡ min và max; restic, Borg đặt chunk trung bình cỡ MiB.",
        },
        {
          t: "**Cỡ chunk lộ nội dung**: người thấy chuỗi cỡ chunk có thể đoán file đã biết, kể cả khi dữ liệu đã mã hoá.",
          why: "Borg XOR bảng buzhash với seed ngẫu nhiên của repository để chống đoán file qua cỡ chunk. restic chọn polynomial ngẫu nhiên và từ bản 0.18.0 gán chunk ngẫu nhiên vào pack file (https://borgbackup.readthedocs.io/en/stable/internals/data-structures.html, https://restic.readthedocs.io/en/stable/100_references.html).",
        },
        {
          t: "**Không tin hash client khai**: dedup giữa các user phải dựa trên hash server tự tính từ byte nhận được.",
          why: "Server bỏ qua upload chỉ vì client khai một hash thì ai biết hash cũng lấy được file của người khác. Đề Dropbox nêu đúng rủi ro này; server phải tự tính hash trên byte đã nhận.",
        },
        {
          t: "**CDC tốn CPU hơn**: so với chunk cố định, mỗi byte phải qua rolling hash, nên các bản sau tìm cách bỏ bớt byte phải hash.",
          why: "FastCDC bỏ qua điểm cắt dưới min, đơn giản hoá phép thử hash và chuẩn hoá phân bố cỡ chunk. Bài báo đo nhanh khoảng 10 lần CDC dựa trên Rabin, dedup gần như ngang (https://www.usenix.org/conference/atc16/technical-sessions/presentation/xia).",
        },
      ],
    },
  ],
  tips: [
    "Đề Dropbox hay Google Drive: nói chunk cố định trước, rồi chỉ ra lỗi chèn byte và đề xuất content-defined chunking.",
    "Tách hai hash: rolling hash rẻ để chọn chỗ cắt, hash mạnh như SHA-256 để định danh và dedup.",
  ],
  cards: [
    ["Vì sao chèn một byte vào đầu file làm hỏng delta sync theo chunk cố định?", "Mọi ranh giới sau chỗ chèn lệch một byte, nên mọi chunk phía sau đổi hash và phải gửi lại."],
    ["Vì sao CDC cần cỡ chunk min và max?", "Không có min thì có thể cắt quá dày làm index phình; không có max thì dải byte không sinh ranh giới tạo chunk khổng lồ."],
    ["Rolling hash có dùng làm id để dedup không?", "Không. Rolling hash yếu, chỉ để chọn chỗ cắt; id chunk là hash mạnh như SHA-256 trên nội dung."],
  ],
});
