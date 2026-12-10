BK.topic({
  id: "near-duplicate-detection",
  track: "sd",
  section: "sd-tech",
  title: "Near-Duplicate: MinHash, LSH, SimHash",
  goal: "Tìm văn bản gần trùng trong hàng tỉ bản bằng MinHash, LSH và SimHash thay vì so từng cặp",
  needs: ["bigdata-ds"],
  tldr: {
    t: "**MinHash** nén văn bản thành chữ ký ước lượng Jaccard; **LSH** chỉ đưa cặp chung bucket đi so. **SimHash** cho văn bản gần giống fingerprint lệch vài bit.",
    why: "Hash chính xác như SHA-256 đổi hẳn khi văn bản đổi một ký tự, nên chỉ bắt được bản trùng y hệt. So mọi cặp trong N văn bản tốn khoảng N²/2 phép so, không chạy được với hàng tỉ trang. MinHash và SimHash giữ tính chất gần giống, LSH bỏ qua phần lớn cặp không liên quan.",
  },
  story: {
    problem: "Crawler gặp cùng bài báo ở nhiều trang, chỉ khác quảng cáo và giờ đăng; SHA-256 coi chúng là khác nhau.",
    idea: "Hash sao cho văn bản giống nhau ra chữ ký giống nhau, rồi chỉ so các văn bản có chung một phần chữ ký.",
    tradeoff: "Kết quả là xác suất: có cặp gần trùng bị bỏ sót và cặp khác nhau lọt vào, phải kiểm lại.",
  },
  diagrams: [
    {
      src: "content/svg/near-duplicate-detection-minhash-lsh.svg",
      caption: "Bốn bước MinHash và LSH, và đường cong xác suất thành ứng viên với 20 band mỗi band 5 giá trị: dốc như bậc thang quanh ngưỡng Jaccard 0,8.",
      source: "https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf",
    },
  ],
  sections: [
    {
      title: "Chọn cách so",
      table: {
        head: ["Cách", "Đo gì", "Chữ ký", "Hợp khi"],
        rows: [
          {
            cells: ["Hash chính xác", "Trùng từng byte.", "Một hash mạnh, ví dụ SHA-256.", "Bỏ bản sao y hệt, dedup file."],
            why: "Checksum chuẩn bắt được bản trùng do mirror hay sao chép, nhưng hai trang chỉ khác quảng cáo, bộ đếm hay timestamp vẫn ra hash khác (https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/33026.pdf). Xem Content-Defined Chunking & Dedup.",
          },
          {
            cells: ["MinHash + LSH", "Jaccard của hai tập shingle.", "K giá trị min-hash, chia thành band.", "Tìm mọi cặp vượt một ngưỡng Jaccard."],
            why: "Xác suất hai tập có cùng min-hash đúng bằng Jaccard của chúng, nên tỉ lệ vị trí trùng trong chữ ký ước lượng Jaccard (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf). Elasticsearch có token filter `min_hash` cho đúng việc này (https://www.elastic.co/docs/reference/text-analysis/analysis-minhash-tokenfilter).",
          },
          {
            cells: ["SimHash", "Độ giống của vector feature có trọng số.", "Một fingerprint f bit, thường 64.", "Kho rất lớn, cần chữ ký nhỏ."],
            why: "Bài báo của Google (Manku và cộng sự, WWW 2007) dùng simhash 64 bit cho kho 8 tỉ trang và coi hai trang gần trùng khi fingerprint lệch tối đa 3 bit. Họ so với chữ ký shingle của Broder cần 24 byte mỗi văn bản (https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/33026.pdf).",
          },
          {
            cells: ["Embedding + ANN", "Độ giống về nghĩa.", "Vector từ model.", "Câu khác chữ nhưng cùng nghĩa."],
            why: "MinHash và SimHash so chữ, nên hai câu viết lại hoàn toàn mà cùng ý sẽ không khớp. Embedding bắt được nghĩa nhưng cần model và index ANN. Xem Vector Search & ANN.",
          },
        ],
      },
    },
    {
      title: "MinHash và LSH từng bước",
      intro: "Bốn bước biến văn bản thành cặp ứng viên. Ba bước đầu rẻ và gần đúng; bước cuối mới so thật.",
      flow: true,
      points: [
        {
          t: "**Cắt shingle** — biến văn bản thành tập các chuỗi k ký tự hoặc k từ liên tiếp.",
          why: "Sửa một từ chỉ đổi các shingle nằm trong k−1 vị trí quanh nó, nên văn bản gần giống vẫn chung phần lớn shingle. Slide CS246 ghi k = 8, 9 hoặc 10 ký tự thường dùng, và hash shingle về 4 byte cho gọn (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf). Ví dụ của Elasticsearch dùng shingle 5 từ.",
        },
        {
          t: "**Tính chữ ký MinHash** — với mỗi trong K hàm hash, giữ giá trị nhỏ nhất trên tập shingle.",
          why: "Pr[min-hash bằng nhau] = Jaccard, nên tỉ lệ vị trí trùng trong K giá trị ước lượng Jaccard; slide chọn K = 100. Chữ ký có độ dài cố định dù văn bản dài bao nhiêu (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf).",
        },
        {
          t: "**Chia band và hash** — cắt chữ ký thành b band, mỗi band r giá trị; trùng nguyên một band thì vào chung bucket.",
          why: "Hai văn bản có Jaccard s thành ứng viên với xác suất 1 − (1 − s^r)^b. Đường cong này dốc như hàm bậc thang quanh ngưỡng, nên cặp giống nhiều gần như chắc chắn vào, cặp giống ít hiếm khi vào (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf).",
        },
        {
          t: "**Kiểm cặp ứng viên** — tính Jaccard thật hoặc so chữ ký đầy đủ, chỉ giữ cặp vượt ngưỡng.",
          why: "Banding có false positive: cặp chung một band nhưng giống ít. Bỏ bước kiểm thì những cặp đó thành kết quả sai; false negative thì bước này không cứu được (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf).",
        },
      ],
    },
    {
      title: "b = 20, r = 5: xác suất thành ứng viên",
      intro: "Chữ ký 100 giá trị chia 20 band, mỗi band 5 giá trị, nhắm ngưỡng Jaccard 0,8.",
      table: {
        head: ["Jaccard s", "Xác suất thành ứng viên", "Hệ quả"],
        rows: [
          ["0,3", "Khoảng 0,047.", "Khoảng 4,7% cặp giống ít vẫn phải kiểm lại."],
          ["0,5", "Khoảng 0,47.", "Gần nửa số cặp ở giữa ngưỡng lọt vào."],
          ["0,6", "Khoảng 0,80.", "Đa số cặp dưới ngưỡng một chút vẫn lọt vào."],
          {
            cells: ["0,8", "Khoảng 0,9996.", "Chỉ khoảng 1/2800 cặp đủ giống bị bỏ sót."],
            why: "Một band trùng hết với xác suất 0,8^5 ≈ 0,328; cả 20 band đều khác với xác suất (1 − 0,328)^20 ≈ 0,00036. Đổi sang 10 band 10 giá trị thì giảm false positive nhưng tăng false negative (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf).",
          },
        ],
      },
    },
    {
      title: "SimHash từng bước",
      intro: "Ba bước của bài báo Google 2007: tạo fingerprint, rồi tìm fingerprint lệch tối đa k bit mà không quét cả kho.",
      flow: true,
      points: [
        {
          t: "**Trích feature có trọng số** — tách token, bỏ stop word, gán trọng số cho từng feature.",
          why: "Bài báo dùng kỹ thuật IR chuẩn: tokenize, đưa về chữ thường, bỏ stop word, stemming, nhận cụm từ. Tập feature có trọng số là một vector nhiều chiều (https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/33026.pdf).",
        },
        {
          t: "**Cộng trừ theo bit** — hash mỗi feature ra f bit; bit 1 cộng trọng số, bit 0 trừ trọng số vào vector V.",
          why: "Sau mọi feature, dấu của từng thành phần V cho bit tương ứng của fingerprint. Feature nặng kéo dấu về phía nó, nên đổi vài feature nhẹ chỉ lật vài bit (https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/33026.pdf).",
        },
        {
          t: "**Tìm theo khoảng cách Hamming** — chia 64 bit thành khối, lưu nhiều bảng đã hoán vị bit và sắp xếp.",
          why: "Lệch tối đa 3 bit thì trong 4 khối 16 bit luôn có ít nhất một khối trùng hẳn, nên tra theo khối đó rồi chỉ đếm bit trên số ít kết quả. Bài báo đưa các thiết kế 4, 10, 16, 20 bảng cho 8 tỉ fingerprint, đánh đổi bộ nhớ lấy số kết quả mỗi lần tra (https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/33026.pdf).",
        },
      ],
    },
    {
      title: "MinHash và LSH bằng thư viện chuẩn (Python 3)",
      code: {
        lang: "python",
        lines: [
          "import random",
          "import zlib",
          "",
          "random.seed(1)",
          ["P = (1 << 61) - 1", "Số nguyên tố Mersenne làm modulo cho họ hàm a*x + b."],
          ["K, B, R = 100, 20, 5", "100 min-hash chia 20 band, mỗi band 5 giá trị."],
          "COEF = [(random.randrange(1, P), random.randrange(P)) for _ in range(K)]",
          "",
          "def shingles(text, k=5):",
          "    s = \" \".join(text.lower().split())",
          ["    return {zlib.crc32(s[i:i + k].encode()) for i in range(len(s) - k + 1)}", "Không dùng `hash()`: giá trị đổi theo process."],
          "",
          "def minhash(sh):",
          ["    return [min((a * x + b) % P for x in sh) for a, b in COEF]", "Mỗi hàm hash giữ giá trị nhỏ nhất trên tập."],
          "",
          "def jaccard(x, y):",
          "    return len(x & y) / len(x | y)",
          "",
          "def bands(sig):",
          ["    return {(i, tuple(sig[i * R:(i + 1) * R])) for i in range(B)}", "Kèm số band để band 1 không khớp nhầm band 2."],
          "",
          "docs = {",
          "    \"a\": \"Giá xăng giảm 500 đồng mỗi lít từ 15 giờ chiều nay theo thông báo của liên bộ.\",",
          "    \"b\": \"Giá xăng giảm 500 đồng mỗi lít từ 15 giờ chiều nay, theo thông báo liên bộ.\",",
          "    \"c\": \"Đội tuyển bóng đá thắng 2-0 trong trận giao hữu tối qua tại sân Mỹ Đình.\",",
          "}",
          "sh = {k: shingles(v) for k, v in docs.items()}",
          "sig = {k: minhash(v) for k, v in sh.items()}",
          "for x, y in [(\"a\", \"b\"), (\"a\", \"c\")]:",
          "    est = sum(p == q for p, q in zip(sig[x], sig[y])) / K",
          ["    cand = bool(bands(sig[x]) & bands(sig[y]))", "Chung ít nhất một band là thành ứng viên."],
          ["    print(x, y, f\"jaccard={jaccard(sh[x], sh[y]):.2f}\", f\"minhash={est:.2f}\", f\"candidate={cand}\")", "a b jaccard=0.77 minhash=0.74 candidate=True / a c jaccard=0.00 minhash=0.00 candidate=False"],
        ],
      },
    },
    {
      title: "Bẫy khi dedup gần trùng",
      points: [
        {
          t: "**b và r quyết định ngưỡng**: đổi ngưỡng Jaccard thì phải chọn lại số band và số giá trị mỗi band.",
          why: "Xác suất thành ứng viên 1 − (1 − s^r)^b chỉ dốc quanh một điểm do b và r quyết định. Nhiều band hơn thì ít bỏ sót nhưng nhiều cặp phải kiểm (https://snap.stanford.edu/class/cs246-2025/WWW/slides/03-lsh.pdf).",
        },
        {
          t: "**Chỉ so trong phạm vi hẹp**: giới hạn tập so theo thời gian hoặc nguồn để giảm ứng viên và bỏ sót.",
          why: "Đề News Aggregator chỉ so bài mới với story trong 48 giờ gần nhất, nên tập ứng viên nhỏ dù kho lớn. Đây là lựa chọn thiết kế theo nghiệp vụ, không phải tính chất của MinHash.",
        },
        {
          t: "**Làm sạch trước khi hash**: bỏ HTML, menu, quảng cáo trước khi cắt shingle hay trích feature.",
          why: "Phần khung trang giống nhau trên mọi trang của một site làm hai bài khác nhau trông gần trùng. Phần quảng cáo đổi theo lượt tải làm hai bản của cùng bài trông khác nhau.",
        },
      ],
    },
  ],
  tips: [
    "Đề Web Crawler hay News Aggregator: nói hash chính xác trước, rồi thêm SimHash hoặc MinHash cho bản gần trùng.",
    "Nói rõ LSH chỉ sinh ứng viên; kết quả cuối vẫn qua một bước so thật.",
  ],
  cards: [
    ["Vì sao tỉ lệ vị trí trùng trong chữ ký MinHash ước lượng được Jaccard?", "Với một hàm hash ngẫu nhiên, xác suất hai tập có cùng min-hash bằng đúng Jaccard của chúng."],
    ["LSH banding giải quyết vấn đề gì?", "Tránh so mọi cặp: chỉ cặp trùng nguyên ít nhất một band mới thành ứng viên để kiểm."],
    ["SimHash tìm bản gần trùng trong kho lớn thế nào?", "Fingerprint gần trùng lệch ít bit; chia bit thành khối, tra bảng theo khối trùng hẳn rồi đếm bit."],
  ],
});
