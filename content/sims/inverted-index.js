BK.sim({
  id: "inverted-index",
  title: "Xây inverted index",
  topics: ["search"],
  scenario: "Đưa hai document qua tokenizer và stemmer để xây một inverted index, rồi tìm thử một từ bằng index đó.",
  context: "**Inverted index** map mỗi term tới danh sách document chứa nó (posting list), sau khi văn bản qua Tokenizer và Stemmer. Theo dõi posting list dưới Inverted Index lớn dần, và bước cuối chỉ cần một lần tra.",
  nodes: [
    { id: "d1", x: 80, y: 45, label: "doc1", s: "\"Running fast\"" },
    { id: "d2", x: 80, y: 245, label: "doc2", s: "\"He runs daily\"" },
    { id: "tok", x: 300, y: 125, label: "Tokenizer" },
    { id: "stem", x: 480, y: 125, label: "Stemmer" },
    { id: "idx", x: 712, y: 125, label: "Inverted Index", w: 140, s: "(trống)" },
  ],
  steps: [
    {
      note: "**Tokenize**: tách câu thành từ, chuyển chữ thường.",
      msgs: [{ par: [["d1", "tok", "Running fast"], ["d2", "tok", "He runs daily"]] }],
      set: { tok: "running · fast · he · runs · daily" },
      detail: "Tokenizer tách `Running fast` và `He runs daily` thành 5 token theo khoảng trắng và dấu câu, rồi chuyển hết về chữ thường. Bỏ lowercase thì user gõ `running` sẽ không tìm thấy `Running` đầu câu.",
    },
    {
      note: "**Stem**: đưa về gốc — running, runs → `run`; bỏ stop word `he`.",
      msgs: [["tok", "stem", "tokens"]],
      set: { stem: "run · fast · run · daily" },
      detail: "`running` và `runs` thành cùng term `run`, còn `he` bị bỏ vì là **stop word** (Lucene dùng stop filter riêng, sim gộp vào Stemmer). Stemmer thật như Porter có thể ra gốc không phải từ thật (`daily` → `daili`), không sao, vì query cũng qua đúng stemmer đó (https://www.elastic.co/docs/manage-data/data-store/text-analysis/index-search-analysis).",
    },
    {
      note: "Ghi vào index: từ → danh sách document.",
      msgs: [["stem", "idx", "postings", "ok"]],
      set: { idx: "run → [doc1, doc2]\nfast → [doc1]\ndaily → [doc2]" },
      detail: "Mỗi term ghi kèm ID document, posting list **sắp xếp theo doc ID** nên AND nhiều term chỉ là trộn hai danh sách đã sort. Index thật còn lưu tần suất và vị trí term để chấm điểm (BM25) và tìm theo cụm từ.",
    },
    {
      note: "Search `running`: query được stem thành `run` rồi tra index một lần, ra doc1 và doc2 mà không quét toàn bộ.",
      msgs: [["stem", "idx", "lookup run"], ["idx", "stem", "[doc1, doc2]", "ok"]],
      good: ["idx"],
      lesson: "Inverted index biến full-text search thành phép tra từ điển term (term dictionary).",
      detail: "Query phải qua **đúng analyzer** lúc index (lowercase, stem thành `run`), nên doc2 chỉ chứa `runs` vẫn khớp. Chi phí phụ thuộc độ dài posting list, không phụ thuộc tổng số document; `LIKE '%running%'` thì quét từng dòng.",
    },
  ],
});
