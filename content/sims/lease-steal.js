BK.sim({
  id: "lease-steal",
  title: "Bảng lease: worker chết, worker khác nhận shard",
  topics: ["lease-work-distribution"],
  scenario: "Các worker chia shard của một stream qua bảng lease kiểu KCL trong DynamoDB; chủ của shard-1 chết hoặc treo, xem ai nhận shard và vì sao không có hai chủ.",
  context: "Mỗi shard là một dòng trong bảng lease: `leaseOwner` (ai giữ), `leaseCounter` (tăng mỗi lần renew hoặc đổi chủ), `checkpoint` (sequence number cuối đã xử lý). Mọi lần ghi đều **có điều kiện**: chỉ thành công khi counter trong bảng vẫn là số worker đã thấy (https://docs.aws.amazon.com/streams/latest/dev/kcl-dynamoDB.html). Sim theo cách KCL 2.x, worker tự take lease hết hạn; từ KCL 3.x một worker leader gán lại lease theo tải CPU, nhưng việc đổi chủ vẫn dựa trên lease hết hạn và ghi có điều kiện.",
  h: 320,
  variants: [
    {
      name: "Worker chết",
      nodes: [
        { id: "W1", x: 110, y: 60, label: "Worker W1" },
        { id: "W2", x: 110, y: 250, label: "Worker W2" },
        { id: "table", x: 470, y: 155, label: "Lease table (DynamoDB)", w: 210, s: "shard-1 · owner=W1 · counter=40" },
      ],
      steps: [
        {
          note: "W1 renew lease shard-1: tăng `leaseCounter` 40 → 41, điều kiện counter vẫn là 40.",
          msgs: [["W1", "table", "renew: 41 nếu =40"], ["table", "W1", "OK", "ok"]],
          set: { W1: "giữ shard-1 · counter 41", table: "owner=W1 · counter=41 · ckpt 9100" },
          detail: "AWS mô tả `leaseCounter` dùng để kiểm worker có còn xử lý lease không, và tăng khi lease đổi chủ (https://docs.aws.amazon.com/streams/latest/dev/kcl-dynamoDB.html). Renew là một `UpdateItem` kèm condition expression `leaseCounter = 40`.",
        },
        {
          note: "W2 đọc bảng, nhớ counter 41 và giờ **cục bộ** lúc thấy nó.",
          msgs: [["W2", "table", "đọc lease"], ["table", "W2", "W1 · counter 41", "ok"]],
          set: { W2: "thấy 41 lúc t=0" },
          detail: "Bảng không lưu thời điểm hết hạn. KCL ghi lại lúc thấy counter đổi bằng `System.nanoTime` của chính worker, nên không cần đồng hồ các máy khớp nhau (https://github.com/awslabs/amazon-kinesis-client/blob/master/amazon-kinesis-client/src/main/java/software/amazon/kinesis/leases/Lease.java).",
        },
        {
          note: "W1 **chết** ngay sau lần renew; counter đứng yên ở 41.",
          cut: [["W1", "table"]],
          set: { W1: "chết" },
          bad: ["W1"],
          detail: "Không ai báo cho bảng rằng W1 đã chết: dòng shard-1 vẫn ghi `owner=W1`. Dấu hiệu duy nhất là counter không tăng nữa.",
        },
        {
          note: "W2 đọc lại; quá `failoverTimeMillis` 10 s mà counter vẫn 41 nên coi lease **hết hạn**.",
          msgs: [["W2", "table", "đọc lease · t=12 s"], ["table", "W2", "vẫn counter 41", "warn"]],
          set: { W2: "41 đứng yên 12 s > 10 s" },
          detail: "`failoverTimeMillis` mặc định 10.000 ms (https://docs.aws.amazon.com/streams/latest/dev/kcl-configuration.html). Worker chỉ treo ngắn hơn failover time rồi renew tiếp thì không mất lease.",
        },
        {
          note: "W2 **take**: ghi owner=W2, counter 42, điều kiện counter vẫn là 41.",
          msgs: [["W2", "table", "take: W2 · 42 nếu =41"], ["table", "W2", "OK", "ok"]],
          set: { table: "owner=W2 · counter=42 · ckpt 9100", W2: "giữ shard-1 · counter 42" },
          good: ["W2"],
          detail: "Ghi có điều kiện chỉ thành công khi thuộc tính của item khớp điều kiện, so với phiên bản mới nhất của item (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html#WorkingWithItems.ConditionalUpdate). Không cần lock riêng: điều kiện trên counter thay cho lock. `ownerSwitchesSinceCheckpoint` cũng tăng 1.",
        },
        {
          note: "W2 đọc tiếp shard từ checkpoint seq 9100; phần W1 làm sau 9100 bị **xử lý lại**.",
          set: { W2: "đọc tiếp sau seq 9100" },
          good: ["W2"],
          detail: "Checkpoint nằm trong dòng lease nên đổi chủ là có ngay vị trí đọc. AWS nêu worker chết làm record processor khởi động lại từ checkpoint cuối, nên record bị xử lý hơn một lần (https://docs.aws.amazon.com/streams/latest/dev/kinesis-record-processor-duplicates.html).",
          lesson: "Worker chết thì counter đứng yên; worker khác đợi quá failover time theo đồng hồ của mình rồi take bằng ghi có điều kiện, và đọc lại từ checkpoint nên xử lý phải idempotent.",
        },
      ],
    },
    {
      name: "Hai worker cùng giành",
      nodes: [
        { id: "W1", x: 110, y: 45, label: "Worker W1" },
        { id: "W2", x: 110, y: 160, label: "Worker W2" },
        { id: "W3", x: 110, y: 275, label: "Worker W3" },
        { id: "table", x: 470, y: 160, label: "Lease table (DynamoDB)", w: 210, s: "shard-1 · owner=W1 · counter=41" },
      ],
      steps: [
        {
          note: "W1 giữ shard-1 rồi **treo** (GC pause); counter đứng yên ở 41.",
          set: { W1: "GC pause · tưởng còn lease" },
          bad: ["W1"],
          detail: "Process bị dừng không gửi renew, nhưng cũng không biết thời gian đã trôi. Khác ví dụ trước: W1 chưa chết, nó sẽ tỉnh lại.",
        },
        {
          note: "W2 và W3 cùng thấy counter 41 đứng yên quá failover time.",
          msgs: [
            { par: [["W2", "table", "đọc lease"], ["W3", "table", "đọc lease"]] },
            { par: [["table", "W2", "counter 41", "warn"], ["table", "W3", "counter 41", "warn"]] },
          ],
          set: { W2: "41 đứng yên > 10 s", W3: "41 đứng yên > 10 s" },
          detail: "Mỗi worker đo bằng đồng hồ của chính nó, nên hai worker có thể cùng kết luận lease hết hạn gần như cùng lúc. Đây là chỗ dễ có hai chủ nếu ghi không có điều kiện.",
        },
        {
          note: "Cả hai gửi take cùng lúc, cùng điều kiện `leaseCounter = 41`.",
          msgs: [{ par: [["W2", "table", "take: W2 · 42 nếu =41"], ["W3", "table", "take: W3 · 42 nếu =41"]] }],
          detail: "Mỗi `UpdateItem` trên DynamoDB là nguyên tử, và điều kiện được so với phiên bản mới nhất của item, nên hai lần ghi được áp lần lượt chứ không chen nhau (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html#WorkingWithItems.ConditionalUpdate).",
        },
        {
          note: "Lần ghi của W2 tới trước: điều kiện đúng, bảng thành owner=W2, counter 42.",
          msgs: [["table", "W2", "OK", "ok"]],
          set: { table: "owner=W2 · counter=42 · ckpt 9100", W2: "giữ shard-1 · counter 42" },
          good: ["W2"],
          detail: "Ai tới trước không quan trọng, chỉ cần đúng một người thắng. W2 đọc tiếp từ checkpoint seq 9100 như ví dụ trước.",
        },
        {
          note: "Lần ghi của W3 thấy counter đã là 42: điều kiện sai, trả `ConditionalCheckFailedException`.",
          msgs: [["table", "W3", "ConditionalCheckFailed", "err"]],
          set: { W3: "bỏ shard-1 · tìm lease khác" },
          detail: "Ghi có điều kiện thất bại trả `ConditionalCheckFailedException` và không đổi item (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html#WorkingWithItems.ConditionalUpdate). W3 không thử lại với counter 41 mà bỏ qua lease này; lần đọc sau nó thấy counter 42 và đếm lại thời gian từ đầu.",
        },
        {
          note: "W1 tỉnh dậy, checkpoint với điều kiện counter = 41 nên **thất bại**; W1 dừng shard-1.",
          msgs: [["W1", "table", "ckpt 9300 nếu =41", "warn"], ["table", "W1", "ConditionalCheckFailed", "err"]],
          set: { W1: "mất lease · dừng", table: "owner=W2 · counter=42 · ckpt 9100" },
          good: ["table"],
          detail: "KCL cập nhật checkpoint với điều kiện `leaseCounter` trong bảng khớp số worker đang giữ, nên chủ cũ ghi muộn bị từ chối, giống fencing token mà storage tự kiểm (https://github.com/awslabs/amazon-kinesis-client/blob/master/amazon-kinesis-client/src/main/java/software/amazon/kinesis/leases/LeaseRefresher.java). Điều kiện này chỉ bảo vệ bảng lease; W1 ghi ra hệ thống khác thì cần fencing token mà hệ đó tự kiểm, xem bài Distributed Lock.",
          lesson: "Ghi có điều kiện trên `leaseCounter` cho đúng một worker thắng; người thua nhận `ConditionalCheckFailedException`, kể cả chủ cũ tỉnh dậy muộn.",
        },
      ],
    },
  ],
});
