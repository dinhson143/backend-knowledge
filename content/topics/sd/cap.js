BK.topic({
  id: "cap",
  track: "sd",
  section: "sd-core",
  title: "CAP & Consistency Models",
  goal: "Chọn consistency hay availability cho từng phần dữ liệu khi có network partition",
  needs: ["replication"],
  tldr: {
    t: "Khi có **network partition** (mạng giữa các node bị đứt; luôn phải chấp nhận P), chọn **Consistency** (trả dữ liệu mới nhất) hoặc **Availability** (node nào còn sống cũng trả lời). Mặc định chọn **A**; chọn C cho chỗ sai dữ liệu là mất tiền: đặt vé, tồn kho, thanh toán.",
    why: "P không phải lựa chọn: trong hệ nhiều máy, mạng đứt chắc chắn xảy ra, nên câu hỏi thật chỉ còn C hay A lúc đứt mạng. A là mặc định vì đa số dữ liệu (feed, like, profile) cũ vài giây không hại ai; còn đặt vé hay tồn kho mà đọc dữ liệu cũ là bán trùng, thiệt hại tiền thật, nên phải chấp nhận từ chối request.",
  },
  story: {
    problem: "Mạng giữa các bản sao đứt, node nhận request không biết bản kia đã có ghi mới chưa.",
    idea: "Chọn trước cho từng loại dữ liệu: từ chối trả lời (C) hoặc trả bằng dữ liệu có thể cũ (A).",
    tradeoff: "Chọn C thì có lúc trả lỗi; chọn A thì user thấy dữ liệu cũ hoặc ghi xung đột phải merge.",
  },
  sections: [
    {
      title: "Khi mạng đứt thì chuyện gì xảy ra",
      intro: "Hệ phân tán giữ nhiều bản sao dữ liệu trên nhiều máy. CAP chỉ nói về một khoảnh khắc: lúc mạng giữa các bản sao bị đứt. Bốn bước dưới đây là cách khoảnh khắc đó diễn ra, và chỗ bạn phải chọn.",
      flow: true,
      points: [
        {
          t: "**Mạng giữa các bản sao đứt** — đây là network partition: hai nhóm node vẫn chạy nhưng không liên lạc được với nhau.",
          why: "Switch hỏng, GC pause dài hay mất kết nối giữa hai DC đều đủ gây ra việc này, và hệ không thể ngăn chúng xảy ra. Vì vậy hệ phân tán buộc phải chấp nhận P.",
        },
        {
          t: "**Một bên nhận ghi mới** — client ghi vào node ở một phía, nên bản sao ở phía kia chưa có dữ liệu đó.",
          why: "Ghi lan truyền giữa các bản sao bằng mạng. Mạng đứt thì ghi mới dừng ở phía nhận, và hai bản sao bắt đầu khác nhau.",
        },
        {
          t: "**Node ở phía kia nhận request đọc** — node này không biết bản sao kia đã có ghi mới hay chưa.",
          why: "Node chỉ thấy dữ liệu của mình và không có cách hỏi bên kia. Nó không thể phân biệt \"mình đang mới nhất\" với \"mình đang cũ\", nên phải chọn một cách xử lý.",
        },
        {
          t: "**Chọn C hoặc A** — từ chối trả lời để không trả dữ liệu cũ (Consistency), hoặc trả bằng dữ liệu mình có dù có thể cũ (Availability).",
          why: "Chọn C thì có lúc hệ trả lỗi hoặc treo; chọn A thì user có thể thấy dữ liệu cũ, hoặc hai bên ghi xung đột cần merge sau. Không có lựa chọn thứ ba trong lúc mạng còn đứt, nên thiết kế phải chọn trước cho từng loại dữ liệu.",
        },
      ],
    },
    {
      title: "Nguyên lý và mở rộng của CAP",
      points: [
        {
          t: "**Partition Tolerance** — hệ phân tán buộc phải chấp nhận mất kết nối mạng, nên lựa chọn thực tế là C hay A.",
          why: "Với hệ phân tán, bỏ P là không có thật: hệ \"CA\" chỉ tồn tại khi chạy trên một máy. Switch hỏng, GC pause dài hay mất kết nối giữa hai DC đều khiến node không liên lạc được nhau.",
        },
        {
          t: "+ Có thể chọn **khác nhau theo từng phần** của cùng một hệ thống: Ticketmaster dùng strong consistency khi đặt vé, và availability khi xem sự kiện.",
          why: "Tách hai luồng ra thì chỉ trả giá latency và availability ở đúng chỗ cần, vì cái giá của dữ liệu cũ khác nhau theo từng chức năng. Xem số ghế trễ vài giây là vô hại và cần chịu tải lớn, còn bước giữ ghế mà đọc cũ thì hai người mua trùng một ghế.",
        },
        {
          t: "+ **PACELC** mở rộng CAP: khi không có partition (Else) vẫn phải chọn giữa Latency và Consistency.",
          why: "Kể cả khi mạng bình thường vẫn có đánh đổi: muốn đọc luôn thấy bản mới thì mỗi lần ghi phải chờ replica xác nhận, tức thêm round-trip mạng. CAP chỉ nói lúc có sự cố; PACELC chỉ ra rằng phần lớn thời gian còn lại bạn vẫn đang đổi latency lấy consistency.",
        },
        {
          t: "+ **Linearizability** áp dụng cho một object và đòi đúng thứ tự thời gian thực. **Serializability** áp dụng cho transaction nhiều object và không ràng buộc thời gian thực.",
          why: "Serializable chỉ cần kết quả tương đương một thứ tự tuần tự nào đó, nên vẫn có thể đọc bản cũ. Strict serializable gộp cả hai (https://jepsen.io/consistency/models/strict-serializable).",
        },
      ],
    },
    {
      title: "Các mức consistency",
      intro: "Giữa hai cực strong và eventual còn các mức trung gian. Mỗi mức hứa một điều khác nhau cho người đọc, và rẻ hơn strong ở mức độ khác nhau.",
      as: "flow",
      table: {
        head: ["Consistency model", "Đảm bảo", "Ví dụ dùng"],
        rows: [
          {
            cells: [
              "Strong",
              "Mọi lần đọc thấy lần ghi mới nhất.",
              "Số dư, đặt chỗ, tồn kho.",
            ],
            why: "Không ai đọc được bản cũ, vì mọi lần ghi phải được leader hoặc quorum xác nhận trước khi trả về, và lần đọc cũng đi qua đó. Cái giá là latency cao hơn và mất availability khi không liên lạc đủ node. Đáng trả cho số dư hay ghế ngồi, vì đọc cũ ở đây là bán trùng.",
          },
          {
            cells: [
              "Causal",
              "Các thao tác có quan hệ nhân quả được thấy đúng thứ tự.",
              "Comment trả lời phải hiện sau comment gốc.",
            ],
            why: "Mức này tránh được cảnh thấy câu trả lời trước câu hỏi mà vẫn rẻ hơn strong. Hệ theo dõi quan hệ phụ thuộc (comment trả lời phụ thuộc comment gốc), replica chỉ hiện thao tác sau khi đã có đủ thao tác nó phụ thuộc; các thao tác không liên quan thì không cần chờ nhau.",
          },
          {
            cells: [
              "Read-your-writes",
              "User luôn thấy dữ liệu chính mình vừa ghi.",
              "Sửa profile xong thấy ngay.",
            ],
            why: "Người vừa sửa profile mà reload thấy dữ liệu cũ sẽ tưởng thao tác thất bại và sửa lại. Chỉ cần định tuyến đọc của chính user đó về primary (hoặc replica đã bắt kịp version vừa ghi) trong một khoảng ngắn; người khác vẫn đọc replica bình thường.",
          },
          {
            cells: [
              "Eventual",
              "Sau một lúc mọi replica hội tụ về cùng dữ liệu.",
              "Like count, feed, metrics.",
            ],
            why: "Ghi nhanh và hệ vẫn chạy khi mạng đứt, vì replica nhận ghi rồi lan truyền bất đồng bộ, không ai phải chờ ai. Like count lệch vài giây hay feed tạm thiếu một bài thì không ai nhận ra, nên đổi lấy latency thấp và availability cao là hời.",
          },
        ],
      },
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
