BK.sim({
  id: "iceberg-commit",
  title: "Iceberg: hai writer cùng commit, bên thua đổi con trỏ thì thử lại",
  topics: ["data-lakehouse"],
  scenario: "Hai job cùng append vào bảng `db.events` đang ở phiên bản v2; xem catalog chọn bên thắng, rồi xem writer chết trước khi đổi con trỏ.",
  context: "Iceberg dùng **optimistic concurrency**: mỗi writer tự ghi file mới, rồi catalog đổi con trỏ metadata hiện tại bằng một thao tác nguyên tử; base đã cũ thì writer kiểm lại điều kiện và thử lại (https://iceberg.apache.org/docs/latest/reliability/). `commit.retry.num-retries` mặc định 4 (https://iceberg.apache.org/docs/latest/configuration/).",
  nodes: [
    { id: "w1", x: 110, y: 70, label: "Writer 1", s: "append d3" },
    { id: "w2", x: 110, y: 250, label: "Writer 2", s: "append d5" },
    { id: "store", x: 400, y: 320, label: "Object store", w: 150, s: "d1, d2 · v2.metadata" },
    { id: "cat", x: 690, y: 160, label: "Catalog", s: "db.events → v2" },
  ],
  h: 390,
  variants: [
    {
      name: "Hai writer, một bên thua",
      steps: [
        {
          note: "Cả hai writer đọc catalog và cùng lấy v2 làm base cho commit của mình.",
          msgs: [{ par: [["w1", "cat", "bảng hiện tại?"], ["w2", "cat", "bảng hiện tại?"]] }, { par: [["cat", "w1", "v2"], ["cat", "w2", "v2"]] }],
          set: { w1: "base v2", w2: "base v2" },
          detail: "Mỗi writer giả định không ai khác đang ghi, nên không có khoá nào được giữ trong lúc chúng làm việc.",
        },
        {
          note: "Mỗi writer ghi data file, manifest, manifest list và một metadata file mới dựng trên v2.",
          msgs: [{ par: [["w1", "store", "d3 · m2 · snap · meta-W1"], ["w2", "store", "d5 · m3 · snap · meta-W2"]] }],
          set: { store: "thêm file của W1, W2 · chưa ai trỏ tới" },
          detail: "Các file này chưa thuộc bảng vì catalog vẫn trỏ v2, nên reader lúc này vẫn đọc trọn phiên bản v2.",
        },
        {
          note: "Writer 1 xin catalog đổi con trỏ từ v2 sang metadata của mình và thắng.",
          msgs: [["w1", "cat", "v2 → meta-W1"], ["cat", "w1", "ok: v3", "ok"]],
          set: { cat: "db.events → v3 (W1)", w1: "commit xong" },
          good: ["w1"],
          detail: "Phép đổi là check-and-put: chỉ thành công khi con trỏ hiện tại vẫn đúng là base mà writer đã đọc (https://iceberg.apache.org/spec/).",
        },
        {
          note: "Writer 2 cũng xin đổi từ v2, nhưng con trỏ đã là v3 nên catalog từ chối.",
          msgs: [["w2", "cat", "v2 → meta-W2"], ["cat", "w2", "base đã cũ", "err"]],
          set: { w2: "thua · còn 4 lần thử lại" },
          bad: ["w2"],
          detail: "Metadata file của Writer 2 trỏ tới snapshot dựng trên v2, nên nếu được chấp nhận nó sẽ làm mất d3 của Writer 1.",
        },
        {
          note: "Writer 2 đọc v3, kiểm lại điều kiện commit vẫn đúng, dựng lại metadata trên v3 và đổi con trỏ thành công.",
          msgs: [["w2", "cat", "bảng hiện tại?"], ["cat", "w2", "v3"], ["w2", "store", "snap mới · meta v4"], ["w2", "cat", "v3 → v4"], ["cat", "w2", "ok: v4", "ok"]],
          set: { w2: "commit xong ở lần thử lại", cat: "db.events → v4", store: "v4 có cả d3 và d5" },
          good: ["w2", "cat"],
          detail: "Append chỉ cần data file mới được thêm vào, nên manifest của d5 được dùng lại và lần thử lại chỉ ghi lại phần metadata phía trên. Thử lại đủ 4 lần mà vẫn thua thì commit báo lỗi.",
          lesson: "Commit Iceberg là một phép đổi con trỏ có kiểm base, nên writer thua không ghi đè ai mà dựng lại trên phiên bản mới rồi thử lại.",
        },
      ],
    },
    {
      name: "Writer chết trước khi đổi con trỏ",
      steps: [
        {
          note: "Writer 1 lấy base v2 rồi ghi xong data file và metadata file mới.",
          msgs: [["w1", "cat", "bảng hiện tại?"], ["cat", "w1", "v2"], ["w1", "store", "d3 · m2 · snap · meta-W1"]],
          set: { w1: "base v2", store: "thêm file của W1 · chưa ai trỏ tới" },
        },
        {
          note: "Writer 1 crash trước khi gửi yêu cầu đổi con trỏ cho catalog.",
          set: { w1: "crash", cat: "db.events → v2 (không đổi)" },
          bad: ["w1"],
          detail: "Trước bước đổi con trỏ, commit chỉ ghi file mới (data file, manifest, manifest list, metadata file), nên writer chết ở bước nào trong đó thì bảng cũng không đổi.",
        },
        {
          note: "Writer 2 đọc bảng và chỉ thấy phiên bản v2, không có dòng nào của d3.",
          msgs: [["w2", "cat", "bảng hiện tại?"], ["cat", "w2", "v2: d1, d2", "ok"]],
          set: { w2: "đọc trọn v2" },
          good: ["cat"],
        },
        {
          note: "File của Writer 1 thành file mồ côi, chờ job dọn file mồ côi xoá.",
          set: { store: "d3, m2, meta-W1: mồ côi" },
          bad: ["store"],
          detail: "File mồ côi là file nằm trong object store nhưng không metadata nào trỏ tới. Job dọn chỉ xoá file mồ côi cũ hơn 3 ngày theo mặc định; đặt ngưỡng ngắn hơn thời gian một lần ghi có thể xoá nhầm file của commit đang chạy và làm hỏng bảng (https://iceberg.apache.org/docs/latest/maintenance/).",
          lesson: "Bảng chỉ đổi khi catalog đổi con trỏ, nên writer chết giữa chừng để lại rác chứ không để lại dữ liệu nửa vời.",
        },
      ],
    },
  ],
});
