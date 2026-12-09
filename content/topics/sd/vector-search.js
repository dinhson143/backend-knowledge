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
      t: "**Embedding là dữ liệu dẫn xuất**: lưu kèm version model. Đổi model: sinh lại mọi vector vào index mới, chạy song song rồi chuyển đọc.",
      why: "Vector hai model không so được; trộn trong một index thì kết quả vô nghĩa mà không báo lỗi.",
    },
    {
      t: "**Chọn kho**: pgvector khi dữ liệu ở PostgreSQL cỡ vừa; Elasticsearch/OpenSearch khi cần hybrid; vector DB riêng hoặc FAISS khi tới tỷ vector.",
      why: "Thêm kho là thêm chỗ đồng bộ và giám sát, nên chỉ thêm kho riêng khi quy mô cỡ trăm triệu đến tỷ vector. pgvector lưu `vector` tới 16.000 chiều nhưng HNSW, IVFFlat chỉ index được tới 2.000 chiều (`halfvec` tới 4.000), kiểm khi chọn model (https://github.com/pgvector/pgvector).",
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
