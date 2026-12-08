BK.topic({
  id: "cell-architecture",
  track: "sd",
  section: "sd-core",
  title: "Cell-based & Static Stability",
  goal: "Giới hạn blast radius bằng cell, shuffle sharding và thiết kế chạy tiếp khi phụ thuộc hỏng",
  needs: ["resilience", "multi-region"],
  tldr: {
    t: "**Blast radius** là phần khách bị ảnh hưởng khi một thành phần hỏng. **Cell** chia hệ thống thành N bản độc lập; **static stability** dự phòng sẵn, không phản ứng lúc hỏng.",
    why: "Retry và circuit breaker xử lý lỗi từng lời gọi, còn lỗi deploy hay request độc hại làm hỏng cả bản duy nhất. AWS dùng cell và AZ để biến sự cố 100% thành 1/N (https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html).",
  },
  story: {
    problem: "Một bản deploy lỗi hoặc một request độc hại làm sập service duy nhất, mọi khách cùng mất dịch vụ.",
    idea: "Chia khách vào nhiều cell độc lập không chia sẻ trạng thái, đặt router mỏng phía trước, và dự phòng sẵn công suất.",
    tradeoff: "Tốn thêm router, công cụ di chuyển khách giữa cell, hạ tầng chạy dư; khó truy vấn xuyên cell.",
  },
  diagrams: [
    {
      src: "content/svg/cell-architecture-router.svg",
      caption: "Cell router mỏng đưa `tenant-42` vào cell 3; mỗi cell có dữ liệu riêng nên bản deploy lỗi ở cell 2 chỉ chạm khoảng 1/4 số khách, còn control plane đứng ngoài đường request.",
      source: "https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/reducing-scope-of-impact-with-cell-based-architecture.html",
    },
  ],
  table: {
    head: ["Cách chia", "Khách bị ảnh hưởng khi một đơn vị hỏng", "Điều kiện"],
    rows: [
      {
        cells: ["Một bản duy nhất", "Toàn bộ", "Đơn giản nhất, không cách ly."],
        why: "Một deploy lỗi hay poison pill chạm mọi khách cùng lúc.",
      },
      {
        cells: ["Sharding thường", "Một shard, ví dụ 1/4 số khách", "Khách cùng shard chung số phận."],
        why: "Số shard càng nhiều, mỗi shard càng nhỏ, nhưng mỗi shard cần công suất dự phòng riêng. Nguồn: https://builder.aws.com/content/3F06NpJ8YeoIGP8VHTw4n81pFn8/workload-isolation-using-shuffle-sharding",
      },
      {
        cells: ["Cell", "Một cell, ví dụ 1/10 số khách", "Cell là bản workload đầy đủ, không chia sẻ trạng thái."],
        why: "AWS: 10 cell phục vụ 100 request thì một cell hỏng, 90% request không bị ảnh hưởng. Deploy từng cell một nên bản lỗi chạm ít khách trước khi bị chặn.",
      },
      {
        cells: ["Shuffle sharding", "Một tổ hợp worker nhỏ, ví dụ 1/28", "Mỗi khách nhận tổ hợp riêng gồm vài worker."],
        why: "8 worker, mỗi khách 2 worker cho C(8,2) = 28 tổ hợp, tốt hơn 7 lần so với 4 shard. Route 53 giao mỗi domain 4 trong 2.048 name server.",
      },
    ],
  },
  sections: [
    {
      title: "Một request đi qua cell router",
      flow: true,
      points: [
        {
          t: "**Request mang partition key** — ví dụ customer ID `tenant-42`, có sẵn trong hầu hết API call.",
          why: "Key phải là grain của service: phần lớn request nằm gọn trong một cell. Request chạm nhiều cell phải qua tầng khác và phá cách ly.",
        },
        {
          t: "**Router tra bảng ánh xạ** — tìm cell của `tenant-42` rồi chuyển tiếp, không làm gì khác.",
          why: "Router là phần duy nhất mọi cell cùng dùng, nên router hỏng là hỏng mọi cell. Vì vậy AWS muốn nó là lớp mỏng nhất có thể.",
        },
        {
          t: "**Cell chạy trọn workload** — app và dữ liệu riêng, không chia sẻ trạng thái với cell khác.",
          why: "Cell dùng chung database hay cache là mất đường cách ly. Bản deploy lỗi rơi vào cell 2 thì chỉ khách của cell 2 bị ảnh hưởng, nên deploy từng cell một.",
        },
        {
          t: "**Control plane đứng ngoài** — cấp phát cell và dời khách giữa cell, không xử lý request.",
          why: "Control plane nhiều bộ phận hơn nên dễ hỏng hơn. Nó hỏng thì cell vẫn phục vụ theo bảng ánh xạ đang có, chỉ không đổi được cấu hình.",
        },
      ],
    },
    {
      title: "Ba thành phần của cell-based",
      table: {
        head: ["Thành phần", "Việc phải làm"],
        rows: [
          {
            cells: ["Cell router", "Chọn cell theo partition key rồi chuyển request, không làm gì khác."],
            why: "AWS gọi đây là lớp mỏng nhất có thể, vì router hỏng là hỏng mọi cell. Partition key hợp lý là customer ID hay resource ID, có sẵn ở hầu hết API call.",
          },
          {
            cells: ["Cell", "Chạy trọn workload, không chia sẻ trạng thái với cell khác."],
            why: "Chia sẻ database hay cache giữa cell xoá đường cách ly. Cell không nhất thiết nhân đôi hạ tầng: 30 host có thể chia thành các cell cùng tổng 30 host.",
          },
          {
            cells: ["Control plane", "Cấp phát cell, di chuyển khách giữa cell, quản trị."],
            why: "Control plane không nằm trên đường xử lý request. Nó phải đơn giản và tách riêng để cell vẫn chạy khi control plane hỏng.",
          },
        ],
      },
    },
    {
      title: "Static stability: chạy tiếp khi phụ thuộc hỏng",
      points: [
        {
          t: "**Static stability**: hệ thống tiếp tục làm việc đang làm khi phụ thuộc bị suy giảm, dù không nhận cập nhật.",
          why: "AWS tóm tắt là chuẩn bị cho sự cố trước khi nó xảy ra. Nguồn: https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones",
        },
        {
          t: "**Dự phòng công suất sẵn** thay vì khởi động máy mới lúc sự cố.",
          why: "Ví dụ AWS: dịch vụ trải 3 AZ chạy dư 50%, mỗi AZ khoảng 66% tải đã thử. Mất một AZ thì load balancer chuyển traffic, không cần hành động nào. Phải trả tiền cho phần dư mọi lúc.",
        },
        {
          t: "**Data plane không phụ thuộc control plane** khi chạy bình thường.",
          why: "Control plane (khởi động, đổi cấu hình) nhiều bộ phận hơn nên dễ hỏng hơn data plane (xử lý request). Thay instance sau khi AZ hỏng tạo phụ thuộc vào control plane đúng lúc nó kém tin cậy nhất.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Chọn partition key** theo ranh giới tự nhiên của dữ liệu, thường là tenant.",
      why: "AWS gọi là grain của service: key mà phần lớn request nằm gọn trong một cell. Request chạm nhiều cell phải qua tầng khác và phá cách ly.",
    },
    {
      t: "**Deploy theo cell**: cell nhỏ trước, kiểm tra rồi mở rộng dần.",
      why: "Bản lỗi dừng ở cell đầu. Cách này cũng áp cho thay đổi cấu hình, không chỉ code. EC2 deploy theo ranh giới AZ, mỗi AZ vào một ngày khác nhau, với ý tương tự.",
    },
    {
      t: "**Khách lớn đặt cell riêng** hoặc chia trải nhiều cell.",
      why: "Một khách vượt kích thước cell thì cell đó thành điểm nghẽn. Đặt trần kích thước cell và di chuyển khách giữa cell là việc của control plane.",
    },
    {
      t: "**Mỗi lần gọi chéo AZ làm giảm xác suất thành công**; ưu tiên gọi trong cùng AZ.",
      why: "AWS tính request đi qua N dịch vụ regional, mỗi dịch vụ trải 3 AZ, có xác suất né AZ hỏng là (2/3)^N; dịch vụ zonal giữ trong cùng AZ thì vẫn ở 2/3. Đây là lý do NAT gateway là zonal.",
    },
  ],
  tips: [
    "Hỏi \"nếu deploy lỗi thì bao nhiêu khách mất dịch vụ?\" rồi trả lời bằng 1/N.",
    "Phân biệt cell (cách ly lỗi ứng dụng, deploy) với multi-region (cách ly lỗi hạ tầng): hai cái bổ sung nhau, không thay nhau.",
  ],
  cards: [
    [
      "Cell khác sharding dữ liệu ở điểm nào?",
      "Sharding chia dữ liệu; cell chia cả workload gồm compute, cache, queue và dữ liệu, mỗi cell chạy độc lập có router phía trước.",
    ],
    [
      "Vì sao shuffle sharding tốt hơn chia 4 shard cùng số worker?",
      "Mỗi khách có tổ hợp riêng nên khách khác chỉ trùng một phần. 8 worker chia cặp cho 28 tổ hợp, ảnh hưởng khoảng 1/28 thay vì 1/4.",
    ],
    [
      "Static stability yêu cầu gì khi mất một AZ trong ba AZ?",
      "Hai AZ còn lại đã chạy sẵn đủ công suất để nhận tải. Không dựa vào khởi động instance mới lúc sự cố.",
    ],
  ],
  related: ["queue"],
});
