BK.topic({
  id: "beh-online-followup",
  track: "beh",
  section: "beh-process",
  title: "Phỏng vấn online & sau buổi phỏng vấn",
  goal: "Chuẩn bị máy, whiteboard ảo, xử lý rớt mạng và follow-up đúng mực sau buổi phỏng vấn",
  needs: ["beh-interview-process"],
  tldr: {
    t: "Phỏng vấn online cần thêm ba việc: **tập trước** trên đúng nền tảng, **chia sẻ một cửa sổ** thay vì cả màn hình, có **đường dự phòng** khi rớt mạng. Sau buổi, follow-up qua recruiter.",
    why: "Amazon dặn tập dùng nền tảng được giao, thử âm thanh và hình trước, và tải bản desktop nếu sẽ chia sẻ màn hình (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview). Hello Interview khuyên hỏi recruiter phần mềm whiteboard sẽ dùng và tập với nó trước (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery).",
  },
  story: {
    problem: "Ứng viên mất mười phút đầu vì không chia sẻ được màn hình, rồi lộ cả thông báo tin nhắn riêng.",
    idea: "Coi máy và công cụ như một phần buổi phỏng vấn: hỏi trước, tập trước, có kế hoạch khi hỏng.",
    tradeoff: "Mất một buổi chuẩn bị máy móc; bù lại không mất thời gian thật của buổi phỏng vấn.",
  },
  sections: [
    {
      title: "Trước buổi: chuẩn bị theo thứ tự",
      flow: true,
      points: [
        {
          t: "**Hỏi công cụ** — hỏi recruiter nền tảng gọi, editor code và whiteboard sẽ dùng.",
          why: "Hello Interview khuyên hỏi recruiter phần mềm whiteboard rồi tập trước, ví dụ Excalidraw (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Amazon gửi link và hướng dẫn qua email (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview).",
        },
        {
          t: "**Cài và thử** — cài bản desktop của nền tảng, thử micro, camera, chia sẻ màn hình.",
          why: "Amazon dặn tải bản desktop nếu sẽ chia sẻ màn hình và thử âm thanh, hình trước (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview). Thử trên đúng máy và mạng sẽ dùng hôm phỏng vấn (gợi ý của site).",
        },
        {
          t: "**Tập whiteboard** — vẽ trọn một bài system design trên công cụ ảo, có bấm giờ.",
          why: "Kéo hộp, nối mũi tên chậm hơn vẽ tay; tập trước để không mất giờ vì thao tác. Amazon còn gợi ý whiteboard web miễn phí như Miro, hoặc vẽ ra giấy rồi giơ lên camera (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview).",
        },
        {
          t: "**Dọn màn hình** — bật Do Not Disturb, đóng tab và ứng dụng riêng tư.",
          why: "Trên Windows, Do Not Disturb nằm ở Settings, System, Notifications (https://support.microsoft.com/en-gb/windows/experience/notifications-and-do-not-disturb-in-windows). Thông báo bật lên giữa lúc chia sẻ màn hình làm lộ thông tin và làm cả hai bên mất tập trung.",
        },
        {
          t: "**Chọn chỗ ngồi** — phòng đủ sáng, yên tĩnh, ít thứ gây xao nhãng.",
          why: "Lời khuyên của trang phỏng vấn từ xa của Amazon (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview). Cắm sạc máy và báo người cùng mạng tránh tải nặng là gợi ý của site.",
        },
      ],
    },
    {
      title: "Trong buổi: sự cố hay gặp",
      table: {
        head: ["Sự cố", "Làm gì"],
        rows: [
          {
            cells: ["**Rớt mạng, treo hình**", "Thoát phòng họp rồi vào lại; quay lại thì tóm tắt chỗ đang dừng."],
            why: "Amazon dặn đóng rồi vào lại cuộc họp khi gặp lỗi kỹ thuật (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview). Câu tóm tắt ngắn giúp interviewer bắt lại mạch nhanh (gợi ý của site).",
          },
          {
            cells: ["**Vẫn không vào được**", "Gọi số điện thoại dial-in trong lời mời, hoặc báo recruiter."],
            why: "Amazon dặn gọi số miễn phí ghi trong lời mời khi vẫn không kết nối được (https://atoz.amazon/en-us/jobs/hiring-process/remote-interview). Lưu sẵn số recruiter để báo khi cả hai cách đều hỏng (gợi ý của site).",
          },
          {
            cells: ["**Lộ cửa sổ riêng**", "Chia sẻ đúng một cửa sổ ứng dụng thay vì toàn màn hình."],
            why: "Zoom cho chọn chia sẻ toàn màn hình hoặc từng cửa sổ ứng dụng, và hiện thông báo khi người khác đã thấy màn hình của bạn (https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0060596).",
          },
          {
            cells: ["**Âm thanh máy lọt vào**", "Tắt tuỳ chọn chia sẻ âm thanh máy khi chỉ cần code hoặc sơ đồ."],
            why: "Với tuỳ chọn “Share sound” của Zoom, mọi âm thanh máy phát đều được chia sẻ vào cuộc họp (https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0060596).",
          },
          {
            cells: ["**Không chắc người kia thấy gì**", "Hỏi thẳng “Anh, chị thấy màn hình của tôi chưa?” trước khi giải."],
            why: "Gợi ý của site. Hỏi mất năm giây, còn giải năm phút trên màn hình người kia không thấy thì mất cả đoạn đó.",
          },
        ],
      },
    },
    {
      title: "Sau buổi: theo thứ tự",
      flow: true,
      points: [
        {
          t: "**Ghi lại** — câu đã hỏi, chỗ trả lời yếu, ngay trong ngày.",
          why: "Gợi ý của site. Danh sách này dùng cho vòng sau ở cùng công ty và cho buổi tập tiếp theo; để vài ngày là quên chi tiết.",
        },
        {
          t: "**Cảm ơn ngắn** — vài câu qua recruiter, nhắc một ý cụ thể từ buổi nói chuyện.",
          why: "Gợi ý của site, không phải yêu cầu của quy trình. Tin dài, kèm giải lại bài, không sửa được điều đã chấm và dễ làm phiền.",
        },
        {
          t: "**Hỏi mốc thời gian** — hỏi khi nào có kết quả; quá mốc thì nhắc một lần, lịch sự.",
          why: "Gợi ý của site. Hỏi mốc từ cuối buổi hoặc qua recruiter giúp bạn không đoán kết quả từ sự im lặng.",
        },
        {
          t: "**Xin feedback** — hỏi recruiter điểm cần cải thiện; có thể chỉ nhận kết quả, không có chi tiết.",
          why: "Gợi ý của site. Hỏi câu cụ thể (“vòng nào yếu nhất?”) dễ được trả lời hơn câu chung. Ở team match, hỏi feedback sau mỗi cuộc gọi: xem Vòng hiring manager & team match.",
        },
        {
          t: "**Nếu trượt** — hỏi recruiter thời gian chờ trước khi nộp lại (cooldown) và giữ liên lạc.",
          why: "Mỗi công ty có quy định riêng và có thể phụ thuộc vòng đã qua, nên hỏi trực tiếp thay vì tin số trên diễn đàn. Có offer thì sang bước tiếp: xem Đọc offer & đàm phán.",
        },
      ],
    },
  ],
  tips: [
    "Mở sẵn một trang whiteboard trống và một file code trống trước giờ hẹn vài phút (gợi ý của site).",
    {
      t: "Rớt mạng không phải lỗi của bạn; xử lý bình tĩnh, rõ ràng cũng là tín hiệu tốt.",
      why: "Gợi ý của site. Interviewer chấm cách bạn giao tiếp suốt buổi, kể cả lúc có sự cố; xem Quy trình & rubric phỏng vấn.",
    },
  ],
  cards: [
    [
      "Vì sao nên chia sẻ một cửa sổ thay vì toàn màn hình?",
      "Toàn màn hình làm lộ thông báo, tab riêng tư; Zoom cho chọn chia sẻ đúng một cửa sổ ứng dụng.",
    ],
    [
      "Rớt mạng giữa buổi thì làm gì?",
      "Thoát rồi vào lại phòng họp; vẫn hỏng thì gọi số dial-in trong lời mời hoặc báo recruiter, rồi tóm tắt chỗ đang dừng.",
    ],
    [
      "Trượt phỏng vấn thì bao lâu được nộp lại?",
      "Tuỳ công ty và vòng đã qua; hỏi recruiter thời gian chờ (cooldown) thay vì tin con số trên diễn đàn.",
    ],
  ],
});
