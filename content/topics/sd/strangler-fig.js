BK.topic({
  id: "strangler-fig",
  track: "sd",
  section: "sd-core",
  title: "Strangler Fig & Anti-Corruption Layer",
  goal: "Chuyển dần monolith sang service qua facade và giữ model mới sạch bằng lớp dịch",
  needs: ["service-decomposition", "lb-gateway-cdn"],
  tldr: {
    t: "Strangler fig: đặt **facade** trước monolith, chuyển dần từng route sang service mới rồi bỏ hệ cũ. **Anti-corruption layer** dịch giữa hai model để model mới không nhiễm model cũ.",
    why: "Thay toàn bộ một lần thường thất bại; chuyển từng phần cho giá trị sớm và học dần. Nguồn: https://martinfowler.com/bliki/StranglerFigApplication.html.",
  },
  story: {
    problem: "Monolith mười năm tuổi vẫn chạy doanh thu, viết lại từ đầu thì phải đóng băng tính năng hàng năm.",
    idea: "Proxy chắn mọi request; từng phần chức năng được viết lại rồi chuyển route, client không biết gì.",
    tradeoff: "Phải nuôi kiến trúc tạm: facade, đồng bộ dữ liệu hai chiều, lớp dịch, rồi tốn công gỡ chúng.",
  },
  diagrams: [
    {
      src: "content/svg/strangler-fig-stages.svg",
      caption: "Bốn giai đoạn: facade chắn request, chuyển dần route sang hệ mới, tắt hệ cũ, rồi gỡ facade để client gọi thẳng hệ mới.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig",
    },
  ],
  sections: [
    {
      title: "Bốn giai đoạn chuyển hệ",
      intro: "Bốn giai đoạn nối tiếp: facade đứng trước, chuyển dần route, tắt hệ cũ, gỡ facade.",
      flow: true,
      as: "flow",
      table: {
        head: ["Giai đoạn", "Facade route", "Việc chính"],
        rows: [
          {
            cells: ["Đặt facade", "Gần hết về hệ cũ", "Chắn request, chưa đổi hành vi"],
            why: "Facade (proxy) đứng giữa client, hệ cũ và hệ mới (https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig).",
          },
          {
            cells: ["Chuyển dần", "Ngày càng nhiều sang hệ mới", "Viết lại từng chức năng"],
            why: "Mỗi vòng chuyển một phần nhỏ nên lỗi chỉ ảnh hưởng phần đó và rollback được bằng đổi route.",
          },
          {
            cells: ["Bỏ hệ cũ", "Toàn bộ sang hệ mới", "Tắt monolith khi hết phụ thuộc"],
            why: "Chỉ tắt khi không còn route hay dữ liệu nào phụ thuộc vào hệ cũ.",
          },
          {
            cells: ["Gỡ facade", "Client gọi thẳng hệ mới", "Gỡ facade, hoặc giữ cho client cũ"],
            why: "Azure: có thể giữ facade làm adapter cho client cũ trong lúc nâng cấp client mới.",
          },
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Chức năng mới ở service mới** — chứng minh giá trị cho doanh nghiệp mà không phải gỡ code cũ.",
          why: "Richardson tách hai loại service trong strangler: chức năng trích ra và tính năng mới (https://microservices.io/patterns/refactoring/strangler-application.html).",
        },
        {
          t: "**Dữ liệu dùng chung** — service mới dùng DB cũ trước, rồi tách DB riêng.",
          why: "Tách DB theo thứ tự: ETL nạp, CDC đồng bộ, kiểm khớp, cutover. Rollback được tới khi xoá bảng cũ; xoá là bước cuối có chủ đích. Chi tiết CDC ở `outbox-cdc`.",
        },
        {
          t: "**Anti-corruption layer** — lớp ở ranh giới hai hệ, chỉ dịch model, không chứa business rule.",
          why: "Lớp này là component trong app hoặc service riêng, dịch model và giao thức theo hai chiều (https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer). Thêm luật nghiệp vụ vào đó là tạo monolith thứ hai.",
        },
        {
          t: "**Gọi hai chiều** — hệ mới gọi phần chưa chuyển, hệ cũ gọi phần đã chuyển, cả hai qua lớp dịch.",
          why: "Không có lớp dịch thì hệ mới bị ép theo quy ước cũ hoặc component vỡ.",
        },
        {
          t: "**Tránh SPOF ở facade** — nhân bản facade và lớp dịch, đo latency, theo dõi lỗi dịch bằng correlation ID.",
          why: "Mọi request đi qua chúng, nên chúng chết là cả hệ chết, và chúng không được thành bottleneck.",
        },
        "**Khi không hợp** — không chắn được request, không sửa được hệ cũ, hệ nhỏ hoặc phải bỏ hệ cũ gấp.",
      ],
    },
  ],
  tips: [
    "Kể theo thứ tự: facade trước, chức năng mới ra service, tách từng domain kèm DB, gỡ facade cuối cùng.",
    "Nói rõ chiến lược rollback cho từng bước: đổi route lại, hoặc giữ bảng cũ tới khi kiểm khớp xong.",
  ],
  cards: [
    [
      "Migrate monolith mười năm tuổi không dừng hệ thống thế nào?",
      "Facade chắn request, chuyển từng chức năng sang service mới, đổi route dần, tắt monolith khi hết phụ thuộc.",
    ],
    [
      "Dữ liệu dùng chung lúc chuyển xử lý ra sao?",
      "Đọc ghi DB cũ trước; sau đó tách DB riêng, ETL nạp ban đầu, CDC đồng bộ, kiểm khớp rồi cutover.",
    ],
    [
      "Anti-corruption layer đặt ở đâu, chứa gì?",
      "Ở ranh giới hệ mới và hệ cũ, trong app hoặc service riêng. Chỉ chứa logic dịch model, không business rule.",
    ],
  ],
});
