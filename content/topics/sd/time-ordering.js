BK.topic({
  id: "time-ordering",
  track: "sd",
  section: "sd-core",
  title: "Clocks & Event Ordering",
  goal: "Đo thời gian bằng monotonic clock và sắp thứ tự sự kiện bằng logical clock",
  needs: ["replication"],
  tldr: {
    t: "**Wall clock** để biết giờ, **monotonic clock** để đo khoảng. Timestamp của hai máy không cho biết sự kiện nào trước; cần thứ tự thì dùng **logical clock** hoặc một nơi cấp số.",
    why: "Đồng hồ mỗi máy trôi khác nhau và bị NTP chỉnh, có lúc nhảy lùi. Go tóm lại: wall clock để xem giờ, monotonic clock để đo thời gian (https://pkg.go.dev/time#hdr-Monotonic_Clocks).",
  },
  story: {
    problem: "Timeout tính bằng `time.time()` hết hạn sai khi NTP chỉnh giờ; ghi sau mất vì máy kia chạy nhanh 50ms.",
    idea: "Đo khoảng bằng đồng hồ không lùi; sắp thứ tự bằng bộ đếm đi theo message, không bằng giờ máy.",
    tradeoff: "Logical clock không biết giờ thật; đồng hồ có biên sai số thì phải chờ hết biên.",
  },
  diagrams: [
    {
      src: "content/svg/time-ordering-lamport.svg",
      caption: "Lamport clock trên ba process: message mang timestamp, bên nhận nhảy tới max + 1; khung dưới là ví dụ last-write-wins theo giờ máy bỏ nhầm ghi mới hơn.",
      source: "https://lamport.azurewebsites.net/pubs/time-clocks.pdf",
    },
  ],
  table: {
    head: ["Đồng hồ", "Dùng cho", "Bẫy"],
    rows: [
      {
        cells: ["Wall clock (`CLOCK_REALTIME`, `time.time()`)", "Hiển thị giờ, log, hạn theo lịch", "Nhảy lùi hoặc tới khi bị đặt lại"],
        why: "Linux: `CLOCK_REALTIME` chịu các bước nhảy gián đoạn của giờ hệ thống (https://man7.org/linux/man-pages/man2/clock_gettime.2.html). Python ghi rõ `time.time()` có thể trả giá trị nhỏ hơn lần gọi trước nếu giờ bị chỉnh lùi (https://docs.python.org/3/library/time.html#time.time).",
      },
      {
        cells: ["Monotonic (`CLOCK_MONOTONIC`, `time.monotonic()`)", "Timeout, đo latency, hạn của lease", "Chỉ so được trong một máy"],
        why: "Không bị bước nhảy giờ hệ thống tác động, nhưng mốc bắt đầu không xác định nên chỉ hiệu hai lần đọc có nghĩa (https://docs.python.org/3/library/time.html#time.monotonic). `CLOCK_MONOTONIC` không đếm lúc máy suspend; cần đếm thì dùng `CLOCK_BOOTTIME` (https://man7.org/linux/man-pages/man2/clock_gettime.2.html).",
      },
      {
        cells: ["Lamport clock", "Thứ tự toàn phần khớp nhân quả", "Không nhận ra hai sự kiện đồng thời"],
        why: "Mỗi process tăng bộ đếm giữa hai sự kiện; message mang timestamp, bên nhận đặt bộ đếm lớn hơn timestamp đó. A xảy ra trước B thì số của A nhỏ hơn, chiều ngược lại không đúng (https://lamport.azurewebsites.net/pubs/time-clocks.pdf).",
      },
      {
        cells: ["Vector clock", "Phát hiện hai ghi đồng thời", "Kích thước tăng theo số node"],
        why: "Mỗi node một bộ đếm nên so được trước, sau hay đồng thời. Xem Conflict Resolution & CRDT.",
      },
      {
        cells: ["Hybrid logical clock (HLC)", "Timestamp gần giờ thật mà vẫn giữ nhân quả", "Vẫn cần giới hạn độ lệch giữa các máy"],
        why: "CockroachDB: HLC gồm phần vật lý gần giờ máy và phần logic để phân biệt sự kiện cùng phần vật lý. Node nhận request thì cập nhật HLC theo timestamp người gửi (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer).",
      },
      {
        cells: ["Đồng hồ có biên sai số (TrueTime, ClockBound)", "Kết luận trước–sau bằng khoảng `[earliest, latest]`", "Phải chờ qua biên khi cần chắc"],
        why: "AWS ClockBound trả hai mốc mà giờ thật nằm giữa, kèm trạng thái đồng bộ (https://github.com/aws/clock-bound). Hai khoảng không chồng nhau mới kết luận được thứ tự. Spanner dùng ý này cho commit wait. Xem Distributed Transactions & 2PC.",
      },
    ],
  },
  sections: [
    {
      title: "Lamport clock từng bước",
      intro: "Ba luật áp ở mọi process; luật 3 làm bộ đếm của bên nhận luôn vượt bên gửi.",
      flow: true,
      points: [
        { t: "**Tăng trước mỗi sự kiện** — process tăng bộ đếm của mình giữa hai sự kiện liên tiếp.", why: "Nhờ vậy hai sự kiện trong cùng một process luôn có số tăng dần theo thứ tự xảy ra (https://lamport.azurewebsites.net/pubs/time-clocks.pdf)." },
        { t: "**Gửi kèm timestamp** — message mang giá trị bộ đếm của bên gửi lúc gửi.", why: "Bên nhận cần biết sự kiện gửi mang số bao nhiêu để xếp sự kiện nhận đứng sau nó." },
        { t: "**Nhận thì nhảy vượt** — bộ đếm bên nhận thành max(bộ đếm mình, timestamp nhận) + 1.", why: "Không có bước này, bên nhận có đồng hồ chậm sẽ gán cho sự kiện nhận số nhỏ hơn sự kiện gửi, sai nhân quả. Đổi lại số lớn hơn không chứng minh xảy ra sau: hai sự kiện đồng thời vẫn có số khác nhau, cần vector clock để nhận ra." },
      ],
    },
  ],
  points: [
    {
      t: "**Đo timeout, latency, TTL bằng monotonic clock**, không bằng hiệu hai lần đọc wall clock.",
      why: "Wall clock bị chỉnh giữa hai lần đọc thì khoảng đo ra âm hoặc dài vô lý, timeout bắn sớm hoặc không bao giờ bắn. Go tự gắn số đọc monotonic vào `time.Now()` và `Sub` dùng nó; `Round(0)`, `In`, serialize JSON thì bỏ mất (https://pkg.go.dev/time#hdr-Monotonic_Clocks).",
    },
    {
      t: "**NTP thường slew, đôi khi step** — giờ có thể nhảy, nhất là lúc máy vừa khởi động.",
      why: "chrony mặc định chỉnh dần bằng cách tăng giảm tốc độ đồng hồ; `makestep 0.1 3` cho phép nhảy thẳng khi lệch quá 0,1 giây trong ba lần cập nhật đầu (https://chrony-project.org/doc/4.6/chrony.conf.html). Slew đổi tốc độ đồng hồ, nên `CLOCK_MONOTONIC` cũng chịu; chỉ `CLOCK_MONOTONIC_RAW` không bị chỉnh tần số (https://man7.org/linux/man-pages/man2/clock_gettime.2.html).",
    },
    {
      t: "**Không dùng timestamp để quyết định ghi nào thắng giữa nhiều máy** khi mất ghi là không chấp nhận được.",
      why: "Máy chạy nhanh vài chục ms luôn thắng, dù nó ghi trước theo thời gian thật. Last-write-wins dựa trên giờ máy âm thầm bỏ ghi (xem Conflict Resolution & CRDT). Cần thứ tự chắc thì để một nơi cấp số: sequence, offset Kafka, revision etcd.",
    },
    {
      t: "**CockroachDB cho node tự dừng khi lệch giờ quá ngưỡng**, vì HLC chỉ đúng khi độ lệch có giới hạn.",
      why: "CockroachDB cho node crash ngay khi thấy đồng hồ mình lệch với ít nhất nửa cụm quá 80% max offset. Lệch vượt cấu hình có thể làm hỏng linearizability của một key giữa các transaction nhân quả. Đọc gặp giá trị trong vùng không chắc thì đẩy timestamp lên và có thể phải retry (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer).",
    },
    {
      t: "**Leap second được smear**: mỗi giây dài thêm một chút trong 24 giờ thay vì có giây 23:59:60.",
      why: "Google smear tuyến tính trưa tới trưa UTC, tốc độ lệch khoảng 11,6 ppm, giờ smear lệch UTC tối đa gần 0,5 giây (https://developers.google.com/time/smear). AWS khuyên không cấu hình đồng thời nguồn có smear và nguồn không smear trong lúc có leap second (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/set-time.html).",
    },
    {
      t: "**Lease TTL dựa vào đồng hồ** — GC pause hoặc đồng hồ nhảy làm hai process cùng tin mình giữ lease.",
      why: "Process bị dừng lâu hơn TTL thì tỉnh dậy vẫn ghi như còn giữ lease, trong khi lease đã giao cho người khác. Redis lưu hạn key bằng Unix timestamp tuyệt đối và so với đồng hồ máy: chỉnh giờ tới 2000 giây thì key TTL 1000 giây hết hạn ngay (https://redis.io/docs/latest/commands/expire/). Kleppmann chỉ ra điều này làm lock Redis không an toàn (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html). Kiểm lease ngay trước khi ghi cũng không cứu được, vì pause có thể rơi đúng sau lần kiểm; chỉ storage tự kiểm fencing token mới chặn ghi cũ, xem Distributed Lock.",
    },
  ],
  tips: [
    "Thấy `now() - start` trong code timeout hay retry thì hỏi: đồng hồ nào? Wall clock là bug chờ NTP kích hoạt.",
    {
      t: "Bị hỏi \"sự kiện nào trước\" xuyên máy: trả lời bằng nhân quả (Lamport, vector clock) hoặc một nơi cấp số, không bằng giờ.",
      why: "Timestamp chỉ đủ cho log và hiển thị; khoảng lệch giữa máy thường lớn hơn khoảng cách giữa hai sự kiện gần nhau.",
    },
  ],
  cards: [
    [
      "Vì sao đo timeout bằng `time.time()` là bug?",
      "Wall clock bị NTP hoặc người chỉnh có thể nhảy lùi hay tới, nên khoảng đo sai. Dùng `time.monotonic()`.",
    ],
    [
      "Lamport clock cho A < B thì A có chắc xảy ra trước B không?",
      "Không. Chỉ chiều ngược đúng: A xảy ra trước B thì số A nhỏ hơn. Cần phát hiện đồng thời thì dùng vector clock.",
    ],
    [
      "HLC hơn Lamport clock ở điểm nào?",
      "Phần vật lý gần giờ thật nên đọc theo thời điểm được, phần logic vẫn giữ nhân quả. Đổi lại cần giới hạn lệch giờ giữa các node.",
    ],
  ],
  related: ["redlock", "split-brain"],
});
