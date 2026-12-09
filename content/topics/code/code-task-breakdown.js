BK.topic({
  id: "code-task-breakdown",
  track: "code",
  section: "code-collab",
  title: "Task Breakdown & Estimation",
  goal: "Chia việc kỹ thuật thành lát dọc nhỏ và báo ước lượng dạng khoảng kèm giả định",
  needs: ["code-design-doc"],
  tldr: {
    t: "**Estimation** (ước lượng công sức) chỉ đáng làm khi nó phục vụ một quyết định. Chia việc thành **lát dọc** chạy được từ đầu tới cuối; phần chưa rõ thì làm **spike** có timebox trước.",
    why: "Martin Fowler: ước lượng có giá trị khi giúp ra một quyết định quan trọng; không tìm ra quyết định nào thì đó là dấu hiệu ước lượng lãng phí (https://martinfowler.com/bliki/PurposeOfEstimation.html). Việc nhỏ dễ ước lượng hơn việc lớn, nên chia nhỏ trước rồi mới đếm.",
  },
  story: {
    problem: "Task \"tích hợp thanh toán\" ước 5 ngày, ba tuần sau vẫn chưa xong vì webhook và hoàn tiền chưa ai tính.",
    idea: "Chia thành lát nhỏ có tiêu chí xong, tách phần chưa biết thành spike, báo khoảng kèm giả định.",
    tradeoff: "Chia và ước lượng tốn thời gian họp; con số vẫn sai nếu không cập nhật khi biết thêm.",
  },
  diagrams: [
    {
      src: "content/svg/code-task-breakdown-vertical-slices.svg",
      caption: "Tích hợp thanh toán chia theo tầng thì không lát nào tự ra giá trị; chia lát dọc (tạo payment, webhook, hoàn tiền) cộng một spike, rồi chia task từ một ngày trở xuống và báo khoảng kèm giả định.",
      source: "https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/",
    },
  ],
  table: {
    head: ["Cách chia", "Ví dụ với tích hợp thanh toán", "Dùng khi"],
    rows: [
      {
        cells: ["Theo bước của luồng", "Lát 1 tạo payment; lát 2 nhận webhook; lát 3 hoàn tiền.", "Tính năng là một chuỗi bước người dùng đi qua."],
        why: "Đây là pattern Workflow Steps của Humanizing Work. Mỗi lát vẫn cắt qua mọi tầng cần thiết để ra giá trị (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/).",
      },
      {
        cells: ["Theo biến thể luật nghiệp vụ", "Trước chỉ thẻ nội địa, sau mới thêm thẻ quốc tế và ví điện tử.", "Một tính năng có nhiều luật hoặc loại dữ liệu."],
        why: "Humanizing Work gọi là Business Rule Variations và Variations in Data: tìm phần phức tạp cốt lõi, giảm biến thể của nó còn một (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/).",
      },
      {
        cells: ["Bản đơn giản trước", "Thanh toán một lần, chưa có trả góp hay lưu thẻ.", "Thảo luận cứ phình thêm yêu cầu."],
        why: "Pattern Simple/Complex: hỏi \"bản đơn giản nhất là gì\", ghi nó thành story riêng, mọi biến thể thành story khác (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/).",
      },
      {
        cells: ["Chạy được trước, nhanh sau", "Gọi API đồng bộ trước, thêm queue và retry ở lát sau.", "Phần lớn công sức nằm ở hiệu năng hay NFR."],
        why: "Pattern Defer Performance áp được cho mọi NFR. Humanizing Work cảnh báo dễ quen gọi là xong những story chưa xong thật, tích nợ trả sau (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/). Xem Nợ kỹ thuật & refactor an toàn.",
      },
      {
        cells: ["Theo tầng (không nên)", "Một task UI, một task API, một task DB.", "Không có trường hợp nào, vì không lát nào tự ra giá trị."],
        why: "Humanizing Work: chia theo tầng kiến trúc có thể đủ nhỏ nhưng hỏng tiêu chí độc lập và có giá trị (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/). Hệ quả thường gặp: lỗi tích hợp chỉ lộ khi tầng cuối xong, lúc đã hết thời gian (suy luận).",
      },
    ],
  },
  sections: [
    {
      title: "Từ việc lớn tới ước lượng",
      intro: "Năm bước theo thứ tự; bỏ bước trước thì con số ở bước sau không đáng tin.",
      flow: true,
      points: [
        {
          t: "**Tìm quyết định cần con số** — chọn giữa các việc, hay phối hợp với đội khác.",
          why: "Fowler nêu hai loại quyết định: phân bổ nguồn lực khi việc đáng làm nhiều hơn sức, và phối hợp khi đội này chờ đội kia (https://martinfowler.com/bliki/PurposeOfEstimation.html). Biết quyết định thì biết cần chính xác tới đâu.",
        },
        {
          t: "**Chia lát dọc** — mỗi lát chạy được từ đầu tới cuối và tự kiểm được.",
          why: "Story nên cắt qua các tầng kiến trúc khi cần để ra giá trị (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/). INVEST: story tốt độc lập, thương lượng được, có giá trị, ước lượng được, nhỏ, test được (https://xp123.com/invest-in-good-stories-and-smart-tasks/).",
        },
        {
          t: "**Tách phần chưa biết thành spike** — timebox, tiêu chí xong là các câu hỏi phải trả lời.",
          why: "Spike dành cho việc lớn vì chưa hiểu cách làm, không phải vì phức tạp, và là lựa chọn cuối sau các cách chia khác. Trả lời xong câu hỏi thì dừng, rồi chia lại (https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/).",
        },
        {
          t: "**Chia task tối đa một ngày** — mỗi task có định nghĩa xong rõ.",
          why: "Scrum Guide: lúc Sprint Planning thường chia item thành các phần việc từ một ngày trở xuống (https://scrumguides.org/scrum-guide.html). SMART: task cụ thể, đo được là xong chưa, có timebox để biết lúc nào nên hỏi giúp hoặc chia tiếp (https://xp123.com/invest-in-good-stories-and-smart-tasks/).",
        },
        {
          t: "**Người làm tự ước lượng** — báo khoảng kèm giả định, cập nhật khi giả định đổi.",
          why: "Scrum Guide: Developers làm việc đó chịu trách nhiệm ước lượng kích thước (https://scrumguides.org/scrum-guide.html). Fowler: kế hoạch và ước lượng mất giá trị nhanh, nên phải ước lượng lại khi dùng để theo dõi tiến độ (https://martinfowler.com/bliki/PurposeOfEstimation.html). Báo khoảng thay cho một con số cho người nghe thấy độ chắc chắn (suy luận).",
        },
      ],
    },
    {
      title: "Chọn cách ước lượng",
      table: {
        head: ["Cách", "Làm thế nào", "Hợp khi"],
        rows: [
          {
            cells: ["Planning poker", "Mỗi người chọn bài riêng rồi lật cùng lúc; hai người lệch nhất giải thích.", "Cả đội cần thống nhất kích thước và lộ việc ẩn."],
            why: "Bộ bài thường gồm 0, 1, 2, 3, 5, 8, 13, 20, 40, 100. Lật cùng lúc tránh anchoring: con số nói ra đầu tiên kéo mọi người về phía nó (https://www.mountaingoatsoftware.com/agile/planning-poker).",
          },
          {
            cells: ["Appetite (Shape Up)", "Chốt trước muốn bỏ bao nhiêu thời gian, rồi cắt scope cho vừa.", "Ngày ra mắt cố định, scope đổi được."],
            why: "Shape Up: ước lượng bắt đầu từ thiết kế và kết thúc bằng con số; appetite bắt đầu từ con số và kết thúc bằng thiết kế. Nguyên tắc gọi là fixed time, variable scope (https://basecamp.com/shapeup/1.2-chapter-03).",
          },
          {
            cells: ["Không ước lượng", "Làm theo thứ tự ưu tiên, việc chia đủ nhỏ.", "Không quyết định nào phụ thuộc vào con số."],
            why: "Fowler: đội có thể bỏ ước lượng khi bên kinh doanh chấp nhận làm theo thứ tự ưu tiên, nhất là khi việc đã chia nhỏ. Cuộc thảo luận trong buổi ước lượng vẫn phải diễn ra ở chỗ khác (https://martinfowler.com/bliki/PurposeOfEstimation.html).",
          },
        ],
      },
    },
    {
      title: "Việc hay bị quên khi ước lượng",
      intro: "Danh sách kiểm rút từ thực hành: các phần không hiện trong mô tả tính năng nhưng vẫn tốn thời gian.",
      points: [
        "**Test và review**: viết test, chờ review, sửa theo góp ý.",
        "**Dữ liệu cũ**: migration, backfill, giữ tương thích với bản đang chạy.",
        "**Đưa lên production**: feature flag, rollout dần, dashboard và alert cho tính năng mới.",
        "**Phụ thuộc bên ngoài**: chờ đội khác, quyền truy cập, sandbox của bên thứ ba.",
      ],
    },
  ],
  tips: [
    "Bị hỏi \"mất bao lâu\" khi chưa rõ: nói khoảng, giả định chính và một spike có hạn để thu hẹp khoảng đó.",
  ],
  cards: [
    ["Vì sao không chia task theo tầng UI, API, DB?", "Không lát nào tự chạy được hay ra giá trị, và lỗi tích hợp chỉ lộ ở tầng cuối khi đã hết thời gian."],
    ["Spike khác task thường thế nào?", "Spike có timebox, tiêu chí xong là câu hỏi được trả lời; xong thì chia lại việc thật dựa trên câu trả lời."],
    ["Khi nào bỏ qua ước lượng được?", "Khi không có quyết định quan trọng nào phụ thuộc con số, và việc được làm theo thứ tự ưu tiên với lát nhỏ."],
  ],
});
