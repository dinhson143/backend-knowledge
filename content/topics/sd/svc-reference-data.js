BK.topic({
  id: "svc-reference-data",
  track: "sd",
  section: "sd-core",
  title: "Reference Data giữa các service",
  goal: "Chọn cách service dùng chung reference data: gọi chủ, cache, bản sao từ event hay file",
  needs: ["service-data-ownership", "event-driven-architecture"],
  tldr: {
    t: "**Reference data** (dữ liệu tham chiếu): dữ liệu ít đổi mà nhiều service đọc, như mã quốc gia, tiền tệ, danh mục. Vẫn có **một service sở hữu**; service khác giữ bản sao chỉ đọc.",
    why: "Azure nêu reference information như thông tin sản phẩm và giá là loại dữ liệu ít đổi, hợp để cache và nạp lúc khởi động (https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching). Khi cần strong consistency, một service là nguồn sự thật; bản sao ở service khác chỉ eventually consistent (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
  },
  story: {
    problem: "Mười service tự nhập bảng mã quốc gia riêng; một nơi thêm mã mới, nơi khác từ chối đơn hàng hợp lệ.",
    idea: "Giao bảng cho một chủ, chủ phát thay đổi, mỗi service giữ bản sao chỉ đọc cạnh mình.",
    tradeoff: "Bản sao trễ so với chủ, nên service phải xử lý được mã mới mà mình chưa thấy.",
  },
  diagrams: [
    {
      src: "content/svg/svc-reference-data-replicas.svg",
      caption: "Catalog là chủ duy nhất của bảng danh mục: thay đổi đi qua event có version tới bản sao chỉ đọc, service mới nạp toàn bộ qua API, bản sao trễ phải chịu được mã chưa biết.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations",
    },
  ],
  table: {
    head: ["Cách dùng", "Độ mới", "Chủ chết thì", "Hợp khi"],
    rows: [
      {
        cells: ["Gọi API của chủ mỗi lần cần", "Luôn mới nhất", "Service gọi lỗi theo", "Ít service đọc, cần giá trị mới nhất"],
        why: "Mỗi lần đọc là một lời gọi mạng, nên latency và availability của chủ cộng vào service gọi. Xem Sync vs Async Communication.",
      },
      {
        cells: ["Cache in-process có TTL", "Trễ tối đa một TTL", "Chạy tiếp tới khi hết TTL", "Tập nhỏ, đọc rất nhiều"],
        why: "Cache in-memory trong process nhanh và hợp với lượng dữ liệu tĩnh vừa phải; TTL ngắn thì mất lợi ích, dài thì dữ liệu cũ (https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching). Thiết kế lớp cache chung: xem Distributed Cache.",
      },
      {
        cells: ["Bản sao dựng từ event", "Trễ bằng độ trễ event", "Chạy tiếp bằng bản sao", "Nhiều service đọc, cần chạy khi chủ chết"],
        why: "Đây là event-carried state transfer: consumer giữ bản sao nên không cần remote call và chịu được khi nguồn không sẵn sàng; giá là nhiều bản sao phải duy trì (https://martinfowler.com/articles/201701-event-driven.html).",
      },
      {
        cells: ["File đóng gói cùng bản deploy", "Đổi khi deploy lại", "Không phụ thuộc lúc chạy", "Gần như không bao giờ đổi"],
        why: "Đây là suy luận: dữ liệu nằm trong artifact nên không có lời gọi nào lúc chạy, nhưng mỗi lần đổi giá trị phải build và deploy lại mọi service dùng nó.",
      },
      {
        cells: ["Đọc thẳng database của chủ", "Luôn mới nhất", "Service đọc lỗi theo", "Không nên dùng"],
        why: "Hai service không nên chung data store; đổi schema thì phải phối hợp với mọi service đọc nó (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
      },
    ],
  },
  sections: [
    {
      title: "Một giá trị mới đi từ chủ tới bản sao",
      flow: true,
      points: [
        {
          t: "**Chủ ghi giá trị mới** vào bảng của mình và tăng version.",
          why: "Chỉ chủ được ghi nên chỉ một chỗ phải cập nhật. Mười service tự nhập bảng riêng thì các bản lệch nhau dần (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
        },
        {
          t: "**Chủ phát event** mang đủ giá trị mới và version.",
          why: "Event mang đủ giá trị thì consumer không phải gọi ngược lại chủ. Azure khuyên service phát event khi model công khai của nó đổi (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
        },
        {
          t: "**Service khác cập nhật bản sao chỉ đọc**, bỏ event có version cũ hơn bản đang giữ.",
          why: "Event có thể đến muộn hoặc lệch thứ tự; so version giữ bản sao không bị lùi về giá trị cũ.",
        },
        {
          t: "**Service mới nạp toàn bộ** qua API của chủ, rồi mới theo dõi event.",
          why: "Chỉ có event thì service mới không có lịch sử để dựng bản sao. Seed cache lớn cùng lúc dồn tải đột ngột lên nguồn (https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching).",
        },
        {
          t: "**Bản sao trễ gặp mã chưa biết** thì xử lý theo nghiệp vụ, không từ chối ngay.",
          why: "Bản sao chỉ eventually consistent với chủ, nên luôn có khoảng chủ đã thêm mã mà bản sao chưa thấy. Gọi chủ khi gặp mã lạ là một cách; chọn cách nào là quyết định nghiệp vụ.",
        },
      ],
    },
    {
      title: "Luật cho service sở hữu",
      points: [
        {
          t: "**Không xoá, không dùng lại mã** — đánh dấu ngừng dùng thay vì xoá.",
          why: "Service khác đã lưu mã đó làm khoá tham chiếu, nên xoá hay đổi nghĩa mã làm dữ liệu cũ trỏ sai; đây là suy luận. Xem Database per Service & Data Ownership, phần khoá ngoại.",
        },
        {
          t: "**Phát event khi đổi**, mang đủ giá trị mới và version.",
          why: "Azure khuyên service phát event khi model công khai của nó đổi và publish schema cho event (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations). Version giúp consumer bỏ event đến muộn; xem Event-Driven Architecture.",
        },
        {
          t: "**Có lối nạp toàn bộ** cho service mới hoặc khi bản sao hỏng.",
          why: "Azure gọi việc nạp trước cache lúc khởi động là seeding, nhưng cảnh báo seed cache lớn dồn tải đột ngột lên nguồn (https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching). Chỉ event thì service mới không có lịch sử để dựng bản sao.",
        },
        {
          t: "**Giá trị đổi theo ngày** (thuế suất, tỷ giá) thì lưu kèm ngày hiệu lực.",
          why: "Đây là suy luận: đơn hàng cũ phải tính theo giá trị lúc đặt, nên bản sao chỉ giữ giá trị hiện tại là không đủ.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Mỗi service tự nhập một bản** — không có chủ, các bản lệch nhau dần.",
          why: "Mô hình truyền thống giữ một sự thật ở một nơi nên chỉ cập nhật một chỗ; nhiều bản thì phải tính cách lan cập nhật giữa service (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
        },
        {
          t: "**Đóng gói dữ liệu còn hay đổi** vào shared library — đổi một giá trị phải build lại mọi service.",
          why: "Thư viện chạy trong process nên bản sửa chỉ có hiệu lực khi từng service build lại. Chỉ đóng gói khi dữ liệu gần như không đổi; xem Shared Library hay Service riêng?.",
        },
        {
          t: "**Không xử lý mã chưa biết** — bản sao trễ nên từ chối mã chủ vừa thêm.",
          why: "Bản sao chỉ eventually consistent với chủ (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations). Cách xử lý như gọi chủ khi gặp mã lạ là suy luận, chọn theo nghiệp vụ.",
        },
        {
          t: "**Cache riêng mỗi instance lệch nhau** — cùng câu hỏi, hai instance trả hai kết quả.",
          why: "Cache là ảnh chụp dữ liệu tại một thời điểm, nên các instance có thể giữ phiên bản khác nhau (https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching).",
        },
      ],
    },
  ],
  tips: [
    "Gặp bảng dùng chung như danh mục, tiền tệ, nói rõ service nào sở hữu và service khác giữ bản sao bằng cách nào.",
  ],
  cards: [
    [
      "Reference data ít đổi có cần service sở hữu không?",
      "Có. Không có chủ thì mỗi service giữ một bản và lệch dần; chủ là nơi duy nhất được ghi.",
    ],
    [
      "Khi nào không nên đóng reference data vào bản deploy?",
      "Khi dữ liệu còn đổi: mỗi lần đổi phải build và deploy lại mọi service dùng nó.",
    ],
    [
      "Bản sao dựng từ event hơn gọi API chủ ở đâu?",
      "Không có lời gọi mạng khi đọc và vẫn chạy khi chủ chết; đổi lại dữ liệu trễ và có nhiều bản sao.",
    ],
  ],
});
