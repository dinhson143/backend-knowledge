BK.topic({
  id: "prod-troubleshooting",
  track: "sd",
  section: "sd-core",
  title: "Troubleshooting sự cố production",
  goal: "Thu hẹp nguyên nhân sự cố bằng problem statement, chia đôi đường request và USE method",
  needs: ["observability", "incident-response"],
  tldr: {
    t: "**Troubleshooting** (chẩn đoán sự cố) là vòng lặp: nói rõ triệu chứng, khoanh vùng theo tải, chia đôi đường đi request, soi từng tài nguyên, rồi kiểm **một giả thuyết** mỗi lần.",
    why: "Google SRE mô tả quy trình gồm báo cáo, triage, quan sát, chẩn đoán, kiểm và sửa, và gọi nó là phương pháp giả thuyết–suy diễn (https://sre.google/sre-book/effective-troubleshooting/). Điều phối người và giảm thiểu: xem Incident Response & Postmortem.",
  },
  story: {
    problem: "p99 tăng gấp năm, cả đội mở dashboard quen, mỗi người đổi một tham số, hai giờ sau vẫn không ai chắc vì sao.",
    idea: "Đi từ câu hỏi cụ thể, loại dần nửa hệ thống còn khoẻ, và chỉ đổi một thứ khi đã đoán trước kết quả.",
    tradeoff: "Chậm hơn đoán mò ở mười phút đầu, nhưng không lạc vào giả thuyết sai và để lại ghi chép cho postmortem.",
  },
  diagrams: [
    {
      src: "content/svg/prod-troubleshooting-loop.svg",
      caption: "Vòng chẩn đoán bảy bước, giả thuyết sai thì quay lại khoanh vùng; ví dụ chia đôi chuỗi LB, API, cache, DB.",
      source: "https://sre.google/sre-book/effective-troubleshooting/",
    },
  ],
  sections: [
    {
      title: "Vòng chẩn đoán",
      intro: "Bước sau dùng phạm vi bước trước đã thu hẹp. Sự cố nặng thì giảm thiểu trước rồi mới vào vòng này.",
      flow: true,
      points: [
        {
          t: "**Viết problem statement** — mong đợi gì, thấy gì, từ lúc nào, ai bị ảnh hưởng, có tái hiện được không.",
          why: "Brendan Gregg đặt các câu hỏi: đã từng chạy tốt chưa, gần đây đổi gì về phần mềm, phần cứng hay tải, đo được bằng latency không, chỉ mình bị hay cả người khác (https://www.brendangregg.com/methodology.html). Google SRE cũng đòi báo cáo nêu hành vi mong đợi, hành vi thực tế và cách tái hiện (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Triage** — đánh giá mức ảnh hưởng; nặng thì ưu tiên cho hệ thống chạy lại, giữ log làm bằng chứng.",
          why: "Google SRE nói ưu tiên đầu tiên là làm hệ thống chạy tốt nhất có thể trong hoàn cảnh đó, không phải tìm nguyên nhân gốc (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Khoanh vùng theo tải** — tách metric theo endpoint, tenant, region, version để biết ai gây tải và tải nào lỗi.",
          why: "Gregg gọi bước này là workload characterization: ai gây tải, vì sao, tải là gì, thay đổi thế nào theo thời gian (https://www.brendangregg.com/methodology.html). Lỗi chỉ ở một version hay một tenant đã loại phần lớn giả thuyết.",
        },
        {
          t: "**Chia đôi đường đi request** — đo ở giữa chuỗi component, bỏ nửa còn khoẻ, lặp lại tới khi còn một chặng.",
          why: "Google SRE gọi là divide and conquer: đi lần theo stack, hoặc bisection chia đôi hệ thống mỗi bước (https://sre.google/sre-book/effective-troubleshooting/). Trace có span cho từng hop chính là công cụ chia đôi sẵn có. Khi đã biết service nào chậm, xem Production Profiling.",
        },
        {
          t: "**Soi tài nguyên bằng USE** — với mỗi tài nguyên, xem utilization, saturation và errors.",
          why: "Utilization là thời gian tài nguyên bận; saturation là việc phải chờ, thường đo bằng độ dài queue; errors là số sự kiện lỗi (https://www.brendangregg.com/usemethod.html). Lập danh sách tài nguyên trước (CPU, RAM, đĩa, mạng, connection pool) để biết mình chưa xem chỗ nào. Lệnh và cột cần đọc trên một host: xem Chẩn đoán một host Linux.",
        },
        {
          t: "**Kiểm một giả thuyết** — ghi dự đoán trước, kiểm khả năng cao nhất trước, chỉ đổi một thứ mỗi lần.",
          why: "Google SRE khuyên kiểm nguyên nhân dễ xảy ra nhất trước, coi chừng yếu tố gây nhiễu, và ghi lại đã làm gì, kết quả ra sao (https://sre.google/sre-book/effective-troubleshooting/). Đổi hai thứ cùng lúc thì không biết thứ nào có tác dụng.",
        },
        {
          t: "**Sửa và chứng minh** — xác nhận metric trở về mức cũ sau khi sửa, rồi viết postmortem.",
          why: "Google SRE lưu ý chứng minh chắc chắn một yếu tố gây ra lỗi, bằng cách tái hiện theo ý muốn, thường khó trong production; môi trường non-production giúp tái hiện (https://sre.google/sre-book/effective-troubleshooting/).",
        },
      ],
    },
    {
      title: "Anti-method: cách điều tra làm mất giờ",
      table: {
        head: ["Anti-method", "Biểu hiện", "Làm thay vào đó"],
        rows: [
          {
            cells: ["Streetlight", "Chỉ chạy công cụ quen tay và tìm lỗi hiển nhiên.", "Lập danh sách tài nguyên rồi xem từng cái."],
            why: "Gregg mô tả: chọn công cụ vì quen, vì thấy trên mạng hoặc ngẫu nhiên, chạy rồi tìm lỗi hiển nhiên (https://www.brendangregg.com/methodology.html). Lỗi nằm ngoài tầm công cụ quen thì không bao giờ thấy.",
          },
          {
            cells: ["Random change", "Đổi tham số ngẫu nhiên, giữ cái nào trông nhanh hơn.", "Nêu giả thuyết và dự đoán trước khi đổi."],
            why: "Gregg mô tả vòng: đo baseline, đổi một tham số ngẫu nhiên theo hai chiều, giữ nếu tốt hơn, rồi lặp (https://www.brendangregg.com/methodology.html). Vòng này không dựa trên hiểu biết nào về nguyên nhân.",
          },
          {
            cells: ["Blame someone else", "Đẩy lỗi sang component của đội khác mà chưa có bằng chứng.", "Đưa số đo cho thấy chặng đó chậm."],
            why: "Gregg mô tả vòng: chọn component mình không phụ trách, đoán lỗi ở đó, chuyển sang đội kia; bị bác bỏ thì chọn component khác (https://www.brendangregg.com/methodology.html).",
          },
          {
            cells: ["Ngựa vằn", "Đuổi theo giả thuyết hiếm hoặc lặp lại nguyên nhân lần trước.", "Kiểm nguyên nhân phổ biến trước."],
            why: "Google SRE liệt kê lỗi này: đưa giả thuyết rất khó xảy ra, hoặc tin nguyên nhân cũ lặp lại chỉ vì nó từng xảy ra (https://sre.google/sre-book/effective-troubleshooting/).",
          },
        ],
      },
    },
    {
      title: "Đọc tín hiệu cho đúng",
      points: [
        {
          t: "**Correlation không phải causation** — hai metric cùng xấu có thể chung một nguyên nhân ẩn.",
          why: "Ví dụ của Google: mất điện gây cả mất gói và hỏng đĩa. Hệ thống càng nhiều metric thì càng chắc có metric tương quan ngẫu nhiên (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Metric không liên quan** — chỉ đọc metric trả lời câu hỏi đang kiểm, đọc sai thì đuổi bóng.",
          why: "Google SRE nêu việc nhìn triệu chứng không liên quan hoặc hiểu sai metric là bẫy đầu tiên của troubleshooting (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Saturation báo sớm hơn utilization** — queue dài ra khi utilization trung bình còn trông ổn.",
          why: "Utilization trung bình theo phút che các đợt bận ngắn; saturation đo việc đang phải chờ (https://www.brendangregg.com/usemethod.html). Connection pool có `pending` > 0 kéo dài là dấu hiệu saturation.",
        },
        {
          t: "**CPU steal time trên VM** — cột `st` cao nghĩa là vCPU sẵn sàng chạy nhưng phải chờ CPU vật lý đang phục vụ máy khác.",
          why: "Steal là thời gian hypervisor (lớp chia một máy vật lý cho nhiều VM) dành CPU cho hệ điều hành khác (https://man7.org/linux/man-pages/man5/proc_stat.5.html). AWS khuyên giữ steal dưới 5% và kiểm tra khi nó liên tục trên 10% (https://repost.aws/knowledge-center/ec2-troubleshoot-cpu-utilization). Nguyên nhân thường gặp là instance láng giềng trên cùng host vật lý dùng nhiều CPU. So steal giữa các host: chỉ vài host cao thì thay host đó, mọi host cùng cao thì cần thêm capacity hoặc chia lại tải.",
        },
        {
          t: "**Ghi lại kết quả âm** — giả thuyết bị loại thì ghi lại, không xoá.",
          why: "Google SRE coi kết quả âm là kết luận có giá trị: người sau không phải thử lại, và nó thu hẹp phạm vi (https://sre.google/sre-book/effective-troubleshooting/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"debug p99 tăng thế nào\" thì trả lời theo vòng: problem statement, khoanh vùng, chia đôi bằng trace, USE, kiểm giả thuyết.",
    "Đưa ra giả thuyết kèm cách bác bỏ nó: \"nếu là DB thì span DB phải chậm theo\".",
  ],
  cards: [
    ["Ba thành phần của USE method là gì?", "Utilization (bận bao lâu), saturation (việc phải chờ, như độ dài queue), errors (số lỗi), xét cho từng tài nguyên."],
    ["Streetlight anti-method là gì?", "Chỉ dùng công cụ quen và tìm lỗi hiển nhiên, thay vì xét có hệ thống từng tài nguyên."],
    ["Vì sao chỉ đổi một thứ mỗi lần kiểm?", "Đổi nhiều thứ thì không biết thay đổi nào gây ra kết quả, và có thể giữ lại thay đổi vô ích."],
  ],
});
