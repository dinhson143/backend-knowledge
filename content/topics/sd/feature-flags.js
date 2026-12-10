BK.topic({
  id: "feature-flags",
  track: "sd",
  section: "sd-core",
  title: "Feature flag trong vận hành",
  goal: "Đặt, đánh giá, test và gỡ feature flag để flag không thành nguồn sự cố mới",
  needs: ["deployment-safety"],
  tldr: {
    t: "Feature flag là nhánh `if` đổi được lúc chạy. Dùng an toàn cần **quyết định tập trung**, mặc định an toàn khi lỗi, chia phần trăm theo user, và **hạn gỡ** cho mỗi flag.",
    why: "Mỗi flag là hàng tồn kho có chi phí giữ: thêm nhánh phải test, thêm trạng thái phải nhớ (https://martinfowler.com/articles/feature-toggles.html). Sự cố Knight Capital năm 2012 bắt đầu từ một flag cũ bị dùng lại cho tính năng mới (https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf).",
  },
  story: {
    problem: "Một flag cũ được dùng lại cho tính năng mới; server bị sót bản deploy hiểu flag theo nghĩa cũ và chạy đoạn code chết.",
    idea: "Mỗi flag một tên mới, có chủ, có hạn; code hỏi một hàm quyết định; mặc định an toàn; gỡ flag khi đã bật hết.",
    tradeoff: "Mỗi flag nhân đôi nhánh phải test và phải dọn; nhiều flag thì khó biết production đang chạy tổ hợp nào.",
  },
  diagrams: [
    {
      src: "content/svg/feature-flags-lifecycle.svg",
      caption: "Vòng đời feature flag: tạo có hạn gỡ, deploy ở trạng thái tắt, bật dần, tắt khi metric xấu, gỡ ở code rồi gỡ ở dịch vụ flag.",
      source: "https://martinfowler.com/articles/feature-toggles.html",
    },
  ],
  table: {
    head: ["Loại flag", "Sống bao lâu", "Quyết định theo", "Cấu hình ở đâu"],
    rows: [
      {
        cells: ["Release", "Vài ngày, tối đa một hai tuần", "Thường giống nhau cho mọi request", "Ưu tiên tĩnh trong repo; bật dần thì cần dịch vụ flag"],
        why: "Release flag giấu code dở để vẫn merge vào main hằng ngày. Fowler cho rằng quyết định của release flag thường tĩnh, đổi bằng một lần deploy là chấp nhận được, và ưu tiên cấu hình trong source control khi được (https://martinfowler.com/articles/feature-toggles.html). Bật dần theo phần trăm user thì quyết định phải tính theo từng request.",
      },
      {
        cells: ["Experiment", "Đủ lâu để có kết quả thống kê", "Từng user, chia nhóm A/B", "Động, đổi không cần deploy"],
        why: "Cùng một user phải luôn rơi vào cùng nhóm, nếu không số liệu hai nhóm lẫn vào nhau (https://martinfowler.com/articles/feature-toggles.html).",
      },
      {
        cells: ["Ops (kill switch)", "Phần lớn ngắn; kill switch có thể sống lâu", "Trạng thái hệ thống", "Động, đổi ngay không cần deploy"],
        why: "Fowler nhấn mạnh ops flag phải đổi được cực nhanh, phải chờ release mới tắt được là hỏng mục đích. Kill switch lâu dài cho phép tắt tính năng không thiết yếu khi tải cao, như khối gợi ý sản phẩm, để giữ luồng chính (https://martinfowler.com/articles/feature-toggles.html).",
      },
      {
        cells: ["Permissioning", "Có thể nhiều năm", "Từng user hoặc gói dịch vụ", "Động, quyết định mỗi request"],
        why: "Flag sống lâu thì Fowler khuyên không rải `if/else` khắp nơi mà tách hai đường code bằng strategy, tiêm quyết định vào module từ lúc khởi tạo (https://martinfowler.com/articles/feature-toggles.html).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời flag tung tính năng mới",
      flow: true,
      points: [
        {
          t: "**Tạo flag tên mới**, ghi chủ sở hữu, hạn gỡ, và mở sẵn ticket gỡ.",
          why: "Fowler đề xuất thêm việc gỡ vào backlog ngay khi tạo flag, đặt hạn, và gài time bomb: test đỏ hoặc app không khởi động khi flag quá hạn (https://martinfowler.com/articles/feature-toggles.html).",
        },
        {
          t: "**Deploy code với flag tắt** ở mọi instance trước khi bật cho ai.",
          why: "Flag chỉ an toàn khi mọi instance hiểu nó cùng một nghĩa. Knight Capital sót một trong tám server khi deploy, server đó nhận flag bật và chạy code cũ (https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf).",
        },
        {
          t: "**Bật dần**: nội bộ, vài phần trăm user, rồi 100%, theo dõi metric ở mỗi bậc.",
          why: "Mỗi bậc giới hạn số user gặp lỗi. Tắt flag không cần deploy nên thường nhanh hơn rollback. Xem Canary analysis và progressive delivery.",
        },
        {
          t: "**Xoá nhánh cũ và flag khỏi code** sau khi 100% chạy ổn đủ lâu.",
          why: "Flag không gỡ biến thành code chết còn gọi được. Đoạn Power Peg của Knight bị bỏ dùng từ 2003 nhưng vẫn nằm trên server và gọi được năm 2012 (https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf).",
        },
        {
          t: "**Xoá cấu hình flag** ở dịch vụ flag, sau khi không còn bản deploy nào đọc nó.",
          why: "Xoá cấu hình trước khi code hết đọc thì code rơi về giá trị mặc định. Không đặt lại tên đã dùng cho flag mới, để bản cũ còn sót không hiểu nhầm.",
        },
      ],
    },
    {
      title: "Đánh giá flag an toàn",
      points: [
        {
          t: "**Gom quyết định vào một hàm**: code gọi hàm có tên nghiệp vụ, không đọc tên flag rải rác.",
          why: "Fowler gọi chỗ rẽ nhánh là toggle point, chỗ cấp quyết định là toggle router. Gắn chặt hai thứ thì đổi logic phải sửa mọi nơi; một hàm như `includeOrderCancellationInEmail()` gom logic về một chỗ (https://martinfowler.com/articles/feature-toggles.html).",
        },
        {
          t: "**Mặc định an toàn khi lỗi**: không đọc được flag thì trả giá trị mặc định, không ném exception.",
          why: "Đặc tả OpenFeature yêu cầu lời gọi đánh giá flag không được ném lỗi, luôn trả giá trị mặc định khi bất thường, kèm mã lỗi trong evaluation details (https://openfeature.dev/specification/sections/flag-evaluation). Chọn mặc định là hành vi cũ đã chạy ổn, để khi dịch vụ flag sập app rơi về đường đã kiểm chứng.",
        },
        {
          t: "**Chia phần trăm theo user**: hash id user, không bốc ngẫu nhiên mỗi request.",
          why: "Unleash hash một trường context (`userId`, rồi `sessionId`) cùng `groupId` ra số 0–100; tăng phần trăm thì user cũ vẫn ở trong, thêm user mới. Thiếu cả hai trường thì ra số ngẫu nhiên, user thấy tính năng lúc có lúc không (https://docs.getunleash.io/concepts/stickiness).",
        },
        {
          t: "**Cho xem cấu hình flag đang chạy**, kèm chủ sở hữu, ngày tạo, hạn gỡ.",
          why: "Fowler đề xuất endpoint trả cấu hình flag hiện tại và file cấu hình có mô tả, metadata (https://martinfowler.com/articles/feature-toggles.html). Khi có sự cố, câu hỏi đầu tiên là production đang bật những gì.",
        },
        {
          t: "**Test hai cấu hình chính**: cấu hình sắp chạy ở production với flag mới bật, và bản dự phòng với flag mới tắt.",
          why: "Nhiều nhóm test thêm cấu hình bật hết để bắt hỏng sớm. Không cần test mọi tổ hợp vì phần lớn flag không tương tác với nhau (https://martinfowler.com/articles/feature-toggles.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Dùng lại flag cũ** cho tính năng mới: bản deploy cũ còn sót hiểu flag theo nghĩa cũ.",
          why: "Knight dùng lại flag từng bật Power Peg cho tính năng RLP. Server chưa có code mới nhận flag bật và chạy Power Peg, gửi hàng triệu lệnh con trong khoảng 45 phút (https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf).",
        },
        {
          t: "**Rollback code khi flag vẫn bật** có thể làm sự cố nặng hơn.",
          why: "Knight gỡ code mới khỏi bảy server chạy đúng; flag vẫn bật nên cả bảy cùng chạy Power Peg như server thứ tám (https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf). Trước khi rollback, kiểm bản cũ hiểu cấu hình và dữ liệu hiện tại thế nào.",
        },
        {
          t: "**Không giới hạn số flag** thì flag tích tụ nhanh hơn tốc độ gỡ.",
          why: "Fowler gợi ý đặt trần số flag của nhóm: muốn thêm flag mới phải gỡ một flag cũ (https://martinfowler.com/articles/feature-toggles.html).",
        },
        {
          t: "**Sửa flag trong bộ nhớ trên production** để thử nghiệm làm cấu hình thật không ai biết.",
          why: "Fowler giới hạn ghi đè động trong bộ nhớ cho test tự động và debug khám phá (https://martinfowler.com/articles/feature-toggles.html). Mọi thay đổi trên production nên đi qua dịch vụ flag có lịch sử.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Nói feature flag: kể vòng đời có hạn gỡ, mặc định an toàn, chia phần trăm theo user, rồi dẫn sự cố Knight Capital.",
      why: "Ứng viên thường chỉ nói \"tách deploy khỏi release\". Phần vận hành và dọn flag mới cho thấy đã từng chịu hậu quả của flag cũ.",
    },
  ],
  cards: [
    [
      "Dịch vụ feature flag sập thì app nên làm gì?",
      "Trả giá trị mặc định, không ném lỗi. Mặc định chọn hành vi cũ đã chạy ổn, nên tính năng mới tắt thay vì app hỏng.",
    ],
    [
      "Vì sao bật 10% user phải hash theo id user?",
      "Bốc ngẫu nhiên mỗi request làm user thấy tính năng lúc có lúc không. Hash id giữ user ổn định, tăng phần trăm vẫn giữ user cũ.",
    ],
    [
      "Vì sao không dùng lại tên flag cũ?",
      "Bản deploy cũ còn sót sẽ hiểu flag theo nghĩa cũ và chạy code cũ, như sự cố Knight Capital năm 2012.",
    ],
  ],
});
