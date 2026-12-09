BK.topic({
  id: "postmortem-followup",
  track: "sd",
  section: "sd-core",
  title: "Postmortem Follow-up & Incident Metrics",
  goal: "Theo dõi action item tới khi đóng và chọn chỉ số sự cố thấy được thay đổi thật",
  needs: ["incident-response", "availability-redundancy"],
  tldr: {
    t: "Postmortem chỉ có giá trị khi **action item** được đóng: mỗi item có owner, bug, priority và kết thúc kiểm được. **MTTR** hiếm khi cho biết đội có tiến bộ không.",
    why: "Google SRE trích Ben Treynor Sloss: với user, postmortem không có hành động tiếp theo không khác gì không có postmortem (https://sre.google/workbook/postmortem-culture/). Báo cáo Incident Metrics in SRE kết luận MTTx không dùng được cho đánh giá xu hướng hay hiệu quả một thay đổi (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
  },
  story: {
    problem: "Ba tháng sau postmortem, cùng sự cố lặp lại; năm action item vẫn mở, không ai là owner.",
    idea: "Mỗi action item là một bug có owner và priority, được theo dõi tới khi đóng như việc của sprint.",
    tradeoff: "Item prevent tốn công hơn item mitigate và cạnh tranh trực tiếp với việc làm tính năng.",
  },
  diagrams: [
    {
      src: "content/svg/postmortem-followup-loop.svg",
      caption: "Vòng theo dõi action item từ gom chủ đề tới hỏi lại khi sự cố lặp, và các mốc MTTD, MTTM, MTTR trên một sự cố.",
      source: "https://sre.google/workbook/postmortem-culture/",
    },
  ],
  sections: [
    {
      title: "Action item tốt",
      table: {
        head: ["Thuộc tính", "Tốt", "Xấu"],
        rows: [
          {
            cells: ["Owner và tracking bug", "Mỗi item một owner và một bug trong tracker.", "Item chỉ nằm trong tài liệu postmortem."],
            why: "Ví dụ tốt của Google SRE ghi mọi action item có owner và tracking number; ví dụ xấu chỉ một item có bug. Bug giúp theo dõi việc đóng item của từng postmortem (https://sre.google/workbook/postmortem-culture/).",
          },
          {
            cells: ["Priority", "Item có priority khác nhau theo tác động.", "Mọi item cùng một priority."],
            why: "Ví dụ xấu gắn cùng priority cho mọi item, nên không ai biết làm gì trước (https://sre.google/workbook/postmortem-culture/).",
          },
          {
            cells: ["Trạng thái kết thúc", "Kiểm được là xong, ví dụ thêm alert khi mất quá X% máy.", "\"Cải thiện monitoring\", \"làm tốt hơn\"."],
            why: "Động từ mơ hồ như \"improve\" làm không đo được tiêu chí thành công (https://sre.google/workbook/postmortem-culture/).",
          },
          {
            cells: ["Loại", "Mỗi nhóm item có ít nhất một item prevent hoặc mitigate.", "Toàn item mitigate, không có gì chặn tái diễn."],
            why: "Ví dụ tốt gắn loại investigate, prevent, mitigate, detect, repair cho từng item (https://sre.google/workbook/postmortem-culture/). Item mitigate giảm thiệt hại lần sau; item prevent làm sự cố khó xảy ra lại.",
          },
          {
            cells: ["Đối tượng sửa", "Sửa hệ thống và quy trình tự động.", "\"Nhắc mọi người cẩn thận hơn\"."],
            why: "Google SRE nhận xét đổi hành vi con người kém tin cậy hơn đổi hệ thống và quy trình tự động (https://sre.google/workbook/postmortem-culture/).",
          },
        ],
      },
    },
    {
      title: "Vòng theo dõi action item",
      intro: "Từ lúc postmortem được duyệt tới lúc sự cố tương tự không lặp lại.",
      flow: true,
      points: [
        {
          t: "**Gom theo chủ đề** — nhóm item theo theme trước khi giao owner và priority.",
          why: "Sự cố lớn sinh nhiều item; gom theo theme giúp giao owner và đặt priority dễ hơn (https://sre.google/workbook/postmortem-culture/).",
        },
        {
          t: "**Tech lead duyệt** — tech lead của service duyệt danh sách item và priority.",
          why: "Checklist của Google SRE yêu cầu action item được tech lead của service xem và chấp thuận (https://sre.google/workbook/postmortem-culture/). Reviewer cũng hỏi bug fix có priority phù hợp chưa (https://sre.google/sre-book/postmortem-culture/).",
        },
        {
          t: "**Mở bug P0 hoặc P1** — sự cố ảnh hưởng user phải có ít nhất một bug priority cao.",
          why: "Đây là quy định của Ben Treynor Sloss, ngoại lệ rất ít và do ông tự xem xét (https://sre.google/workbook/postmortem-culture/). Error budget policy có ngưỡng tương tự: xem SLO & Alerting thực chiến.",
        },
        {
          t: "**Theo dõi tới khi đóng** — dashboard hiện các item còn mở của từng postmortem.",
          why: "Item nằm trong bug tracker chung nên Google theo dõi được việc đóng item của từng postmortem. Tuần FixIt hai lần mỗi năm thưởng nhỏ cho người đóng nhiều item nhất. Chỉ thưởng việc viết postmortem mà không thưởng đóng item thì item mở tích tụ (https://sre.google/workbook/postmortem-culture/).",
        },
        {
          t: "**Hỏi lại khi sự cố lặp** — item đóng có quá chậm không, có ghi đúng item không.",
          why: "Đây là hai trong năm câu hỏi Google SRE gợi ý khi gặp sự cố lặp lại. Ví dụ trong sách: item của postmortem cũ giảm mạnh blast radius của sự cố tương tự ba năm sau (https://sre.google/workbook/postmortem-culture/).",
        },
      ],
    },
    {
      title: "Các chỉ số thời gian của sự cố",
      table: {
        head: ["Chỉ số", "Đo khoảng nào"],
        rows: [
          {
            cells: ["MTTD", "Từ lúc lỗi xảy ra tới lúc bắt đầu sửa."],
            why: "AWS định nghĩa MTTD là phần đầu của MTTR (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/understanding-availability.html). Alert theo burn rate: xem SLO & Alerting thực chiến.",
          },
          {
            cells: ["MTTM", "Từ tác động đầu tiên tới khi hết tác động nặng."],
            why: "Báo cáo Incident Metrics in SRE định nghĩa mitigation là lúc không còn tác động nặng tới sản phẩm dù hệ thống có thể chưa khỏi hẳn (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
          },
          {
            cells: ["MTTR", "Từ tác động đầu tiên tới khi hệ thống chạy bình thường."],
            why: "Cùng báo cáo tính MTTR bằng thời điểm recovery trừ thời điểm tác động đầu tiên, lấy trung bình qua các sự cố. AWS đọc chữ R là repair hoặc recovery (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/understanding-availability.html), nên cần ghi rõ định nghĩa đang dùng.",
          },
          {
            cells: ["MTBF", "Thời gian trung bình giữa hai lần hỏng."],
            why: "Tăng MTBF, giảm MTTD và MTTR là ba cách AWS nêu để tăng availability (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/understanding-availability.html). Công thức availability: xem High Availability & Redundancy.",
          },
        ],
      },
    },
    {
      title: "Giới hạn của MTTx",
      points: [
        {
          t: "**Thời gian sự cố lệch phải**: đa số xử lý nhanh, vài sự cố kéo dài cả ngày kéo lệch trung bình.",
          why: "Dữ liệu của Google và ba công ty khác đều lệch phải, gần phân phối log-normal, với phương sai rất lớn (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
        },
        {
          t: "**Ít sự cố mỗi năm** nên MTTR dao động mạnh dù cách xử lý không đổi.",
          why: "Trong mô phỏng Monte Carlo của báo cáo, mọi sự cố được rút ngắn 10% mà 20–40% số lần thử vẫn thấy MTTR tăng. Khi không đổi gì, 10–23% số lần thử vẫn thấy MTTR giảm từ 30 phút trở lên (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
        },
        {
          t: "**Đổi sang median hay p95 không giải quyết** vì gốc vấn đề là ít mẫu và phương sai lớn.",
          why: "Báo cáo cho thấy median TTR có cùng vấn đề, còn p95 còn tệ hơn (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
        },
        {
          t: "**Mốc giảm thiểu thường là phán đoán chủ quan**, ví dụ còn 10% user lỗi có tính là đã giảm thiểu không.",
          why: "Mô hình dòng thời gian buộc chọn có hoặc không, và việc phân loại này thường chủ quan, không nhất quán (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/).",
        },
        {
          t: "**Hỏi hẹp, đo hẹp**: cải thiện phát hiện thì đo riêng thời gian phát hiện.",
          why: "Báo cáo đề xuất đo đúng giai đoạn mà thay đổi tác động, nghiên cứu sâu một mẫu sự cố, và dùng SLI/SLO để hỏi độ tin cậy chung có tốt lên không (https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/). Chỉ số recovery của việc giao phần mềm: xem Đo hiệu quả giao phần mềm (DORA).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"đo incident response thế nào\": định nghĩa MTTD, MTTR, nêu giới hạn thống kê, rồi đề xuất SLO và tỉ lệ item đóng.",
  ],
  cards: [
    ["Action item tốt cần những gì?", "Một owner, một tracking bug, priority riêng và trạng thái kết thúc kiểm được; ưu tiên sửa hệ thống hơn nhắc con người."],
    ["Vì sao MTTR giảm quý này chưa chắc là đội tốt lên?", "Ít sự cố và thời gian lệch phải nên MTTR dao động ngẫu nhiên lớn, kể cả khi không có thay đổi nào."],
    ["Muốn chứng minh alert mới giúp ích thì đo gì?", "Đo riêng thời gian phát hiện của các sự cố liên quan, không đo MTTR tổng."],
  ],
});
