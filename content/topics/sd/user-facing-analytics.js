BK.topic({
  id: "user-facing-analytics",
  track: "sd",
  section: "sd-tech",
  title: "Analytics cho người dùng: Pinot, Druid",
  goal: "Thiết kế dashboard nhúng cho hàng nghìn khách, latency thấp, dữ liệu gần thời gian thực",
  needs: ["olap-columnar", "stream-windowing", "kafka"],
  tldr: {
    t: "**User-facing analytics** là dashboard nằm trong sản phẩm, mỗi khách xem số của mình. Nó cần cùng lúc dữ liệu tươi vài giây, query dưới một giây và **QPS** (query mỗi giây) cao.",
    why: "Warehouse nội bộ phục vụ vài chục analyst chạy query lớn, chậm vài giây vẫn chấp nhận được. Khi hàng nghìn khách cùng mở dashboard, mỗi lần đổi bộ lọc là một query, nên hệ thống phải chịu số query gấp hàng trăm lần. Pinot và Druid sinh ra cho đúng tải này: đọc thẳng từ Kafka, lưu theo cột có index, và broker chỉ hỏi những server cần thiết (https://docs.pinot.apache.org/).",
  },
  diagrams: [
    {
      src: "content/svg/user-facing-analytics-hybrid.svg",
      caption: "Pinot hybrid table: event từ Kafka query được ngay, segment chốt lên deep store, broker tách query theo time boundary và chỉ hỏi server chứa partition của khách.",
      source: "https://docs.pinot.apache.org/basics/concepts/architecture",
    },
  ],
  story: {
    problem: "Trang \"Thống kê cửa hàng\" query thẳng PostgreSQL; khi có vài nghìn người bán, mỗi lần mở trang là một lần quét lớn.",
    idea: "Đẩy event qua Kafka vào kho cột phân tán, chia theo khách, tổng hợp sẵn, để mỗi query chỉ chạm một phần nhỏ dữ liệu.",
    tradeoff: "Thêm một cụm phân tán phải vận hành; sửa và xoá từng dòng khó, schema và index phải thiết kế theo query có sẵn.",
  },
  table: {
    head: ["", "Analytics nội bộ (warehouse)", "Analytics cho người dùng"],
    rows: [
      ["Người xem", "Analyst, quản lý trong công ty", "Hàng nghìn tới hàng triệu khách bên ngoài"],
      {
        cells: ["Tải query", "Ít query, mỗi query quét rất nhiều", "Rất nhiều query, mỗi query chỉ chạm dữ liệu của một khách"],
        why: "Dashboard nhúng sinh query mỗi khi khách mở trang hay đổi bộ lọc. Pinot nói tải user-facing có thể lên tới hàng trăm nghìn query mỗi giây (https://docs.pinot.apache.org/).",
      },
      ["Latency chấp nhận được", "Vài giây tới vài phút", "Dưới một giây, vì khách đang chờ trên màn hình"],
      {
        cells: ["Độ tươi dữ liệu", "Theo lô, trễ giờ tới ngày", "Vài giây sau khi event xảy ra"],
        why: "Khách thấy hành động của mình (một đơn mới, một lượt xem) mà số chưa đổi thì nghĩ sản phẩm hỏng. Pinot ghi mỗi message từ stream ngay vào consuming segment, nên dữ liệu query được dưới một giây (https://docs.pinot.apache.org/basics/concepts/architecture).",
      },
      ["Hệ thường dùng", "BigQuery, Snowflake, Redshift", "Apache Pinot, Apache Druid"],
    ],
  },
  sections: [
    {
      title: "Đường dữ liệu: từ Kafka tới query",
      intro: "Lấy Pinot làm ví dụ: event đi bốn bước từ lúc vào Kafka tới lúc nằm trong segment bất biến. Druid có các bước tương đương.",
      flow: true,
      points: [
        {
          t: "**Đọc thẳng từ Kafka** — mỗi real-time server tự làm Kafka consumer, ghi từng message vào consuming segment trong bộ nhớ.",
          why: "Không có tầng trung gian giữa Kafka và server, nên event query được ngay khi server đọc xong (https://docs.pinot.apache.org/basics/concepts/architecture). Controller quyết định server nào đọc partition nào. Druid làm tương tự: MiddleManager hoặc Indexer đọc stream và trả lời query trên dữ liệu vừa tới (https://druid.apache.org/docs/latest/ingestion/).",
        },
        {
          t: "**Chốt segment** — segment đủ ngưỡng thì server đóng nó thành file cột, đẩy lên deep store và báo controller.",
          why: "Deep store (S3, HDFS hoặc ổ chia sẻ) giữ bản gốc của mọi segment, nên server chết thì server khác tải lại được. Controller mở consuming segment mới và đánh dấu segment vừa chốt là online, từ đó broker định tuyến query tới nó (https://docs.pinot.apache.org/basics/concepts/architecture). Druid cũng bootstrap lại từ deep storage dù mất mọi data server (https://druid.apache.org/docs/latest/design/architecture).",
        },
        {
          t: "**Nạp bản offline** — job batch dựng segment đã làm sạch cho các ngày cũ và đẩy lên offline server.",
          why: "Dữ liệu real-time có thể trùng, thiếu hoặc sai do lỗi upstream; job batch tính lại từ nguồn chuẩn rồi thay thế. Bảng offline và bảng real-time cùng tên tạo thành **hybrid table**, không phải tạo bảng thứ ba (https://docs.pinot.apache.org/basics/components/table). Minion chạy việc nền như chuyển file batch thành segment, để không tranh tài nguyên với server đang trả lời query.",
        },
        {
          t: "**Tách theo time boundary** — broker hỏi bảng offline cho phần trước mốc, bảng real-time cho phần sau, rồi gộp kết quả.",
          why: "Hai bảng chồng lên nhau ở vài ngày gần nhất; broker giữ mốc thời gian để mỗi khoảng chỉ được đếm một lần (https://docs.pinot.apache.org/basics/components/cluster/broker). Khi segment offline được đẩy lên phủ tới một ngày, broker tự chuyển sang đọc bản offline cho ngày đó (https://docs.pinot.apache.org/basics/components/table). Docs chỉ nói broker giữ mốc này, không nêu công thức tính. Không có mốc này thì tổng của những ngày chồng lấn bị đếm đôi.",
        },
      ],
    },
    {
      title: "Đường query: một khách mở dashboard",
      intro: "Query của dashboard nhúng luôn lọc theo một khách. Bốn bước sau biến điều đó thành ít server, ít segment và ít dòng phải đọc.",
      flow: true,
      points: [
        {
          t: "**Backend gắn tenant_id** — service của bạn dựng query từ tham số đã kiểm tra, luôn thêm `WHERE tenant_id = ?`.",
          why: "Khách bên ngoài không được gửi SQL thô tới cụm analytics: thiếu một bộ lọc là lộ dữ liệu của khách khác. Gắn bộ lọc ở backend cũng cho phép giới hạn khoảng thời gian và số chiều được chọn, nên query nào cũng nằm trong khuôn đã tối ưu.",
        },
        {
          t: "**Broker bỏ segment không khớp** — dữ liệu chia partition theo `tenant_id`, broker chỉ gửi query tới segment chứa partition đó.",
          why: "Mỗi segment ghi nó chứa partition nào; với filter bằng hoặc `IN` trên cột partition, broker bỏ qua segment không khớp (https://docs.pinot.apache.org/operators/operating-pinot/tuning/routing). Muốn vậy dữ liệu phải chia theo cùng hàm ngay từ đầu, ví dụ Kafka producer dùng `tenant_id` làm key. Cách đặt key quyết định thứ tự và phân phối đã nói ở Kafka chuyên sâu.",
        },
        {
          t: "**Chỉ hỏi một replica group** — mỗi nhóm server giữ đủ một bản bảng, broker gửi query tới một nhóm.",
          why: "Càng nhiều server tham gia một query thì càng dễ gặp một server chậm, ví dụ đang full GC, kéo cả query theo. Với 12 server chia 3 nhóm 4 server, mỗi query chỉ chạm 4 server (https://docs.pinot.apache.org/operators/operating-pinot/tuning/routing). Nhóm quá ít server thì mỗi server phải xử lý nhiều segment hơn, throughput giảm.",
        },
        {
          t: "**Server đọc index, broker gộp** — server chạy query trên segment của mình bằng index, broker gộp kết quả trả về.",
          why: "Đây là scatter-gather: broker gửi query tới từng server, server chạy cục bộ, broker gộp (https://docs.pinot.apache.org/basics/concepts/architecture). Index cột và bitmap đã nói ở OLAP, Column Store & Warehouse; riêng cho tổng hợp, Pinot có star-tree ở mục kế tiếp.",
        },
      ],
    },
    {
      title: "Giữ latency thấp khi nhiều khách",
      points: [
        {
          t: "**Star-tree index** tổng hợp sẵn theo các chiều đã chọn, nên `SUM ... GROUP BY` đọc ít giá trị hơn.",
          why: "Pinot gộp metric theo từng tổ hợp chiều và thêm node \"sao\" bỏ một chiều, nên query không lọc chiều đó đọc một kết quả có sẵn (https://docs.pinot.apache.org/basics/indexing/star-tree-index). `maxLeafRecords` (mặc định 10000) quyết định độ sâu cây: nhỏ hơn thì nhanh hơn nhưng index to hơn. Đây là điểm giữa: index thường không chặn được latency, tổng hợp mọi tổ hợp thì nổ dung lượng.",
        },
        {
          t: "**Tách tải theo tenant** — tách cả theo loại query: Druid cho đặt `priority` để query báo cáo chậm không chặn dashboard.",
          why: "Druid gợi ý chia dữ liệu theo thời gian trước rồi theo `tenant_id`, dành Broker riêng cho query tương tác và đặt segment mới trên phần cứng mạnh hơn (https://druid.apache.org/docs/latest/querying/multitenancy). Mục tiêu docs nêu: tính toán trên một segment xong trong tối đa 500 ms. Một khách khổng lồ vẫn có thể cần datasource hoặc tenant riêng.",
        },
        {
          t: "**Upsert có giá** — Pinot giữ map từ primary key tới vị trí bản ghi trong bộ nhớ, và stream phải chia partition theo key.",
          why: "Bộ nhớ ước tính khoảng số key × (kích thước key + 24 byte), và mọi segment của một partition phải nằm trên cùng server (https://docs.pinot.apache.org/basics/data-import/upsert). Dữ liệu dạng event (lượt xem, click) chỉ append thì tránh upsert; trạng thái hay đổi như đơn hàng mới cần.",
        },
        {
          t: "**Không insert từng dòng** — kho cột thường cần nạp theo lô hoặc micro-batch, trừ khi kho có tầng real-time riêng.",
          why: "Mỗi insert nhỏ sinh một file hoặc part nhỏ, đọc sau rất chậm và phải gộp lại ở nền, như đã nói ở OLAP, Column Store & Warehouse. Pinot và Druid khác ở chỗ có tầng real-time giữ dữ liệu mới trong bộ nhớ, rồi mới chốt thành segment cột.",
        },
      ],
    },
    {
      title: "Pinot và Druid: thành phần tương ứng",
      table: {
        head: ["Vai trò", "Pinot", "Druid"],
        rows: [
          ["Nhận query, gửi đi và gộp kết quả", "Broker", "Broker, có Router đứng trước làm gateway"],
          ["Đọc stream, trả lời trên dữ liệu mới", "Real-time server với consuming segment", "MiddleManager và Peon, hoặc Indexer"],
          {
            cells: ["Phục vụ segment đã chốt", "Server (offline hoặc real-time)", "Historical, không nhận ghi"],
            why: "Historical tải segment từ deep storage và chỉ đọc (https://druid.apache.org/docs/latest/design/architecture). Ở Pinot, server real-time và offline cùng một tiến trình, chỉ khác bảng được gán.",
          },
          {
            cells: ["Điều phối, gán segment cho server", "Controller, dùng Helix và ZooKeeper", "Coordinator gán segment, Overlord gán task ingestion"],
            why: "Pinot vẫn phục vụ query khi không có controller nào đang chạy, chỉ không đổi được metadata (https://docs.pinot.apache.org/basics/concepts/architecture). Druid lưu metadata trong PostgreSQL hoặc MySQL và dùng ZooKeeper cho service discovery.",
          },
          ["Bản gốc của segment", "Deep store", "Deep storage"],
        ],
      },
    },
    {
      title: "Khi nào chọn gì",
      table: {
        head: ["Phương án", "Chọn khi", "Đánh đổi"],
        rows: [
          {
            cells: ["Bảng tổng hợp trong OLTP", "Ít khách, vài chỉ số cố định, cập nhật theo phút là đủ", "Thêm chiều hay bộ lọc mới là phải thêm bảng và job"],
            why: "Đa số sản phẩm bắt đầu ở đây. Một job cộng dồn theo giờ vào bảng `stats_daily` đủ cho vài trăm khách; chuyển sang Pinot hay Druid khi query quét lớn bắt đầu làm chậm luồng giao dịch.",
          },
          ["Warehouse (BigQuery, Snowflake)", "Báo cáo nội bộ, ít người xem, chấp nhận trễ", "Không thiết kế cho hàng nghìn query nhỏ đồng thời dưới một giây"],
          ["Apache Pinot", "Dashboard nhúng, QPS cao, cần upsert hoặc star-tree", "Phải thiết kế partition, index và routing theo query có sẵn"],
          ["Apache Druid", "Event có thời gian, rollup (gộp sẵn) lúc nạp (https://druid.apache.org/docs/latest/ingestion/rollup), nhiều tenant chung cụm", "Nhiều loại tiến trình (Coordinator, Overlord, Broker, Historical) phải vận hành"],
        ],
      },
      points: [
        {
          t: "**Không cần Pinot hay Druid** khi người xem chỉ là nhân viên nội bộ, hoặc số liệu chỉ cần cập nhật mỗi ngày.",
          why: "Một cụm phân tán nhiều thành phần (broker, server, controller, ZooKeeper, deep store) là chi phí vận hành lớn. Nếu tải query thấp và chấp nhận trễ, warehouse hoặc bảng tổng hợp sẵn đơn giản hơn nhiều.",
        },
        {
          t: "**Số tiền đọc từ nguồn chính** — dashboard nhúng cho số gần đúng, còn số dư hay hoá đơn đọc từ OLTP.",
          why: "Dữ liệu real-time có thể trùng hoặc thiếu cho tới khi bản offline thay thế. Khách so dashboard với hoá đơn thấy lệch sẽ mất niềm tin, nên ghi rõ \"cập nhật tới\" trên giao diện.",
        },
      ],
    },
  ],
  tips: [
    "Đề có \"dashboard cho từng khách\" thì nêu ngay ba yêu cầu: dữ liệu tươi, query dưới một giây, QPS cao.",
    {
      t: "Vẽ Kafka key = tenant_id, Pinot hybrid table, broker lọc theo partition; đếm theo cửa sổ thì giao cho stream processor trước.",
      why: "Đếm theo phút hay khử trùng theo cửa sổ là việc của Windowing & Stream Join; Pinot nhận kết quả hoặc event thô và trả lời query.",
    },
  ],
  cards: [
    [
      "Vì sao warehouse nội bộ không hợp cho dashboard nhúng?",
      "Nó tối ưu cho ít query quét lớn, nạp theo lô; dashboard nhúng cần hàng nghìn query nhỏ dưới một giây trên dữ liệu vài giây tuổi.",
    ],
    [
      "Hybrid table của Pinot tránh đếm đôi thế nào?",
      "Broker giữ time boundary: phần trước mốc đọc bảng offline, phần sau đọc bảng real-time, rồi gộp kết quả.",
    ],
    [
      "Làm sao một query của một khách chỉ chạm ít server?",
      "Chia partition theo tenant_id từ Kafka để broker bỏ segment không khớp, và dùng replica group để chỉ hỏi một nhóm server.",
    ],
  ],
});
