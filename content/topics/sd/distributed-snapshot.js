BK.topic({
  id: "distributed-snapshot",
  track: "sd",
  section: "sd-core",
  title: "Distributed Snapshot: Chandy–Lamport",
  goal: "Chụp trạng thái nhất quán của cả hệ phân tán mà không dừng xử lý",
  needs: ["time-ordering", "dist-failure-models"],
  tldr: {
    t: "**Snapshot phân tán** gồm state của mọi process và message đang bay trên mọi kênh. Chandy–Lamport chụp nó bằng **marker** gửi kèm luồng message, không cần đồng hồ chung, không dừng hệ thống.",
    why: "Các process không thể ghi state cùng một khoảnh khắc nếu không có đồng hồ chung, nên paper ghi thêm state của kênh để ghép thành một global state (https://lamport.azurewebsites.net/pubs/chandy.pdf). Checkpoint của Flink lấy cảm hứng từ thuật toán này (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/).",
  },
  story: {
    problem: "Chụp từng node vào lúc khác nhau, một message đã nhận nhưng chưa thấy gửi: bản chụp sai và không phục hồi được.",
    idea: "Gửi marker trên mọi kênh; marker chia message thành phần trước bản chụp và phần sau.",
    tradeoff: "Phải ghi cả message đang bay và cần kênh FIFO; bản chụp là trạng thái có thể đạt tới, không phải một thời điểm thật.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-snapshot-marker.svg",
      caption: "Thuật toán marker trên hai tài khoản: bản chụp gồm state của P1, P2 và 10 đang bay trên kênh, tổng vẫn đúng 150.",
      source: "https://lamport.azurewebsites.net/pubs/chandy.pdf",
    },
  ],
  table: {
    head: ["Cách chụp", "Làm thế nào", "Giá phải trả"],
    rows: [
      {
        cells: ["Dừng cả hệ", "Ngừng xử lý, chụp mọi node, chạy tiếp.", "Throughput về 0 trong lúc chụp."],
        why: "Paper ABS mô tả cách đồng bộ của Naiad: dừng toàn bộ execution graph, chụp, rồi cho chạy tiếp; cách này ảnh hưởng lớn tới throughput (https://arxiv.org/abs/1506.08603).",
      },
      {
        cells: ["Chụp theo giờ đồng hồ", "Mọi node tự chụp lúc 12:00:00.", "Đồng hồ lệch nên bản chụp có thể mâu thuẫn."],
        why: "Paper Chandy–Lamport giả định process không chung đồng hồ hay bộ nhớ, nên không ghi state cùng lúc được (https://lamport.azurewebsites.net/pubs/chandy.pdf). Lệch đồng hồ: xem Clocks & Event Ordering.",
      },
      {
        cells: ["Marker (Chandy–Lamport)", "Marker đi theo message, mỗi process ghi state và message đang bay.", "Lưu thêm message trên kênh; cần kênh FIFO."],
        why: "Paper ABS xếp đây là cách phổ biến: chụp không đồng bộ, marker kích hoạt lưu state operator và state kênh, kèm upstream backup tốn chỗ (https://arxiv.org/abs/1506.08603).",
      },
      {
        cells: ["Barrier (ABS của Flink)", "Barrier chặn input đã nhận barrier, chỉ lưu state operator.", "Input nhanh phải chờ input chậm."],
        why: "Trên đồ thị không vòng, ABS chỉ lưu state operator; đồ thị có vòng thì log thêm record trên back-edge (https://arxiv.org/abs/1506.08603). Aligned và unaligned checkpoint: xem Apache Flink Deep Dive.",
      },
    ],
  },
  sections: [
    {
      title: "Thuật toán marker",
      intro: "Kênh một chiều, không mất message, giao đúng thứ tự gửi; độ trễ tuỳ ý nhưng hữu hạn.",
      flow: true,
      points: [
        {
          t: "**Khởi động** — một process tự ghi state của mình rồi gửi marker trên mọi kênh đi ra.",
          why: "Quy tắc gửi: sau khi ghi state, process gửi một marker trên mỗi kênh đi ra trước mọi message tiếp theo trên kênh đó (https://lamport.azurewebsites.net/pubs/chandy.pdf). Một hoặc nhiều process có thể cùng khởi động.",
        },
        {
          t: "**Nhận marker lần đầu** — process ghi state, ghi kênh vừa nhận là rỗng, rồi gửi marker đi tiếp.",
          why: "Kênh FIFO nên mọi message gửi trước marker đã tới trước marker, đã nằm trong state vừa ghi. Vì vậy kênh đó không còn message nào thuộc bản chụp.",
        },
        {
          t: "**Ghi message đang bay** — trên mỗi kênh vào khác, ghi message tới sau khi chụp và trước marker.",
          why: "Đây là quy tắc nhận khi process đã ghi state: state của kênh là chuỗi message nhận sau lúc ghi state và trước marker trên kênh đó (https://lamport.azurewebsites.net/pubs/chandy.pdf). Các message này người gửi đã gửi trước khi chụp, người nhận chưa xử lý trong bản chụp.",
        },
        {
          t: "**Kết thúc và gom** — mỗi kênh vào đã nhận marker thì process gửi state đã ghi về nơi gom.",
          why: "Đồ thị liên thông mạnh và ít nhất một process khởi động thì mọi process ghi state trong thời gian hữu hạn. Paper không định nghĩa bước gom, chỉ gợi ý mỗi process lan phần đã ghi trên mọi kênh đi ra (https://lamport.azurewebsites.net/pubs/chandy.pdf).",
        },
      ],
    },
    {
      title: "Snapshot nhất quán nghĩa là gì",
      points: [
        {
          t: "**Nhất quán**: không message nào được ghi là đã nhận mà chưa được ghi là đã gửi.",
          why: "Ví dụ trong paper: token ring chụp không khéo thì bản chụp thấy hai token hoặc không token nào, dù hệ thật luôn có đúng một (https://lamport.azurewebsites.net/pubs/chandy.pdf). Ranh giới thoả điều kiện này gọi là consistent cut.",
        },
        {
          t: "**Bản chụp có thể chưa từng xảy ra**, nhưng hệ đi tới được nó và đi tiếp tới trạng thái cuối.",
          why: "Paper chứng minh tồn tại một hoán vị của chuỗi sự kiện đi qua state lúc bắt đầu, bản chụp, rồi state lúc kết thúc (https://lamport.azurewebsites.net/pubs/chandy.pdf). Vì vậy phục hồi từ bản chụp cho một lịch sử hợp lệ.",
        },
        {
          t: "**Dùng để phát hiện stable property**: deadlock, đã kết thúc, mất token.",
          why: "Stable property đã đúng thì đúng mãi về sau, nên đúng trong bản chụp nghĩa là đúng ở trạng thái cuối (https://lamport.azurewebsites.net/pubs/chandy.pdf). Paper cũng nêu dùng cho checkpoint.",
        },
        {
          t: "**Phục hồi cần nguồn tua được**: dựng state từ bản chụp rồi đọc lại input từ vị trí đã chụp.",
          why: "Flink đặt lại state operator theo checkpoint và đọc lại luồng từ vị trí ghi trong checkpoint, nên nguồn như Kafka phải tua lại được (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi checkpoint của Flink thì nói gốc Chandy–Lamport: barrier là marker, kênh FIFO, chụp không dừng luồng.",
    "Nói rõ vì sao không chụp theo giờ: đồng hồ lệch làm bản chụp thấy message nhận mà chưa gửi.",
  ],
  cards: [
    [
      "Vì sao Chandy–Lamport cần kênh FIFO?",
      "Marker phải tách message trước bản chụp khỏi message sau; kênh đổi thứ tự thì message sau có thể vượt marker.",
    ],
    [
      "Snapshot gồm những gì ngoài state của process?",
      "State của mọi kênh: các message đã gửi trước khi người gửi chụp nhưng tới sau khi người nhận chụp.",
    ],
    [
      "Vì sao ABS của Flink không lưu message đang bay trên đồ thị không vòng?",
      "Barrier chặn input đã nhận barrier tới khi mọi input có barrier, nên không message nào thuộc kênh lúc chụp.",
    ],
  ],
});
