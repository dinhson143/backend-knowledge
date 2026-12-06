BK.topic({
  id: "search-distributed-query",
  track: "sd",
  section: "sd-tech",
  title: "Distributed Search: query & fetch",
  goal: "Giải thích một search chạy trên nhiều shard: gộp top-k, phân trang sâu, shard chậm",
  needs: ["search", "secondary-index-partitioning"],
  tldr: {
    t: "Search engine chia index **theo document**, nên một query hỏi mọi shard. Pha **query** lấy id và điểm top-k của từng shard rồi gộp; pha **fetch** chỉ lấy nội dung của kết quả thắng.",
    why: "Mỗi shard giữ priority queue cỡ `from + size`, trả id và giá trị sort; coordinator trộn thành một danh sách toàn cục (https://www.elastic.co/guide/en/elasticsearch/guide/current/_query_phase.html). Sau đó coordinator chỉ gửi multi-GET tới shard giữ document cần trả (https://www.elastic.co/guide/en/elasticsearch/guide/current/_fetch_phase.html).",
  },
  story: {
    problem: "Index chia 20 shard: trang 1 trả nhanh, trang 500 làm node tốn heap và query chậm hẳn.",
    idea: "Shard chỉ trả ứng viên nhẹ gồm id và điểm; coordinator gộp, cắt đúng trang, rồi mới lấy nội dung.",
    tradeoff: "Mọi query chạm mọi shard, và chi phí gộp tăng theo `from + size` nhân số shard.",
  },
  table: {
    head: ["", "Chia theo document", "Chia theo term"],
    rows: [
      {
        cells: ["Mỗi shard giữ", "Inverted index đầy đủ cho một phần document.", "Posting list của một dải term, cho mọi document."],
        why: "Hai cách này là local và global index trong chương 6 sách DDIA (bản 1); bản cho database: xem Partitioning & Secondary Index. Elasticsearch chọn shard theo `hash(_routing) % num_primary_shards`, `_routing` mặc định là `_id` (https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-routing-field).",
      },
      {
        cells: ["Query nhiều từ", "Mỗi shard tự giao posting list rồi trả top-k.", "Chỉ chạm shard có term, nhưng giao posting list qua mạng."],
        why: "Posting list của hai term nằm ở hai shard thì phải chuyển ít nhất một danh sách qua mạng để lấy giao. Đây là suy luận từ cách chia, không phải số của một sản phẩm.",
      },
      ["Ghi một document", "Chạm đúng một shard.", "Chạm mọi shard giữ các term của document."],
      {
        cells: ["Term rất phổ biến", "Tải chia đều vì posting list cũng chia theo document.", "Shard giữ term đó thành điểm nóng."],
        why: "Đây là suy luận: term như \"the\" xuất hiện trong gần mọi document, nên posting list của nó dồn trọn vào một shard khi chia theo term.",
      },
    ],
  },
  sections: [
    {
      title: "Một search đi qua coordinator",
      intro: "Node nhận request làm coordinator; query đi qua năm bước, hai pha giữa là query và fetch.",
      flow: true,
      points: [
        {
          t: "**Chọn shard và bản sao** — coordinator xác định shard liên quan, mỗi shard chọn một bản đang chạy.",
          why: "Mặc định Elasticsearch dùng adaptive replica selection: xét thời gian phản hồi trước đó, thời gian search của node và hàng đợi thread pool search (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing). Truyền `routing` thì search chỉ chạy trên shard của giá trị đó.",
        },
        {
          t: "**Pha query** — mỗi shard chấm điểm, giữ top `from + size`, trả id và giá trị sort.",
          why: "Shard chưa biết kết quả của shard khác nên phải trả đủ `from + size` ứng viên (https://www.elastic.co/guide/en/elasticsearch/guide/current/_query_phase.html). `max_concurrent_shard_requests` mặc định giới hạn 5 request shard đồng thời trên mỗi node (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing).",
        },
        {
          t: "**Gộp ở coordinator** — trộn danh sách của mọi shard theo thứ tự toàn cục, cắt đúng trang.",
          why: "Coordinator phải sắp `số shard × (from + size)` ứng viên rồi bỏ phần trước `from` (https://www.elastic.co/guide/en/elasticsearch/guide/current/_fetch_phase.html). `batched_reduce_size` mặc định 512 cho coordinator gộp từng lô kết quả shard (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-search).",
        },
        {
          t: "**Pha fetch** — chỉ hỏi shard giữ document thắng để lấy `_source` và highlight.",
          why: "Với `from: 90, size: 10`, 90 kết quả đầu bị bỏ và chỉ 10 document cuối được lấy nội dung (https://www.elastic.co/guide/en/elasticsearch/guide/current/_fetch_phase.html). Tách pha giúp pha query chỉ chuyển id và điểm, không chuyển cả document.",
        },
        {
          t: "**Trả kết quả** — shard lỗi thì thử bản sao khác; hết bản sao thì trả kết quả một phần.",
          why: "Search vẫn trả HTTP 200 khi một số shard lỗi; lỗi nằm ở trường `_shards` và `timed_out` (https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents). `allow_partial_search_results` mặc định `true`, còn `timeout` mặc định không có (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-search).",
        },
      ],
    },
    {
      title: "Ba bẫy khi gộp top-k",
      table: {
        head: ["Bẫy", "Vì sao xảy ra", "Cách xử lý"],
        rows: [
          {
            cells: ["Phân trang sâu", "Mỗi shard phải nạp `from + size` hit, cả hit của các trang trước.", "Dùng `search_after` kèm point in time."],
            why: "`index.max_result_window` mặc định 10.000 chặn `from + size`, vì heap và thời gian tăng theo tổng này (https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules). Elastic không còn khuyên scroll cho phân trang sâu; không dùng PIT thì phải thêm field tiebreaker vào sort để không sót hay trùng hit (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results).",
          },
          {
            cells: ["Điểm lệch giữa shard", "Mỗi shard chấm IDF bằng thống kê term của riêng nó.", "Dùng `dfs_query_then_fetch` khi điểm cần chính xác."],
            why: "`query_then_fetch` chấm bằng tần suất term của từng shard, nhanh nhưng kém chính xác; `dfs_query_then_fetch` gom thống kê của mọi shard trước, chậm hơn nhưng chính xác hơn (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-search). Lệch rõ nhất khi shard ít document; đây là suy luận.",
          },
          {
            cells: ["Shard chậm kéo cả query", "Coordinator chờ đủ shard mới gộp được.", "Thêm replica, đặt `timeout` và chấp nhận kết quả một phần."],
            why: "Càng nhiều shard thì càng dễ có một shard đang GC hay quá tải; adaptive replica selection né bản sao chậm. Xem Tail Latency & Hedged Request.",
          },
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Replica tăng sức đọc** — query QPS cao thì thêm replica; thêm shard chỉ tăng sức chứa.",
          why: "Search chạy trên một bản của mỗi shard, nên thêm shard làm mỗi query chạm nhiều shard hơn, còn thêm replica chia query cho nhiều bản. Index mặc định 1 primary shard và 1 replica (https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules). Chọn số shard: xem Elasticsearch Deep Dive.",
        },
        {
          t: "**Custom routing** đưa dữ liệu và query của một tenant về một shard, bỏ được scatter-gather.",
          why: "Ghi với giá trị `routing` và search với cùng giá trị thì search chỉ chạy trên shard đó (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing). Tenant quá lớn sẽ làm shard đó nóng; đây là suy luận.",
        },
        {
          t: "**Pre-filter** bỏ shard chắc chắn không khớp trước pha query, hữu ích khi index chia theo thời gian.",
          why: "Khi không đặt `pre_filter_shard_size`, pha pre-filter chạy nếu request chạm hơn 128 shard, chạm index read-only, hoặc sort chính theo field đã index (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-search).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"trang 1000 chậm\": giải thích mỗi shard trả `from + size` ứng viên, rồi đề xuất `search_after` thay `from`.",
  ],
  cards: [
    ["Vì sao search tách pha query và pha fetch?", "Pha query chỉ chuyển id và điểm của ứng viên; pha fetch lấy nội dung cho đúng số kết quả trả về."],
    ["Vì sao `from` lớn tốn tài nguyên?", "Mỗi shard phải giữ `from + size` ứng viên và coordinator sắp số shard nhân tổng đó."],
    ["Query QPS cao nên thêm shard hay replica?", "Thêm replica: mỗi query vẫn chạm một bản mỗi shard, replica chia tải đọc."],
  ],
});
