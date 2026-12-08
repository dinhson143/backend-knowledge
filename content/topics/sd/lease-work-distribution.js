BK.topic({
  id: "lease-work-distribution",
  track: "sd",
  section: "sd-patterns",
  title: "Lease-based Work Distribution",
  goal: "Chia shard hoặc partition cho nhiều worker bằng bảng lease, tự chuyển việc khi worker chết",
  needs: ["dist-lock", "streams"],
  tldr: {
    t: "Mỗi shard là một dòng **lease** trong bảng chung: ai giữ, bộ đếm, checkpoint. Worker renew để giữ, take lease hết hạn, steal khi lệch tải; mọi lần ghi đều **có điều kiện**.",
    why: "KCL dùng đúng mô hình này: mỗi shard gắn với đúng một worker qua lease tại một thời điểm, lease table nằm trong DynamoDB, checkpoint lưu cùng dòng lease (https://docs.aws.amazon.com/streams/latest/dev/kcl-concepts.html).",
  },
  story: {
    problem: "Stream có 200 shard và 8 worker; chia cứng thì worker chết làm 25 shard đứng, thêm worker cũng không ai nhường việc.",
    idea: "Ghi quyền giữ từng shard vào một bảng chung có hạn; worker tự gia hạn, tự nhận lease bỏ trống và tự cân lại.",
    tradeoff: "Chuyển lease mất ít nhất một failover time, bảng lease tốn thêm ghi, và việc sau checkpoint cuối bị xử lý lại.",
  },
  diagrams: [
    {
      src: "content/svg/lease-work-distribution-takeover.svg",
      caption: "W1 giữ rồi mất lease của shard-17; W2 thấy `leaseCounter` đứng yên quá failover time, take bằng lần ghi có điều kiện rồi đọc tiếp từ checkpoint, khớp năm bước vòng đời lease.",
      source: "https://docs.aws.amazon.com/streams/latest/dev/kcl-dynamoDB.html",
    },
  ],
  sections: [
    {
      title: "Một dòng trong bảng lease",
      intro: "Lấy KCL làm mẫu. Một dòng ứng với một shard, khoá chính là id shard.",
      table: {
        head: ["Cột", "Giữ gì", "Dùng để"],
        rows: [
          {
            cells: ["`leaseKey`", "Id của shard, là khoá chính.", "Mỗi đơn vị việc có đúng một dòng."],
            why: "Một stream thì `leaseKey` là shard ID; xử lý nhiều stream thì có dạng `account-id:StreamName:streamCreationTimestamp:ShardId` (https://docs.aws.amazon.com/streams/latest/dev/kcl-dynamoDB.html). Mỗi ứng dụng KCL có lease table riêng, mặc định đặt theo tên ứng dụng.",
          },
          {
            cells: ["`leaseOwner`", "Worker đang giữ lease.", "Biết ai đang xử lý shard."],
            why: "KCL tạo global secondary index theo `leaseOwner` để worker tìm nhanh các lease của mình.",
          },
          {
            cells: ["`leaseCounter`", "Số tăng mỗi lần renew hoặc đổi chủ.", "Phát hiện chủ còn sống và làm điều kiện ghi."],
            why: "Renew tăng counter, có điều kiện counter trong bảng khớp counter worker đang biết; take cũng tăng counter và đổi owner theo cùng điều kiện (https://github.com/awslabs/amazon-kinesis-client/blob/master/amazon-kinesis-client/src/main/java/software/amazon/kinesis/leases/LeaseRefresher.java).",
          },
          {
            cells: ["`checkpoint`", "Sequence number cuối đã xử lý xong.", "Chủ mới đọc tiếp từ đây."],
            why: "Checkpoint nằm trong dòng lease nên lease và vị trí đọc đi cùng nhau khi đổi chủ.",
          },
          {
            cells: ["`ownerSwitchesSinceCheckpoint`", "Số lần đổi chủ từ checkpoint cuối.", "Phát hiện shard bị chuyền qua lại mà không tiến."],
            why: "Theo định nghĩa của cột, số này lớn nghĩa là lease đổi chủ nhiều lần mà chưa có checkpoint mới. Suy luận: nguyên nhân hay gặp là xử lý chậm hơn failover time hoặc cân tải quá tay.",
          },
        ],
      },
    },
    {
      title: "Vòng đời một lease",
      intro: "Năm bước từ lúc lease trống tới lúc đổi chủ. Mọi bước ghi đều so `leaseCounter` để hai worker không cùng thắng.",
      flow: true,
      points: [
        {
          t: "**Nhận lease trống** — worker ghi có điều kiện để đặt mình làm owner và tăng counter.",
          why: "Hai worker cùng thấy một lease trống thì chỉ một lần ghi khớp counter cũ; lần kia thất bại và worker bỏ qua lease đó.",
        },
        {
          t: "**Renew định kỳ** — chủ tăng counter, có điều kiện counter chưa đổi.",
          why: "Renew thất bại nghĩa là có người đã đổi dòng này, thường là đã lấy lease. Chủ cũ phải coi như mất lease và dừng xử lý shard đó.",
        },
        {
          t: "**Phát hiện hết hạn** — worker khác thấy counter đứng yên quá failover time theo đồng hồ của chính nó.",
          why: "KCL lưu thời điểm lần cuối thấy counter tăng bằng `System.nanoTime` cục bộ, không lưu vào bảng, nên không cần đồng hồ các máy khớp nhau (https://github.com/awslabs/amazon-kinesis-client/blob/master/amazon-kinesis-client/src/main/java/software/amazon/kinesis/leases/Lease.java). `failoverTimeMillis` mặc định 10.000 ms (https://docs.aws.amazon.com/streams/latest/dev/kcl-configuration.html).",
        },
        {
          t: "**Take lease hết hạn** — ghi owner mới và tăng counter, có điều kiện counter vẫn là số đã thấy.",
          why: "Chủ cũ chỉ bị treo mà renew kịp trước thì counter đã đổi, lần take thất bại. Đây là chỗ ghi có điều kiện thay cho lock.",
        },
        {
          t: "**Đọc tiếp từ checkpoint** — chủ mới xử lý lại mọi record sau checkpoint cuối.",
          why: "AWS nêu worker chết, thêm bớt worker, reshard và deploy đều làm record processor khởi động lại từ checkpoint cuối, nên record bị xử lý hơn một lần (https://docs.aws.amazon.com/streams/latest/dev/kinesis-record-processor-duplicates.html).",
        },
      ],
    },
    {
      title: "Cân tải: steal theo số lease hay theo tải",
      table: {
        head: ["Cách", "Worker lấy thêm khi", "Đánh đổi"],
        rows: [
          {
            cells: ["Theo số lease (KCL 2.x)", "Đang giữ ít hơn phần chia đều và không còn lease hết hạn.", "Shard nóng và shard nguội tính như nhau."],
            why: "KCL 2.x lấy ngẫu nhiên từ worker giữ nhiều lease nhất, mỗi lượt tối đa `maxLeasesToStealAtOneTime` (https://github.com/awslabs/amazon-kinesis-client/blob/master/docs/lease-lifecycle.md). Steal nhiều lần tăng ghi DynamoDB và có thể làm lại việc trên lease bị lấy.",
          },
          {
            cells: ["Theo tải (KCL 3.x)", "CPU của worker lệch khỏi trung bình fleet quá ngưỡng.", "Cần thu CPU từng worker vào bảng worker metrics."],
            why: "KCL 3.x ghi CPU vào bảng worker metrics và chuyển lease khỏi worker tải cao; không đo được CPU thì cân theo throughput. Bỏ `maxLeasesToStealAtOneTime`; `reBalanceThresholdPercentage` mặc định 10, `dampeningPercentage` 60 (https://docs.aws.amazon.com/streams/latest/dev/kcl-configuration.html).",
          },
        ],
      },
    },
    {
      title: "Bảng lease tối thiểu (Python)",
      intro: "Dict `table` đóng vai DynamoDB; `cas` là ghi có điều kiện. Worker A nhận hết rồi treo; B lấy lại sau failover time.",
      code: {
        lang: "python",
        lines: [
          "table = {f\"shard-{i}\": {\"owner\": None, \"counter\": 0, \"checkpoint\": 0} for i in range(4)}",
          "",
          "def cas(key, expected_counter, new_owner):",
          "    row = table[key]",
          ["    if row[\"counter\"] != expected_counter:", "Có người đã renew hoặc take trước: thua."],
          "        return False",
          "    row[\"owner\"], row[\"counter\"] = new_owner, row[\"counter\"] + 1",
          "    return True",
          "",
          "class Worker:",
          "    def __init__(self, name, failover):",
          "        self.name, self.failover = name, failover",
          ["        self.seen = {}", "key -> (counter đã thấy, giờ cục bộ lúc thấy nó đổi)."],
          "        self.held = set()",
          "",
          "    def renew(self):",
          "        for key in list(self.held):",
          "            row = table[key]",
          "            if row[\"owner\"] != self.name or not cas(key, row[\"counter\"], self.name):",
          ["                self.held.discard(key)", "Mất lease: phải dừng xử lý shard này."],
          "",
          "    def take(self, now, target):",
          "        for key, row in table.items():",
          "            last = self.seen.get(key)",
          "            if last is None or last[0] != row[\"counter\"]:",
          ["                self.seen[key] = (row[\"counter\"], now)", "Counter vừa đổi: chủ còn sống, bấm lại đồng hồ."],
          "                last = self.seen[key]",
          "            free = row[\"owner\"] is None or now - last[1] > self.failover",
          "            if free and len(self.held) < target and cas(key, row[\"counter\"], self.name):",
          "                self.held.add(key)",
          "",
          "a, b = Worker(\"A\", failover=10), Worker(\"B\", failover=10)",
          "a.take(now=0, target=4)",
          ["print(sorted(a.held))", "['shard-0', 'shard-1', 'shard-2', 'shard-3']"],
          "b.take(now=0, target=2)",
          ["print(sorted(b.held))", "[]: lease nào cũng có chủ."],
          "for t in (3, 6, 9):",
          "    b.take(now=t, target=2)",
          ["print(sorted(b.held))", "[]: A không renew nhưng chưa quá 10 giây."],
          "b.take(now=12, target=2)",
          ["print(sorted(b.held))", "['shard-0', 'shard-1']: quá failover time, B take."],
          "a.renew()",
          ["print(sorted(a.held))", "['shard-2', 'shard-3']: A tỉnh lại, renew thất bại ở hai lease đã mất."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Chủ cũ có thể vẫn chạy** sau khi mất lease, nên ghi kết quả và checkpoint cũng phải có điều kiện.",
      why: "Process bị GC pause không biết mình đã mất lease cho tới lần renew sau. KCL cập nhật trường ứng dụng của lease với điều kiện `leaseCounter` trong bảng khớp số worker đang giữ, nên chủ cũ ghi muộn sẽ thất bại (https://github.com/awslabs/amazon-kinesis-client/blob/master/amazon-kinesis-client/src/main/java/software/amazon/kinesis/leases/LeaseRefresher.java). Ghi ra hệ thống ngoài thì cần fencing token, xem Distributed Lock.",
    },
    {
      t: "**Xử lý phải idempotent** — chuyển lease luôn kéo theo xử lý lại phần sau checkpoint.",
      why: "AWS khuyên dựa vào đích ghi để khử trùng, ví dụ đặt tên file S3 theo shard và sequence number đầu tiên để lần chạy lại ghi đè đúng file cũ.",
    },
    {
      t: "**Failover time là đánh đổi** — ngắn thì chuyển việc nhanh, dài thì ít ghi bảng và ít đổi chủ nhầm.",
      why: "KCL khuyên tăng `failoverTimeMillis` khi có nhiều shard để giảm IOPS DynamoDB dùng cho theo dõi lease. Worker treo ngắn hơn failover time thì không mất lease.",
    },
    {
      t: "**Nhường lease êm khi chuyển chủ** — chủ cũ checkpoint xong rồi mới giao.",
      why: "KCL 3.x bật `isGracefulLeaseHandoffEnabled` mặc định, chờ record processor tắt tối thiểu `gracefulLeaseHandoffTimeoutMillis` 30.000 ms; checkpoint phải làm trong `shutdownRequested()` mới được hưởng.",
    },
    {
      t: "**Lease khác lock một chủ** — mỗi đơn vị việc một lease, nên nhiều worker cùng chạy song song.",
      why: "Leader election chỉ cần một lease cho cả cluster, như Kubernetes Lease cho `kube-scheduler` (https://kubernetes.io/docs/concepts/architecture/leases/). Bảng lease chia N đơn vị cho M worker. Xem Consensus & Leader Election.",
    },
    {
      t: "**Kafka consumer group đã có sẵn cơ chế chia partition**; bảng lease là cách tự làm khi nguồn không có.",
      why: "KCL tự giữ trạng thái gán shard trong các bảng DynamoDB của chính ứng dụng. Với Kafka, partition được chia cho các consumer trong group và chia lại khi group đổi; xem Kafka chuyên sâu.",
    },
  ],
  tips: [
    {
      t: "Hỏi worker chết thì shard ra sao: nói lease hết hạn, take có điều kiện, đọc lại từ checkpoint.",
      why: "Ý thứ ba dẫn tới yêu cầu consumer idempotent, là chỗ người phỏng vấn thường hỏi tiếp.",
    },
  ],
  cards: [
    [
      "Vì sao KCL so counter chứ không so timestamp ghi trong bảng để biết lease hết hạn?",
      "Mỗi worker đo thời gian counter đứng yên bằng đồng hồ của chính nó, nên không phụ thuộc đồng hồ các máy khớp nhau.",
    ],
    [
      "Hai worker cùng take một lease hết hạn. Ai thắng?",
      "Người ghi trước: ghi có điều kiện counter khớp số cũ, người sau thấy counter đã đổi nên thất bại.",
    ],
    [
      "Worker mới nhận shard từ checkpoint 10000, chủ cũ đã xử lý tới 20000. Hệ quả?",
      "Record 10001 tới 20000 bị xử lý lại, nên consumer phải idempotent hoặc đích ghi phải chịu trùng.",
    ],
  ],
  related: ["kafka-group"],
});
