BK.topic({
  id: "contract-testing",
  track: "sd",
  section: "sd-core",
  title: "Contract Testing",
  goal: "Đổi API mà không phá service khác bằng consumer-driven contract thay cho E2E test",
  needs: ["api-design", "code-testing-fundamentals"],
  tldr: {
    t: "**Contract testing** (kiểm thử hợp đồng API) kiểm từng service riêng lẻ: message gửi và nhận phải khớp thoả thuận chung. **Consumer-driven**: consumer viết kỳ vọng, provider chạy để xác minh.",
    why: "E2E test bật nhiều service thì \"difficult, slow, brittle, and expensive\". Nguồn: https://microservices.io/patterns/testing/service-integration-contract-test.html.",
  },
  story: {
    problem: "Ba mươi service, môi trường E2E chung luôn có một service hỏng; test đỏ mà không ai biết do đâu.",
    idea: "Mỗi consumer ghi lại đúng request nó gửi và phần response nó dùng; provider kiểm mình còn đáp ứng.",
    tradeoff: "Phải duy trì contract và broker; test xanh vẫn chưa chứng minh cả hệ chạy đúng ở production.",
  },
  diagrams: [
    {
      src: "content/svg/contract-testing-pact-flow.svg",
      caption: "Consumer sinh pact file đẩy lên broker, provider xác minh trong CI của mình, và can-i-deploy tra Matrix của broker trước khi cho deploy.",
      source: "https://docs.pact.io/pact_broker/can_i_deploy",
    },
  ],
  sections: [
    {
      title: "Năm bước Pact",
      intro: "Năm bước nối tiếp từ consumer test tới chặn deploy, rồi báo broker bản nào đang chạy.",
      flow: true,
      points: [
        {
          t: "**Consumer test với mock provider** — CI của consumer chạy test và sinh pact file ghi các interaction.",
          why: "Request thật bắn vào mock do Pact dựng; khớp kỳ vọng thì mock trả response mẫu (https://docs.pact.io/getting_started/how_pact_works).",
        },
        "**Đẩy pact file lên Pact Broker** — CI của consumer đẩy lên, contract được gắn version.",
        {
          t: "**Provider verification** — CI của provider replay request trong pact vào provider thật.",
          why: "Đạt nếu response chứa **ít nhất** dữ liệu consumer cần; provider state dựng dữ liệu trước mỗi interaction.",
        },
        {
          t: "**`can-i-deploy` trước deploy** — pipeline deploy hỏi broker, exit 0 mới được deploy.",
          why: "Kiểm phiên bản sắp deploy đã được xác minh với các phiên bản đang chạy ở môi trường đích (https://docs.pact.io/pact_broker/can_i_deploy).",
        },
        {
          t: "**`record-deployment` sau deploy** — pipeline báo broker phiên bản nào vừa chạy ở môi trường nào.",
          why: "Broker chỉ biết môi trường đích đang chạy gì nhờ bước này, nên thiếu nó thì `can-i-deploy` kiểm với dữ liệu sai. Gọi ở cuối khi bản cũ đã hết chạy; broker tự đánh dấu bản cũ là undeployed, còn rollback thì gọi lại với bản cũ. App mobile hay thư viện, nơi bản cũ vẫn còn dùng, thì dùng `record-release` (https://docs.pact.io/pact_broker/recording_deployments_and_releases).",
        },
      ],
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Chỉ kiểm phần consumer dùng** — field không consumer nào đọc thì provider xoá được mà không đỏ test.",
          why: "Contract của provider hình thành từ kỳ vọng của consumer (https://martinfowler.com/articles/consumerDrivenContracts.html).",
        },
        {
          t: "**Bắt được lệch hợp đồng** — đổi tên field, đổi kiểu, xoá endpoint, đổi status code.",
          why: "Unit test không bắt được vì mỗi bên tự mock bên kia. Mock tự viết ghi giả định của một phía; contract buộc phía kia xác minh giả định đó.",
        },
        {
          t: "**Giới hạn** — không bắt được lỗi nghiệp vụ trong provider, hiệu năng, cấu hình mạng.",
          why: "Pact là \"contract by example\", không phải đặc tả đầy đủ. Richardson: test có thể xanh mà ứng dụng vẫn hỏng ở production.",
        },
        {
          t: "**Thay phần lớn E2E** — giữ vài smoke test cho luồng quan trọng nhất.",
          why: "Contract kiểm từng cặp service; vài luồng xuyên suốt vẫn cần một lần chạy thật. Các tầng còn lại: xem Component Test & Stub cho Microservices.",
        },
        {
          t: "**Kiểm cả message bất đồng bộ** — consumer khai báo hình dạng event cần, producer xác minh event mình phát.",
          why: "Pact gọi đây là message pact, cho kiến trúc tích hợp bất đồng bộ (https://docs.pact.io/getting_started/how_pact_works). Xem Event-Driven Architecture.",
        },
      ],
    },
  ],
  tips: [
    "Nói vị trí trong pipeline: consumer CI sinh contract, provider CI xác minh, `can-i-deploy` chặn trước khi deploy, `record-deployment` ghi lại sau deploy.",
  ],
  cards: [
    [
      "Vì sao E2E test với 30 service không bền?",
      "Phải bật cả 30 cùng phiên bản đúng; một service hỏng là cả bộ đỏ, chậm và khó tìm nguyên nhân.",
    ],
    [
      "Provider xoá một field response, khi nào contract test đỏ?",
      "Chỉ khi pact của một consumer nào đó có dùng field đó. Không consumer nào dùng thì xoá an toàn.",
    ],
    [
      "Contract test bắt được lỗi gì mà unit test không?",
      "Hai bên hiểu khác nhau về request, response: đổi tên field, đổi kiểu, xoá endpoint mà consumer còn dùng.",
    ],
  ],
});
