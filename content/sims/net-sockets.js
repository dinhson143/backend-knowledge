BK.sim({
  id: "net-sockets",
  title: "Hết ephemeral port vì TIME_WAIT",
  topics: ["net-sockets", "net-tcp-deep"],
  scenario: "Ví dụ minh hoạ: một service gọi cùng một proxy 1 000 request mỗi giây, xem bể ephemeral port cạn ra sao khi mỗi request mở một kết nối mới.",
  context: "Khi IP nguồn, IP đích và port đích cố định, chỉ còn **port nguồn** (ephemeral port, port tạm kernel tự gán) thay đổi được: mặc định 32768 đến 60999, tức 28 232 port (https://docs.kernel.org/networking/ip-sysctl.html). Bên **đóng trước** giữ kết nối ở trạng thái TIME_WAIT, trên Linux khoảng 60 giây, và port nằm chờ suốt thời gian đó.",
  h: 300,
  variants: [
    {
      name: "Mở-đóng kết nối mỗi request",
      nodes: [
        { id: "cli", x: 110, y: 150, label: "Client service", s: "1 000 req/s" },
        { id: "pool", x: 390, y: 45, label: "Bể ephemeral port", w: 160, s: "rảnh 28 232" },
        { id: "tw", x: 390, y: 255, label: "Port kẹt TIME_WAIT", w: 160, s: "0 port" },
        { id: "srv", x: 680, y: 150, label: "Proxy 10.0.0.5:443", w: 160, s: "CPU rảnh" },
      ],
      steps: [
        {
          note: "Client gọi `connect()` trên socket chưa `bind()`, kernel lấy một port rảnh, ví dụ **41000**.",
          msgs: [["cli", "pool", "cần port nguồn"], ["pool", "cli", "port 41000", "ok"], ["cli", "srv", "SYN từ :41000"]],
          set: { pool: "rảnh 28 231", cli: "kết nối :41000" },
          detail: "Socket chưa gắn địa chỉ thì `connect()` tự gán một port rảnh ngẫu nhiên (https://man7.org/linux/man-pages/man7/ip.7.html). Port này chỉ cần khác các kết nối khác tới cùng IP và port đích.",
        },
        {
          note: "Xong request, **client gọi `close()` trước**, nên socket của client vào TIME_WAIT.",
          msgs: [["cli", "srv", "FIN"], ["srv", "cli", "ACK · FIN", "ok"], ["cli", "srv", "ACK"]],
          set: { tw: "1 port · giữ 60 s", cli: "đã đóng :41000" },
          detail: "TCP buộc bên đóng chủ động ở lại TIME_WAIT trong 2×MSL (MSL là thời gian sống tối đa của một segment) để gói trễ không lọt sang kết nối mới cùng 4-tuple (https://www.rfc-editor.org/rfc/rfc9293#section-3.6). Linux cố định thời gian này khoảng 60 giây qua `TCP_TIMEWAIT_LEN` (https://github.com/torvalds/linux/blob/master/include/net/tcp.h).",
        },
        {
          note: "Mỗi giây 1 000 port mới vào TIME_WAIT, nhưng chỉ port đã chờ đủ 60 giây mới được trả lại.",
          msgs: [{ par: [["cli", "pool", "connect() × 1 000/s"], ["cli", "srv", "request × 1 000/s"]] }],
          set: { pool: "rảnh 18 232 (giây 10)", tw: "10 000 port" },
          bad: ["tw"],
          detail: "Trong 60 giây đầu chưa port nào được trả, nên bể chỉ giảm. Suy ra từ hai con số ở trên (28 232 port, mỗi port kẹt 60 giây): tốc độ bền vững tối đa chỉ khoảng 28 232 / 60 ≈ 470 kết nối mới mỗi giây, nên gọi 1 000/s là vượt hơn gấp đôi.",
        },
        {
          note: "Tới khoảng **giây 28**, cả 28 232 port đều đang kẹt TIME_WAIT.",
          set: { pool: "rảnh 0", tw: "28 232 port" },
          bad: ["pool", "tw"],
          detail: "Tính nhẩm: 1 000 port mỗi giây × 28,2 giây = 28 232, đúng bằng cả khoảng `ip_local_port_range`. Lệnh `ss -s` lúc này cho thấy hàng chục nghìn socket TIME_WAIT dù số kết nối đang mở rất ít.",
        },
        {
          note: "`connect()` tiếp theo lỗi **`EADDRNOTAVAIL`**; request thất bại dù proxy vẫn rảnh.",
          msgs: [["cli", "pool", "cần port nguồn"], ["pool", "cli", "EADDRNOTAVAIL", "err"]],
          set: { cli: "lỗi EADDRNOTAVAIL", srv: "CPU rảnh · không nhận gì" },
          bad: ["cli"],
          detail: "`connect()` trả `EADDRNOTAVAIL` khi socket chưa `bind()` và mọi port trong khoảng ephemeral đều đang bận (https://man7.org/linux/man-pages/man2/connect.2.html). Proxy không thấy lỗi nào vì kết nối chưa từng tới được nó.",
          lesson: "Mở-đóng kết nối mỗi request tới cùng một đích làm port của bên đóng trước kẹt TIME_WAIT 60 giây; quá khoảng 470 kết nối mới mỗi giây là hết port.",
        },
      ],
    },
    {
      name: "Connection pool + keep-alive",
      nodes: [
        { id: "cli", x: 110, y: 150, label: "Client service", s: "1 000 req/s" },
        { id: "pool", x: 390, y: 45, label: "Bể ephemeral port", w: 160, s: "rảnh 28 232" },
        { id: "tw", x: 390, y: 255, label: "Port kẹt TIME_WAIT", w: 160, s: "0 port" },
        { id: "srv", x: 680, y: 150, label: "Proxy 10.0.0.5:443", w: 160, s: "CPU rảnh" },
      ],
      steps: [
        {
          note: "Lúc khởi động, client mở sẵn **50 kết nối** (con số chọn để minh hoạ) tới proxy và giữ chúng trong connection pool.",
          msgs: [["cli", "pool", "cần 50 port"], ["pool", "cli", "50 port", "ok"], ["cli", "srv", "SYN × 50"]],
          set: { pool: "rảnh 28 182", cli: "pool 50 kết nối" },
          detail: "Connection pool là tập kết nối mở sẵn để các request mượn rồi trả lại. Chỉ 50 port bị lấy, và chúng không bị đóng sau mỗi request.",
        },
        {
          note: "Request gửi trên một kết nối rảnh có sẵn, **không gọi `connect()`** nên không lấy port mới.",
          msgs: [["cli", "srv", "GET qua :41000"], ["srv", "cli", "200 · giữ kết nối", "ok"]],
          set: { cli: "trả :41000 về pool" },
          good: ["cli"],
          detail: "HTTP/1.1 mặc định dùng kết nối bền (persistent connection), nhiều request và response đi chung một kết nối (https://www.rfc-editor.org/rfc/rfc9112#section-9.3). Không bắt tay TCP lại nên mỗi request còn nhanh hơn.",
        },
        {
          note: "1 000 req/s chia cho 50 kết nối, mỗi kết nối chạy khoảng 20 request mỗi giây.",
          msgs: [{ par: [["cli", "srv", "request × 1 000/s"], ["srv", "cli", "response", "ok"]] }],
          set: { pool: "rảnh 28 182 (ổn định)", tw: "0 port" },
          good: ["pool"],
          detail: "Phép tính đơn giản: một kết nối chạy lần lượt 20 request mỗi giây thì mỗi request phải xong trong khoảng 1/20 giây = 50 ms. Request chậm hơn thì cần pool lớn hơn (số kết nối cần ≈ số request mỗi giây × thời gian mỗi request), nhưng vẫn là vài trăm port cố định chứ không phải hàng nghìn port mới mỗi giây.",
        },
        {
          note: "Proxy đóng một kết nối rảnh lâu; **proxy đóng trước** nên TIME_WAIT nằm ở phía proxy.",
          msgs: [["srv", "cli", "FIN (idle timeout)", "warn"], ["cli", "srv", "ACK · FIN"], ["cli", "pool", "mở 1 kết nối bù"]],
          set: { srv: "1 socket TIME_WAIT", pool: "rảnh 28 182", tw: "0 port" },
          detail: "Bên đóng chủ động mới giữ TIME_WAIT (https://www.rfc-editor.org/rfc/rfc9293#section-3.6). Ở proxy, socket TIME_WAIT không chiếm thêm port nào, vì mọi kết nối phía proxy đều dùng chung port 443. Client đóng sau nên trả lại port cũ ngay, và chỉ lấy một port mới cho kết nối bù.",
        },
        {
          note: "Sau 10 phút, bể port vẫn gần đầy và không có lỗi `connect()`.",
          set: { pool: "rảnh 28 182", cli: "không lỗi · 600 000 req" },
          good: ["cli", "pool"],
          detail: "Nới `ip_local_port_range` hay thêm IP nguồn chỉ tăng số port dùng được, tức lùi điểm gãy chứ không bỏ được nó. `tcp_tw_reuse` mặc định 2 chỉ bật cho loopback, nên gọi proxy qua mạng không được dùng lại port TIME_WAIT (https://docs.kernel.org/networking/ip-sysctl.html).",
          lesson: "Tái dùng kết nối bằng connection pool và keep-alive giữ số port cố định theo kích thước pool, không theo số request mỗi giây.",
        },
      ],
    },
  ],
});
