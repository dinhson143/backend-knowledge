BK.topic({
  id: "lb-l4-dataplane",
  track: "cs",
  section: "cs-net",
  title: "L4 load balancer: ECMP, Maglev, DSR",
  goal: "Giải thích cách tầng L4 load balancer scale ngang mà vẫn giữ kết nối TCP khi fleet đổi",
  needs: ["net-bgp-anycast", "lb-algorithms", "consistent-hashing"],
  tldr: {
    t: "Router rải gói tới VIP lên nhiều máy LB bằng **ECMP**. Mỗi máy chọn backend bằng bảng kết nối và **Maglev hashing**, nên fleet đổi không gãy kết nối. Response đi thẳng về client (**DSR**).",
    why: "VIP (virtual IP) là địa chỉ của dịch vụ, không gắn với card mạng nào. ECMP (Equal-Cost Multi-Path) là cách router chia gói cho nhiều next-hop có cùng chi phí. Google chạy Maglev theo mô hình này từ 2008 (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/).",
  },
  story: {
    problem: "Một cặp LB active-passive chỉ có dự phòng 1+1 và trần công suất bằng một máy, nên chính LB thành nút cổ chai và SPOF.",
    idea: "Cho N máy LB cùng phục vụ một VIP; mỗi máy tự chọn cùng backend cho cùng flow mà không cần chia sẻ trạng thái.",
    tradeoff: "Phải lo BGP, việc đóng gói (encapsulation) và MTU; LB không thấy response nên không làm được việc của L7.",
  },
  diagrams: [
    {
      src: "content/svg/lb-l4-dataplane.svg",
      caption: "Router chia gói tới VIP lên ba máy LB bằng ECMP; máy LB chọn backend qua bảng kết nối và bảng Maglev, đóng gói gửi tới backend, còn response đi thẳng về client.",
      source: "https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì"],
    rows: [
      {
        cells: ["L4 load balancer", "LB chọn backend theo header IP và TCP/UDP của gói, không đọc nội dung HTTP."],
        why: "Maglev ghép mỗi gói với dịch vụ theo VIP rồi chuyển tới một endpoint của dịch vụ đó, endpoint thường là server TCP hoặc UDP (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/). Vì không giải mã TLS hay đọc HTTP, nó xử lý được rất nhiều gói mỗi giây trên mỗi máy.",
      },
      {
        cells: ["5-tuple", "IP nguồn, port nguồn, IP đích, port đích và giao thức của một gói."],
        why: "Mọi gói của một kết nối TCP có cùng 5-tuple, nên hash 5-tuple luôn ra cùng một giá trị cho cả kết nối (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, chú thích 1).",
      },
      {
        cells: ["ECMP", "Router chia flow cho nhiều next-hop cùng chi phí bằng cách hash header của gói."],
        why: "Hash theo flow giữ mọi gói của một flow trên cùng đường, vì TCP có thể hiểu gói đến sai thứ tự là mất gói và gửi lại không cần thiết (https://www.rfc-editor.org/rfc/rfc2991#section-2). Một cách chia là hash-threshold: chia không gian hash thành N vùng bằng nhau (https://www.rfc-editor.org/rfc/rfc2992#section-1).",
      },
      {
        cells: ["Connection tracking", "Bảng cục bộ trên máy LB ghi flow nào đã được gán cho backend nào."],
        why: "Maglev dùng bảng hash kích thước cố định ánh xạ hash 5-tuple sang backend; entry chỉ bị xoá khi hết hạn (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.3). Katran cũng có bảng kích thước cố định, đặt lúc khởi động, loại entry cũ theo LRU (bỏ entry lâu không dùng nhất) (https://github.com/facebookincubator/katran).",
      },
      {
        cells: ["DSR (Direct Server Return)", "Backend gửi response thẳng về client với IP nguồn là VIP, không quay lại LB."],
        why: "Response thường lớn hơn request nhiều, nên bỏ chiều về giúp LB chỉ phải xử lý gói chiều vào (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.1). Katran chỉ chạy ở chế độ DSR (https://github.com/facebookincubator/katran).",
      },
    ],
  },
  sections: [
    {
      title: "Một gói đi qua tầng L4 LB",
      intro: "Sáu bước, đánh số giống sơ đồ. Bước 1 chạy liên tục ở nền; bước 2 tới 6 lặp lại cho mỗi gói của client.",
      flow: true,
      points: [
        {
          t: "**Quảng bá VIP qua BGP** — mỗi máy LB khoẻ quảng bá VIP với cùng chi phí; máy hỏng thì rút quảng bá.",
          why: "Trong Maglev, controller trên mỗi máy định kỳ kiểm tra forwarder và quyết định quảng bá hay rút mọi VIP qua BGP, nên router chỉ gửi gói tới máy khoẻ (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.2). Cách BGP quảng bá và rút route: xem BGP, Routing & Anycast.",
        },
        {
          t: "**Client gửi gói tới VIP** — client chỉ biết VIP, thường nhận từ DNS; gói đi tới router đứng trước fleet LB.",
          why: "Ở Google, DNS chọn một điểm phục vụ gần user theo vị trí và tải, rồi trả về VIP của điểm đó (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.1). Client không biết có bao nhiêu máy LB hay backend phía sau, nên thêm bớt máy không cần đổi gì ở client.",
        },
        {
          t: "**Router chọn máy LB bằng ECMP** — router hash header của gói và chọn một trong các máy cùng quảng bá VIP.",
          why: "Các máy LB quảng bá VIP cùng chi phí nên router coi chúng là các next-hop ngang nhau (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.1). Công suất của VIP vì vậy nhân lên theo số máy, tới giới hạn số next-hop ECMP của router (mục 4.1 cùng bài).",
        },
        {
          t: "**Chọn backend** — máy LB tra bảng kết nối theo hash 5-tuple; chưa có entry thì tra bảng Maglev rồi ghi entry mới.",
          why: "Bảng kết nối làm mỗi kết nối chỉ chọn backend một lần, nên kết nối cũ không bị dời khi backend thay đổi (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.3). Bảng Maglev chỉ phụ thuộc danh sách backend, nên mọi máy LB chọn cùng backend cho cùng 5-tuple mà không cần trao đổi trạng thái (https://github.com/facebookincubator/katran). Vì vậy máy LB nhận một flow giữa chừng vẫn gửi tới đúng backend.",
        },
        {
          t: "**Đóng gói và gửi tới backend** — máy LB bọc gói gốc trong một IP header mới có đích là backend.",
          why: "Maglev dùng GRE (Generic Routing Encapsulation), Katran dùng IP-in-IP (https://github.com/facebookincubator/katran). Gói gốc giữ nguyên IP client và VIP bên trong, nên backend biết ai gọi và trả lời bằng VIP được. Header ngoài làm gói to thêm, nên cần để ý MTU.",
        },
        {
          t: "**Backend trả thẳng về client** — backend bóc header ngoài, xử lý, rồi gửi response với nguồn là VIP về client.",
          why: "Response không đi qua máy LB nào, nên công suất tầng LB chỉ tính theo traffic chiều vào (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.1). Hệ quả: LB không thấy response nên không đo được latency hay mã lỗi của backend.",
        },
      ],
    },
    {
      title: "Active-passive hay fleet ECMP",
      table: {
        head: ["Tiêu chí", "Cặp active-passive dùng chung VIP", "Fleet ECMP + Maglev"],
        rows: [
          {
            cells: ["Ai nhận traffic", "Chỉ máy active; máy backup chờ.", "Mọi máy LB khoẻ cùng nhận một phần."],
            why: "VRRP (Virtual Router Redundancy Protocol) cho nhiều router dùng chung một địa chỉ ảo. Trong đó chỉ Active Router gửi advertisement và chuyển gói cho địa chỉ ảo; Backup thay khi Active ngừng gửi (https://www.rfc-editor.org/rfc/rfc9568#section-3). RFC 9568 đổi tên \"Master\" thành \"Active\".",
          },
          {
            cells: ["Công suất", "Bằng một máy.", "Gần bằng N lần công suất một máy."],
            why: "Maglev ước công suất toàn hệ bằng số máy nhân throughput mỗi máy, vì ECMP chia đều traffic (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 5.2).",
          },
          {
            cells: ["Dự phòng", "1+1: chỉ có một máy dự phòng; hỏng cả hai là mất dịch vụ.", "N+1: mất một máy thì các máy còn lại gánh phần của nó."],
            why: "Bài Maglev nêu đây là lý do bỏ cặp LB phần cứng: chúng chỉ cho dự phòng 1+1 và bị giới hạn bởi công suất một thiết bị (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 1).",
          },
          {
            cells: ["Thời gian failover", "Khoảng ba lần chu kỳ advertisement cộng một độ lệch nhỏ.", "Bằng thời gian router rút route của máy hỏng."],
            why: "VRRP: Active_Down_Interval = 3 × Advertisement_Interval + Skew_Time, mặc định chu kỳ là 1 giây (https://www.rfc-editor.org/rfc/rfc9568#section-6.1). Máy mới thành Active gửi gratuitous ARP để switch học lại MAC của địa chỉ ảo (mục 6.4.2). Ô của fleet được suy ra từ bước rút quảng bá BGP của Maglev (mục 2.2 bài Maglev).",
          },
          ["Chọn khi", "Traffic vừa một máy, cần cấu hình đơn giản nhất.", "Traffic vượt một máy, hoặc không chấp nhận chỉ một máy dự phòng."],
        ],
      },
    },
    {
      title: "Khi fleet hoặc backend thay đổi",
      table: {
        head: ["Sự kiện", "Chuyện gì xảy ra", "Kết nối cũ"],
        rows: [
          {
            cells: ["Thêm hay bớt máy LB", "Router hash lại nên một phần flow sang máy LB chưa có entry.", "Không gãy, vì máy mới tính Maglev ra cùng backend."],
            why: "Với hash-threshold, thêm hoặc bớt một next-hop dời từ 1/4 tới 1/2 số flow; với modulo-N là (N-1)/N (https://www.rfc-editor.org/rfc/rfc2992#section-3). Rolling restart fleet Maglev có thể kéo dài hơn một giờ, nên cảnh này xảy ra thường xuyên (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.3).",
          },
          {
            cells: ["Thêm hay bớt backend", "Bảng Maglev đổi chủ một số ít ô; flow mới theo bảng mới.", "Không gãy, vì bảng kết nối giữ backend cũ."],
            why: "Bảng kết nối là lớp bảo vệ chính, Maglev hashing là lớp dự phòng (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 5.3). Backend bị bớt hẳn thì kết nối của nó mất, vì entry chỉ được dùng khi backend còn khoẻ.",
          },
          {
            cells: ["Cả hai cùng lúc", "Flow sang máy LB mới, máy này tra bảng Maglev đã đổi.", "Một số kết nối gãy, tỉ lệ với số ô Maglev bị đổi chủ."],
            why: "Máy LB mới không có entry cũ, nên flow rơi vào ô Maglev vừa đổi sẽ tới backend khác và bị reset. Số kết nối gãy tỉ lệ với số ô bị đổi (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.3 và 3.4). Không có consistent hashing thì gần như mọi flow bị dời đều gãy.",
          },
          {
            cells: ["Bảng kết nối đầy", "SYN flood hoặc tải cao làm đầy bảng; flow mới không còn chỗ ghi.", "Flow không vào được bảng chỉ còn dựa vào Maglev hashing."],
            why: "Maglev chỉ xoá entry khi hết hạn, nên khi bảng đầy nó phải chọn backend lại cho từng gói của các flow không có chỗ trong bảng (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.3). Lúc đó một thay đổi backend sẽ dời cả các flow này.",
          },
        ],
      },
    },
    {
      title: "Maglev dựng bảng tra cứu",
      intro: "Maglev hashing là một dạng consistent hashing (xem Consistent Hashing): mỗi VIP có bảng M ô trỏ tới backend. Hai bước đầu dựng bảng, bước ba tra từng gói.",
      flow: true,
      points: [
        {
          t: "**Sinh danh sách ưu tiên** — mỗi backend hash tên mình thành `offset` và `skip`, rồi sắp các ô theo thứ tự `(offset + j × skip) mod M` với j = 0, 1, 2…",
          why: "M phải là số nguyên tố để mọi giá trị `skip` nguyên tố cùng nhau với M, nên dãy đi qua đủ M ô (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.4). Tên backend cố định nên danh sách của nó không đổi khi backend khác vào hay ra.",
        },
        {
          t: "**Lần lượt chiếm ô** — các backend thay phiên lấy ô trống mà mình ưu tiên nhất, tới khi đầy bảng.",
          why: "Vì các backend thay phiên nhau, mỗi backend nhận gần đúng M/N ô, tức tải gần như bằng nhau (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.4). Katran sửa thuật toán này để backend có thể mang trọng số khác nhau (https://github.com/facebookincubator/katran).",
        },
        {
          t: "**Tra gói** — hash 5-tuple modulo M ra một ô, ô đó cho biết backend.",
          why: "Bớt một backend thì các backend còn lại vẫn đi theo danh sách cũ, nên phần lớn ô giữ nguyên chủ. Maglev ưu tiên chia đều hơn là ít dời nhất, nên khi bớt host thì số key bị dời khoảng gấp đôi ring hash theo mô phỏng của Envoy (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers). Google dùng M = 65537 làm mặc định (bài Maglev, mục 5.3).",
        },
      ],
    },
    {
      title: "Giới hạn và bẫy",
      points: [
        {
          t: "**Header đóng gói chiếm chỗ MTU**: gói đã đầy cỡ MTU, cộng thêm header ngoài, sẽ vượt MTU và không qua được.",
          why: "Katran không hỗ trợ IP fragmentation: không forward gói đã bị chia nhỏ và không tự chia gói lớn hơn MTU. Tài liệu khuyên quảng bá MSS (kích thước payload TCP tối đa) nhỏ hơn, ví dụ 1450 thay vì 1460 với IPv4 (https://github.com/facebookincubator/katran). Cách hạ MSS: xem MTU, PMTUD & MSS Clamping.",
        },
        {
          t: "**Backend phải nhận gói gửi tới VIP** và dùng VIP làm IP nguồn khi trả lời.",
          why: "Backend bóc lớp đóng gói rồi xử lý gói gốc có đích là VIP, và response phải mang nguồn là VIP thì client mới nhận (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 2.1). Suy ra: backend chưa được cấu hình để nhận gói có đích là VIP sẽ bỏ gói ngay sau khi bóc lớp đóng gói.",
        },
        {
          t: "**L4 LB không thay L7**: không giải mã TLS, không route theo path, không retry request.",
          why: "Nó chỉ thấy header IP và TCP, còn DSR làm nó không thấy response. Vì vậy hệ lớn đặt L4 LB trước một tầng proxy L7: Katran gửi tới các L7 LB phía sau (https://github.com/facebookincubator/katran). Về NLB và ALB trên AWS: xem Elastic Load Balancing: ALB, NLB, GWLB.",
        },
        {
          t: "**Một flow rất nặng vẫn chỉ ở một máy**, vì cùng 5-tuple luôn hash về cùng nơi.",
          why: "Maglev xử lý trường hợp một receive queue bị đầy bằng cách rải gói sang queue khác theo round-robin, rất hiệu quả khi có lượng lớn gói cùng 5-tuple (https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/, mục 3.1). Ở tầng ECMP thì không có cơ chế như vậy.",
        },
      ],
    },
  ],
  tips: [
    "Khi bị hỏi \"LB có phải SPOF không\": vẽ router ECMP trước N máy LB cùng VIP, rồi nói consistent hashing giữ kết nối.",
    "Nói rõ L4 lo chia gói và chịu tải, L7 lo TLS, route và retry; hai tầng xếp chồng chứ không thay nhau.",
  ],
  cards: [
    ["Vì sao chỉ có bảng connection tracking là chưa đủ?", "Khi fleet LB đổi, router dời flow sang máy khác không có entry; cần Maglev hashing để máy mới chọn cùng backend."],
    ["Khi nào kết nối qua fleet Maglev vẫn bị gãy?", "Khi flow chuyển sang máy LB khác đúng lúc bảng backend đổi và flow rơi vào ô Maglev vừa đổi chủ."],
    ["DSR tiết kiệm gì và mất gì?", "LB không phải xử lý response, thường lớn hơn request; đổi lại LB không thấy response nên không làm được việc của L7."],
  ],
});
