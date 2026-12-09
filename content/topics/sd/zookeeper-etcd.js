BK.topic({
  id: "zookeeper-etcd",
  track: "sd",
  section: "sd-deep",
  title: "ZooKeeper & etcd",
  goal: "Dùng kho cấu hình nhất quán cho leader election, lock và service registry với watch, lease",
  needs: ["consensus"],
  tldr: {
    t: "**ZooKeeper** và **etcd** là kho key-value nhỏ, nhất quán, chạy consensus. Điểm mạnh là watch (nhận thay đổi) và lease/ephemeral (khoá tự mất khi chủ chết), không phải dung lượng.",
    why: "Nhiều process cần một nguồn sự thật chung để điều phối mà không phải tự cài consensus. Cơ chế consensus bên dưới nằm ở bài Consensus & Leader Election.",
  },
  story: {
    problem: "Ba instance cùng chạy một job và cùng tự nhận mình là leader vì mỗi instance chỉ nhìn thấy bản thân.",
    idea: "Mọi instance hỏi một kho nhất quán: ai giữ khoá còn sống thì người đó là leader.",
    tradeoff: "Kho này là điểm phụ thuộc quan trọng và chỉ chứa dữ liệu điều phối nhỏ, không phải dữ liệu ứng dụng.",
  },
  diagrams: [
    {
      src: "content/svg/zookeeper-ensemble-lock.svg",
      caption: "Client B lấy lock trên ZooKeeper: ghi đi qua leader và được đa số đồng ý, đọc từ bản sao local, B watch znode ngay trước và nhận lock khi session của A hết.",
      source: "https://zookeeper.apache.org/doc/r3.9.3/zookeeperOver.html",
    },
  ],
  table: {
    head: ["Việc", "ZooKeeper", "etcd"],
    rows: [
      {
        cells: ["Mô hình dữ liệu", "Cây znode, mỗi node có data và con", "Keyspace phẳng, truy vấn theo khoảng"],
        why: "Znode có dữ liệu nhỏ, phiên bản và ACL (https://zookeeper.apache.org/doc/r3.9.3/zookeeperOver.html); etcd lập chỉ mục khoá trên không gian nhị phân phẳng (https://etcd.io/docs/latest/learning/api/).",
      },
      {
        cells: ["Sống chết của chủ", "Ephemeral node gắn session", "Lease có TTL, cần keepAlive"],
        why: "Ephemeral node mất khi session kết thúc; lease hết hạn thì mọi key gắn vào bị xoá và sinh sự kiện xoá.",
      },
      {
        cells: ["Nhận thay đổi", "Watch kích hoạt một lần", "Watch stream từ một revision"],
        why: "Watch chuẩn của ZooKeeper bị gỡ sau khi kích hoạt; từ 3.6 có persistent watch (`addWatch`) không bị gỡ (https://zookeeper.apache.org/doc/r3.9.3/zookeeperProgrammers.html). etcd cho client mất kết nối tiếp tục từ revision đã thấy cuối cùng.",
      },
      {
        cells: ["Đọc", "Từ replica cục bộ", "Linearizable mặc định"],
        why: "ZooKeeper phục vụ đọc từ database cục bộ của mỗi server nên có thể cũ; etcd Range linearizable trừ khi chọn serializable.",
      },
    ],
  },
  sections: [
    {
      title: "Lấy lock trên ZooKeeper",
      flow: true,
      points: [
        {
          t: "**Mở session** — client nối tới một server bất kỳ trong ensemble.",
          why: "Mất kết nối thì client nối sang server khác (https://zookeeper.apache.org/doc/r3.9.3/zookeeperOver.html). Znode ephemeral sống đúng bằng session tạo ra nó.",
        },
        {
          t: "**Tạo znode ephemeral sequential** — `create /lock/n_` trả về `n_0002`; lệnh ghi chuyển tới leader.",
          why: "Mọi lệnh ghi đi qua một server là leader, nên số thứ tự được cấp duy nhất. Đây là cách recipe lock và leader election của ZooKeeper bắt đầu (https://zookeeper.apache.org/doc/r3.9.3/recipes.html).",
        },
        {
          t: "**Leader đề xuất, follower đồng ý** — ghi chỉ có hiệu lực khi đi qua giao thức atomic messaging.",
          why: "Lớp messaging nguyên tử nên các bản sao local không bao giờ lệch nhau. Còn đa số server sống thì dịch vụ còn chạy; mất đa số thì không ghi được.",
        },
        {
          t: "**Đọc danh sách con** — `getChildren /lock` trả từ bản sao local của server đang nối.",
          why: "Đọc được phục vụ từ bản sao local của từng server, không đi qua leader (https://zookeeper.apache.org/doc/r3.9.3/zookeeperOver.html). Client có số nhỏ nhất thì giữ lock.",
        },
        {
          t: "**Watch node ngay trước** — B watch `n_0001`; A chết thì session hết, `n_0001` bị xoá, B nhận thông báo.",
          why: "Mỗi node chỉ bị đúng một client watch, nên một lần nhả lock đánh thức đúng một client, tránh herd effect (https://zookeeper.apache.org/doc/r3.9.3/recipes.html). Watch thường bị xoá sau khi kích hoạt, nên phải đặt lại nếu cần theo dõi tiếp.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**ZooKeeper bảo đảm** thứ tự cập nhật của client, tính nguyên tử và cùng một cái nhìn trên mọi server.",
      why: "Dữ liệu đã áp dụng được giữ tới khi bị ghi đè. Dịch vụ còn sống khi đa số server còn sống, vì dữ liệu được nhân bản trên một ensemble.",
    },
    {
      t: "**Leader election bằng ZooKeeper** làm cùng cách với lock: znode tuần tự, ai nhỏ nhất là leader, các node khác watch node đứng ngay trước.",
      why: "Leader chết thì ephemeral node biến mất, và client kế tiếp tự phát hiện qua watch.",
    },
    {
      t: "**Leader election bằng etcd** dùng session (lease giữ sống suốt vòng đời client) rồi `Campaign`; `Resign` nhường, `Observe` theo dõi leader.",
      why: "Lease hết hạn khi session ngừng làm mới, nên leader chết sẽ mất quyền (https://pkg.go.dev/go.etcd.io/etcd/client/v3/concurrency).",
    },
    {
      t: "**Revision etcd là đồng hồ logic toàn cục** sắp mọi cập nhật; `mod_revision` và transaction If/Then/Else cho ghi có điều kiện, làm fencing token.",
      why: "Điều kiện so sánh giá trị, phiên bản hoặc revision rồi thực hiện nhánh thành công hoặc thất bại, nguyên tử. Bên ZooKeeper, token tương ứng là `zxid` hoặc version của znode. Token chỉ có tác dụng khi kho đích nhớ số lớn nhất và từ chối số nhỏ hơn, xem bài Distributed Lock (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).",
    },
    {
      t: "**Đừng lưu dữ liệu ứng dụng**: request mặc định tối đa 1,5 MiB, quota mặc định 2 GiB, gợi ý tối đa 8 GiB.",
      why: "etcd được thiết kế cho cặp key-value nhỏ kiểu metadata (https://etcd.io/docs/latest/dev-guide/limit/).",
    },
  ],
  tips: [
    "Trả lời \"vì sao Kafka bỏ ZooKeeper\" bằng sự kiện: Kafka 4.0 bỏ ZooKeeper, metadata do controller KRaft giữ (xem Kafka chuyên sâu).",
  ],
  cards: [
    ["Leader election bằng etcd lease ra sao?", "Mỗi instance mở session có lease rồi Campaign; ai thắng là leader, và mất lease thì mất quyền."],
    ["Khi nào không nên lưu dữ liệu app vào etcd?", "Khi dữ liệu lớn hoặc nhiều: request mặc định 1,5 MiB, quota 2 GiB. Chỉ lưu metadata điều phối."],
    ["Vì sao lock ZooKeeper watch node đứng trước?", "Để mỗi chủ khoá chỉ đánh thức một client, tránh herd effect khi khoá được nhả."],
  ],
});
