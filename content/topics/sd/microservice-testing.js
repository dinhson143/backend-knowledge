BK.topic({
  id: "microservice-testing",
  track: "sd",
  section: "sd-core",
  title: "Component Test & Stub cho Microservices",
  goal: "Test một service độc lập bằng stub cho service khác và chọn môi trường test cho từng tầng",
  needs: ["contract-testing", "hexagonal-testing"],
  tldr: {
    t: "Test từng service **độc lập**: **component test** chạy cả service, thay service khác bằng **stub** qua mạng. Contract test giữ stub đúng; E2E chỉ còn vài smoke test.",
    why: "Service component test là bộ test kiểm một service riêng lẻ, dùng test double cho mọi service nó gọi; nhanh, ổn định, rẻ hơn E2E (https://microservices.io/patterns/testing/service-component-test.html). Đổi lại test có thể xanh mà production vẫn hỏng, nên cần contract test.",
  },
  story: {
    problem: "Muốn test Order thì phải bật Inventory, Payment, User cùng đúng phiên bản; một service hỏng là cả bộ test đỏ.",
    idea: "Bật riêng Order với database thật, còn Inventory và Payment là stub HTTP trả response đã định sẵn.",
    tradeoff: "Stub chỉ đúng khi khớp service thật; phải có contract test, và vài lỗi chỉ lộ khi chạy chung.",
  },
  diagrams: [
    {
      src: "content/svg/microservice-testing-component.svg",
      caption: "Component test cho Order: database và broker thật trong container, Inventory và Payment là stub WireMock, test gọi API rồi kiểm response, dữ liệu, event và request gửi tới stub.",
      source: "https://testcontainers.com/guides/introducing-testcontainers/",
    },
  ],
  table: {
    head: ["Tầng", "Phạm vi", "Service khác là gì", "Bắt lỗi gì"],
    rows: [
      ["Unit", "Một hàm hoặc một class", "Không liên quan", "Logic nghiệp vụ, nhánh lỗi"],
      {
        cells: ["Narrow integration", "Riêng code gọi sang service khác", "Stub HTTP trong test", "Map request, parse response, xử lý timeout"],
        why: "Martin Fowler: narrow integration test chỉ chạy phần code nói chuyện với service khác, dùng test double, nhỏ nên chạy nhanh và đặt sớm trong pipeline (https://martinfowler.com/bliki/IntegrationTest.html).",
      },
      {
        cells: ["Component", "Cả service, gọi qua API như client", "Stub qua mạng; database, broker thật", "Wiring, config, luồng nghiệp vụ trọn vẹn"],
        why: "Component test giới hạn phạm vi vào một phần hệ thống và dùng test double để cô lập phần còn lại (https://martinfowler.com/bliki/ComponentTest.html). Tầng bên trong service: xem Test theo kiến trúc Hexagonal.",
      },
      {
        cells: ["Contract", "Một cặp consumer, provider", "Provider thật xác minh kỳ vọng", "Stub lệch với service thật"],
        why: "Fowler khuyên ghép narrow integration test với contract test để chắc test double khớp service thật. Xem Contract Testing.",
      },
      {
        cells: ["E2E (broad)", "Nhiều service thật cùng chạy", "Bản thật trong môi trường chung", "Lỗi chỉ lộ khi ghép, cấu hình mạng"],
        why: "Broad integration test cần bản live của mọi service, tức môi trường test lớn và truy cập mạng. Fowler khuyên chỉ giữ chúng làm smoke test cho vài luồng (https://martinfowler.com/bliki/IntegrationTest.html).",
      },
    ],
  },
  sections: [
    {
      title: "Một component test cho Order",
      intro: "Các bước chạy theo thứ tự trong một lần test; bước sau dùng hạ tầng bước trước dựng.",
      flow: true,
      points: [
        {
          t: "**Dựng hạ tầng thật** — database và broker chạy bằng Testcontainers.",
          why: "Testcontainers bật service thật trong Docker trước khi test chạy, rồi xoá container dù test đạt hay trượt (https://testcontainers.com/guides/introducing-testcontainers/). Database in-memory có thể thiếu tính năng của database production.",
        },
        {
          t: "**Dựng stub cho Inventory, Payment** — server HTTP trả response định sẵn theo request.",
          why: "WireMock khai báo stub bằng code hoặc file JSON trong thư mục `mappings`; stub không đặt priority thì mặc định là 5 và số nhỏ thắng (https://wiremock.org/docs/stubbing/).",
        },
        {
          t: "**Khởi động Order** với config trỏ vào stub và container.",
          why: "Service đọc địa chỉ phụ thuộc từ biến môi trường nên test chỉ đổi config, không đổi code. Xem Twelve-Factor & Externalized Config.",
        },
        {
          t: "**Gọi API của Order** như một client thật.",
          why: "Đi qua controller, serialization, middleware thật nên bắt được lỗi wiring mà unit test bỏ sót.",
        },
        {
          t: "**Kiểm kết quả** — response, bản ghi trong database, event phát ra, request đã gửi tới stub.",
          why: "Kiểm request gửi tới stub cho biết Order gọi đúng endpoint với đúng dữ liệu. Kiểm event cho biết consumer phía sau sẽ nhận gì.",
        },
      ],
    },
    {
      title: "Stub cả lỗi mạng, không chỉ ca thành công",
      intro: "Stub tốt giả lập được lỗi của service khác; WireMock dựng sẵn bốn nhóm lỗi mạng.",
      table: {
        head: ["Lỗi giả lập", "Cấu hình WireMock", "Kiểm điều gì ở service"],
        rows: [
          {
            cells: ["Phản hồi chậm", "`fixedDelayMilliseconds`", "Timeout có cắt đúng hạn"],
            why: "Đặt 2000 thì response bị giữ hai giây (https://wiremock.org/docs/simulating-faults/). Timeout và retry: xem Timeout, Retry & Circuit Breaker.",
          },
          {
            cells: ["Mạng chậm giữa chừng", "`chunkedDribbleDelay`", "Read timeout khi body về nhỏ giọt"],
            why: "Body được chia thành `numberOfChunks` phần, gửi rải trong `totalDuration` (https://wiremock.org/docs/simulating-faults/).",
          },
          {
            cells: ["Kết nối bị reset", "`CONNECTION_RESET_BY_PEER`", "Retry và circuit breaker có bật"],
            why: "Đóng kết nối với `SO_LINGER` bằng 0; tài liệu ghi chạy trên *nix, có thể treo trên Windows.",
          },
          {
            cells: ["Response hỏng", "`MALFORMED_RESPONSE_CHUNK`, `RANDOM_DATA_THEN_CLOSE`, `EMPTY_RESPONSE`", "Lỗi parse không làm sập request"],
            why: "Ba kiểu: trả status thành công rồi dữ liệu hỏng, trả rác rồi đóng, hoặc không trả gì (https://wiremock.org/docs/simulating-faults/).",
          },
        ],
      },
    },
    {
      title: "Chọn môi trường test",
      intro: "Ba cách đặt service khác khi cần chạy chung; chọn theo tầng test và số team.",
      table: {
        head: ["Môi trường", "Ưu", "Nhược", "Hợp với"],
        rows: [
          {
            cells: ["Máy dev hoặc CI, phụ thuộc là stub", "Nhanh, không chờ ai", "Không bắt lỗi khi ghép thật", "Narrow integration, component test"],
            why: "Đây là tầng chạy trên mọi commit vì không phụ thuộc service khác đang sống hay không.",
          },
          {
            cells: ["Staging dùng chung", "Giống production nhất", "Một team deploy bản hỏng là mọi team đỏ", "Vài smoke test trước release"],
            why: "Nhận xét về tranh chấp môi trường chung là suy luận từ việc nhiều team cùng deploy vào đó; contract test giảm số lần phải dùng nó.",
          },
          {
            cells: ["Môi trường tạm theo pull request", "Cô lập từng thay đổi", "Tốn tài nguyên, dựng chậm", "Review thay đổi chạm nhiều service"],
            why: "Namespace của Kubernetes cô lập nhóm tài nguyên trong một cluster (https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/). Pull Request generator của Argo CD tạo Application cho từng PR mở và gỡ khi PR hết khớp điều kiện (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators-Pull-Request/).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Stub tự viết lệch service thật** — test xanh, production lỗi vì field đã đổi tên.",
          why: "Stub ghi giả định của consumer; không ai xác minh thì giả định cũ vẫn xanh mãi. Contract test buộc provider kiểm giả định đó.",
        },
        {
          t: "**Dồn mọi thứ vào E2E** — bộ test chậm, flaky, đỏ mà không biết service nào gây.",
          why: "Fowler: nếu chỉ có broad integration test, chuyển sang kiểu narrow sẽ nhanh, dễ và bền hơn. Lỗi do thời gian và dữ liệu dùng chung: xem Test flaky: tìm gốc và xử lý.",
        },
        {
          t: "**Test phụ thuộc dữ liệu có sẵn** trong môi trường chung.",
          why: "Test khác hoặc người khác sửa dữ liệu đó là test đỏ ngẫu nhiên. Mỗi test tự tạo dữ liệu với id riêng thì chạy song song được.",
        },
        {
          t: "**Chỉ test response, bỏ qua event** — consumer phía sau nhận event sai mà không test nào đỏ.",
          why: "Component test nên đọc event từ broker thật trong container. Hình dạng event giữa hai service: message pact trong Contract Testing.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi test microservices thế nào: kể tầng, nói service khác là stub ở tầng nào, contract test giữ stub đúng.",
  ],
  cards: [
    [
      "Component test khác E2E test ở đâu?",
      "Component test chạy một service thật, service khác là stub. E2E chạy nhiều service thật cùng lúc trong môi trường chung.",
    ],
    [
      "Stub làm test xanh sai khi nào, chặn bằng gì?",
      "Khi service thật đã đổi mà stub chưa đổi. Chặn bằng contract test: provider xác minh đúng kỳ vọng của consumer.",
    ],
    [
      "Kiểm service xử lý timeout của Payment thế nào?",
      "Stub Payment trả chậm hơn timeout, ví dụ `fixedDelayMilliseconds`, rồi kiểm service cắt đúng hạn và trả lỗi hoặc fallback.",
    ],
  ],
});
