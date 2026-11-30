BK.topic({
  id: "cap",
  track: "sd",
  section: "sd-core",
  title: "CAP & Consistency Models",
  goal: "Chọn consistency hay availability cho từng phần dữ liệu khi có network partition",
  needs: ["replication"],
  tldr: {
    t: "Khi mạng đứt (**network partition**), hệ chọn **C** (trả dữ liệu mới nhất) hoặc **A** (luôn trả lời). Mặc định chọn A; chỉ chọn C ở chỗ sai dữ liệu là mất tiền.",
    why: "P không phải lựa chọn: hệ nhiều máy chắc chắn có lúc mạng đứt, nên câu hỏi thật chỉ là C hay A. A là mặc định vì feed, like, profile cũ vài giây không hại ai. Đặt vé, tồn kho, thanh toán mà đọc cũ là bán trùng, mất tiền thật, nên chấp nhận từ chối request.",
  },
  story: {
    problem: "Mạng giữa các bản sao đứt, node nhận request không biết bản kia đã có ghi mới chưa.",
    idea: "Chọn trước cho từng loại dữ liệu: từ chối trả lời (C) hoặc trả bằng dữ liệu có thể cũ (A).",
    tradeoff: "Chọn C thì có lúc trả lỗi; chọn A thì user thấy dữ liệu cũ hoặc ghi xung đột phải merge.",
  },
  sections: [
    {
      title: "Khi mạng đứt thì chuyện gì xảy ra",
      intro: "CAP chỉ xét lúc mạng giữa các bản sao đứt. Bốn bước sau là diễn biến đó.",
      flow: true,
      points: [
        {
          t: "**Mạng đứt** — hai nhóm node vẫn chạy nhưng không liên lạc được với nhau (network partition).",
          why: "Switch hỏng, GC pause dài hay mất kết nối giữa hai DC đều đủ gây ra việc này, và hệ không ngăn được chúng.",
        },
        {
          t: "**Một bên nhận ghi mới** — client ghi vào node ở một phía; bản sao phía kia chưa có dữ liệu đó.",
          why: "Ghi lan truyền giữa các bản sao bằng mạng. Mạng đứt thì ghi mới dừng ở phía nhận, và hai bản sao bắt đầu khác nhau.",
        },
        {
          t: "**Phía kia nhận request đọc** — node này không biết bản sao kia đã có ghi mới hay chưa.",
          why: "Node chỉ thấy dữ liệu của mình và không có cách hỏi bên kia. Nó không phân biệt được \"mình đang mới nhất\" với \"mình đang cũ\", nên phải chọn một cách xử lý.",
        },
        {
          t: "**Chọn C hoặc A** — từ chối để khỏi trả dữ liệu cũ (C), hoặc trả dữ liệu có thể cũ (A).",
          why: "Chọn C thì có lúc hệ trả lỗi hoặc treo; chọn A thì user có thể thấy dữ liệu cũ, hoặc hai bên ghi xung đột cần merge sau. Không có lựa chọn thứ ba khi mạng còn đứt, nên thiết kế phải chọn trước cho từng loại dữ liệu.",
        },
      ],
    },
    {
      title: "Nguyên lý và mở rộng của CAP",
      points: [
        {
          t: "**Partition Tolerance** — hệ phân tán luôn phải chấp nhận mạng đứt, nên lựa chọn thật chỉ là C hay A.",
          why: "Bỏ P là không có thật: hệ \"CA\" chỉ tồn tại khi chạy trên một máy.",
        },
        {
          t: "+ **Chọn theo từng phần** — cùng một hệ thống có thể chọn C cho phần này và A cho phần kia.",
          why: "Ticketmaster dùng strong consistency khi đặt vé và availability khi xem sự kiện. Tách hai luồng thì chỉ trả giá latency và availability ở đúng chỗ cần, vì cái giá của dữ liệu cũ khác nhau theo chức năng. Số ghế trễ vài giây là vô hại; bước giữ ghế mà đọc cũ thì hai người mua trùng một ghế.",
        },
        {
          t: "+ **PACELC** — mở rộng CAP: khi không có partition (Else), vẫn phải chọn giữa Latency và Consistency.",
          why: "Muốn đọc luôn thấy bản mới thì mỗi lần ghi phải chờ replica xác nhận, tức thêm round-trip mạng. CAP chỉ nói lúc có sự cố; PACELC chỉ ra rằng phần lớn thời gian còn lại bạn vẫn đang đổi latency lấy consistency.",
        },
        {
          t: "+ **Linearizability** — áp dụng cho một object và đòi đúng thứ tự thời gian thực.",
          why: "Mọi lần đọc thấy lần ghi gần nhất theo thời gian thật, như thể chỉ có một bản dữ liệu.",
        },
        {
          t: "+ **Serializability** — áp dụng cho transaction nhiều object và không ràng buộc thời gian thực.",
          why: "Serializable chỉ cần kết quả tương đương một thứ tự tuần tự nào đó, nên vẫn có thể đọc bản cũ. Strict serializable gộp cả hai (https://jepsen.io/consistency/models/strict-serializable).",
        },
      ],
    },
    {
      title: "Các mức consistency",
      table: {
        head: ["Consistency model", "Đảm bảo", "Ví dụ dùng"],
        rows: [
          {
            cells: [
              "Strong",
              "Mọi lần đọc thấy lần ghi mới nhất.",
              "Số dư, đặt chỗ, tồn kho.",
            ],
            why: "Mọi lần ghi phải được leader hoặc quorum xác nhận trước khi trả về, và lần đọc cũng đi qua đó, nên không ai đọc được bản cũ. Cái giá là latency cao hơn và mất availability khi không liên lạc đủ node. Đáng trả cho số dư hay ghế ngồi, vì đọc cũ ở đây là bán trùng.",
          },
          {
            cells: [
              "Causal",
              "Thao tác có quan hệ nhân quả được thấy đúng thứ tự.",
              "Comment trả lời hiện sau comment gốc.",
            ],
            why: "Hệ theo dõi quan hệ phụ thuộc: replica chỉ hiện thao tác sau khi có đủ thao tác nó phụ thuộc. Thao tác không liên quan thì không chờ nhau, nên mức này rẻ hơn strong mà vẫn tránh cảnh thấy câu trả lời trước câu hỏi.",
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
            why: "Replica nhận ghi rồi lan truyền bất đồng bộ, không ai phải chờ ai, nên ghi nhanh và hệ vẫn chạy khi mạng đứt. Like count lệch vài giây hay feed tạm thiếu một bài thì không ai nhận ra, nên đổi lấy latency thấp và availability cao là hời.",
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
