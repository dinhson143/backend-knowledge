BK.topic({
  id: "distributed-counter",
  track: "sd",
  section: "sd-patterns",
  title: "Counter ở quy mô lớn",
  goal: "Thiết kế bộ đếm like, view chịu hàng chục nghìn lượt tăng mỗi giây trên một key",
  needs: ["pattern-scaling-writes", "sharding"],
  tldr: {
    t: "Counter là **một key nóng**: mọi lượt tăng dồn vào một dòng. Chia thành **N shard** cộng khi đọc, hoặc **gom lượt tăng** ghi theo lô. Đếm người khác nhau dùng HyperLogLog.",
    why: "Chia N shard làm thông lượng ghi tăng tuyến tính theo N, đổi lại mỗi lần đọc phải cộng mọi shard. Gom lượt tăng giảm số lần ghi, đổi lại mất phần chưa flush khi node chết. HyperLogLog đếm xấp xỉ trong tối đa 12 KB thay vì lưu danh sách id.",
  },
  story: {
    problem: "Video viral nhận hàng chục nghìn like mỗi giây; mọi `UPDATE` cùng dòng `like_count` xếp hàng chờ khoá.",
    idea: "Tách một số thành nhiều phần nhỏ ghi song song, hoặc gom nhiều lượt tăng thành một lần ghi.",
    tradeoff: "Đọc phải cộng nhiều shard hoặc chờ bản tổng hợp; số hiển thị trễ hoặc xấp xỉ.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-counter-shards.svg",
      caption: "Một lượt like ghi bản ghi có khoá duy nhất, INCR một trong N shard chọn ngẫu nhiên; job định kỳ cộng các shard vào một key tổng để trang chỉ đọc một key.",
      source: "https://firebase.google.com/docs/firestore/solutions/counters",
    },
  ],
  table: {
    head: ["Cách", "Ghi", "Đọc", "Chọn khi"],
    rows: [
      {
        cells: ["Một dòng, `UPDATE +1`", "Mọi lượt tăng khoá cùng một dòng.", "Một lần đọc, số chính xác.", "Tải ghi thấp, cần số đúng ngay."],
        why: "Row-level lock chặn mọi writer khác trên cùng dòng; `UPDATE` thường lấy khoá `FOR NO KEY UPDATE` (https://www.postgresql.org/docs/current/explicit-locking.html). Nên thông lượng của một counter bị chặn bởi thời gian giữ khoá của mỗi transaction.",
      },
      {
        cells: ["Counter shard", "Mỗi lượt tăng chọn ngẫu nhiên một trong N shard.", "Cộng N shard, hoặc đọc bản tổng định kỳ.", "Ghi rất nhiều trên một key, cần số chính xác."],
        why: "Firestore: 10 shard chịu gấp 10 lần lượt ghi so với một counter, nhưng chi phí đọc cũng tăng tuyến tính theo số shard (https://firebase.google.com/docs/firestore/solutions/counters). DynamoDB gọi cách này là write sharding bằng hậu tố ngẫu nhiên (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html).",
      },
      {
        cells: ["Gom trong RAM rồi flush", "Mỗi instance cộng dồn, vài giây ghi `+k` một lần.", "Số trễ bằng chu kỳ flush.", "Cho phép mất vài giây số liệu khi node chết."],
        why: "Một lần `INCRBY k` thay cho k lần `INCR`, nên kho nhận số lần ghi bằng số instance nhân tần suất flush, không phụ thuộc lượng traffic. Phần đã cộng trong RAM mà chưa flush mất khi process chết.",
      },
      {
        cells: ["Event log + stream", "Ghi event vào log, job stream gom theo cửa sổ.", "Đọc bảng tổng của job; trễ vài giây.", "Cần đếm lại được, chống đếm trùng, thống kê theo thời gian."],
        why: "Log giữ từng event nên tính lại được khi job sai, và lọc trùng theo id event trước khi cộng. Gom theo cửa sổ: xem Windowing & Stream Join.",
      },
      {
        cells: ["HyperLogLog", "`PFADD` id người dùng vào một sketch.", "`PFCOUNT` trả số phần tử khác nhau, xấp xỉ.", "Đếm unique visitor, không cần danh sách."],
        why: "Redis HLL dùng tối đa 12 KB mỗi key, sai số chuẩn 0,81%, `PFMERGE` gộp nhiều sketch thành một (https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/), ví dụ bảy sketch ngày thành một sketch tuần. Cơ chế: xem Probabilistic Data Structures.",
      },
      {
        cells: ["Counter CRDT nhiều region", "Mỗi region tăng tại chỗ, không chờ region khác.", "Mỗi region đọc số của mình; khớp nhau sau khi đồng bộ.", "Ghi active-active ở nhiều region."],
        why: "Ghi đè kiểu last-write-wins sẽ làm mất lượt tăng của region thua. Redis Active-Active xử lý `INCRBY` theo ngữ nghĩa counter: mỗi lần đồng bộ cộng dồn phần tăng, giảm riêng của từng region. Ví dụ region 1 tăng 7, region 2 tăng 3, sau đồng bộ cả hai đọc 10 (https://redis.io/docs/latest/operate/rs/databases/active-active/develop/data-types/strings/).",
      },
    ],
  },
  sections: [
    {
      title: "Một lượt like đi qua counter shard",
      flow: true,
      points: [
        {
          t: "**Ghi bản ghi like** — lưu cặp (user, video) với khoá duy nhất trước khi tăng số.",
          why: "Khoá duy nhất chặn một người like hai lần và cho biết lượt này có mới thật không. Chỉ tăng counter khi insert thành công, nên retry của client không làm số phình ra. Xem Idempotency.",
        },
        {
          t: "**Chọn shard** — lấy ngẫu nhiên một số từ 0 tới N−1, ghép thành key `likes:<video>:<i>`.",
          why: "Chọn ngẫu nhiên rải đều lượt ghi lên N key, nên mỗi key chỉ nhận khoảng 1/N tải. Trên Redis Cluster đừng bọc id video trong `{}`: hash tag đưa mọi shard về cùng một slot, tức cùng một node (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/).",
        },
        {
          t: "**Tăng shard nguyên tử** — `INCR` trên Redis hoặc `UPDATE ... SET n = n + 1` trên một dòng shard.",
          why: "`INCR` là thao tác nguyên tử trên số nguyên có dấu 64 bit, key chưa có thì coi như 0 (https://redis.io/docs/latest/commands/incr/). Không đọc rồi ghi ở app, vì hai instance cùng đọc giá trị cũ sẽ mất một lượt.",
        },
        {
          t: "**Gộp định kỳ** — job cộng N shard, ghi vào một bản tổng mà trang đọc.",
          why: "Firestore gợi ý giữ tổng ở một document riêng cập nhật thưa hơn; client đọc một document thay vì N, đổi lại phải chờ bản tổng cập nhật (https://firebase.google.com/docs/firestore/solutions/counters).",
        },
        {
          t: "**Đọc bản tổng** — trang hiển thị đọc một key, chấp nhận trễ bằng chu kỳ gộp.",
          why: "Người xem không phân biệt được 1.204.311 với 1.204.355. Riêng người vừa like cần thấy số tăng: client cộng 1 vào số đang hiển thị thay vì đọc lại từ server.",
        },
      ],
    },
    {
      title: "Chọn số shard",
      points: [
        {
          t: "**Ít shard quá thì ghi vẫn nghẽn**; nhiều quá thì đọc chậm và tốn.",
          why: "Firestore: ít shard khiến một số transaction phải retry, làm ghi chậm; nhiều shard khiến đọc chậm và tốn hơn (https://firebase.google.com/docs/firestore/solutions/counters).",
        },
        {
          t: "**Tính N từ trần ghi**: N ≈ lượt tăng mỗi giây chia trần một key, cộng biên dự phòng.",
          why: "Ví dụ trên DynamoDB, một partition tối đa 1.000 write unit mỗi giây, mỗi lần ghi item tới 1 KB tốn 1 unit (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html); 20.000 lượt tăng mỗi giây cần ít nhất 20 shard. Các shard cũng phải rơi vào partition khác nhau mới có tác dụng.",
        },
        {
          t: "**Shard động cho key nóng**: counter bình thường dùng một key, chỉ key vượt ngưỡng mới tách N.",
          why: "Phần lớn counter nhận rất ít lượt tăng, chia mọi counter thành N làm đọc chậm vô ích. Suy luận: lưu số shard của từng key trong metadata, đọc metadata trước khi cộng.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi trước: cần chính xác từng lượt không, trễ bao nhiêu giây thì được, có cần đếm người khác nhau không.",
    "Tách hai việc: chống like trùng bằng khoá duy nhất, chịu tải bằng shard hoặc gom lô.",
  ],
  cards: [
    [
      "Vì sao `UPDATE count = count + 1` trên một dòng không scale?",
      "Mọi transaction phải lấy row lock trên cùng dòng, nên chúng chạy tuần tự dù database còn rảnh.",
    ],
    [
      "Vì sao counter shard làm đọc đắt hơn?",
      "Số thật là tổng N shard, nên mỗi lần đọc phải lấy N giá trị, trừ khi đọc bản tổng gộp định kỳ.",
    ],
    [
      "Đếm unique visitor mỗi ngày cho hàng triệu trang, dùng gì?",
      "Mỗi trang mỗi ngày một HyperLogLog: tối đa 12 KB, sai số chuẩn 0,81%, gộp ngày thành tuần bằng `PFMERGE`.",
    ],
  ],
});
