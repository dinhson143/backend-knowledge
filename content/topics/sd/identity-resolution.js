BK.topic({
  id: "identity-resolution",
  track: "sd",
  section: "sd-tech",
  title: "Identity resolution: ghép user id",
  goal: "Gộp nhiều id của cùng một người bằng connected components lặp trong batch",
  needs: ["batch-processing", "dsa-graphs", "data-modeling"],
  tldr: {
    t: "**Identity resolution** gom mọi id của một người (cookie, device, user_id) về một id đại diện. Batch coi id là vertex, bằng chứng cùng người là cạnh, rồi lặp tìm **connected components**.",
    why: "Không có bước này thì một người dùng laptop, điện thoại và sau đó login bị đếm thành ba người, nên số user, funnel và cá nhân hoá đều sai. Một nhóm id nối với nhau qua chuỗi cạnh (connected component, thành phần liên thông) chính là một người.",
  },
  story: {
    problem: "Một người có cookie trên laptop, cookie trên điện thoại và user_id sau khi login; đếm theo id thô thì thành ba người.",
    idea: "Id là vertex, mỗi lần login ghép hai id là một cạnh; mỗi nhóm liên thông là một người, đại diện bằng id nhỏ nhất.",
    tradeoff: "Job phải lặp nhiều vòng trên toàn bộ đồ thị, và một cạnh sai như máy dùng chung gộp nhầm hai người.",
  },
  diagrams: [
    {
      src: "content/svg/identity-resolution-min-id.svg",
      caption: "Năm id nối bằng cạnh tương đương; mỗi vòng, mỗi id gom hàng xóm và trỏ cả nhóm về id nhỏ nhất, tới khi thành hình sao quanh id 1, rồi outer join thay id trong event.",
      source: "https://spark.apache.org/docs/latest/graphx-programming-guide.html#connected-components",
    },
  ],
  sections: [
    {
      title: "Ghép id bằng vòng lặp trong batch",
      intro: "Nhóm có thể nối qua chuỗi id dài nên một job một lượt không đủ. Năm bước dưới chạy trên MapReduce hay Spark, lặp nhiều vòng.",
      flow: true,
      points: [
        {
          t: "**Thu cạnh tương đương** — mỗi bằng chứng hai id là một người thành một cặp `(id1, id2)`, ví dụ login ghép cookie với user_id.",
          why: "Cạnh chỉ nói hai id đi cùng nhau, không nói ai là chính, nên mọi nguồn (login, email đã xác minh, thiết bị đã gắn tài khoản) cùng đổ về một bảng hai cột. Id phải so sánh được với nhau (số, chuỗi) thì bước chọn id nhỏ nhất mới có nghĩa.",
        },
        {
          t: "**Phát cạnh hai chiều** — với mỗi cặp ghi cả `(a, b)` và `(b, a)`, bỏ cặp `(a, a)`, rồi group theo id đầu.",
          why: "Group theo cột đầu mà chỉ có một chiều thì id nằm ở cột hai bị sót hàng xóm. Ghi hai chiều làm group của id X chứa đủ mọi cạnh có X, dù X đứng ở cột nào. Bước group này là một shuffle như đã học ở topic \"MapReduce & Spark\".",
        },
        {
          t: "**Trỏ về id nhỏ nhất** — trong mỗi group, lấy tập gồm id đó và hàng xóm, rồi nối mọi id khác trong tập tới id nhỏ nhất.",
          why: "Ví dụ id 4 có hàng xóm 1, 3, 5 thì phát `3–1`, `4–1`, `5–1`. Cạnh cũ chưa chắc bị xoá: nếu id 3 chỉ thấy hàng xóm 4 thì nó vẫn phát lại `3–4` ở vòng này. Một group chỉ gây thay đổi khi id đang gom không phải nhỏ nhất và tập có hơn hai id.",
        },
        {
          t: "**Lặp tới điểm cố định** — chương trình driver chạy lại bước 2 và 3 trên output vòng trước, dừng khi một vòng không sinh cạnh mới.",
          why: "Điểm cố định (fixed point) là lúc output bằng input: mọi id chỉ còn nối thẳng tới id nhỏ nhất của nhóm, tức đồ thị đã thành các hình sao. Mỗi vòng là một job batch, ghi output ra thư mục mới để vòng sau đọc; driver chỉ kiểm tra tập cạnh mới có rỗng không.",
        },
        {
          t: "**Thay id trong event** — left outer join event với bảng `id → id đại diện`; id không có trong bảng thì giữ nguyên.",
          why: "Người chỉ từng có một id (chưa login lần nào) không có cạnh nào, nên inner join sẽ làm mất event của họ. Outer join giữ họ lại với id gốc. Sau bước này mới dedup event và tính batch view như số user riêng theo ngày.",
        },
      ],
    },
    {
      title: "Ví dụ GraphFrames: connected components trên Spark",
      intro: "Không muốn tự viết vòng lặp thì dùng thư viện. GraphFrames trả về cột `component` cho từng id.",
      code: {
        lang: "python",
        lines: [
          "from graphframes import GraphFrame",
          "",
          ["spark.sparkContext.setCheckpointDir(\"s3a://tmp/cc-checkpoints\")", "Thuật toán mặc định bắt buộc có checkpoint dir."],
          ["ids = spark.table(\"identity_ids\")", "Một cột `id`: mọi cookie, device, user_id."],
          ["edges = spark.table(\"identity_edges\")", "Hai cột `src`, `dst`: cạnh tương đương."],
          "g = GraphFrame(ids, edges)",
          ["cc = g.connectedComponents()", "Mặc định thuật toán `two_phase`."],
          ["cc.select(\"id\", \"component\").write.saveAsTable(\"id_map\")", "Bảng ánh xạ id sang id đại diện cho bước join."],
        ],
      },
      points: [
        {
          t: "Thuật toán `two_phase` dựa trên paper \"Connected Components in MapReduce and Beyond\" của Google.",
          why: "Paper báo các thuật toán MapReduce lặp của nhóm tác giả nhanh hơn 3 đến 15 lần so với các thuật toán tốt nhất trước đó, chạy được trên đồ thị hàng trăm tỷ cạnh (https://research.google/pubs/connected-components-in-mapreduce-and-beyond/). GraphFrames khuyên đặt `checkpointInterval` từ 2 trở xuống (https://graphframes.io/04-user-guide/05-traversals.html).",
        },
      ],
    },
    {
      title: "Chọn cách chạy",
      intro: "Cả bốn cách cho cùng kết quả: mỗi nhóm id liên thông nhận một nhãn. Khác nhau ở cỡ đồ thị và số vòng.",
      table: {
        head: ["Cách", "Hợp khi", "Nhược điểm"],
        rows: [
          {
            cells: ["Job lặp tự viết (trỏ về id nhỏ nhất)", "Pipeline batch đã có, muốn kiểm soát từng vòng.", "Tự lo driver, thư mục từng vòng và điều kiện dừng."],
            why: "Logic chỉ gồm một hàm phát cạnh hai chiều, một aggregator chọn id nhỏ nhất và một vòng while ở driver. Mỗi vòng đọc và ghi lại toàn bộ tập cạnh, nên số vòng quyết định thời gian job.",
          },
          {
            cells: ["GraphX `connectedComponents()`", "Đồ thị vừa phải, đã dùng GraphX.", "Đồ thị rộng hoặc có đường dài thì hội tụ chậm và tốn memory."],
            why: "GraphX gán cho mỗi thành phần nhãn là ID nhỏ nhất của vertex trong đó (https://spark.apache.org/docs/latest/graphx-programming-guide.html#connected-components). Mỗi vòng lặp, nhãn nhỏ nhất chỉ lan thêm một bước qua các cạnh, nên số vòng cần chạy bằng đường kính đồ thị: nhóm có chuỗi id dài phải chạy nhiều vòng. Tài liệu GraphFrames ghi rõ cách này hội tụ kém trên đồ thị lớn hoặc rộng và tốn memory hơn hẳn (https://graphframes.io/04-user-guide/05-traversals.html). Mã nguồn GraphX cũng cho thấy nó chạy trên Pregel và mỗi cạnh gửi id nhỏ hơn sang đầu kia (https://github.com/apache/spark/blob/master/graphx/src/main/scala/org/apache/spark/graphx/lib/ConnectedComponents.scala).",
          },
          {
            cells: ["GraphFrames `two_phase` (mặc định)", "Đồ thị cỡ hàng tỷ cạnh trên Spark.", "Cần checkpoint dir; có thể sinh vertex bậc rất cao gây skew."],
            why: "Thư viện còn có `randomized_contraction`, cũng cần checkpoint dir vì ghi bảng trung gian vào đó. Checkpoint cục bộ mất khi executor chết thì cả job fail (https://graphframes.io/04-user-guide/05-traversals.html).",
          },
          {
            cells: ["Union-find trên một máy", "Tập cạnh vừa memory một máy.", "Không chia ra nhiều máy được."],
            why: "Union-find (đã học ở topic \"Graph\") cần mảng `parent` dùng chung và đọc ghi ngẫu nhiên, nên không tách thành các bước map, shuffle, reduce. Đổi lại nó chỉ đi một lượt qua cạnh, không lặp vòng nào.",
          },
        ],
      },
    },
    {
      title: "Cạnh lấy từ đâu: chắc chắn hay xác suất",
      intro: "Thuật toán ghép tin mọi cạnh như nhau. Chất lượng kết quả nằm ở cách sinh cạnh.",
      table: {
        head: ["Cách khớp", "Cạnh sinh từ", "Đánh đổi"],
        rows: [
          {
            cells: ["Theo luật (deterministic)", "Sự kiện chắc chắn: login, email đã xác minh, cùng số điện thoại.", "Ít ghép nhầm nhưng bỏ sót người chưa từng login."],
            why: "AWS Entity Resolution gọi đây là rule-based matching: luật xếp theo độ ưu tiên, mỗi nhóm khớp ghi số luật đã sinh ra nó để biết độ chính xác (https://docs.aws.amazon.com/entityresolution/latest/userguide/what-is-service.html).",
          },
          {
            cells: ["Theo xác suất (ML)", "Tên, địa chỉ, ngày sinh gần giống nhau, kèm điểm tin cậy.", "Ghép được nhiều hơn nhưng phải chọn ngưỡng điểm."],
            why: "Model của AWS Entity Resolution trả điểm tin cậy từ 0.0 tới 1.0 cho mỗi nhóm khớp. Ngưỡng thấp thì gộp nhầm người khác; ngưỡng cao thì quay về gần như luật.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Super node** — một id dùng chung (iPad ở quầy, IP văn phòng) nối hàng trăm người thành một nhóm khổng lồ.",
          why: "Connected components tin mọi cạnh, nên chỉ một id chung là đủ gộp mọi người từng chạm vào nó. Segment chặn bằng giới hạn số giá trị mỗi loại id trên một profile: mặc định `user_id` là 1, loại khác là 5. Vượt giới hạn thì id có ưu tiên thấp hơn bị bỏ khỏi việc ghép (https://www.twilio.com/docs/segment/unify/identity-resolution/identity-resolution-settings).",
        },
        {
          t: "**Id đại diện đổi** — hai nhóm nhập làm id nhỏ nhất đổi, nên mọi dữ liệu đã lưu theo id cũ lệch nhau.",
          why: "Nhóm A có đại diện 5, nhóm B có đại diện 2; một lần login nối hai nhóm thì cả A chuyển sang 2. Bảng ngoài đã dùng 5 làm khoá phải tính lại, nên giữ bảng ánh xạ là nguồn sự thật và join qua nó thay vì chép id đại diện ra khắp nơi.",
        },
        {
          t: "**Gỡ cạnh sai phải tính lại** — xoá một cạnh có thể tách một nhóm thành hai, việc chạy tăng dần không làm được.",
          why: "Ghép tăng dần chỉ biết hợp nhóm, không biết nhóm nào phụ thuộc vào đúng cạnh vừa xoá. Giữ cạnh gốc bất biến và chạy lại job từ đầu là cách sửa chắc chắn, như phần tính lại toàn bộ ở topic \"MapReduce & Spark\".",
        },
      ],
    },
  ],
  tips: [
    "Gặp \"đếm user riêng\" mà user dùng nhiều thiết bị thì nói identity resolution: cạnh tương đương, connected components, outer join thay id.",
    "Nói luôn cách chặn super node và vì sao phải tính lại toàn bộ khi gỡ cạnh sai.",
  ],
  cards: [
    [
      "Vì sao phải phát mỗi cạnh theo cả hai chiều?",
      "Group theo cột đầu chỉ thấy cạnh có id đứng ở cột đầu. Ghi cả `(a, b)` và `(b, a)` thì mỗi id thấy đủ hàng xóm.",
    ],
    [
      "Vòng lặp ghép id dừng khi nào?",
      "Khi một vòng không sinh cạnh mới: mọi id đã nối thẳng tới id nhỏ nhất của nhóm, đồ thị thành các hình sao.",
    ],
    [
      "Vì sao bước cuối dùng outer join chứ không inner join?",
      "Người chỉ có một id không có cạnh nào nên không có trong bảng ánh xạ. Inner join làm mất event của họ.",
    ],
  ],
});
