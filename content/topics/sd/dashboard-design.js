BK.topic({
  id: "dashboard-design",
  track: "sd",
  section: "sd-core",
  title: "Dashboard theo tầng và dashboard-as-code",
  goal: "Xếp dashboard từ RED xuống USE, drill-down bằng link và quản lý dashboard bằng code",
  needs: ["observability", "slo-alerting"],
  tldr: {
    t: "Mỗi dashboard trả lời **một câu hỏi**. Xếp ba tầng: tổng quan RED, một service, tài nguyên USE; đi xuống bằng **link giữ thời gian và biến**. Chống tràn lan bằng **dashboard-as-code**.",
    why: "Grafana: dashboard không có mục tiêu thì nên hỏi có cần nó không; dashboard phải giảm tải nhận thức (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/). SRE book: dashboard trả lời câu hỏi cơ bản về service và thường chứa bốn golden signal (https://sre.google/sre-book/monitoring-distributed-systems/).",
  },
  story: {
    problem: "Hai giờ sáng alert kêu; on-call lướt qua 300 dashboard, phần lớn là bản copy cũ, không biết cái nào đúng.",
    idea: "Alert trỏ thẳng vào dashboard tổng quan, từ đó bấm link đi xuống service rồi tài nguyên, cùng khung thời gian.",
    tradeoff: "Dashboard sinh từ code và cấm sửa trên UI làm chậm lúc thử nghiệm; cần một instance riêng để thử.",
  },
  diagrams: [
    {
      src: "content/svg/dashboard-design-drilldown.svg",
      caption: "Đi xuống theo tầng khi có alert: tổng quan, một service, tài nguyên, rồi sang trace và log cùng khung thời gian.",
      source: "https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/",
    },
  ],
  sections: [
    {
      title: "Đi xuống theo tầng khi có alert",
      intro: "Mỗi tầng hẹp hơn tầng trước; link mang theo khung thời gian và biến nên không phải chọn lại.",
      flow: true,
      points: [
        {
          t: "**Alert trỏ vào dashboard** — annotation của alert chứa link tới dashboard tổng quan của service.",
          why: "Grafana xếp \"phần lớn dashboard được alert trỏ tới\" vào mức trưởng thành trung bình; duyệt tìm dashboard nên là ngoại lệ (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
        },
        {
          t: "**Tổng quan hệ thống** — mỗi service một hàng: rate và error bên trái, duration bên phải.",
          why: "Thứ tự hàng theo luồng dữ liệu, nên lỗi lan từ service sau lên service trước nhìn thấy ngay. RED báo triệu chứng của user nên alert đặt trên dashboard RED (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
        },
        {
          t: "**Dashboard một service** — RED tách theo route, version, instance và dependency.",
          why: "Tách theo version cho thấy bản mới deploy có phải nguyên nhân. Chọn service bằng variable thay vì mỗi service một bản copy. Cách khoanh vùng theo chiều: xem Troubleshooting sự cố production.",
        },
        {
          t: "**Dashboard tài nguyên** — USE cho CPU, memory, đĩa, pool kết nối, queue của service đó.",
          why: "USE báo nguyên nhân, RED báo triệu chứng (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/). Chuẩn hoá CPU theo phần trăm số core, vì máy có số core khác nhau thì số thô không so được.",
        },
        {
          t: "**Sang trace và log** — bấm điểm chậm để mở trace, rồi lọc log theo `trace_id`.",
          why: "Grafana có ba loại link: dashboard link, panel link và data link (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/manage-dashboard-links/). Exemplar nối histogram với trace. Xem Distributed Tracing chuyên sâu.",
        },
      ],
    },
    {
      title: "Ba mức trưởng thành của bộ dashboard",
      intro: "Theo mô hình của Grafana; đa số đội bắt đầu ở mức thấp.",
      table: {
        head: ["Mức", "Dấu hiệu", "Bước tiếp"],
        rows: [
          {
            cells: ["Thấp", "Ai cũng sửa được, nhiều bản copy, không version control, phải lục tìm.", "Đặt chiến lược RED, USE và dùng variable."],
            why: "Mô hình lấy từ talk KubeCon 2019 \"Fool-Proof Kubernetes Dashboards for Sleep-Deprived Oncalls\" (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
          },
          {
            cells: ["Trung bình", "Dashboard theo phân cấp service, có drill-down, alert trỏ tới, JSON trong Git.", "Sinh dashboard bằng code, đo mức dùng."],
            why: "Variable thay cho mỗi node một dashboard; data source cũng là variable để dùng lại cho nhiều cluster (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
          },
          {
            cells: ["Cao", "Sinh bằng thư viện, không sửa trên trình duyệt, review và xoá định kỳ.", "Giữ nhịp review; thử nghiệm ở instance riêng."],
            why: "Grafana nêu grafonnet (Jsonnet) và grafanalib (Python) làm thư viện sinh dashboard; dashboard chỉ lên instance chính sau khi được chứng minh hữu ích ở instance thử (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
          },
        ],
      },
    },
    {
      title: "Chống dashboard tràn lan",
      points: [
        {
          t: "**Dùng link kèm tham số thay vì copy** dashboard chỉ để đổi một bộ lọc.",
          why: "Bản copy không nhận bản sửa của bản gốc. Link mở dashboard gốc với `var-<tên>=giá trị` và `from`, `to` trên URL; dashboard link có tuỳ chọn kèm khung thời gian và giá trị variable hiện tại (https://grafana.com/docs/grafana/latest/visualizations/dashboards/variables/, https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/manage-dashboard-links/).",
        },
        {
          t: "**Phải copy thì đổi tên và bỏ tag**, vì tag cũ làm tìm kiếm trả nhầm bản copy.",
          why: "Grafana gọi copy rồi đổi \"một thứ\" mà giữ tag là kiểu sprawl dễ xảy ra nhất. Dashboard thử thì đặt tiền tố `TEST:` và xoá khi xong (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
        },
        {
          t: "**Xoá tín hiệu không ai dùng**: metric không nằm trong dashboard nào và không alert nào dùng.",
          why: "SRE book: cấu hình thu thập và alert hiếm khi được dùng, như dưới một lần mỗi quý, nên được xem xét xoá (https://sre.google/sre-book/monitoring-distributed-systems/).",
        },
        {
          t: "**Biểu đồ đọc được ngay**: một màu nghĩa là tốt, một màu nghĩa là xấu, tắt stacking, ghi mô tả panel.",
          why: "Stacking dễ gây hiểu sai và che dữ liệu; Grafana khuyên tắt trong đa số trường hợp. Không đặt refresh 30 giây cho dữ liệu đổi mỗi giờ, vì làm tải backend vô ích (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
        },
        {
          t: "**Zoom ra xa thì đỉnh latency ngắn bị san phẳng** nếu mỗi điểm là trung bình. Hãy vẽ max hoặc percentile của từng khoảng.",
          why: "Mỗi điểm trên biểu đồ đại diện cho một khoảng thời gian gọi là interval. Grafana tính interval theo độ rộng biểu đồ: zoom ra thì interval lớn lên, mỗi điểm phải gộp nhiều mẫu hơn bằng trung bình, max hoặc hàm khác (https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/query-transform-data/). Nếu lấy trung bình, một đỉnh kéo dài 30 giây bị pha loãng với hơn 9 phút bình thường còn lại của khoảng 10 phút, nên trên biểu đồ gần như phẳng. Dùng `max_over_time(...[$__interval])` để giữ giá trị lớn nhất của mỗi khoảng (https://prometheus.io/docs/prometheus/latest/querying/functions/).",
        },
      ],
    },
    {
      title: "Dashboard-as-code bằng provisioning",
      intro: "Grafana đọc file JSON từ thư mục khi khởi động và quét lại theo chu kỳ.",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: 1",
          "providers:",
          "  - name: 'team-dashboards'",
          "    type: file",
          ["    disableDeletion: false", "Xoá file thì xoá dashboard"],
          ["    updateIntervalSeconds: 30", "Trên 10 thì Grafana poll thay vì chờ sự kiện filesystem"],
          ["    allowUiUpdates: false", "UI không lưu được, mọi thay đổi đi qua Git"],
          "    options:",
          "      path: /var/lib/grafana/dashboards",
          ["      foldersFromFilesStructure: true", "Thư mục trong repo thành folder trong Grafana"],
        ],
      },
      points: [
        {
          t: "**Đặt `allowUiUpdates: false`** thì bấm lưu trên UI sẽ báo lỗi, nên mọi thay đổi phải đi qua review.",
          why: "Bật `true` thì Grafana lưu bản sửa vào database, nhưng lần cập nhật file sau sẽ ghi đè bản đó; Grafana không ghi ngược thay đổi về file (https://grafana.com/docs/grafana/latest/administration/provisioning/).",
        },
        {
          t: "**JSON viết tay khó review**; sinh JSON bằng thư viện để mọi service có cùng hàng RED, cùng màu, cùng link.",
          why: "Một hàm sinh hàng RED dùng chung thay cho hàng chục panel chép tay, nên sửa một chỗ là mọi dashboard cập nhật. Grafana xếp cách này vào mức trưởng thành cao (https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi thiết kế monitoring thì vẽ ba tầng: tổng quan RED, một service, tài nguyên USE, nối bằng link từ alert.",
    "Nhắc dashboard nằm trong Git và sinh bằng code, để on-call không phải đoán bản nào đúng.",
  ],
  cards: [
    [
      "Vì sao alert nên đặt trên dashboard RED, không phải USE?",
      "RED đo trải nghiệm user nên báo triệu chứng; USE báo nguyên nhân, có thể cao mà user không bị ảnh hưởng.",
    ],
    [
      "Vì sao copy dashboard để đổi bộ lọc là có hại?",
      "Bản copy không nhận bản sửa của bản gốc và làm tìm kiếm nhiễu. Dùng variable và link có tham số `var-`.",
    ],
    [
      "Provisioning với `allowUiUpdates: true` có rủi ro gì?",
      "Bản sửa trên UI bị ghi đè ở lần cập nhật file kế tiếp và không bao giờ về Git.",
    ],
  ],
});
