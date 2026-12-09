BK.topic({
  id: "fan-out-timeline",
  track: "sd",
  section: "sd-patterns",
  title: "Fan-out on Write & Fan-out on Read",
  goal: "Chọn push, pull hay hybrid để dựng timeline theo số follower và tỉ lệ đọc ghi",
  needs: ["pattern-scaling-reads"],
  tldr: {
    t: "**Fan-out on write** (push) chép id bài vào timeline từng follower lúc đăng; **fan-out on read** (pull) gom bài lúc đọc. Feed lớn chạy **hybrid** theo số follower của tác giả.",
    why: "Push dời chi phí sang lúc ghi: một bài nhân lên theo số follower, đổi lại đọc feed chỉ là một lần đọc list. Pull giữ ghi rẻ nhưng mỗi lần đọc phải hỏi bài của mọi người mình follow rồi merge. Hello Interview chọn push hay pull theo từng tài khoản, gọi là hybrid (https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-news-feed).",
  },
  story: {
    problem: "Mở feed bằng cách query bài của vài trăm người mình follow rồi sort thì chậm dần khi số follow tăng.",
    idea: "Tính sẵn timeline lúc đăng bài, chỉ kéo bài lúc đọc với số ít tài khoản có quá nhiều follower.",
    tradeoff: "Ghi khuếch đại theo số follower, timeline trễ một nhịp, và đọc phải merge hai nguồn.",
  },
  diagrams: [
    {
      src: "content/svg/fan-out-timeline-hybrid.svg",
      caption: "Bài của tác giả thường được push id vào timeline từng follower lúc đăng; bài của tài khoản lớn được kéo lúc đọc rồi merge theo thời gian và hydrate theo lô.",
      source: "https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-news-feed",
    },
  ],
  table: {
    head: ["Tiêu chí", "Fan-out on write (push)", "Fan-out on read (pull)"],
    rows: [
      {
        cells: ["Lúc đăng bài", "Ghi id bài vào timeline của từng follower.", "Chỉ lưu bài một lần theo tác giả."],
        why: "Tác giả có F follower thì một bài thành F lần ghi, do worker sau queue làm.",
      },
      {
        cells: ["Lúc đọc feed", "Đọc một list id đã sắp sẵn.", "Query bài mới của mọi người mình follow rồi merge."],
        why: "Pull có latency bằng query chậm nhất trong nhóm, và tải đọc nhân theo số người mình follow. Hello Interview gọi đây là một read fan out thành nhiều request.",
      },
      ["Bài mới hiện khi nào", "Khi worker đã chép xong vào timeline.", "Ngay lần đọc kế tiếp."],
      {
        cells: ["Tốn tài nguyên ở đâu", "Bộ nhớ timeline, kể cả của user lâu không mở app.", "Query và CPU lúc đọc, nhân theo lượt mở feed."],
        why: "Hello Interview ước lượng khoảng 200 id mỗi feed, 10 byte mỗi id, tức khoảng 2 KB mỗi user và khoảng 4 TB cho 2 tỷ user (https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-news-feed).",
      },
      ["Hợp với", "Tác giả ít follower, feed được đọc nhiều hơn ghi.", "Tác giả rất nhiều follower, hoặc user hiếm khi đọc feed."],
    ],
  },
  sections: [
    {
      title: "Đăng bài: đường push",
      intro: "Bốn bước từ lúc lưu bài tới lúc id bài nằm trong timeline của follower.",
      flow: true,
      points: [
        {
          t: "**Lưu bài** — Post Service ghi bài theo tác giả rồi phát event vào queue.",
          why: "Request đăng bài không chờ fan-out, nên vẫn nhanh khi tác giả có nhiều follower. Event nằm trong queue nên worker chết thì việc chép vẫn còn để làm lại.",
        },
        {
          t: "**Kiểm tác giả** — tác giả vượt ngưỡng follower thì dừng, không push.",
          why: "Ngưỡng là tham số chỉnh theo tải thật, và hybrid chọn push hay pull cho từng tài khoản (https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-news-feed). Ngưỡng thấp thì đọc phải merge nhiều, ngưỡng cao thì vẫn có đợt fan-out khổng lồ làm worker tồn đọng.",
        },
        {
          t: "**Lấy follower theo trang** — mỗi trang follower thành một batch ghi riêng.",
          why: "Một tác giả nhiều follower không thành một job khổng lồ: các batch chạy song song trên nhiều worker và retry độc lập.",
        },
        {
          t: "**Chép id vào timeline** — thêm id bài vào timeline của từng follower, giữ vài trăm id mới nhất.",
          why: "Timeline chỉ giữ id nên sửa hay xoá bài không phải sửa hàng triệu bản sao. Kho timeline có thể là Redis list hoặc sorted set; với list, cặp `LPUSH` rồi `LTRIM key 0 99` giữ list không quá 100 phần tử và `LTRIM` khi đó là O(1) (https://redis.io/docs/latest/commands/ltrim/).",
        },
      ],
    },
    {
      title: "Đọc feed: hybrid",
      intro: "Ba bước nối tiếp khi user mở feed trong mô hình hybrid.",
      flow: true,
      points: [
        {
          t: "**Lấy hai nguồn** — đọc timeline đã tính sẵn và bài mới của các tài khoản lớn mình follow, song song.",
          why: "Bài của tài khoản lớn không được push, nên phải kéo lúc đọc. Query này cần index theo tác giả và thời gian, và được cache tốt vì rất nhiều người đọc cùng bài.",
        },
        {
          t: "**Merge theo thời gian** — trộn hai danh sách id, cắt đúng một trang.",
          why: "Mỗi user thường chỉ follow một số ít tài khoản lớn, nên phần pull nhỏ và merge rẻ. Trang sau dùng cursor theo thời điểm của id cuối để không lặp bài.",
        },
        {
          t: "**Hydrate** — lấy nội dung, tác giả, số like của các id bằng một lần đọc theo lô.",
          why: "Bài đã xoá hoặc bị ẩn bị lọc ở bước này, nên timeline không cần dọn ngay. Đọc theo lô từ cache bài viết tránh N+1 query.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**User không hoạt động** — push cho họ là ghi bỏ đi; bỏ qua họ và dựng lại timeline bằng pull khi họ quay lại.",
          why: "Push vẫn ghi vào timeline của user lâu không mở app dù không ai đọc. Dựng lại lúc quay lại tốn một lần pull, rẻ hơn chép mọi bài trong lúc họ vắng.",
        },
        {
          t: "**Follow mới** — chép vài bài gần nhất của người vừa follow vào timeline, không chờ bài kế tiếp.",
          why: "Push chỉ chạy cho bài đăng sau thời điểm follow, nên không backfill thì feed trống phần của người mới follow. Unfollow thì lọc lúc đọc thay vì xoá ngay khỏi timeline.",
        },
        {
          t: "**Retry làm chép trùng** — worker retry có thể ghi một id hai lần; dùng sorted set để ghi lại là idempotent.",
          why: "`ZADD` với member đã có chỉ cập nhật score, sorted set không chứa phần tử trùng (https://redis.io/docs/latest/commands/zadd/). Score là thời điểm đăng nên thứ tự giữ nguyên khi ghi lại. Xem Idempotency.",
        },
        {
          t: "**Timeline khác realtime** — fan-out ghi vào kho timeline; đẩy bài mới tới client đang mở app là bài toán riêng.",
          why: "Đẩy tới client cần kết nối giữ mở (WebSocket, SSE) và biết server nào giữ kết nối của user. Xem Realtime Updates.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi phân bố follower và tỉ lệ đọc ghi trước, rồi đề xuất hybrid có ngưỡng chỉnh được. Xem News Feed (Facebook).",
  ],
  cards: [
    ["Vì sao timeline chỉ lưu post id?", "Timeline nhỏ, sửa hay xoá bài chỉ đổi bản gốc; nội dung lấy lúc đọc bằng một lần đọc theo lô."],
    ["Tài khoản trăm triệu follower đăng bài thì push gặp gì?", "Một bài thành trăm triệu lần ghi, worker tồn đọng; hybrid bỏ push cho tài khoản đó, follower kéo bài lúc đọc."],
    ["Khi nào pull thuần là hợp lý?", "Khi feed ít được đọc so với số bài đăng, hoặc mỗi user follow ít nguồn nên merge lúc đọc rẻ."],
  ],
});
