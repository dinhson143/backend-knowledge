BK.topic({
  id: "typeahead-system",
  track: "sd",
  section: "sd-tech",
  title: "Typeahead & Autocomplete",
  goal: "Thiết kế gợi ý theo tiền tố: tính sẵn top-k, chọn kho tra tiền tố và cập nhật tần suất",
  needs: ["search", "dsa-trie", "caching"],
  tldr: {
    t: "**Typeahead** trả vài gợi ý cho mỗi phím gõ, nhanh kịp tốc độ gõ. Cách chuẩn: **tính sẵn top-k cho mỗi tiền tố**, tra bằng một lần đọc, cập nhật theo lô.",
    why: "Tài liệu Elasticsearch đặt mục tiêu autocomplete \"nhanh như người dùng gõ\", và completion suggester trả mặc định 5 gợi ý (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters). Duyệt cây con hay chạy full-text search cho mỗi phím tốn hơn nhiều so với đọc một danh sách đã tính.",
  },
  story: {
    problem: "Mỗi phím gõ là một request; quét kho từ hay chạy full-text search cho từng phím thì vừa chậm vừa tốn.",
    idea: "Đếm tần suất từ log, tính sẵn top-k cho mỗi tiền tố, phục vụ từ bộ nhớ và cache.",
    tradeoff: "Gợi ý trễ so với xu hướng mới, và bộ nhớ tăng theo số tiền tố được lưu.",
  },
  diagrams: [
    {
      src: "content/svg/typeahead-system-read-build.svg",
      caption: "Đường đọc của typeahead chỉ là debounce, chuẩn hoá, cache rồi một lần get top-k đã tính sẵn; đường build theo lô đếm tần suất từ log và nạp bảng tiền tố mới.",
      source: "https://redis.io/docs/latest/commands/zrange/",
    },
  ],
  sections: [
    {
      title: "Đường đọc: từ phím gõ tới gợi ý",
      intro: "Năm bước, sắp từ rẻ tới đắt: mỗi bước chặn bớt request trước khi chạm kho tiền tố.",
      flow: true,
      points: [
        {
          t: "**Debounce ở client** — chỉ gửi request khi người dùng ngừng gõ một khoảng ngắn.",
          why: "Debounce gộp các lần gọi sát nhau thành một lần, chạy khi hết khoảng chờ sau lần gọi cuối (https://developer.mozilla.org/en-US/docs/Glossary/Debounce). Gõ nhanh năm phím thì chỉ tốn một request thay vì năm.",
        },
        {
          t: "**Chuẩn hoá tiền tố** — đổi chữ thường, bỏ khoảng trắng thừa trước khi dùng làm key.",
          why: "Hai cách viết của cùng tiền tố mà thành hai key thì vừa lệch kết quả vừa trượt cache. Redis gợi ý lưu phần đã chuẩn hoá ở đầu phần tử để so sánh, rồi hiển thị phần gốc (https://redis.io/docs/latest/commands/zrange/).",
        },
        {
          t: "**Tra cache hoặc CDN** — tiền tố ngắn và phổ biến trả thẳng từ cache.",
          why: "Tiền tố một hai ký tự được rất nhiều người gõ giống nhau, nên tỉ lệ trúng cache cao. Kết quả không theo user thì cache chung được. Xem HTTP Caching: freshness, Vary, stale.",
        },
        {
          t: "**Đọc top-k đã tính sẵn** — tra danh sách gợi ý của đúng tiền tố đó bằng một lần đọc theo key.",
          why: "Danh sách đã xếp hạng lúc build, nên lúc đọc không phải duyệt cây con hay sắp xếp. Tiền tố dài hơn giới hạn lưu thì đọc danh sách của tiền tố cắt ngắn rồi lọc tiếp.",
        },
        {
          t: "**Lọc rồi trả** — bỏ gợi ý bị chặn hoặc đã xoá, trả tối đa k mục.",
          why: "Danh sách chặn áp ở cả lúc build và lúc đọc, vì build chạy theo lô nên cụm từ mới bị chặn có thể vẫn còn trong bảng cũ.",
        },
      ],
    },
    {
      title: "Lưu tiền tố ở đâu",
      table: {
        head: ["Cách", "Tra thế nào", "Hợp khi", "Giá phải trả"],
        rows: [
          {
            cells: ["Trie giữ top-k ở mỗi node", "Đi xuống theo tiền tố, đọc danh sách ở node.", "Bộ gợi ý vừa RAM một máy, cần latency thấp nhất.", "Mỗi node lưu thêm k mục; build lại tốn."],
            why: "Trie thường phải DFS cây con để gom từ, tốn theo cỡ cây con. Lưu sẵn top-k ở node bỏ bước đó, đổi bằng bộ nhớ. Xem Trie.",
          },
          {
            cells: ["Bảng tiền tố → top-k", "Một lần get theo key là tiền tố.", "Cần shard và replicate bằng key-value store sẵn có.", "Số key bằng tổng số tiền tố; phải giới hạn độ dài."],
            why: "Mỗi truy vấn dài L sinh L tiền tố, nên đặt trần độ dài tiền tố để bảng không phình. Khối code dưới dựng đúng bảng này.",
          },
          {
            cells: ["Redis sorted set với `BYLEX`", "`ZRANGE key [tiền_tố + BYLEX LIMIT 0 k`, bỏ mục không khớp.", "Cần thêm, xoá từ ngay lập tức.", "Chỉ theo thứ tự từ điển, không theo tần suất."],
            why: "`BYLEX` chỉ đúng khi mọi phần tử cùng score, độ phức tạp O(log N + M). Chuỗi so theo byte nên UTF-8 không theo thứ tự từ điển tự nhiên (https://redis.io/docs/latest/commands/zrange/).",
          },
          {
            cells: ["Elasticsearch completion suggester", "Field kiểu `completion`, xếp theo `weight` của document.", "Đã có Elasticsearch, cần fuzzy hoặc lọc theo context.", "Cấu trúc tra build tốn và nằm trọn trong heap."],
            why: "`size` mặc định 5, `skip_duplicates` mặc định `false`; tối đa 10 context mỗi field. Suggester này không dùng để sửa chính tả (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters).",
          },
          {
            cells: ["Field `search_as_you_type`", "Query `multi_match` kiểu `bool_prefix` trên field và các shingle.", "Cần khớp từ ở giữa câu, không chỉ đầu câu.", "Index lớn hơn khi tăng `max_shingle_size`."],
            why: "Field tạo thêm `._2gram`, `._3gram` và `._index_prefix` (edge n-gram); `max_shingle_size` mặc định 3, nhận từ 2 tới 4 (https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/search-as-you-type).",
          },
        ],
      },
    },
    {
      title: "Dựng bảng tiền tố → top-k (Python 3)",
      code: {
        lang: "python",
        lines: [
          "from collections import Counter, defaultdict",
          "",
          "log = [\"iphone 16\", \"iphone 16\", \"iphone 15\", \"ipad\", \"ipad\", \"ipad\", \"instagram\", \"iphone 16 pro\"]",
          ["counts = Counter(log)", "Job lô đếm tần suất từ log truy vấn."],
          ["K, MAX_PREFIX = 3, 10", "Trần độ dài tiền tố giữ bảng không phình."],
          "",
          "by_prefix = defaultdict(list)",
          "for query, n in counts.items():",
          "    for i in range(1, min(len(query), MAX_PREFIX) + 1):",
          "        by_prefix[query[:i]].append((n, query))",
          "",
          ["table = {p: [q for _, q in sorted(items, key=lambda x: (-x[0], x[1]))[:K]]", "Xếp theo tần suất giảm dần, hoà thì theo chữ cái."],
          "         for p, items in by_prefix.items()}",
          "",
          "def suggest(prefix):",
          "    p = prefix.strip().lower()",
          "    if len(p) <= MAX_PREFIX:",
          ["        return table.get(p, [])", "Đường chính: một lần đọc theo key."],
          ["    return [q for q in table.get(p[:MAX_PREFIX], []) if q.startswith(p)]", "Tiền tố quá dài: lọc từ danh sách ngắn hơn, có thể thiếu gợi ý."],
          "",
          ["print(suggest(\"i\"))", "['ipad', 'iphone 16', 'instagram']"],
          "assert suggest(\"i\") == [\"ipad\", \"iphone 16\", \"instagram\"]",
          "assert suggest(\"IPH\") == [\"iphone 16\", \"iphone 15\", \"iphone 16 pro\"]",
          "assert suggest(\"iphone 16 p\") == [\"iphone 16 pro\"]",
          "assert suggest(\"x\") == []",
        ],
      },
    },
    {
      title: "Xếp hạng và cập nhật",
      points: [
        {
          t: "**Build theo lô rồi đổi bảng**: job đếm log, tính top-k cho mọi tiền tố, ghi bảng mới rồi mới chuyển đọc sang.",
          why: "Ghi đè từng key trên bảng đang phục vụ làm người dùng thấy bảng nửa cũ nửa mới. Ghi bảng mới rồi đổi con trỏ thì lỗi build chỉ cần giữ bảng cũ. Xem MapReduce & Spark.",
        },
        {
          t: "**Điểm nên giảm dần theo thời gian**, để cụm từ cũ từng rất hot không chiếm chỗ mãi.",
          why: "Đếm tổng từ trước tới nay thì cụm từ mới không bao giờ vượt được cụm từ cũ. Đếm theo cửa sổ hoặc nhân trọng số nhỏ dần cho lượt cũ là hai cách thường dùng; hệ số chọn theo đo đạc.",
        },
        {
          t: "**Xu hướng mới đi đường nhanh**: stream đếm trong cửa sổ ngắn, trộn kết quả với bảng lô lúc đọc.",
          why: "Bảng lô trễ theo chu kỳ build, nên sự kiện vừa xảy ra không hiện kịp. Đếm heavy hitter trên stream có thể dùng Count-Min Sketch. Xem Windowing & Stream Join và Probabilistic Data Structures.",
        },
        {
          t: "**Nhân bản tiền tố nóng**: tiền tố một ký tự nhận tải lớn nhất, nên chép nhiều replica thay vì chia nhỏ.",
          why: "Shard theo key làm mọi request cho cùng tiền tố đổ về một shard. Bảng gợi ý chỉ đọc giữa hai lần build nên chép nhiều replica và cache gần client đều an toàn. Xem Caching.",
        },
        {
          t: "**Cá nhân hoá ở lớp cuối**: trộn vài mục từ lịch sử của user vào top-k chung.",
          why: "Top-k chung cache được cho mọi người; phần cá nhân không cache chung được, nên giữ nó nhỏ để đường đọc chính vẫn rẻ.",
        },
      ],
    },
  ],
  tips: [
    "Nói ngay ước lượng: số phím gõ gấp nhiều lần số lượt tìm, nên đường đọc phải trả từ bộ nhớ.",
    "Tách hai đường: đường đọc chỉ tra bảng, đường cập nhật chạy lô từ log, không ghi tần suất trong request.",
  ],
  cards: [
    ["Vì sao lưu sẵn top-k ở mỗi tiền tố thay vì duyệt trie lúc đọc?", "Duyệt cây con tốn theo số từ bên dưới, tiền tố ngắn có thể có hàng triệu từ. Lưu sẵn biến mỗi lần đọc thành một lần tra."],
    ["Redis `ZRANGE … BYLEX` có trả gợi ý theo độ phổ biến không?", "Không. `BYLEX` yêu cầu mọi phần tử cùng score và trả theo thứ tự byte; xếp theo tần suất phải tính riêng."],
    ["Gợi ý cập nhật theo lô thì sự kiện vừa xảy ra hiện ra sao?", "Thêm đường stream đếm trong cửa sổ ngắn và trộn với bảng lô lúc đọc."],
  ],
});
