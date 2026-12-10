BK.topic({
  id: "fraud-risk-scoring",
  track: "sd",
  section: "sd-deep",
  title: "Chấm điểm rủi ro & chống gian lận",
  goal: "Thiết kế dịch vụ quyết định rủi ro: velocity, điểm model, rule, review và nhãn về muộn",
  needs: ["complex-event-processing", "ml-serving", "sec-account-abuse"],
  tldr: {
    t: "Chống gian lận là một **dịch vụ quyết định** gọi đồng bộ trước khi thu tiền: đọc velocity, model cho điểm, rule chọn **allow, 3DS, block hoặc review**. Nhãn thật về sau nhiều tuần.",
    why: "Stripe Radar chấm mỗi payment bằng model theo thời gian thực, rồi chạy rule với bốn hành động: yêu cầu 3DS, cho qua, chặn, đưa vào review (https://docs.stripe.com/radar/transaction-risk-prevention). Chủ thẻ thường có 120 ngày để mở dispute, và cả vòng dispute kéo dài 2–3 tháng (https://docs.stripe.com/disputes/how-disputes-work). Vì vậy nhãn thật, tức payment đó có đúng là gian lận không, đến rất muộn. Velocity là số lần một thẻ, email hay IP xuất hiện trong một cửa sổ thời gian. 3DS là bước khách xác thực thêm với ngân hàng phát hành thẻ; chargeback là lúc tiền bị rút lại khi chủ thẻ mở dispute.",
  },
  story: {
    problem: "Kẻ gian dùng thẻ đánh cắp mua hàng; ba tháng sau chargeback về, shop mất cả tiền hàng lẫn phí dispute.",
    idea: "Chấm rủi ro từng payment trước khi gửi authorization, rồi chọn cho qua, xác thực thêm, chặn hay chờ người xem.",
    tradeoff: "Chặn chặt thì mất khách thật (false positive); chặn lỏng thì mất tiền; review thì tốn thêm người và làm khách chờ.",
  },
  diagrams: [
    {
      src: "content/svg/fraud-risk-scoring.svg",
      caption: "Bảy bước như mục Một quyết định trên đường thanh toán: checkout gọi Risk service, đọc velocity, model cho điểm, rule chọn hành động, trả quyết định, ghi event và cập nhật counter, rồi nhãn về muộn từ refund và dispute.",
      source: "https://docs.stripe.com/radar/rules/reference",
    },
  ],
  sections: [
    {
      title: "Một quyết định trên đường thanh toán",
      intro: "Bảy bước, năm bước đầu nằm trong request thanh toán nên phải xong trong ngân sách latency. Hai bước cuối chạy bất đồng bộ.",
      flow: true,
      points: [
        {
          t: "**Gọi Risk service** — checkout gửi ngữ cảnh payment (số tiền, card fingerprint, email, IP, customer) trước khi gửi authorization tới issuer.",
          why: "Quyết định phải có trước khi tiền di chuyển, nên đây là lời gọi đồng bộ có timeout. Card fingerprint là định danh ổn định của một số thẻ, dùng để đếm và để đưa vào block list mà không giữ số thẻ (https://docs.stripe.com/radar/lists). Issuer là ngân hàng phát hành thẻ, bên quyết định duyệt authorization.",
        },
        {
          t: "**Đọc velocity** — lấy các counter theo cửa sổ thời gian, ví dụ số lần thử của thẻ này trong giờ qua, từ online store.",
          why: "Stripe gọi các thuộc tính như `total_charges_per_email_daily` là velocity; counter không tính payment đang xử lý, nên lần thử đầu tiên trong giờ có giá trị 0 (https://docs.stripe.com/radar/rules/reference). Counter tính theo bucket: cửa sổ `hourly` dùng bucket 5 phút nên thực tế có thể phủ tới 3900 giây, tức một giờ năm phút. Cách đếm ở quy mô lớn xem bài Counter ở quy mô lớn; cửa sổ thời gian xem bài Windowing & Stream Join.",
        },
        {
          t: "**Model cho điểm** — model nhận feature của payment và trả điểm rủi ro, rồi đổi thành mức: normal, elevated, highest.",
          why: "Điểm của Radar nằm trong khoảng 0–99; mặc định từ 65 là elevated, từ 75 là high risk, ứng với `risk_level` bằng `highest` (https://docs.stripe.com/radar/transaction-risk-prevention). Model dùng hàng trăm tín hiệu của payment và dữ liệu trên toàn mạng lưới merchant. Cách phục vụ model và giữ feature nhất quán giữa train và serve xem bài Model Serving & Feature Store.",
        },
        {
          t: "**Chạy rule theo thứ tự** — rule 3DS trước, rồi allow, block, review; khớp rule allow, block hoặc review đầu tiên thì dừng.",
          why: "Radar xét rule theo loại hành động: request 3DS, allow, block, review; các rule cùng loại không có thứ tự, và khi khớp một rule thì Radar ngừng xét tiếp (https://docs.stripe.com/radar/rules/reference). Rule 3DS là ngoại lệ: chạy xong thì vẫn xét allow, block, review. Hệ quả: một rule allow quá rộng vô hiệu mọi rule block phía sau.",
        },
        {
          t: "**Trả quyết định** — allow hoặc 3DS thì đi tiếp tới issuer, block thì từ chối, review thì vẫn thu tiền rồi vào review queue.",
          why: "Payment vào review vẫn được xử lý bình thường, người xem quyết định sau là giữ hay hoàn tiền (https://docs.stripe.com/radar/rules). Chỉ payment thành công mới vào review queue, nên số payment khớp rule review có thể lớn hơn số trong queue.",
        },
        {
          t: "**Ghi event và cập nhật counter** — lưu feature, điểm, rule đã khớp và quyết định; tăng counter cho các lần sau.",
          why: "Event này là dữ liệu để giải thích vì sao một payment bị chặn và để train lại model bằng đúng feature lúc quyết định. Ghi qua log hoặc queue bất đồng bộ giữ cho đường thanh toán ngắn; đổi lại counter có thể trễ một chút so với thực tế. Cách ghi bất đồng bộ này là khuyến nghị thiết kế của bài, không phải mô tả nội bộ của Radar.",
        },
        {
          t: "**Nhận nhãn muộn** — refund vì gian lận, early fraud warning và dispute về sau nhiều tuần, thành nhãn để train và cập nhật block list.",
          why: "Early fraud warning (EFW) là báo cáo issuer gửi khi nghi payment gian lận; khoảng 40% EFW của Visa và Mastercard thành dispute nếu không hoàn tiền (https://docs.stripe.com/disputes/how-disputes-work). Refund với lý do `fraudulent` tự thêm email và card fingerprint vào block list mặc định (https://docs.stripe.com/radar/transaction-risk-prevention).",
        },
      ],
    },
    {
      title: "Bốn hành động và giá của mỗi lần sai",
      intro: "Rule chọn một trong bốn hành động. Mỗi hành động sai theo một kiểu khác nhau, nên chọn hành động theo mức chắc chắn rằng payment là gian lận.",
      table: {
        head: ["Hành động", "Điều xảy ra", "Sai thì mất gì", "Dùng khi"],
        rows: [
          {
            cells: ["Allow", "Bỏ qua mọi rule block và review phía sau.", "Gian lận lọt qua, kể cả loại model đã chấm cao.", "Khách quen có lịch sử tốt; viết điều kiện thật hẹp."],
            why: "Allow rule ghi đè cả rule mặc định và đánh giá rủi ro của Stripe; Stripe khuyên thêm `and :risk_level: != 'highest'` vào mọi allow rule (https://docs.stripe.com/radar/rules). Allowlist mặc định theo fingerprint chỉ sống tối đa 30 ngày vì mục cũ dễ thành cửa hậu (https://docs.stripe.com/radar/lists).",
          },
          {
            cells: ["Yêu cầu 3DS", "Khách xác thực thêm với ngân hàng phát hành thẻ.", "Khách bỏ giỏ hàng vì thêm một bước.", "Điểm elevated, thẻ mới, số tiền lớn."],
            why: "3D Secure (3DS) là bước xác thực của issuer; payment xác thực thành công thường chuyển trách nhiệm gian lận sang issuer, gọi là liability shift (https://docs.stripe.com/radar/rules). Yêu cầu 3DS không có nghĩa issuer chắc chắn thực hiện, và dùng tràn lan làm giảm tỉ lệ chuyển đổi.",
          },
          {
            cells: ["Block", "Từ chối payment, thường trước khi tới issuer.", "Mất khách thật: đây là false positive.", "Rất chắc là gian lận hoặc vi phạm chính sách."],
            why: "Stripe khuyên khi chưa chắc thì dùng review trước, xem lại false positive rồi mới đổi thành block (https://docs.stripe.com/radar/rules). Rule block tốt chặn nhiều payment gian lận hơn hẳn payment thật. Ngoại lệ: rule dùng kết quả kiểm CVC hay địa chỉ chỉ chạy sau authorization, nên khách có thể thấy khoản authorization tạm dù payment bị chặn (https://docs.stripe.com/radar/rules/reference).",
          },
          {
            cells: ["Review", "Vẫn thu tiền, đưa vào queue cho người xem.", "Queue phình, khách chờ hàng, tốn người.", "Tín hiệu lẫn lộn mà người xem phân biệt được."],
            why: "Rule review nên khớp ít payment, và kết quả nên lẫn cả payment thành công lẫn bị hoàn hoặc dispute; nếu hầu hết được duyệt thì rule quá rộng (https://docs.stripe.com/radar/rules).",
          },
        ],
      },
      points: [
        {
          t: "Thuộc tính thiếu làm mọi phép so sánh trả false, kể cả `!=` và `NOT`; muốn bắt trường hợp thiếu thì kiểm tra riêng.",
          why: "Ví dụ `Review if :email_domain: != 'definitelysafe.com'` không khớp payment không có email; Radar có hàm `is_missing` cho trường hợp này (https://docs.stripe.com/radar/rules/reference). Rule engine tự viết cũng nên chọn rõ ngữ nghĩa này, vì checkout mới thiếu trường là chuyện thường.",
        },
      ],
    },
    {
      title: "Khi Risk service chậm hoặc lỗi",
      intro: "Risk service nằm trên đường thanh toán, nên lỗi của nó thành lỗi thanh toán. Phải chọn trước: cho qua hay chặn.",
      points: [
        {
          t: "**Fail-open** — lỗi hoặc timeout thì cho payment đi tiếp như rủi ro chưa biết; giữ doanh thu nhưng gian lận dễ lọt hơn.",
          why: "Radar làm đúng như vậy: khi đánh giá rủi ro lỗi, payment mang `risk_level: unknown` và vẫn được authorize (https://docs.stripe.com/radar/transaction-risk-prevention). Hợp với số tiền nhỏ và hàng có thể thu hồi.",
        },
        {
          t: "**Fail-closed** — lỗi thì chặn hoặc giữ lại; chỉ hợp khi một lần lọt đắt hơn nhiều so với một lần mất khách.",
          why: "Ví dụ rút tiền ra ngoài hay chuyển tiền không đảo ngược được. Cách mềm hơn là chạy vài rule tối thiểu cục bộ (block list, giới hạn số tiền) khi service chính không trả lời, rồi đưa payment vào review. Đây là khuyến nghị thiết kế của bài này, không lấy từ tài liệu.",
        },
        {
          t: "**Timeout ngắn và cố định** — Risk service có ngân sách latency riêng; chạm timeout thì đi nhánh dự phòng, không retry trong request.",
          why: "Retry trong request làm checkout chậm gấp đôi đúng lúc service đang quá tải. Ngân sách cụ thể tuỳ sản phẩm; tài liệu Stripe không công bố con số nên bài này không đưa số. Ý này là suy luận thiết kế, không phải quy định của tài liệu.",
        },
        {
          t: "**Retry nhận cùng quyết định** — lần retry của khách phải nhận kết quả như lần đầu.",
          why: "Khi rollout rule theo phần trăm, Radar đưa mọi lần thử của cùng giao dịch vào cùng bucket. Giao dịch được nhận diện lần lượt theo invoice, theo customer kèm số tiền, rồi theo thẻ kèm số tiền (https://docs.stripe.com/radar/rules). Nếu không, kẻ gian chỉ cần thử lại tới khi rơi vào nhánh không bị chặn.",
        },
      ],
    },
    {
      title: "Đưa rule mới ra an toàn",
      intro: "Rule sai có thể chặn hàng loạt khách thật trong vài phút. Bốn bước sau giảm rủi ro đó.",
      flow: true,
      points: [
        {
          t: "**Chạy thử trên dữ liệu cũ** — xem rule sẽ khớp bao nhiêu payment thật, gian lận và đã bị chặn trong quá khứ.",
          why: "Màn hình test rule của Radar mô phỏng trên 6 tháng charge gần nhất (https://docs.stripe.com/radar/rules). Kết quả bị lệch vì payment đã bị chặn không có nhãn, nên chỉ dùng để loại rule rõ ràng tệ.",
        },
        {
          t: "**Chạy shadow** — rule được tính trên traffic thật nhưng không thi hành, chỉ ghi lại điều lẽ ra đã xảy ra.",
          why: "Radar gọi đây là traffic allocation 0%: rule vẫn được đánh giá và báo kết quả mà không áp hành động (https://docs.stripe.com/radar/rules). Shadow cho thấy số payment khớp trên traffic hiện tại, thứ dữ liệu cũ không cho được.",
        },
        {
          t: "**Tăng dần phần trăm** — bắt đầu thi hành trên vài phần trăm payment khớp, theo dõi rồi tăng tới 100%.",
          why: "Radar cho chọn phần trăm payment khớp bị áp hành động và đổi lúc nào cũng được, kể cả hạ xuống để rút rule (https://docs.stripe.com/radar/rules). Cơ chế giống rollout bằng flag, xem bài Feature flag trong vận hành.",
        },
        {
          t: "**Theo dõi theo loại rule** — block xem tỉ lệ false positive ước tính; review xem tỉ lệ hoàn tiền; allow xem dispute lọt qua.",
          why: "Radar báo các chỉ số khác nhau cho từng loại rule và giữ lịch sử sửa rule 180 ngày để đối chiếu thay đổi với tác động (https://docs.stripe.com/radar/rules). Block tăng mà gian lận không giảm nghĩa là rule đang chặn khách thật.",
        },
      ],
    },
    {
      title: "Đo đúng khi nhãn về muộn",
      points: [
        {
          t: "**Nhãn đến sau nhiều tháng** — chỉ số gian lận của tuần này chỉ đúng sau khi cửa sổ dispute đóng.",
          why: "Chủ thẻ thường có 120 ngày để mở dispute, merchant có 7–21 ngày để nộp bằng chứng, issuer có 60–75 ngày để quyết định (https://docs.stripe.com/disputes/how-disputes-work). Tín hiệu sớm như EFW và refund vì gian lận giúp đo tạm trong lúc chờ.",
        },
        {
          t: "**Payment bị chặn không có nhãn** — model chỉ học từ cái được cho qua, nên cần giữ một phần nhỏ làm mẫu đối chứng.",
          why: "Stripe nói họ sửa điểm báo ra của một phần nhỏ payment để đo false positive rate và recall, và lấy dữ liệu cho model sau. Recall là tỉ lệ gian lận thật bị bắt (https://docs.stripe.com/radar/transaction-risk-prevention). Không có mẫu này thì không biết bao nhiêu payment bị chặn là khách thật.",
        },
        {
          t: "**Phản hồi người xem là nhãn** — kết quả review và refund đánh dấu `fraudulent` quay về làm dữ liệu train.",
          why: "Model của Radar học từ phản hồi khi merchant đánh dấu payment gian lận, qua refund có `reason: fraudulent` hoặc `fraud_details.user_report` (https://docs.stripe.com/radar/transaction-risk-prevention). Nhãn đi qua người nên có nhiễu; theo dõi chất lượng sau khi train lại xem bài Model Monitoring & Drift.",
        },
        {
          t: "**Gian lận có đối thủ** — kẻ gian đổi cách khi rule chặn được họ, nên rule và model phải được xem lại định kỳ.",
          why: "Stripe nhắc mẫu gian lận luôn thay đổi và gợi ý xoá rule không còn khớp, sửa rule khi block giảm mà gian lận vẫn đều (https://docs.stripe.com/radar/rules). Khác với drift tự nhiên, khi dữ liệu tự đổi theo thời gian, thay đổi ở đây có chủ đích.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"chặn gian lận mà không chặn khách thật\": vẽ Risk service gọi đồng bộ, rồi nói velocity, điểm, bốn hành động và fail-open.",
      why: "Người phỏng vấn thường hỏi tiếp về nhãn muộn và đo false positive; nhắc mẫu đối chứng và shadow mode cho thấy bạn hiểu vòng phản hồi.",
    },
    { t: "Luôn nói rõ chọn fail-open hay fail-closed, và đo false positive bằng mẫu đối chứng nào.", why: "Hai câu này cho thấy bạn nghĩ tới lúc hệ lỗi và tới khách thật bị chặn. Đếm đăng nhập sai nằm ở bài Chống brute force và credential stuffing; dò chuỗi sự kiện có thứ tự nằm ở bài CEP & tìm kiếm trên luồng." },
  ],
  cards: [
    [
      "Radar xét rule theo thứ tự nào, và vì sao allow rule nguy hiểm?",
      "Request 3DS, rồi allow, block, review. Khớp allow, block hay review thì dừng; khớp 3DS vẫn xét tiếp. Allow khớp thì không rule block nào chạy.",
    ],
    [
      "Risk service timeout giữa checkout thì làm gì?",
      "Chọn trước: fail-open cho payment đi tiếp như rủi ro chưa biết, hoặc fail-closed với tiền khó thu hồi. Không retry trong request.",
    ],
    [
      "Vì sao đo false positive của rule block lại khó?",
      "Payment bị chặn không bao giờ có nhãn. Cần giữ một phần nhỏ làm mẫu đối chứng và chạy rule mới ở shadow trước.",
    ],
  ],
});
