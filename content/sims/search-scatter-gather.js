BK.sim({
  id: "search-scatter-gather",
  title: "Search phân tán: query then fetch qua coordinator, và khi một shard timeout",
  topics: ["search-distributed-query"],
  scenario: "Client tìm `from: 0, size: 2` trên index 3 shard; xem coordinator gộp top-k, rồi xem shard 2 trả chậm quá `timeout`.",
  context: "Pha **query** hỏi mọi shard lấy top `from + size` chỉ gồm id và điểm; coordinator gộp theo thứ tự toàn cục, rồi pha **fetch** chỉ lấy `_source` của document thắng (https://www.elastic.co/search-labs/blog/elasticsearch-batched-query-phase). Shard timeout hoặc lỗi mà `allow_partial_search_results` là `true` (mặc định) thì search trả kết quả một phần, và `timed_out` báo điều đó (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-search).",
  nodes: [
    { id: "client", x: 80, y: 160, w: 120, label: "Client", s: "from 0 · size 2" },
    { id: "coord", x: 400, y: 160, label: "Coordinator", s: "node nhận request" },
    { id: "s0", x: 700, y: 60, label: "Shard 0" },
    { id: "s1", x: 700, y: 160, label: "Shard 1" },
    { id: "s2", x: 700, y: 260, label: "Shard 2" },
  ],
  h: 310,
  variants: [
    {
      name: "Đủ ba shard",
      steps: [
        {
          note: "Client gửi query tới một node; node đó làm coordinator và chọn một bản của mỗi shard.",
          msgs: [["client", "coord", "search size 2"]],
          set: { coord: "chọn 1 bản / shard" },
          detail: "Mặc định Elasticsearch dùng adaptive replica selection: chọn bản dựa trên thời gian phản hồi trước đó và hàng đợi search của node (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing).",
        },
        {
          note: "Pha query: mỗi shard chấm điểm và trả top 2 của riêng nó, chỉ gồm id và điểm.",
          msgs: [{ par: [["coord", "s0", "query"], ["coord", "s1", "query"], ["coord", "s2", "query"]] }, { par: [["s0", "coord", "d7 9.1 · d2 4.0", "ok"], ["s1", "coord", "d15 8.3 · d11 7.9", "ok"], ["s2", "coord", "d30 3.2 · d31 2.8", "ok"]] }],
          set: { s0: "top 2: d7, d2", s1: "top 2: d15, d11", s2: "top 2: d30, d31" },
          detail: "Shard không biết kết quả của shard khác, nên mỗi shard phải trả đủ `from + size` ứng viên.",
        },
        {
          note: "Coordinator gộp 6 ứng viên theo điểm toàn cục và giữ d7, d15.",
          set: { coord: "6 ứng viên → giữ d7, d15" },
          detail: "Số ứng viên bằng số shard nhân `from + size`, nên trang sâu làm phép gộp này phình nhanh.",
        },
        {
          note: "Pha fetch: coordinator chỉ hỏi Shard 0 và Shard 1 lấy `_source` của d7 và d15.",
          msgs: [{ par: [["coord", "s0", "fetch d7"], ["coord", "s1", "fetch d15"]] }, { par: [["s0", "coord", "_source d7", "ok"], ["s1", "coord", "_source d15", "ok"]] }],
          set: { s2: "không bị fetch" },
          detail: "Shard 2 không giữ kết quả thắng nên không tốn công đọc nội dung document nào.",
        },
        {
          note: "Coordinator trả d7, d15 kèm `_shards` báo 3/3 shard thành công và `timed_out: false`.",
          msgs: [["coord", "client", "hits d7, d15 · _shards 3/3", "ok"]],
          good: ["client"],
          lesson: "Tách query và fetch làm shard chỉ gửi id và điểm, còn nội dung chỉ đọc cho đúng số kết quả trả về.",
        },
      ],
    },
    {
      name: "Shard 2 timeout",
      steps: [
        {
          note: "Client gửi cùng query, kèm `timeout` để không chờ shard chậm mãi.",
          msgs: [["client", "coord", "search size 2 · timeout"]],
          set: { coord: "chờ mỗi shard tới timeout" },
          detail: "`timeout` là thời gian chờ của từng shard và mặc định không có, nên không đặt thì một shard chậm kéo dài cả query.",
        },
        {
          note: "Shard 0 và Shard 1 trả top 2 đúng hạn; Shard 2 đang quá tải, hết `timeout` khi chưa chấm tới d40 nên chỉ trả phần đã gom (ở đây là rỗng).",
          msgs: [{ par: [["coord", "s0", "query"], ["coord", "s1", "query"], ["coord", "s2", "query"]] }, { par: [["s0", "coord", "d7 9.1 · d2 4.0", "ok"], ["s1", "coord", "d15 8.3 · d11 7.9", "ok"], ["s2", "coord", "timed out · 0 hit", "err"]] }],
          set: { s0: "top 2: d7, d2", s1: "top 2: d15, d11", s2: "d40 9.6 chưa kịp chấm" },
          bad: ["s2"],
          detail: "`timeout` tính riêng cho từng shard từ lúc pha query bắt đầu trên shard đó; quá hạn thì shard trả kết quả một phần và response bị đánh dấu `timed_out: true` (https://www.elastic.co/docs/solutions/search/the-search-api). Càng nhiều shard thì càng dễ có một shard đang GC hay quá tải; đó là lý do một query chạm mọi shard nhạy với tail latency.",
        },
        {
          note: "Coordinator gộp 4 ứng viên còn lại và giữ d7, d15, dù d40 của Shard 2 có điểm cao hơn.",
          set: { coord: "4 ứng viên → giữ d7, d15" },
          bad: ["coord"],
          detail: "Coordinator không biết d40 tồn tại, nên trang kết quả trông bình thường nhưng thiếu document tốt nhất.",
        },
        {
          note: "Coordinator fetch d7, d15 rồi trả HTTP 200 kèm `timed_out: true`.",
          msgs: [{ par: [["coord", "s0", "fetch d7"], ["coord", "s1", "fetch d15"]] }, ["coord", "client", "200 · hits d7, d15 · timed_out", "warn"]],
          set: { client: "kết quả một phần" },
          bad: ["client"],
          detail: "Search vẫn trả HTTP 200 khi một số shard lỗi; client phải đọc `timed_out` và `_shards` để biết (https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents). Đặt `allow_partial_search_results=false` thì nhận lỗi thay vì kết quả một phần.",
          lesson: "HTTP 200 không có nghĩa là đủ mọi shard: hãy kiểm `timed_out` và `_shards`, hoặc tắt kết quả một phần khi thiếu dữ liệu là không chấp nhận được.",
        },
      ],
    },
  ],
});
