BK.topic({
  id: "indexing",
  track: "sd",
  section: "sd-core",
  title: "Database Indexing",
  goal: "Chọn index cho truy vấn và biết nó làm chậm ghi bao nhiêu",
  needs: ["core-db"],
  tldr: {
    t: "**B-Tree** là mặc định (range + equality). Hash chỉ cho equality. Composite theo **leftmost prefix**. Mỗi bảng chỉ có 1 clustered index.",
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
        cells: ["Clustered", "Dữ liệu nằm trong index theo PK; PostgreSQL không có", "PK `id`"],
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
      t: "+ **Leftmost prefix** — `(Ho, Ten)` phục vụ `WHERE Ho=?` và `Ho=? AND Ten=?`, thường không phục vụ `WHERE Ten=?` (trừ engine có skip scan).",
      why: "Người tên “An” nằm rải rác dưới nhiều họ, không có đoạn liền nào để nhảy vào.",
    },
    {
      t: "+ **Trade-off** — index tăng tốc đọc nhưng làm chậm ghi và tốn dung lượng.",
      why: "Bảng có 5 index thì một lần ghi thành 6 lần ghi cấu trúc, đôi khi còn tách node B-Tree.",
    },
    {
      t: "+ Index đặc biệt: **Geospatial** (PostGIS, Geohash, Quadtree), **Inverted index** (full-text search).",
      why: "B-Tree chỉ sắp một chiều, không trả lời được “trong bán kính 2km” hay “văn bản chứa từ X”.",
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
