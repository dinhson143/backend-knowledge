BK.sim({
  id: "io-epoll-kqueue",
  title: "epoll edge-triggered: vì sao đọc dở rồi chờ thì treo",
  topics: ["io-epoll-kqueue"],
  scenario: "Bên ghi đẩy 2 kB vào một pipe; app theo dõi đầu đọc `rfd` bằng epoll ở chế độ **edge-triggered**, đọc 1 kB rồi quay lại `epoll_wait`.",
  context: "**Level-triggered** (mặc định) báo fd mỗi lần chờ khi còn dữ liệu chưa đọc; **edge-triggered** (`EPOLLET`) chỉ báo khi trạng thái fd **đổi**, tức khi có dữ liệu mới tới. Theo dõi dưới Pipe: số byte còn trong buffer; dưới epoll: fd nào đang chờ được báo (https://man7.org/linux/man-pages/man7/epoll.7.html).",
  nodes: [
    { id: "w", x: 100, y: 150, label: "Bên ghi pipe", s: "chưa gửi" },
    { id: "pipe", x: 330, y: 150, label: "Pipe (rfd)", s: "buffer 0 kB" },
    { id: "ep", x: 560, y: 60, label: "epoll", s: "chưa theo dõi" },
    { id: "app", x: 700, y: 170, label: "App: vòng lặp", s: "khởi động" },
  ],
  variants: [
    {
      name: "Đọc 1 kB rồi chờ",
      steps: [
        {
          note: "App đăng ký `rfd` với `EPOLLIN | EPOLLET`.",
          msgs: [["app", "ep", "epoll_ctl ADD rfd"], ["ep", "app", "OK", "ok"]],
          set: { ep: "theo dõi rfd · ET", app: "chờ epoll_wait" },
          detail: "`epoll_ctl` thêm fd vào **interest list** trong kernel một lần; các vòng sau chỉ gọi `epoll_wait`. Cờ `EPOLLET` bật edge-triggered, bỏ cờ này thì epoll chạy level-triggered (https://man7.org/linux/man-pages/man2/epoll_ctl.2.html).",
        },
        {
          note: "Bên ghi đẩy **2 kB** vào pipe: buffer từ rỗng thành có dữ liệu, tức trạng thái fd vừa đổi; lần đổi này gọi là một **cạnh** (edge).",
          msgs: [["w", "pipe", "write 2 kB"], ["pipe", "ep", "rfd đọc được", "ok"]],
          set: { w: "đã gửi 2 kB", pipe: "buffer 2 kB", ep: "sẵn sàng: rfd" },
          detail: "Kernel đưa `rfd` vào ready list vì trạng thái vừa đổi từ \"không đọc được\" sang \"đọc được\". Edge-triggered chỉ phản ứng với những lần đổi như vậy.",
        },
        {
          note: "`epoll_wait` trả về `rfd`, app được đánh thức.",
          msgs: [["ep", "app", "rfd sẵn sàng", "ok"]],
          set: { ep: "đã báo rfd", app: "xử lý rfd" },
          detail: "Đến đây hai chế độ giống nhau. Khác biệt nằm ở lần gọi `epoll_wait` tiếp theo, khi buffer vẫn còn dữ liệu.",
        },
        {
          note: "App đọc **1 kB**, còn 1 kB nằm lại trong buffer.",
          msgs: [["app", "pipe", "read 1 kB"], ["pipe", "app", "1 kB", "ok"]],
          set: { pipe: "buffer 1 kB", app: "đã đọc 1 kB" },
          detail: "Lệnh `read` chỉ lấy đúng số byte app xin. Phần còn lại vẫn nằm trong buffer, nhưng không có byte mới nào tới nên trạng thái fd không đổi.",
        },
        {
          note: "App gọi `epoll_wait` lần nữa và **bị chặn**, dù buffer còn 1 kB.",
          msgs: [["app", "ep", "epoll_wait", "warn"]],
          set: { app: "treo ở epoll_wait", ep: "không có cạnh mới" },
          bad: ["app", "pipe"],
          detail: "Edge-triggered chỉ báo khi có thay đổi, và từ lần báo trước không có dữ liệu mới nên không có sự kiện nào. Nếu là level-triggered, lần gọi này trả `rfd` ngay vì buffer còn dữ liệu chưa đọc (https://man7.org/linux/man-pages/man7/epoll.7.html).",
        },
        {
          note: "Bên ghi chờ app trả lời dựa trên 2 kB đã gửi, nên **không gửi thêm**: hai bên chờ nhau.",
          set: { w: "chờ phản hồi", pipe: "1 kB nằm im" },
          bad: ["w", "app"],
          detail: "Cạnh mới chỉ xuất hiện khi bên ghi gửi thêm, nhưng bên ghi lại đang chờ app. man page epoll(7) mô tả đúng tình huống này: `epoll_wait` có thể treo trong khi bên kia đang chờ phản hồi cho dữ liệu đã gửi.",
          lesson: "Với edge-triggered, đọc dở rồi quay lại `epoll_wait` thì phần dữ liệu còn lại không bao giờ được báo lại, vì không có cạnh mới.",
        },
      ],
    },
    {
      name: "Non-blocking, đọc tới EAGAIN",
      steps: [
        {
          note: "App đặt `rfd` là **O_NONBLOCK** rồi đăng ký `EPOLLIN | EPOLLET`.",
          msgs: [["app", "ep", "epoll_ctl ADD rfd"], ["ep", "app", "OK", "ok"]],
          set: { ep: "theo dõi rfd · ET", app: "rfd non-blocking" },
          detail: "Non-blocking là điều kiện để đọc tới cạn: khi hết dữ liệu, `read` trả lỗi `EAGAIN` ngay thay vì chặn thread. man page khuyên dùng `EPOLLET` với fd non-blocking (https://man7.org/linux/man-pages/man7/epoll.7.html).",
        },
        {
          note: "Bên ghi đẩy **2 kB**, `epoll_wait` trả về `rfd`.",
          msgs: [["w", "pipe", "write 2 kB"], ["pipe", "ep", "rfd đọc được", "ok"], ["ep", "app", "rfd sẵn sàng", "ok"]],
          set: { w: "đã gửi 2 kB", pipe: "buffer 2 kB", ep: "đã báo rfd", app: "xử lý rfd" },
          detail: "Giống bản trước: buffer từ rỗng thành có dữ liệu là một cạnh, nên epoll báo `rfd` đúng một lần.",
        },
        {
          note: "App **không** quay lại chờ ngay mà đọc tiếp trong vòng lặp: lấy 1 kB, rồi 1 kB nữa.",
          msgs: [["app", "pipe", "read 1 kB"], ["pipe", "app", "1 kB", "ok"], ["app", "pipe", "read 1 kB"], ["pipe", "app", "1 kB", "ok"]],
          set: { pipe: "buffer 0 kB", app: "đã đọc 2 kB" },
          detail: "Vì sự kiện chỉ đến một lần, app phải tự lấy hết dữ liệu đang có trước khi ngủ lại. Không có ai nhắc lần hai.",
        },
        {
          note: "Lần `read` tiếp theo trả **-1, `EAGAIN`**: buffer đã cạn, app thoát vòng đọc.",
          msgs: [["app", "pipe", "read"], ["pipe", "app", "-1 · EAGAIN", "warn"]],
          set: { app: "gặp EAGAIN · thoát" },
          good: ["app"],
          detail: "`EAGAIN` là tín hiệu \"đã đọc hết những gì đang có\". Nếu `rfd` để chế độ blocking, lần `read` này sẽ chặn thread thay vì trả lỗi, và app lại treo, lần này ở `read`.",
        },
        {
          note: "App gọi `epoll_wait`: buffer rỗng nên chờ là **đúng**, không bỏ sót byte nào.",
          msgs: [["app", "ep", "epoll_wait"]],
          set: { app: "chờ epoll_wait", ep: "chờ cạnh mới" },
          good: ["pipe"],
          detail: "Đây là quy tắc trong epoll(7): chỉ chờ sự kiện sau khi `read` hoặc `write` trả `EAGAIN`. Lúc đó trạng thái \"không đọc được\" là thật, nên lần có dữ liệu sau chắc chắn tạo ra một cạnh.",
        },
        {
          note: "Bên ghi gửi thêm **500 B**: buffer từ rỗng thành có dữ liệu, epoll báo `rfd` lần nữa.",
          msgs: [["w", "pipe", "write 500 B"], ["pipe", "ep", "rfd đọc được", "ok"], ["ep", "app", "rfd sẵn sàng", "ok"]],
          set: { w: "đã gửi thêm 500 B", pipe: "buffer 500 B", ep: "đã báo rfd", app: "xử lý rfd" },
          good: ["app", "ep"],
          detail: "Vòng lặp lặp lại: đọc tới `EAGAIN` rồi mới chờ. Nếu một fd quá bận, đọc cạn nó mỗi vòng có thể làm các fd khác đói; man page gợi ý giữ danh sách fd sẵn sàng và xử lý xoay vòng (https://man7.org/linux/man-pages/man7/epoll.7.html).",
          lesson: "Edge-triggered cần hai điều: fd non-blocking và đọc hoặc ghi tới khi gặp `EAGAIN` rồi mới gọi `epoll_wait`.",
        },
      ],
    },
  ],
});
