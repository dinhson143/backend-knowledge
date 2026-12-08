BK.topic({
  id: "net-zero-copy",
  track: "cs",
  section: "cs-net",
  title: "Zero-copy, kTLS & SO_REUSEPORT",
  goal: "Bật đúng sendfile, kTLS, reuseport và nhận ra điều kiện làm chúng mất tác dụng",
  needs: ["net-sockets", "io-buffering-fsync"],
  tldr: {
    t: "**Zero-copy** (gửi không copy qua user space): kernel đẩy byte từ page cache ra socket, app không chạm dữ liệu. Chỉ lợi khi app **không cần đọc hay sửa** byte đó.",
    why: "Vòng `read` rồi `write` copy dữ liệu sang buffer của app rồi copy ngược vào kernel. `sendfile()` làm việc copy trong kernel nên hiệu quả hơn (https://man7.org/linux/man-pages/man2/sendfile.2.html).",
  },
  story: {
    problem: "Bật TLS cho Kafka broker, CPU tăng và throughput giảm dù disk và mạng còn rảnh.",
    idea: "Để kernel chuyển byte từ file sang socket; app chỉ ra lệnh, không giữ dữ liệu trong buffer của mình.",
    tradeoff: "TLS ở user space, nén hay biến đổi payload buộc byte đi qua app, nên zero-copy tắt.",
  },
  diagrams: [
    {
      src: "content/svg/net-zero-copy-read-write-vs-sendfile.svg",
      caption: "Vòng `read` rồi `write` copy dữ liệu qua buffer của app rồi ngược lại kernel, còn `sendfile()` chuyển thẳng từ page cache sang socket.",
      source: "https://kafka.apache.org/41/design/design/",
    },
  ],
  sections: [
    {
      title: "Đường read + write thường",
      intro: "Gửi một file ra mạng bằng `read` rồi `write` đi qua bốn lần copy và hai system call.",
      flow: true,
      points: [
        {
          t: "**Disk vào page cache** — kernel đọc file vào page cache.",
          why: "Bốn bước theo tài liệu thiết kế Kafka (https://kafka.apache.org/41/design/design/). Page cache là bộ nhớ kernel giữ nội dung file vừa đọc, dùng lại cho lần đọc sau.",
        },
        {
          t: "**Page cache vào buffer của app** — `read()` copy sang user space.",
          why: "Đây là copy app phải chịu dù không đọc nội dung, ví dụ khi chỉ trả file tĩnh.",
        },
        {
          t: "**Buffer của app vào socket buffer** — `write()` copy ngược lại kernel.",
          why: "Bước 2 và 3 là hai lần copy mà `sendfile()` bỏ đi, vì dữ liệu đi thẳng từ page cache ra mạng (https://kafka.apache.org/41/design/design/).",
        },
        {
          t: "**Socket buffer ra NIC** — kernel chuyển dữ liệu tới card mạng để gửi.",
          why: "Theo Kafka, dùng `sendfile` thì chỉ còn copy cuối cùng này (https://kafka.apache.org/41/design/design/).",
        },
      ],
    },
    {
      title: "Các tối ưu và khi nào chúng tắt",
      table: {
        head: ["Kỹ thuật", "Bỏ được gì", "Mất tác dụng khi"],
        rows: [
          {
            cells: ["`sendfile()`", "Copy file qua user space khi gửi ra socket", "App phải đọc, sửa hoặc mã hoá byte ở user space"],
            why: "Đầu vào phải là file hỗ trợ kiểu `mmap`, không phải socket. Mỗi lần gọi chuyển tối đa 0x7ffff000 byte, app phải xử lý lần gửi thiếu (https://man7.org/linux/man-pages/man2/sendfile.2.html).",
          },
          {
            cells: ["`splice()`", "Copy qua user space khi chuyển dữ liệu giữa hai fd", "Không đầu nào là pipe"],
            why: "`splice()` chuyển dữ liệu giữa hai fd không copy qua user space, nhưng một trong hai phải là pipe (https://man7.org/linux/man-pages/man2/splice.2.html). Vì vậy chuyển socket sang socket phải đi qua một pipe trung gian.",
          },
          {
            cells: ["`MSG_ZEROCOPY`", "Copy buffer của app khi `send()`", "Mỗi lần ghi nhỏ hơn khoảng 10 KB"],
            why: "Với buffer nhỏ, chi phí ghim trang nhớ lớn hơn chi phí copy. Phải bật `SO_ZEROCOPY` và không sửa buffer tới khi nhận thông báo hoàn tất qua error queue (https://docs.kernel.org/networking/msg_zerocopy.html).",
          },
          {
            cells: ["kTLS (TLS trong kernel)", "Mã hoá ở user space; `sendfile` chạy được với TLS", "Kernel, thư viện TLS hoặc cipher không hỗ trợ"],
            why: "Handshake vẫn ở user space; xong thì app trao key cho kernel qua `setsockopt` `TLS_TX`, `TLS_RX`. `sendfile()` trên socket kTLS cắt file thành record tối đa 2^14 byte (https://docs.kernel.org/networking/tls.html). Linux có kTLS từ 4.13, nên dùng từ 5.2; OpenSSL phải build với `enable-ktls` (https://github.com/nginx/nginx/commit/1fc61b7b1ff182e86078200a59d3c523419c7b3b).",
          },
          {
            cells: ["`SO_REUSEPORT`", "Tranh nhau `accept()` trên một listen socket chung", "Worker bị block vẫn nhận kết nối kernel chia cho nó"],
            why: "Mỗi worker có listen socket riêng cùng port; kernel chia kết nối mới giữa các socket. Có từ Linux 3.9; mọi process bind phải cùng effective UID để chống chiếm port (https://man7.org/linux/man-pages/man7/socket.7.html). Worker bị block giữ cả kết nối đã được chia cho nó (https://www.f5.com/company/blog/nginx/socket-sharding-nginx-release-1-9-1).",
          },
        ],
      },
    },
    {
      title: "Kafka và Nginx dùng thế nào",
      points: [
        {
          t: "**Kafka consumer đọc qua `sendfile`**: nhiều consumer cùng topic dùng chung một bản trong page cache.",
          why: "Dữ liệu vào page cache đúng một lần rồi được dùng lại cho mỗi lần đọc. Consumer bắt kịp producer thì disk gần như không có lượt đọc (https://kafka.apache.org/41/design/design/).",
        },
        {
          t: "**Kafka bật TLS: mất `sendfile`** — broker phải đọc byte lên user space để mã hoá.",
          why: "Tài liệu Kafka ghi thư viện TLS chạy ở user space và Kafka chưa hỗ trợ `SSL_sendfile` trong kernel (https://kafka.apache.org/41/design/design/). Đo lại CPU broker khi bật TLS.",
        },
        {
          t: "**Nginx mặc định `sendfile off`**: phải bật `sendfile on` cho file tĩnh.",
          why: "`sendfile_max_chunk` mặc định 2m từ 1.21.4 để một kết nối nhanh không chiếm hết worker. `directio` tắt `sendfile` cho request đó (https://nginx.org/en/docs/http/ngx_http_core_module.html).",
        },
        {
          t: "**Nginx + kTLS**: từ 1.21.4 dùng `SSL_sendfile()` với OpenSSL 3.0, bật bằng `ssl_conf_command Options KTLS`.",
          why: "Changelog 1.21.4 ghi hỗ trợ `SSL_sendfile()` với OpenSSL 3.0 (https://nginx.org/en/CHANGES). Commit gốc ghi OpenSSL phải build với `enable-ktls` và bật KTLS qua file cấu hình OpenSSL hoặc `ssl_conf_command` (https://github.com/nginx/nginx/commit/1fc61b7b1ff182e86078200a59d3c523419c7b3b). Lợi ích chỉ có khi Nginx gửi file bằng `sendfile`, tức file tĩnh hoặc response đã cache trên đĩa.",
        },
        {
          t: "**Trong code app, dùng API có sẵn** thay vòng `read`/`write`: Python `socket.sendfile()`, Java `FileChannel.transferTo()`.",
          why: "Python dùng `os.sendfile` nếu có, không thì quay về `send()`; không hỗ trợ socket non-blocking (https://docs.python.org/3/library/socket.html#socket.socket.sendfile). Java nói nhiều OS chuyển thẳng từ filesystem cache (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/channels/FileChannel.html).",
        },
        {
          t: "**Gửi header rồi file**: bật `TCP_CORK` để header và đầu file đi chung gói.",
          why: "`tcp(7)` gợi ý dùng `TCP_CORK` trước `sendfile`; kernel giữ dữ liệu tối đa 200 ms rồi gửi dù chưa gỡ cork (https://man7.org/linux/man-pages/man7/tcp.7.html).",
        },
      ],
    },
    {
      title: "Nhận kết nối: reuseport và backlog",
      points: [
        {
          t: "**Nginx `listen ... reuseport`** tạo listen socket riêng cho mỗi worker, nên không cần `accept_mutex`.",
          why: "Có từ Nginx 1.9.1 (https://nginx.org/en/docs/http/ngx_http_core_module.html). `accept_mutex` mặc định `off` từ 1.11.3 và docs nói không cần bật khi dùng `reuseport` (https://nginx.org/en/docs/ngx_core_module.html#accept_mutex). Bài benchmark của Nginx đo latency stdev giảm mạnh, nhưng đó là một phép đo của vendor (https://www.f5.com/company/blog/nginx/socket-sharding-nginx-release-1-9-1).",
        },
        {
          t: "**`reuseport` hợp với tải nhẹ mỗi request**; worker hay block thì làm chậm cả kết nối chưa accept.",
          why: "Kernel đã gán kết nối cho socket của worker đó, nên worker kẹt giữ chúng chờ theo (https://www.f5.com/company/blog/nginx/socket-sharding-nginx-release-1-9-1). Xem NIC Receive Path & NAPI.",
        },
        {
          t: "**Nginx `backlog` mặc định 511** — trên Linux, nâng `somaxconn` thôi chưa đủ, phải đặt cả `backlog`.",
          why: "`backlog` lớn hơn `somaxconn` bị cắt lặng lẽ về `somaxconn` (https://man7.org/linux/man-pages/man2/listen.2.html). Nginx đặt 511 trên các nền không phải FreeBSD, DragonFly, macOS (https://nginx.org/en/docs/http/ngx_http_core_module.html).",
        },
        {
          t: "**Accept queue tràn**: kernel rớt SYN và tăng `TcpExtListenOverflows`; xem bằng `nstat`.",
          why: "Từ kernel 4.10, accept queue đầy thì SYN bị bỏ, client tự gửi lại (https://docs.kernel.org/networking/snmp_counter.html). Retransmission timeout ban đầu 1 giây (https://www.rfc-editor.org/rfc/rfc6298), nên suy ra latency kết nối nhảy theo bậc giây.",
        },
      ],
    },
    {
      title: "Ví dụ: Nginx trả file tĩnh qua HTTPS",
      code: {
        lang: "text",
        lines: [
          "server {",
          ["    listen 443 ssl reuseport backlog=4096;", "Mỗi worker một listen socket; `backlog` vẫn bị cắt bởi `somaxconn`."],
          ["    sendfile on;", "Mặc định là off."],
          ["    ssl_conf_command Options KTLS;", "Cần Nginx 1.21.4+, OpenSSL 3.0 có kTLS và kernel hỗ trợ."],
          "    location /static/ { root /srv; }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"vì sao Kafka nhanh\": nói page cache và `sendfile`, kèm điều kiện TLS làm mất `sendfile`.",
  ],
  cards: [
    ["`sendfile()` bỏ được những lần copy nào?", "Hai lần copy qua user space: page cache sang buffer app và buffer app sang socket buffer."],
    ["Vì sao Kafka bật TLS thì mất zero-copy?", "Thư viện TLS chạy ở user space, nên broker phải đọc byte lên để mã hoá trước khi gửi."],
    ["Nâng `somaxconn` lên 65535 mà Nginx vẫn rớt kết nối khi burst?", "Nginx gọi `listen()` với `backlog` 511; phải đặt `backlog=` trong `listen` để dùng trần mới."],
  ],
});
