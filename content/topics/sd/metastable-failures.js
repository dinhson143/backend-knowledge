BK.topic({
  id: "metastable-failures",
  track: "sd",
  section: "sd-core",
  title: "Metastable Failures",
  goal: "Nhận ra vòng phản hồi giữ hệ thống sập sau khi nguyên nhân đã hết và phá vòng đó",
  needs: ["resilience", "caching"],
  tldr: {
    t: "**Metastable failure**: một **trigger** ngắn đẩy hệ thống vào trạng thái goodput gần 0, và một **sustaining effect** giữ nó ở đó dù trigger đã hết. Sửa vòng phản hồi, không chỉ sửa trigger.",
    why: "Bronson và cộng sự đặt tên cho mẫu lỗi này sau khoảng mười năm vận hành hệ phân tán cỡ rất lớn (https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf). Vòng phản hồi thường sinh từ chính tính năng tăng hiệu quả hoặc độ tin cậy: retry, cache, failover.",
  },
  story: {
    problem: "Switch mất 10 giây rồi hồi phục, nhưng DB vẫn quá tải mãi vì mọi query đều timeout và bị retry.",
    idea: "Tìm vòng tự duy trì (retry, cache rỗng, xử lý lỗi đắt) và thiết kế để nó tự tắt khi quá tải.",
    tradeoff: "Chạy xa ngưỡng an toàn tốn tài nguyên; tắt retry, bỏ request khi quá tải làm một phần user thấy lỗi.",
  },
  diagrams: [
    {
      src: "content/svg/metastable-failures-states.svg",
      caption: "Ví dụ DB 300 QPS có retry sau 1 giây: từ stable sang vulnerable, một trigger 10 giây đẩy tải lên 560 QPS và vòng retry giữ hệ ở metastable; khớp năm pha vòng đời sự cố.",
      source: "https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf",
    },
  ],
  sections: [
    {
      title: "Vòng đời một sự cố metastable",
      flow: true,
      points: [
        {
          t: "**Stable** — tải thấp tới mức kể cả khi có trigger, hệ thống vẫn tự hồi phục.",
          why: "Ví dụ trong bài báo: DB chịu 300 QPS, app retry query sau 1 giây. Dưới 150 QPS thì kể cả mọi request bị retry, DB vẫn gánh được (https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf).",
        },
        {
          t: "**Vulnerable** — vẫn khoẻ, nhưng chỉ cần một trigger là không tự về được.",
          why: "Trên 150 QPS là vùng này. Đây không phải quá tải: hệ thống có thể chạy ở đây hàng tháng, và nhiều đội cố ý chạy ở đây vì hiệu quả hơn.",
        },
        {
          t: "**Trigger** — sự kiện ngắn làm tạm quá tải: tải tăng đột ngột, deploy lỗi, mất cache, mạng chập chờn.",
          why: "Nghiên cứu 22 sự cố từ 11 tổ chức: khoảng 45% trigger do lỗi của kỹ sư như cấu hình hoặc deploy, khoảng 35% do tải tăng đột ngột, 45% có nhiều hơn một trigger (https://www.usenix.org/conference/osdi22/presentation/huang-lexiang).",
        },
        {
          t: "**Metastable** — sustaining effect giữ quá tải dù trigger đã hết; goodput gần 0.",
          why: "Ở 280 QPS, sau 10 giây mất mạng, latency DB tăng, mọi query bị retry nên tải thành 560 QPS. Query nào cũng timeout, nên app không còn kết quả hữu ích nào.",
        },
        {
          t: "**Recovery** — cần một cú đẩy mạnh: giảm tải xuống dưới ngưỡng, đổi policy retry, hoặc khởi động lại.",
          why: "Ví dụ trên chỉ hồi phục khi tải dưới 150 QPS hoặc retry dưới 20 QPS. Load shedding là cách được dùng nhiều nhất, ở hơn 50% sự cố, nhưng khó biết phải giảm bao nhiêu.",
        },
      ],
    },
  ],
  table: {
    head: ["Sustaining effect", "Vòng phản hồi", "Cách phá vòng"],
    rows: [
      {
        cells: ["Retry", "Request chậm bị retry, tải tăng, request càng chậm", "Retry budget; retry ưu tiên thấp"],
        why: "Retry duy trì hơn 50% sự cố được nghiên cứu (https://www.usenix.org/conference/osdi22/presentation/huang-lexiang). Retry ưu tiên thấp thì request mới của user vẫn thành công, nên retry tự hết.",
      },
      {
        cells: ["Look-aside cache rỗng", "Cache trống, DB chậm, app timeout nên không ghi lại cache", "Read-through cache tự nạp dù client đã bỏ"],
        why: "Hit rate 90% cho DB 300 QPS phục vụ được 3.000 QPS. Mất cache thì query vào DB gấp 10 lần. Read-through cache có timeout rộng nên vẫn nạp dần và hit rate tăng trở lại.",
      },
      {
        cells: ["Xử lý lỗi đắt", "Đường lỗi tốn CPU, I/O hơn đường thành công", "Giảm tải ngay; về lâu dài làm đường lỗi rẻ"],
        why: "Đường lỗi thường viết cho dễ debug: lấy stack trace, tra DNS tên client, ghi đĩa, gửi log tập trung. Hết tài nguyên thì xử lý lỗi càng làm thiếu thêm, và cách tức thời duy nhất là giảm tải. Bronson đề xuất tối ưu cả đường lỗi: đẩy lỗi qua hàng đợi có giới hạn, tràn thì chỉ tăng bộ đếm, lấy mẫu stack trace (https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf).",
      },
      {
        cells: ["GC trong lúc quá tải", "Hàng đợi dài giữ nhiều object, GC chạy nhiều, xử lý chậm hơn", "Giảm tải có thể chưa đủ, phải khởi động lại service"],
        why: "Huang và cộng sự mô tả sự cố ở Twitter: hàng đợi dài tăng áp lực bộ nhớ và việc mark-and-sweep, job chậm đi nên hàng đợi càng dài. Load shedding đưa tải xuống thấp hơn trước đợt tăng tải hơn 20% mà GC vẫn bận, tỉ lệ thành công chỉ hồi khi service được khởi động lại (https://www.usenix.org/conference/osdi22/presentation/huang-lexiang). Đây là khuếch đại do giảm năng lực, khác loại do tăng tải như retry.",
      },
    ],
  },
  points: [
    {
      t: "**Root cause là sustaining effect, không phải trigger.**",
      why: "Nhiều trigger khác nhau dẫn tới cùng một trạng thái hỏng, nên chặn từng trigger không ngăn sự cố sau. Postmortem thường đổ cho trigger rồi tuyên bố đã sửa, và sự cố lặp lại.",
    },
    {
      t: "**Quá tải kéo dài: đổi policy** — tắt retry và failover, xử lý LIFO, thu nhỏ hàng đợi, bỏ bớt request.",
      why: "Bronson đề xuất đo **min queueing latency** trong một cửa sổ trượt, như CoDel. Min nhỏ nghĩa là hàng đợi từng rỗng, chỉ là đột biến. Min lớn suốt cửa sổ thì chuyển sang policy giữ goodput.",
    },
    {
      t: "**Thử bằng trigger ở nhiều cỡ**: hệ thống hồi phục hay không có thể đổi chỉ vì chênh 2% CPU.",
      why: "Thí nghiệm của Huang: trigger 10 giây giảm 78% CPU thì hồi phục; giảm 80% thì kẹt, goodput giảm khoảng 90%. Cùng trigger với tải thấp hơn khoảng 30% thì hệ thống chịu được (https://www.usenix.org/conference/osdi22/presentation/huang-lexiang).",
    },
    {
      t: "**Tối ưu ca thường xong đừng cắt luôn phần dư** của tầng phía sau.",
      why: "Cache tốt hơn làm DB nhàn, nên đội dễ thu hồi bớt DB. Hệ thống khi đó chạy xa hơn trên ngưỡng vulnerable và không còn hồi phục được khi mất cache.",
    },
    {
      t: "**Đếm hệ số khuếch đại tệ nhất** của retry và failover qua mọi tầng.",
      why: "Bronson kể một hệ phân tán địa lý thêm retry và đích failover cho ổn định: khuếch đại xấu nhất vượt 100 lần. Nó vẫn sập vì một backend chỉ vài phần trăm request dùng.",
    },
  ],
  tips: [
    "Hỏi \"vì sao sự cố kéo dài sau khi đã rollback\": trả lời bằng sustaining effect, rồi nêu retry budget, cache warm-up, load shedding.",
    {
      t: "Postmortem nên có hai câu riêng: trigger là gì, và vòng nào giữ hệ thống ở trạng thái hỏng.",
      why: "Sửa trigger chỉ chặn đúng lần đó. Sửa vòng phản hồi chặn mọi trigger dẫn về cùng trạng thái.",
    },
  ],
  cards: [
    [
      "Metastable failure khác quá tải do DDoS ở đâu?",
      "DDoS dừng thì hệ thống tự về. Metastable thì vẫn hỏng sau khi trigger hết, vì vòng phản hồi tự duy trì quá tải.",
    ],
    [
      "Vì sao mất look-aside cache có thể làm sập mãi?",
      "DB quá tải nên app timeout và không ghi lại cache; cache rỗng tiếp tục dồn tải vào DB.",
    ],
    [
      "Trạng thái vulnerable là gì?",
      "Hệ thống khoẻ và không quá tải, nhưng một trigger ngắn đủ đẩy nó vào trạng thái không tự hồi phục.",
    ],
  ],
  related: ["retry-storm", "stampede"],
});
