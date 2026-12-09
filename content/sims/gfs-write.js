BK.sim({
  id: "gfs-write",
  title: "GFS: ghi một chunk qua primary, và khi một secondary lỗi",
  topics: ["distributed-file-system"],
  scenario: "Client ghi vào chunk `2ef0` có ba replica; xem đường ghi bình thường, rồi xem Secondary B lỗi giữa chừng.",
  context: "Master chỉ trả metadata và cấp **lease** 60 giây cho một replica làm primary; byte đi thẳng từ client tới chunkserver, còn primary gán số thứ tự cho mọi lần ghi (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Lỗi ở bất kỳ replica nào đều được báo về client, và client tự ghi lại.",
  nodes: [
    { id: "client", x: 120, y: 200, label: "Client", s: "thư viện GFS" },
    { id: "master", x: 120, y: 60, label: "Master", s: "chunk 2ef0: v7" },
    { id: "pri", x: 400, y: 200, label: "Primary", s: "2ef0 · v7" },
    { id: "a", x: 680, y: 80, label: "Secondary A", s: "2ef0 · v7" },
    { id: "b", x: 680, y: 280, label: "Secondary B", s: "2ef0 · v7" },
  ],
  h: 320,
  variants: [
    {
      name: "Ghi thành công",
      steps: [
        {
          note: "Client hỏi master ai giữ lease của chunk `2ef0`; chưa ai giữ nên master cấp lease cho Primary và tăng version lên v8.",
          msgs: [["client", "master", "lease của 2ef0?"], { par: [["master", "pri", "lease 60 s · v8"], ["master", "a", "v8"], ["master", "b", "v8"]] }, ["master", "client", "primary + vị trí replica", "ok"]],
          set: { master: "2ef0: v8 · lease → Primary", pri: "2ef0 · v8 · giữ lease", a: "2ef0 · v8", b: "2ef0 · v8", client: "cache: primary, A, B" },
          detail: "Client cache câu trả lời và chỉ hỏi lại master khi primary không liên lạc được hoặc báo đã hết lease. Replica nằm trên máy chết lúc tăng version sẽ giữ version cũ và bị coi là stale.",
        },
        {
          note: "Client đẩy byte theo chuỗi máy gần nhau, mỗi replica giữ tạm trong buffer chứ chưa ghi vào chunk.",
          msgs: [["client", "pri", "byte"], ["pri", "a", "byte"], ["a", "b", "byte"]],
          set: { pri: "v8 · byte trong buffer", a: "v8 · byte trong buffer", b: "v8 · byte trong buffer" },
          detail: "Luồng dữ liệu tách khỏi luồng điều khiển, nên chuỗi truyền được xếp theo topology mạng, bất kể máy nào là primary. Chỉ khi mọi replica báo đã nhận đủ byte, client mới gửi lệnh ghi.",
        },
        {
          note: "Client gửi lệnh ghi cho Primary; Primary gán số thứ tự #1 và áp vào chunk của mình.",
          msgs: [["client", "pri", "write (byte đã đẩy)"]],
          set: { pri: "v8 · áp #1" },
          detail: "Primary gán số thứ tự liên tiếp cho mọi lần ghi nó nhận, kể cả từ nhiều client, nên đây là chỗ duy nhất quyết định thứ tự trong chunk.",
        },
        {
          note: "Primary chuyển lệnh ghi cho hai secondary; cả hai áp đúng thứ tự #1 rồi báo xong.",
          msgs: [{ par: [["pri", "a", "áp #1"], ["pri", "b", "áp #1"]] }, { par: [["a", "pri", "xong", "ok"], ["b", "pri", "xong", "ok"]] }],
          set: { a: "v8 · áp #1", b: "v8 · áp #1" },
        },
        {
          note: "Primary trả thành công cho client; ba replica giữ cùng nội dung theo cùng thứ tự.",
          msgs: [["pri", "client", "ok", "ok"]],
          good: ["pri", "a", "b"],
          detail: "Master không nằm trên đường ghi: nó chỉ trả lời câu hỏi lease ở bước đầu, nên không thành điểm nghẽn băng thông.",
          lesson: "Lease chọn một primary làm người xếp thứ tự, nên các replica áp cùng thứ tự mà master không phải duyệt từng lần ghi.",
        },
      ],
    },
    {
      name: "Secondary B lỗi",
      steps: [
        {
          note: "Client dùng thông tin primary đã cache, đẩy byte của lần ghi mới tới cả ba replica.",
          msgs: [["client", "pri", "byte"], ["pri", "a", "byte"], ["a", "b", "byte"]],
          set: { client: "cache: primary, A, B", pri: "v8 · byte trong buffer", a: "v8 · byte trong buffer", b: "v8 · byte trong buffer" },
        },
        {
          note: "Primary nhận lệnh ghi, gán số thứ tự #2 và áp vào chunk của mình.",
          msgs: [["client", "pri", "write"]],
          set: { pri: "v8 · áp #2" },
        },
        {
          note: "Secondary A áp #2 thành công, nhưng Secondary B lỗi khi áp.",
          msgs: [{ par: [["pri", "a", "áp #2"], ["pri", "b", "áp #2"]] }, { par: [["a", "pri", "xong", "ok"], ["b", "pri", "lỗi", "err"]] }],
          set: { a: "v8 · có #2", b: "v8 · thiếu #2" },
          bad: ["b"],
          detail: "Nếu lỗi xảy ra ngay ở primary thì lệnh ghi không được gán số thứ tự và không được chuyển đi; lỗi ở secondary thì primary đã áp rồi.",
        },
        {
          note: "Primary báo lỗi cho client; vùng ghi lúc này không nhất quán giữa ba replica.",
          msgs: [["pri", "client", "lỗi ở một replica", "err"]],
          set: { client: "lần ghi coi như thất bại" },
          bad: ["client"],
          detail: "Bài báo GFS nói rõ: lần ghi có thể đã thành công ở primary và một tập con bất kỳ của secondary, nhưng client coi cả request là thất bại.",
        },
        {
          note: "Client ghi lại từ bước đẩy byte; lần thử này cả ba replica áp thành công.",
          msgs: [["client", "pri", "byte (thử lại)", "warn"], ["pri", "a", "byte"], ["a", "b", "byte"], ["client", "pri", "write"], { par: [["pri", "a", "áp #3"], ["pri", "b", "áp #3"]] }, ["pri", "client", "ok", "ok"]],
          set: { pri: "v8 · áp #3", a: "v8 · áp #3", b: "v8 · áp #3", client: "ghi xong sau 1 lần thử lại" },
          good: ["pri", "a", "b"],
          detail: "Thư viện client thử lại các bước từ đẩy byte tới nhận trả lời vài lần, rồi mới làm lại từ đầu lần ghi. Với record append, lần thử lại có thể để lại bản trùng trên replica đã ghi thành công, nên ứng dụng tự gắn id vào record để bỏ trùng khi đọc.",
          lesson: "GFS không rollback khi một secondary lỗi: client nhận lỗi và ghi lại, nên ứng dụng phải chịu được vùng không nhất quán và bản trùng.",
        },
      ],
    },
  ],
});
