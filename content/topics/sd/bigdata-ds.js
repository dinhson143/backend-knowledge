BK.topic({
  id: "bigdata-ds",
  track: "sd",
  section: "sd-deep",
  title: "Probabilistic Data Structures",
  goal: "Đếm, lọc trùng ở quy mô lớn với bộ nhớ nhỏ, chấp nhận sai số",
  needs: ["numbers"],
  tldr: {
    t: "+ Cấu trúc xác suất đổi chút **sai số** lấy bộ nhớ cực nhỏ. Hay gặp ở Web Crawler, Top K, Ad Click, Metrics.",
    why: "Hash rải phần tử lên một mảng cố định, nên bộ nhớ chỉ tăng theo sai số chấp nhận, không theo số phần tử.",
  },
  story: {
    problem: "Đếm chính xác unique visitor của 1 tỷ event cần 1 tỷ ID × 16 byte = 16GB RAM cho một counter.",
    idea: "Chỉ lưu dấu vết hash trong cấu trúc kích thước cố định; kết quả gần đúng với sai số chặn được.",
    tradeoff: "Mất độ chính xác, thường không xoá được phần tử; không dùng cho tiền hay tồn kho.",
  },
  table: {
    head: ["Cấu trúc", "Trả lời câu hỏi", "Đánh đổi", "Gặp ở bài"],
    rows: [
      {
        cells: ["Bloom filter", "Phần tử này **có thể** đã thấy?", "Có false positive, không false negative", "Web Crawler, chặn cache penetration"],
        why: "Thêm phần tử là bật k bit. Phần tử khác có thể tình cờ bật đủ k bit đó; tắt bit để xoá sẽ hỏng phần tử dùng chung bit. Bloom filter chỉ nhận ra phần tử y hệt. Xem Near-Duplicate: MinHash, LSH, SimHash.",
      },
      {
        cells: ["Counting Bloom, cuckoo filter", "Như Bloom filter, nhưng cần **xoá** phần tử?", "Xoá được, đổi lại tốn bộ nhớ hơn hoặc có lúc không thêm được", "Coupon đã dùng, tập phải gỡ phần tử (Redis `CF.DEL`)"],
        why: "Counting Bloom filter thay mỗi bit bằng một bộ đếm (counter) từ 4 bit trở lên, xoá bằng cách giảm các bộ đếm đó, nên tốn khoảng 4 lần bộ nhớ Bloom filter thường. Cuckoo filter lưu fingerprint (chuỗi bit ngắn rút từ hash) vào một trong hai bucket, khi tỉ lệ false positive mục tiêu dưới 3% thì tốn ít bit hơn Bloom filter tối ưu (https://www.cs.cmu.edu/~dga/papers/cuckoo-conext2014.pdf). Khi filter gần đầy, Redis tạo thêm sub-filter (filter con), mỗi sub-filter làm thao tác chậm đi và cộng thêm sai số của nó vào tổng. Xoá phần tử chưa từng thêm có thể gỡ nhầm fingerprint trùng của phần tử khác, nên chỉ xoá sau khi database xác nhận phần tử đó có thật. Theo Redis, Bloom filter thêm nhanh hơn, còn cuckoo filter kiểm tra nhanh hơn và cho phép xoá (https://redis.io/docs/latest/develop/data-types/probabilistic/cuckoo-filter/).",
      },
      {
        cells: ["Count-Min Sketch", "Xuất hiện **khoảng** bao nhiêu lần?", "Chỉ đếm dư; bộ nhớ cố định", "YouTube Top K, heavy hitters"],
        why: "Mỗi phần tử tăng một ô ở mỗi hàng. Va chạm chỉ cộng thêm, nên min các ô luôn ≥ số thật. Sai số được chặn theo tỉ lệ của **tổng** số lần đã thêm, nên số đếm nhỏ dưới ngưỡng đó chỉ là nhiễu; Redis khuyên bỏ qua, coi như 0. CMS hợp để tìm phần tử đếm lớn, không hợp đếm phần tử hiếm (https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/).",
      },
      {
        cells: ["HyperLogLog", "Có **khoảng** bao nhiêu phần tử khác nhau?", "Sai số ~1%, ~12KB cho hàng tỷ", "Unique visitors, DAU (Redis `PFCOUNT`)"],
        why: "Số 0 đầu dài nhất của hash ước lượng log số phần tử khác nhau. 16384 register, tổng ~12KB, sai số chuẩn ~0,81% (https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/).",
      },
    ],
  },
  points: [
    "Count-Min Sketch chỉ ước lượng tần suất; giữ K phần tử lớn nhất cần thêm min-heap cỡ K. Xem Heap & Top-K.",
    {
      t: "**HLL theo bucket thời gian** — lưu một HLL cho mỗi giờ; hỏi unique trong khoảng giờ thì gộp các HLL đó, không cộng số đếm từng giờ.",
      why: "Một người ghé ở nhiều giờ sẽ bị đếm nhiều lần nếu cộng số; gộp HLL cho ước lượng của hợp các tập, nên khoảng giờ tuỳ ý vẫn đúng nghĩa unique. Redis gộp bằng `PFMERGE dest k1 k2` để lưu kết quả (https://redis.io/docs/latest/commands/pfmerge/), hoặc `PFCOUNT k1 k2` để gộp tạm lúc đọc. `PFCOUNT` nhiều key không được cache và có thể tốn cỡ mili giây mỗi lần (https://redis.io/docs/latest/commands/pfcount/). Mỗi bucket (khoá kiểu `uv:<url>:<giờ>`) tốn tối đa ~12KB, rẻ hơn nhiều so với giữ tập visitor thật của từng giờ. Đánh đổi: HLL không nhớ phần tử, nên không trừ được người đã đếm trùng khi phát hiện sau rằng hai ID là cùng một người.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/bigdata-ds-bloom-filter.svg",
      caption: "Một bit bằng 0 là chắc chắn chưa có; đủ k bit bằng 1 chỉ là “có thể có”.",
      source: "https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/",
    },
    {
      src: "content/svg/bigdata-ds-count-min-sketch.svg",
      caption: "Lấy min qua các hàng nên ước lượng chỉ dư, không thiếu, kể cả với phần tử chưa từng thấy.",
      source: "https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/",
    },
  ],
  cards: [
    [
      "Bloom filter có false negative không?",
      "Không. Nó có thể báo nhầm “đã thấy”, nhưng báo “chưa thấy” thì chắc chắn chưa thấy.",
    ],
    [
      "Đếm unique visitor hàng tỷ lượt với bộ nhớ nhỏ?",
      "HyperLogLog (Redis PFADD/PFCOUNT): ~12KB, sai số ~1%.",
    ],
    [
      "Count-Min Sketch dùng cho bài nào?",
      "Ước lượng tần suất trên stream để tìm heavy hitters / Top K với bộ nhớ cố định.",
    ],
  ],
});
