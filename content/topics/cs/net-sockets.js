BK.topic({
  id: "net-sockets",
  track: "cs",
  section: "cs-net",
  title: "Socket & giới hạn kết nối",
  goal: "Tính số kết nối tối đa và nhận ra hết ephemeral port",
  needs: ["net-tcp-deep", "os-file-descriptors"],
  tldr: {
    t: "Mỗi kết nối TCP là một **cặp socket** (IP, port hai đầu) và chiếm một file descriptor. Server thường hết fd trước; client gọi một đích hết **ephemeral port** trước.",
    why: "Server dùng một port nghe cho mọi kết nối, nên giới hạn là số fd. Client chỉ đổi được port nguồn khi IP và port đích cố định.",
  },
  story: {
    problem: "Tải tăng, server log `EMFILE` còn client log `EADDRNOTAVAIL`, dù CPU rảnh.",
    idea: "Biết mỗi phía hết tài nguyên nào: fd ở server, ephemeral port ở client.",
    tradeoff: "Tăng giới hạn chỉ lùi điểm gãy; sửa gốc là tái dùng kết nối.",
  },
  table: {
    head: ["Giới hạn", "Mặc định Linux", "Hết thì"],
    rows: [
      {
        cells: ["`RLIMIT_NOFILE` mỗi process", "Soft limit, nâng tới hard limit", "`accept()` lỗi `EMFILE`"],
        why: "Process không có quyền chỉ nâng được soft limit tới hard limit (https://man7.org/linux/man-pages/man2/getrlimit.2.html).",
      },
      ["Giới hạn file toàn hệ thống", "Theo cấu hình kernel", "`accept()` lỗi `ENFILE`"],
      {
        cells: ["`ip_local_port_range`", "32768 đến 60999", "`connect()` hết port nguồn"],
        why: "Khoảng này có 28 232 port cho mỗi bộ (IP nguồn, IP đích, port đích) (https://docs.kernel.org/networking/ip-sysctl.html).",
      },
      {
        cells: ["`somaxconn` (trần `backlog`)", "4096, trước Linux 5.4 là 128", "Kết nối mới bị bỏ"],
        why: "Accept queue đầy khi app gọi `accept()` chậm hơn tốc độ kết nối tới (https://man7.org/linux/man-pages/man2/listen.2.html). Hai queue của `listen()`: xem TCP chuyên sâu.",
      },
    ],
  },
  points: [
    {
      t: "**Socket là một fd**: `accept()` trả về fd mới cho mỗi kết nối, socket đang nghe giữ nguyên (https://man7.org/linux/man-pages/man2/accept.2.html).",
      why: "Vì vậy số kết nối đồng thời của một process không vượt được `RLIMIT_NOFILE` trừ các fd khác như file log.",
    },
    {
      t: "**Kết nối định danh bằng cặp socket** (https://www.rfc-editor.org/rfc/rfc9293#section-3.4.1). Server port 443 nhận được rất nhiều kết nối vì mỗi client có IP, port khác nhau.",
      why: "Port nghe không phải tài nguyên bị chia; mỗi kết nối tốn fd và bộ nhớ buffer.",
    },
    {
      t: "**Ephemeral port**: `connect()` trên socket chưa `bind()` được gán một port rảnh ngẫu nhiên (https://man7.org/linux/man-pages/man7/ip.7.html).",
      why: "Mở-đóng liên tục tới cùng một đích làm port kẹt trong TIME_WAIT ở phía đóng trước. Gọi qua một proxy càng dễ hết, vì mọi kết nối cùng đích.",
    },
    "Sửa hết port: **connection pool**, keep-alive, thêm IP nguồn hoặc IP đích. Mở rộng `ip_local_port_range` chỉ là giải pháp tạm.",
    "Sửa hết fd: tìm chỗ rò trước, rồi mới nâng `nofile`. Xem File Descriptor & ulimit.",
  ],
  sections: [
    {
      title: "Ví dụ: xem các giới hạn trên Linux",
      code: {
        lang: "bash",
        lines: [
          ["ulimit -n", "Soft limit `RLIMIT_NOFILE` của shell hiện tại."],
          ["cat /proc/sys/net/ipv4/ip_local_port_range", "Khoảng ephemeral port."],
          ["cat /proc/sys/net/core/somaxconn", "Trần của `backlog`."],
          ["ss -s", "Tổng số socket theo trạng thái, gồm TIME_WAIT."],
          ["ls /proc/<pid>/fd | wc -l", "Số fd một process đang mở."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"server chịu bao nhiêu kết nối\": nói giới hạn fd và bộ nhớ, không phải 65 535 port.",
  ],
  cards: [
    ["Server port 443 có bị giới hạn 65 535 kết nối không?", "Không. Kết nối khác nhau ở IP, port của client; giới hạn thật là fd và bộ nhớ."],
    ["Client hết ephemeral port khi nào?", "Mở nhiều kết nối ngắn tới cùng IP, port đích; port kẹt TIME_WAIT, `connect()` lỗi."],
    ["Vì sao service gọi mọi thứ qua một proxy dễ hết port hơn?", "Mọi kết nối có chung IP và port đích, nên chỉ port nguồn thay đổi được, khoảng 28 nghìn port."],
  ],
});
