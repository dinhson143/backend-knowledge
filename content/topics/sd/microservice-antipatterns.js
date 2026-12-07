BK.topic({
  id: "microservice-antipatterns",
  track: "sd",
  section: "sd-core",
  title: "Microservices Anti-patterns",
  goal: "Nhận ra distributed monolith, chatty calls, shared database, nanoservice và chọn cách sửa",
  needs: ["service-decomposition", "service-data-ownership", "sync-vs-async-comm"],
  tldr: {
    t: "Năm anti-pattern hay gặp: **distributed monolith**, chatty calls, shared database, nanoservice và Death Star. Chung một gốc: service tách ra nhưng vẫn **coupling** chặt lúc thiết kế hoặc lúc chạy.",
    why: "Richardson chia coupling thành design-time (hai service phải đổi cùng nhau) và runtime (service này sập kéo service kia) (https://microservices.io/post/architecture/2023/03/28/microservice-architecture-essentials-loose-coupling.html). Mỗi anti-pattern dưới đây là một dạng của hai loại đó.",
  },
  story: {
    problem: "Tách monolith thành hai mươi service, nhưng mỗi tính năng vẫn sửa năm service và một service chậm làm cả hệ chậm.",
    idea: "Gọi tên anti-pattern qua dấu hiệu đo được, rồi sửa ranh giới thay vì thêm hạ tầng.",
    tradeoff: "Sửa ranh giới tốn công hơn thêm cache hay retry, và đôi khi nghĩa là gộp service lại.",
  },
  table: {
    head: ["Anti-pattern", "Dấu hiệu đo được", "Cách sửa"],
    rows: [
      {
        cells: ["Distributed monolith", "Nhiều service luôn deploy cùng nhau cho một thay đổi", "Vẽ lại ranh giới theo nghiệp vụ, hoặc gộp lại"],
        why: "Tên gọi phổ biến trong cộng đồng cho hệ chịu cái khó của phân tán mà mất deploy độc lập. Azure đặt tiêu chí ngược lại: không có phụ thuộc buộc hai service deploy cùng nhau (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Xem Service Decomposition.",
      },
      {
        cells: ["Chatty calls", "Một thao tác gọi cùng một service nhiều lần qua mạng", "Gộp thành ít request lớn hơn, hoặc gộp hai service"],
        why: "Azure: tách hai chức năng làm chúng gọi nhau quá nhiều là dấu hiệu chúng thuộc cùng service (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Chatty I/O cộng dồn overhead mỗi request thành latency cao, throughput thấp (https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/). Gom ở phía client: xem API Gateway, BFF & API Composition.",
      },
      {
        cells: ["Shared database", "Nhiều service đọc, ghi cùng bảng", "Giao mỗi bảng cho một service, chia sẻ qua API hoặc event"],
        why: "microservices.io nêu ba giá: đổi schema phải phối hợp mọi team, transaction dài của service này khoá bảng của service kia, và một DB không hợp mọi service (https://microservices.io/patterns/data/shared-database.html). Xem Database per Service & Data Ownership.",
      },
      {
        cells: ["Nanoservice", "Service nhỏ tới mức chưa đủ cho một team sở hữu", "Gộp theo bounded context; cắt thô trước, tách sau"],
        why: "Richardson gọi là \"More the merrier\": cố ý tạo kiến trúc rất mịn (https://microservices.io/microservices/general/2018/11/04/potholes-in-road-from-monolithic-hell.html). AWS: lời gọi trong process thành lời gọi mạng thêm latency, một tương tác trải qua nhiều service nên khó debug, nhiều thành phần tăng gánh vận hành (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel03-bp01.html). Chữ nanoservice là tên cộng đồng; dấu hiệu \"chưa đủ cho một team\" là suy luận từ tiêu chí mỗi service do một team nhỏ làm độc lập. Cân lực tách và gộp: xem Service Granularity: tách hay gộp.",
      },
      {
        cells: ["Death Star", "Đồ thị gọi dày đặc; một service lỗi làm nhiều luồng lỗi", "Bỏ chuỗi gọi sync dài, dùng event, thêm timeout và circuit breaker"],
        why: "AWS Well-Architected gọi là over-decomposition: service phụ thuộc nhau tới mức một service lỗi kéo sập các service khác, giòn như monolith mà vẫn trả đủ giá phân tán (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel03-bp01.html). Death Star là tên cộng đồng cho hình đồ thị gọi này. Cơ chế lỗi lan dây chuyền: xem Antipattern làm sập hệ thống.",
      },
    ],
  },
  points: [
    {
      t: "**Đếm service không đo thành công.** Lấy số service làm mục tiêu là một anti-pattern adoption riêng.",
      why: "Richardson gọi là \"Microservices as the goal\": đo thành công bằng số service đã viết (https://microservices.io/microservices/general/2018/11/04/potholes-in-road-from-monolithic-hell.html). Thước đo đúng là deploy độc lập và team tự chủ.",
    },
    {
      t: "**Sửa ranh giới trước, thêm hạ tầng sau.** Cache, retry, service mesh làm dịu triệu chứng nhưng giữ nguyên coupling.",
      why: "Chatty calls được cache vẫn để hai service đổi cùng nhau. Retry trên Death Star còn có thể nhân tải lên service đang yếu. Đây là suy luận từ hai loại coupling ở trên.",
    },
    {
      t: "**Gộp service là cách sửa hợp lệ**, không phải bước lùi.",
      why: "Azure cho phép NFR khiến gộp vài microservice thành một, và khuyên khi phân vân thì cắt thô trước (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Lực nào kéo gộp: xem Service Granularity: tách hay gộp.",
    },
    {
      t: "**Thư viện dùng chung chứa model domain** gây lockstep giống shared database, chỉ khác là ở tầng code.",
      why: "Mỗi lần đổi model, mọi service dùng thư viện phải build và deploy lại. Xem Shared Library hay Service riêng?",
    },
  ],
  sections: [
    {
      title: "Tìm dấu hiệu bằng dữ liệu có sẵn",
      intro: "Mỗi dòng là một nguồn dữ liệu và anti-pattern nó lộ ra; không cần công cụ mới.",
      table: {
        head: ["Nguồn dữ liệu", "Nhìn gì", "Lộ ra"],
        rows: [
          {
            cells: ["Lịch sử deploy", "Service nào hay deploy cùng ngày cho cùng ticket", "Distributed monolith"],
            why: "Cặp service luôn đi cùng nhau trong lịch sử deploy là lockstep change, dạng design-time coupling (https://microservices.io/post/architecture/2023/03/28/microservice-architecture-essentials-loose-coupling.html).",
          },
          {
            cells: ["Distributed trace", "Số span gọi cùng một service trong một request", "Chatty calls, Death Star"],
            why: "Azure khuyên xem trace của các request chậm nhất thay vì chỉ xem trung bình, vì vấn đề có thể tệ hơn nhiều khi có tải (https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/). Xem Distributed Tracing chuyên sâu.",
          },
          {
            cells: ["Quyền truy cập database", "Bao nhiêu service có credential vào cùng schema", "Shared database"],
            why: "Suy luận từ giá của shared database: mỗi credential của service khác trên schema của bạn là một người đọc phải phối hợp khi đổi schema.",
          },
          {
            cells: ["Bảng sở hữu service", "Service nào không có team chủ rõ ràng", "Nanoservice"],
            why: "Suy luận: service quá nhỏ hay bị nhiều team chung nhau hoặc không ai nhận, nên không ai chịu trách nhiệm khi nó hỏng.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Khi vẽ xong HLD nhiều service, tự hỏi: thay đổi phổ biến nhất chạm mấy service, và service nào sập thì luồng chính dừng?",
      why: "Câu đầu bắt design-time coupling, câu sau bắt runtime coupling; người phỏng vấn hay hỏi đúng hai câu này.",
    },
  ],
  cards: [
    [
      "Distributed monolith khác monolith ở đâu?",
      "Vẫn phải đổi và deploy cùng nhau như monolith, nhưng thêm latency mạng, lỗi từng phần và vận hành nhiều service.",
    ],
    [
      "Hai service gọi nhau chatty thì sửa thế nào?",
      "Gộp nhiều request nhỏ thành một request lớn hơn; nếu vẫn chatty thì hai phần đó thuộc cùng một service.",
    ],
    [
      "Vì sao shared database gây coupling cả lúc chạy?",
      "Transaction dài của một service giữ khoá trên bảng chung và chặn service khác.",
    ],
  ],
});
