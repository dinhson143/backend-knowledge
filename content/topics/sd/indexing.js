BK.topic({
  id: "indexing",
  track: "sd",
  section: "sd-core",
  title: "Database Indexing",
  goal: "Chọn index cho truy vấn và biết nó làm chậm ghi bao nhiêu",
  needs: ["core-db"],
  tldr: {
    t: "**B-Tree** là mặc định, hash chỉ cho equality. Composite theo **leftmost prefix**. Mỗi bảng chỉ có 1 clustered index.",
    why: "B-Tree giữ key theo thứ tự nên làm được cả `=`, range và sort. Composite sắp theo cột đầu trước, nên phải có cột trái nhất.",
  },
  story: {
    problem: "Không có index, `WHERE email = ?` trên 100 triệu dòng phải quét từng dòng, mất hàng giây đến hàng phút.",
    idea: "Index sắp sẵn giá trị cột; B-Tree 100 triệu dòng chỉ cao 3–4 tầng, tra vài page là tới.",
    tradeoff: "Mỗi index tốn dung lượng, và mọi INSERT/UPDATE/DELETE phải cập nhật thêm từng index.",
  },
  table: {
    head: ["Loại", "Đặc điểm", "Ví dụ"],
    rows: [
      {
        cells: ["B-Tree", "Mặc định ở InnoDB, PostgreSQL, SQL Server, Oracle", "`WHERE created_at > ...`"],
        why: "Key đã sắp và các lá nối nhau, nên tìm `> X` là nhảy tới X rồi đọc sang phải. Cây rộng nên rất thấp, ít lần đọc đĩa.",
      },
      {
        cells: ["Hash", "Chỉ equality, `USING HASH` (PostgreSQL)", "`WHERE session_id = ?`"],
        why: "Tra `=` là O(1), nhưng hai giá trị gần nhau cho hash khác hẳn nhau, nên không làm được range hay ORDER BY.",
      },
      {
        cells: ["Clustered", "Dữ liệu xếp theo PK; PostgreSQL không có", "PK `id`"],
        why: "Lá chứa cả dòng, nên dòng nằm trên đĩa theo thứ tự key. Dữ liệu chỉ sắp vật lý được theo một thứ tự.",
      },
      {
        cells: ["Non-clustered", "Cấu trúc riêng trỏ về dòng", "`CREATE INDEX idx_bophan ON NhanVien(BoPhan)`"],
        why: "Index chỉ lưu giá trị cột cộng con trỏ, nên tạo được nhiều cái. Tìm xong còn nhảy về bảng, trừ khi là covering index.",
      },
      {
        cells: ["Unique", "Cấm trùng giá trị", "`CREATE UNIQUE INDEX uq_socccd ON NhanVien(SoCCCD)`"],
        why: "Kiểm tra trùng ở code không đủ: hai request đồng thời đều thấy “chưa có” rồi cùng chèn. Ràng buộc ở DB mới chắc.",
      },
      {
        cells: ["Composite", "Nhiều cột, theo thứ tự khai báo", "`CREATE INDEX idx_ho_ten ON NhanVien(Ho, Ten)`"],
        why: "Sắp theo cột đầu, trong cùng cột đầu mới sắp theo cột hai, giống danh bạ sắp theo Họ rồi Tên.",
      },
    ],
  },
  points: [
    {
      t: "**Leftmost prefix** — `(Ho, Ten)` phục vụ `WHERE Ho=?` và `Ho=? AND Ten=?`, thường không phục vụ `WHERE Ten=?` (trừ engine có skip scan).",
      why: "Người tên “An” nằm rải rác dưới nhiều họ, không có đoạn liền nào để nhảy vào.",
    },
    {
      t: "Index đặc biệt: **Geospatial** (PostGIS, Geohash, Quadtree), **Inverted index** (full-text search).",
      why: "B-Tree chỉ sắp một chiều, không trả lời được “trong bán kính 2km” hay “văn bản chứa từ X”. Muốn biết khi nào nên chọn GIN (cho array, jsonb, full-text) hay BRIN (cho bảng lớn ghi theo thời gian tăng dần) thay cho B-Tree, xem bảng “Chọn loại index” trong bài PostgreSQL Deep Dive.",
    },
  ],
  sections: [
    {
      title: "Thiết kế index cho truy vấn thật",
      points: [
        {
          t: "**Covering index** — `INCLUDE` cột chỉ để đọc cho `Index Only Scan`; partial index (`WHERE state = 'LOCKED'`) cho trạng thái hiếm.",
          why: "Index-only scan chỉ khỏi đọc heap khi page đã all-visible trong visibility map, nên `Heap Fetches` giảm nhờ VACUUM (https://www.postgresql.org/docs/current/indexes-index-only-scans.html). Partial index nhỏ vì chỉ chứa dòng thoả predicate.",
        },
        {
          t: "**Cột trong `INCLUDE` làm mất deduplication** — index có `INCLUDE` không dùng được B-Tree deduplication.",
          why: "Từ PostgreSQL 13, B-Tree gộp các key trùng thành posting list nên cột ít giá trị khác nhau nén rất nhỏ; index có `INCLUDE` thì không bao giờ dùng được (https://www.postgresql.org/docs/current/btree.html). Cột ít phân tán nên nằm trong key, đừng đưa cột gần unique (như id dòng) vào `INCLUDE` nếu chỉ để cho tiện.",
        },
        {
          t: "**Partial index cho tập nhỏ** — chỉ index dòng thoả điều kiện, như đơn chưa thanh toán; `UNIQUE ... WHERE` cấm trùng trong tập đó.",
          why: "Planner chỉ dùng partial index khi điều kiện `WHERE` của query suy ra được predicate (điều kiện lọc) của index. Việc so khớp này diễn ra lúc lập kế hoạch chứ không phải lúc chạy. Vì vậy query có tham số như `x < $1` trong prepared statement không dùng được index `WHERE x < 2`. Đừng tạo mỗi giá trị một partial index: nếu mỗi giá trị `category` có một index riêng, planner phải thử lần lượt từng index; một index `(category, data)` hoặc partitioning rẻ hơn (https://www.postgresql.org/docs/current/indexes-partial.html).",
        },
        {
          t: "**Dọn index thừa và trùng** — mỗi index là thuế ghi, nên bỏ index trùng khoá hay không còn được dùng.",
          why: "Bảng có 5 index thì một lần `INSERT` thành 6 lần ghi cấu trúc. Tìm index trùng bằng truy vấn `pg_index` và index không dùng bằng `idx_scan = 0` trong `pg_stat_user_indexes` (https://www.postgresql.org/docs/current/monitoring-stats.html); kiểm lại thống kê đủ lâu trước khi xoá.",
        },
        {
          t: "**Khoá join cần index dẫn đầu** — tra ngược từ bảng con sang cha cần index bắt đầu bằng cột join.",
          why: "Thiếu nó, planner seq scan bảng con cho mỗi lần tra. Index `(tenant_id, parent_id)` phục vụ tra theo cặp này, và theo `tenant_id` đứng một mình theo leftmost prefix.",
        },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/indexing-btree.svg",
      caption: "Đi từ root xuống đúng lá một lần, rồi quét ngang các lá đã sắp cho tới khi vượt cận trên.",
      source: "https://www.postgresql.org/docs/current/btree.html#BTREE-STRUCTURE",
    },
    {
      src: "content/svg/indexing-composite-index.svg",
      caption: "Lọc theo Ho chạm một khối liền, chỉ lọc theo Ten thì dòng khớp rải khắp index.",
      source: "https://dev.mysql.com/doc/refman/8.4/en/multiple-column-indexes.html",
    },
  ],
  cards: [
    [
      "Vì sao một bảng chỉ có 1 clustered index?",
      "Clustered index quyết định thứ tự vật lý của dữ liệu, mà dữ liệu chỉ sắp được theo một thứ tự.",
    ],
    [
      "Index (Ho, Ten) có giúp `WHERE Ten = 'An'` không?",
      "Thường không, vi phạm leftmost prefix. Ngoại lệ: skip scan (MySQL từ 8.0.13, PostgreSQL từ 18) khi cột đầu ít giá trị.",
    ],
    [
      "B-Tree vs Hash index?",
      "B-Tree: equality, range, ORDER BY, là mặc định. Hash: chỉ equality, O(1).",
    ],
  ],
});
