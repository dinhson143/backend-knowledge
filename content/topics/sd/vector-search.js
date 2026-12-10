BK.topic({
  id: "vector-search",
  track: "sd",
  section: "sd-tech",
  title: "Vector Search & ANN",
  goal: "Tìm theo độ tương đồng bằng embedding và chọn index ANN",
  needs: ["search"],
  tldr: {
    t: "Model biến dữ liệu thành **embedding**, thứ giống nghĩa nằm gần nhau. Tìm k vector gần nhất (k-NN); **ANN** như HNSW, IVF đổi chút recall lấy tốc độ.",
    why: "Full-text khớp **từ**: \"giày chạy bộ\" không ra \"sneaker running\". Không gian nhiều chiều không có thứ tự như B-Tree, nên cần index riêng, và index nhanh đều xấp xỉ.",
  },
  story: {
    problem: "50 triệu tài liệu 768 chiều, so hết mỗi truy vấn là hàng chục tỷ phép nhân, quá chậm cho request online.",
    idea: "Sinh embedding lúc ghi, lưu vào index ANN; lúc đọc sinh embedding câu hỏi bằng cùng model rồi lấy top-k.",
    tradeoff: "Kết quả xấp xỉ, index tốn RAM, lọc `WHERE` khó, đổi model phải sinh lại toàn bộ vector.",
  },
  diagrams: [
    {
      src: "content/svg/vector-search-hnsw-vs-ivf.svg",
      caption: "HNSW đi từ tầng thưa xuống tầng dày, còn IVF chỉ quét cụm gần nhất nên với probes = 1 có thể bỏ sót vector gần hơn nằm ở cụm bên cạnh.",
      source: "https://github.com/pgvector/pgvector",
    },
  ],
  table: {
    head: ["Index", "Cách làm", "Mạnh", "Yếu"],
    rows: [
      {
        cells: ["Flat (brute force)", "So với mọi vector", "Chính xác 100%, không build", "Chi phí theo số vector × chiều"],
        why: "FAISS `IndexFlatL2` tốn `4*d` byte mỗi vector (https://github.com/facebookresearch/faiss/wiki/Faiss-indexes). Hợp vài trăm nghìn vector trở xuống, hoặc sau khi lọc còn ít.",
      },
      {
        cells: ["HNSW", "Đồ thị nhiều tầng, trên thưa dưới dày", "Recall cao, latency thấp; chèn dần được", "Tốn RAM, build chậm"],
        why: "Đi từ tầng thưa xuống nên số bước ~logarit theo số vector (https://arxiv.org/abs/1603.09320). Với pgvector, HNSW đánh đổi tốt hơn IVFFlat, tạo được trên bảng rỗng (https://github.com/pgvector/pgvector).",
      },
      {
        cells: ["IVF (inverted file)", "Phân cụm k-means, quét `probes` cụm gần nhất", "Build nhanh, ít bộ nhớ", "Recall theo số cụm quét; cần data trước"],
        why: "Tạo IVFFlat sau khi có dữ liệu. Mặc định `ivfflat.probes = 1`; gợi ý `lists` = số dòng / 1000 (tới 1 triệu dòng), `probes` = căn bậc hai `lists` (https://github.com/pgvector/pgvector).",
      },
      {
        cells: ["IVF + PQ (product quantization)", "Nén mỗi vector thành vài byte", "Hàng tỷ vector trong RAM", "Xấp xỉ thêm, recall giảm"],
        why: "`IndexIVFPQ` lưu `ceil(M*nbits/8) + 8` byte thay vì `4*d`: 3 KB còn vài chục byte (https://github.com/facebookresearch/faiss/wiki/Faiss-indexes). Thường re-rank top bằng vector gốc.",
      },
    ],
  },
  points: [
    {
      t: "**Hàm khoảng cách phải khớp model**, và index phải dùng operator class của đúng hàm đó.",
      why: "Dùng hàm khác thì \"gần\" không còn là \"giống nghĩa\". pgvector có `<->` (L2), `<#>` (inner product âm), `<=>` (cosine), `<+>` (L1). Vector chuẩn hoá độ dài 1 thì ba hàm cho cùng thứ hạng (https://github.com/pgvector/pgvector).",
    },
    {
      t: "**Recall@k** = tỉ lệ top-k thật (brute force) mà index trả về. Núm vặn lúc truy vấn: `hnsw.ef_search` (mặc định 40), `ivfflat.probes` (mặc định 1).",
      why: "ANN không báo khi bỏ sót, nên phải đo trên tập mẫu. Tăng hai núm này thì recall tăng, chậm hơn, không cần build lại (https://github.com/pgvector/pgvector).",
    },
    {
      t: "**Build HNSW**: `m` (cạnh mỗi node, mặc định 16), `ef_construction` (mặc định 64). Tăng thì recall cao hơn, build chậm hơn, index to hơn.",
      why: "Duyệt đồ thị là đọc ngẫu nhiên, nên index phải nằm trong RAM; tràn ra đĩa thì mỗi bước nhảy là một lần đọc đĩa.",
    },
    {
      t: "**Lọc kèm vector khó.** Index xấp xỉ áp `WHERE` **sau** khi quét, nên `LIMIT 10` có thể thiếu; `hnsw.iterative_scan` quét tiếp tới khi đủ.",
      why: "Chỉ 1% là `shoes` thì 40 ứng viên gần nhất có thể không có đôi giày nào. Sửa: quét lặp, partition theo tenant, hoặc lọc trước rồi brute force (https://github.com/pgvector/pgvector).",
    },
    {
      t: "**Hybrid search**: chạy BM25 và vector song song, rồi gộp hai danh sách bằng **Reciprocal Rank Fusion** (RRF).",
      why: "Vector kém với mã sản phẩm, \"lỗi E1234\". RRF cộng `1/(k + rank)` của mỗi danh sách, Elasticsearch mặc định `k = 60`; chỉ dùng thứ hạng nên không phải chỉnh trọng số (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion).",
    },
    {
      t: "**Embedding là dữ liệu dẫn xuất**: lưu kèm version model. Đổi model thì phải sinh lại mọi vector vào index mới.",
      why: "Các bước nằm ở mục \"Đổi model embedding không dừng tìm kiếm\". Vector hai model không so được; trộn trong một index thì kết quả vô nghĩa mà không báo lỗi.",
    },
    {
      t: "**Chọn kho**: pgvector khi dữ liệu ở PostgreSQL cỡ vừa; Elasticsearch/OpenSearch khi cần hybrid; vector DB riêng hoặc FAISS khi tới tỷ vector.",
      why: "Thêm kho là thêm chỗ đồng bộ và giám sát, nên chỉ thêm kho riêng khi quy mô cỡ trăm triệu đến tỷ vector. pgvector lưu `vector` tới 16.000 chiều nhưng HNSW, IVFFlat chỉ index được tới 2.000 chiều (`halfvec` tới 4.000), kiểm khi chọn model (https://github.com/pgvector/pgvector).",
    },
  ],
  sections: [
    {
      title: "Đổi model embedding không dừng tìm kiếm",
      intro: "Vector hai model không so được với nhau, nên dựng index thứ hai, nạp đủ dữ liệu rồi mới chuyển truy vấn sang.",
      flow: true,
      points: [
        {
          t: "**Tạo index mới** — index riêng cho model mới, đúng số chiều; app vẫn truy vấn qua alias trỏ vào index cũ.",
          why: "Alias là tên phụ trỏ tới index thật, nên đổi index đứng sau mà app không phải đổi tên (https://www.elastic.co/docs/manage-data/data-store/aliases). Hàm khoảng cách cũng phải khớp với model mới. Model mới thường khác số chiều nên field cũ không chứa được vector mới; kiểm giới hạn số chiều của kho ở ý \"Chọn kho\".",
        },
        {
          t: "**Bật ghi kép (dual write)** — từ lúc này, mỗi tài liệu mới hoặc vừa sửa được embed bằng cả hai model, ghi vào cả hai index.",
          why: "Nếu chỉ chạy backfill, tài liệu thay đổi trong lúc backfill sẽ thiếu hoặc cũ ở index mới. Bật ghi kép trước thì backfill chỉ cần phủ phần dữ liệu có từ trước đó.",
        },
        {
          t: "**Backfill** — job nền đọc lại văn bản gốc theo lô, sinh embedding bằng model mới và ghi vào index mới.",
          why: "Không chuyển được vector cũ sang model mới, nên phải giữ văn bản gốc để embed lại. Ghi theo id tài liệu (ghi đè, không chèn thêm) thì chạy lại lô lỗi không sinh bản trùng; giới hạn tốc độ để backfill không chiếm hết tài nguyên của đường ingest.",
        },
        {
          t: "**So hai index** — đo recall@k và chất lượng xếp hạng của index mới trên tập truy vấn mẫu trước khi mở cho người dùng thật.",
          why: "Model mới không chắc tốt hơn trên dữ liệu của mình. Cách đo chất lượng xếp hạng (NDCG, MRR) và kiểm chứng bằng A/B test nằm ở bài Search Relevance & Ranking Metrics.",
        },
        {
          t: "**Chuyển alias rồi dọn index cũ** — đổi alias bằng một request nguyên tử, cùng lúc câu hỏi chuyển sang model mới.",
          why: "Aliases API gộp nhiều action (bỏ alias khỏi index cũ, gắn vào index mới) thành một thao tác nguyên tử, nên alias không bao giờ trỏ vào cả hai và không có downtime (https://www.elastic.co/docs/manage-data/data-store/aliases). Câu hỏi embed bằng model cũ mà chạy trên index mới thì kết quả sai mà không báo lỗi. Giữ index cũ một thời gian để quay lại được, rồi mới tắt ghi kép và xoá. Đổi mapping cũng làm theo cách này, xem bài Elasticsearch Deep Dive.",
        },
      ],
    },
    {
      title: "Rerank bằng cross-encoder sau ANN",
      intro: "ANN so hai vector tính riêng cho câu hỏi và tài liệu. Rerank đọc cả hai cùng lúc để xếp lại một nhóm nhỏ ứng viên.",
      flow: true,
      points: [
        {
          t: "**Lấy nhiều ứng viên** — ANN hoặc hybrid search trả khoảng 100 ứng viên, nhiều hơn hẳn số kết quả cần hiển thị.",
          why: "Rerank chỉ xếp lại, không tìm thêm được tài liệu mà ANN đã bỏ sót, nên recall của bước lấy ứng viên là giới hạn trên của cả hệ. Ví dụ của Sentence Transformers dùng bi-encoder lấy top-100 rồi cho cross-encoder xếp lại (https://sbert.net/examples/cross_encoder/applications/README.html); ví dụ của Elastic đặt `rank_window_size: 100` (https://www.elastic.co/docs/solutions/search/ranking/semantic-reranking).",
        },
        {
          t: "**Cross-encoder chấm từng cặp** — model nhận cặp (câu hỏi, tài liệu) cùng lúc và trả một điểm liên quan cho mỗi cặp.",
          why: "Bi-encoder (model sinh embedding) mã hoá câu hỏi và tài liệu riêng rẽ; cross-encoder đưa cả hai vào Transformer cùng lúc nên chính xác hơn, nhưng không sinh embedding nên không index trước được. Theo tài liệu của Sentence Transformers, gom cụm 10.000 câu bằng cross-encoder phải chấm khoảng 50 triệu cặp, mất khoảng 65 giờ; bi-encoder embed 10.000 câu chỉ mất 5 giây (https://sbert.net/examples/cross_encoder/applications/README.html).",
        },
        {
          t: "**Cắt top-k theo điểm mới** — sắp xếp theo điểm cross-encoder rồi lấy top-k đưa cho người dùng hoặc cho LLM.",
          why: "Elastic khuyên chỉ rerank một tập top-k nhỏ, ở một trong các bước cuối của pipeline, vì model rerank lớn và chạy ngay lúc truy vấn; cross-encoder tốn tính toán hơn nên latency cao hơn (https://www.elastic.co/docs/solutions/search/ranking/semantic-reranking). Latency tăng theo số ứng viên, nên chỉnh cỡ cửa sổ rerank (`rank_window_size`) theo ngân sách latency rồi đo lại chất lượng xếp hạng.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bài RAG thì vẽ hai đường: **ingest** (chunk, embedding, index) và **query** (embedding, top-k, re-rank, LLM).",
      why: "Cùng model ở hai đầu; sinh embedding tốn tài nguyên nên chạy bất đồng bộ qua queue.",
    },
    "Nói rõ \"ANN đổi recall lấy tốc độ, đo recall bằng brute force trên tập mẫu, chỉnh `ef_search`/`probes`\".",
  ],
  cards: [
    [
      "HNSW và IVFFlat khác nhau thế nào khi chọn?",
      "HNSW: recall/latency tốt, chèn dần được, build chậm, tốn RAM. IVFFlat: build nhanh, ít bộ nhớ, cần dữ liệu trước.",
    ],
    [
      "Query vector có `WHERE tenant_id = ?` trả về thiếu. Vì sao?",
      "ANN lấy ứng viên gần nhất rồi mới lọc; tenant nhỏ thì gần như không có. Sửa: iterative scan, partition theo tenant.",
    ],
    [
      "Khi nào cần hybrid search?",
      "Truy vấn có cả nghĩa lẫn từ chính xác (mã lỗi, tên sản phẩm). BM25 + vector, gộp bằng RRF.",
    ],
  ],
});
