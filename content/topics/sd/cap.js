BK.topic({
  id: "cap",
  track: "sd",
  section: "sd-core",
  title: "CAP & Consistency Models",
  goal: "Chọn consistency hay availability cho từng phần dữ liệu khi có network partition",
  needs: ["sharding"],
  tldr: {
    t: "Khi **network partition**, chọn Consistency (trả dữ liệu mới nhất) hoặc Availability (node nào cũng trả lời). Mặc định chọn **A**; chọn **C** khi sai là mất tiền.",
    why: "Mạng đứt chắc chắn xảy ra, nên P bắt buộc. Feed cũ vài giây không hại ai, còn đặt vé đọc cũ là bán trùng.",
  },
  story: {
    problem: "Mạng giữa các bản sao đứt, node nhận request không biết bản kia đã có ghi mới chưa.",
    idea: "Chọn trước cho từng loại dữ liệu: từ chối trả lời (C) hoặc trả bằng dữ liệu có thể cũ (A).",
    tradeoff: "Chọn C thì có lúc trả lỗi; chọn A thì user thấy dữ liệu cũ hoặc ghi xung đột phải merge.",
  },
  table: {
    head: ["Consistency model", "Đảm bảo", "Ví dụ dùng"],
    rows: [
      {
        cells: ["Strong", "Mọi lần đọc thấy lần ghi mới nhất", "Số dư, đặt chỗ, tồn kho"],
        why: "Mọi lần ghi và đọc đi qua leader hoặc quorum. Giá là latency cao hơn và mất availability khi thiếu node.",
      },
      {
        cells: ["Causal", "Thao tác nhân quả thấy đúng thứ tự", "Trả lời hiện sau comment gốc"],
        why: "Replica chỉ hiện thao tác khi đã có đủ thao tác nó phụ thuộc. Thao tác không liên quan thì khỏi chờ nhau, nên rẻ hơn strong.",
      },
      {
        cells: ["Read-your-writes", "User thấy ngay thứ mình vừa ghi", "Sửa profile xong thấy ngay"],
        why: "Định tuyến đọc của chính user đó về primary trong một khoảng ngắn. Người khác vẫn đọc replica.",
      },
      {
        cells: ["Eventual", "Sau một lúc mọi replica hội tụ", "Like count, feed, metrics"],
        why: "Replica nhận ghi rồi lan truyền bất đồng bộ, nên ghi nhanh và vẫn chạy khi mạng đứt.",
      },
    ],
  },
  points: [
    {
      t: "**Partition Tolerance** — hệ phân tán buộc phải chịu mất kết nối, nên lựa chọn thật là C hay A.",
      why: "Hệ “CA” chỉ có trên một máy. Switch hỏng, GC pause dài, đứt link giữa hai DC đều không ngăn được.",
    },
    {
      t: "+ Chọn **khác nhau theo từng phần**: Ticketmaster strong consistency khi đặt vé, availability khi xem sự kiện.",
      why: "Xem số ghế trễ vài giây là vô hại và cần chịu tải lớn. Giữ ghế mà đọc cũ thì hai người mua trùng một ghế.",
    },
    {
      t: "+ **PACELC** — khi không có partition (Else) vẫn phải chọn giữa Latency và Consistency.",
      why: "Muốn đọc luôn mới thì mỗi lần ghi phải chờ replica xác nhận, thêm round-trip mạng.",
    },
    {
      t: "+ **Linearizability**: một object, đúng thứ tự thời gian thực. **Serializability**: transaction nhiều object, không ràng buộc thời gian thực.",
      why: "Serializable chỉ cần tương đương một thứ tự tuần tự nào đó, nên vẫn có thể đọc bản cũ. Strict serializable gộp cả hai (https://jepsen.io/consistency/models/strict-serializable).",
    },
  ],
  diagrams: [
    {
      src: "content/svg/cap-pacelc.svg",
      caption: "Có partition thì chọn A hay C; còn lại, tức gần như mọi lúc, chọn Latency hay Consistency.",
      source: "https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf",
    },
  ],
  cards: [
    [
      "Vì sao thực tế chỉ chọn giữa C và A?",
      "Partition chắc chắn xảy ra nên P bắt buộc. Lúc đó phải chọn trả lỗi (C) hay trả dữ liệu có thể cũ (A).",
    ],
    [
      "Read-your-writes là gì?",
      "User luôn đọc được thay đổi của chính mình, ví dụ đọc từ primary vài giây sau khi ghi; người khác có thể thấy trễ.",
    ],
  ],
});
