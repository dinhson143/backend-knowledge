BK.topic({
  id: "shadow-traffic",
  track: "sd",
  section: "sd-core",
  title: "Shadow Traffic & Traffic Mirroring",
  goal: "Sao chép traffic thật sang bản mới, so phản hồi và chặn side effect trước khi release",
  needs: ["canary-analysis"],
  tldr: {
    t: "**Shadow traffic**: proxy gửi bản sao request production tới bản mới và **bỏ phản hồi** của nó; user chỉ nhận phản hồi bản cũ. Bản shadow phải **không ghi** vào hệ thống thật.",
    why: "Istio gọi đây là mirror kiểu \"fire and forget\": phản hồi của bản mirror bị bỏ, request mirror chạy ngoài đường găng của service chính (https://istio.io/latest/docs/tasks/traffic-management/mirroring/). Proxy chỉ bỏ phản hồi chứ không chặn việc bản shadow ghi DB hay gọi API ngoài, nên cô lập side effect là việc của người vận hành.",
  },
  story: {
    problem: "Bản viết lại qua hết test và load test nhưng hỏng với dạng request lạ chỉ có ở production.",
    idea: "Cho bản mới nhận bản sao traffic thật, bỏ phản hồi, so với bản cũ trước khi cho user dùng.",
    tradeoff: "Tốn gấp đôi tài nguyên cho phần mirror, và mọi đường ghi của bản mới phải được chặn hoặc giả lập.",
  },
  diagrams: [
    {
      src: "content/svg/shadow-traffic-mirror.svg",
      caption: "Proxy gửi bản sao traffic sang v2 cô lập, bỏ phản hồi của nó, so với v1 sau khi lọc nhiễu rồi mới chuyển sang canary.",
      source: "https://istio.io/latest/docs/tasks/traffic-management/mirroring/",
    },
  ],
  sections: [
    {
      title: "Một lượt shadow test",
      flow: true,
      points: [
        {
          t: "**Deploy bản shadow cô lập** — DB riêng hoặc chỉ đọc, API ngoài trỏ sang stub hay sandbox.",
          why: "Request mirror chạy thật trên bản mới, kể cả request ghi: bỏ phản hồi không hoàn tác được dòng đã ghi hay email đã gửi. SageMaker shadow test cũng chỉ trả phản hồi của production variant, phản hồi của shadow variant bị bỏ hoặc ghi log để so sau (https://docs.aws.amazon.com/sagemaker/latest/dg/shadow-tests.html).",
        },
        {
          t: "**Bật mirror một phần** traffic ở proxy, rồi tăng dần.",
          why: "Istio dùng `mirrorPercentage.value`; bỏ trường này thì mirror toàn bộ traffic (https://istio.io/latest/docs/tasks/traffic-management/mirroring/). Envoy có `runtime_fraction` trong `request_mirror_policies`; không đặt thì mirror mọi request (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto).",
        },
        {
          t: "**So phản hồi** của bản mới với bản cũ và **lọc nhiễu** trước khi kết luận.",
          why: "Diffy gửi mỗi request tới candidate và hai instance chạy code cũ. Hai bản cũ cùng code mà lệch nhau thì đó là nhiễu; Diffy chỉ báo khác biệt vượt mức nhiễu đó (https://github.com/opendiffy/diffy).",
        },
        {
          t: "**So metric vận hành**: latency, lỗi, CPU, memory của bản shadow dưới tải thật.",
          why: "SageMaker dùng shadow test để đo latency và error rate của model, container hay instance mới trước khi promote (https://docs.aws.amazon.com/sagemaker/latest/dg/shadow-tests.html). Bản shadow gọi stub thay vì dependency thật, nên latency đầu-cuối chỉ là xấp xỉ.",
        },
        {
          t: "**Tắt mirror, chuyển sang canary** để user thật nhận phản hồi bản mới.",
          why: "Shadow không kiểm được hành vi mà user nhìn thấy như đường ghi thật hay phản ứng của client với phản hồi mới. Canary làm phần đó với một phần nhỏ user. Xem Canary analysis và progressive delivery.",
        },
      ],
    },
    {
      title: "Shadow, canary hay replay",
      table: {
        head: ["Cách", "User nhận phản hồi từ", "Bắt được", "Không bắt được"],
        rows: [
          {
            cells: ["Shadow (mirror)", "Bản cũ, luôn luôn", "Lỗi và chậm với dạng request thật", "Đường ghi thật, phản ứng của user"],
            why: "Phản hồi bản mirror bị bỏ nên user không bị ảnh hưởng, đổi lại bản mới không bao giờ được kiểm hết vòng đời request (https://istio.io/latest/docs/tasks/traffic-management/mirroring/).",
          },
          {
            cells: ["Canary", "Bản mới với một phần nhỏ user", "Lỗi trên cả vòng đời request, kể cả đường ghi", "Lỗi chỉ lộ khi tải cao hay đo quá ngắn"],
            why: "Canary chỉ tiêu một phần nhỏ error budget vì thiệt hại tỉ lệ với traffic gặp bản lỗi. Lỗi hiệu năng thường chỉ lộ dưới tải cao, nên canary giờ thấp điểm có thể bỏ sót (https://sre.google/workbook/canarying-releases/). Shadow chạy trước để canary ít gặp lỗi hiển nhiên.",
          },
          {
            cells: ["Replay log offline", "Không ai, chạy ngoài production", "Hồi quy trên tập request đã ghi", "Tải thật cùng lúc, request mới phát sinh"],
            why: "Replay cần lưu request trước, kể cả body, nên phải xử lý dữ liệu cá nhân trong bản ghi. Ưu điểm là chạy lại được bao nhiêu lần tuỳ ý.",
          },
        ],
      },
    },
    {
      title: "Bật mirror ở đâu",
      table: {
        head: ["Công cụ", "Cấu hình", "Ghi chú"],
        rows: [
          {
            cells: ["Istio", "`mirror` và `mirrorPercentage` trong VirtualService", "Host của request mirror thêm hậu tố `-shadow`."],
            why: "Ví dụ trong tài liệu: `cluster-1` thành `cluster-1-shadow` (https://istio.io/latest/docs/tasks/traffic-management/mirroring/).",
          },
          {
            cells: ["Envoy", "`request_mirror_policies` với `cluster`, `runtime_fraction`", "Không chờ phản hồi của cluster shadow."],
            why: "Envoy gọi cách này là \"fire and forget\" và mặc định thêm `-shadow` vào header Host; tắt bằng `disable_shadow_host_suffix_append` (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto).",
          },
          {
            cells: ["Kubernetes Gateway API", "Filter `RequestMirror` trong HTTPRoute", "Gateway phải bỏ phản hồi của backend mirror."],
            why: "Mirror là tính năng mức Extended (`HTTPRouteRequestMirror`), nên không phải implementation nào cũng có (https://gateway-api.sigs.k8s.io/guides/user-guides/http-request-mirroring/).",
          },
          {
            cells: ["nginx", "Directive `mirror` trỏ tới một location `internal`", "Phản hồi của subrequest mirror bị bỏ qua."],
            why: "Module có từ 1.13.4. `mirror_request_body` mặc định `on`: nginx đọc hết body trước khi tạo subrequest, nên tắt luôn proxy không buffer body (https://nginx.org/en/docs/http/ngx_http_mirror_module.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi chạy shadow",
      points: [
        {
          t: "**Ghi hai lần**: bản shadow dùng chung DB, queue hay cổng thanh toán thì mỗi request ghi bị thực hiện lặp.",
          why: "Proxy chỉ bỏ phản hồi, còn mọi việc bản shadow làm trong lúc xử lý vẫn xảy ra. Chặn bằng DB riêng, quyền chỉ đọc, hoặc chỉ mirror request đọc. Idempotency key không cứu được nếu bản shadow sinh key khác. Xem Idempotency.",
        },
        {
          t: "**Tải dồn lên dependency chung**: cache, DB, service phía sau phải chịu thêm phần traffic mirror.",
          why: "Mirror 100% làm dependency chung nhận gấp đôi request đọc. Bắt đầu với phần trăm nhỏ và kiểm headroom như khi load test. Xem Capacity Planning & Headroom.",
        },
        {
          t: "**Host `-shadow` lạ**: routing, virtual host hay auth của bản shadow có thể từ chối request mirror.",
          why: "Istio và Envoy đổi Host thành dạng `<host>-shadow`, nên bản shadow phải chấp nhận tên đó. Envoy cho tắt hậu tố bằng `disable_shadow_host_suffix_append` (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto).",
        },
        {
          t: "**So phản hồi thô** báo khác biệt giả vì timestamp, id ngẫu nhiên, thứ tự field.",
          why: "Báo động giả nhiều thì người ta bỏ qua kết quả so sánh. Diffy giải quyết bằng cách đo mức lệch giữa hai bản cũ và chỉ báo phần vượt mức đó (https://github.com/opendiffy/diffy).",
        },
      ],
    },
    {
      title: "Mirror 10% traffic với Istio",
      intro: "Dựa trên ví dụ trong tài liệu Istio; subset `v1`, `v2` khai báo trong DestinationRule.",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: networking.istio.io/v1",
          "kind: VirtualService",
          "metadata:",
          "  name: httpbin",
          "spec:",
          "  hosts:",
          "    - httpbin",
          "  http:",
          "  - route:",
          "    - destination:",
          "        host: httpbin",
          ["        subset: v1", "user chỉ nhận phản hồi từ v1"],
          "      weight: 100",
          "    mirror:",
          "      host: httpbin",
          ["      subset: v2", "bản shadow, phản hồi bị bỏ"],
          "    mirrorPercentage:",
          ["      value: 10.0", "bỏ trường này thì mirror 100%"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói shadow traffic thì nói luôn cách chặn side effect và cách lọc nhiễu khi so phản hồi.",
      why: "Câu \"mirror traffic sang bản mới\" thiếu hai phần người phỏng vấn hay hỏi tiếp: request ghi đi đâu, và làm sao biết khác biệt là lỗi thật.",
    },
  ],
  cards: [
    [
      "Shadow traffic khác canary ở điểm nào?",
      "Shadow bỏ phản hồi bản mới nên không user nào bị ảnh hưởng; canary cho một phần user nhận phản hồi bản mới nên kiểm được cả đường ghi.",
    ],
    [
      "Vì sao không mirror thẳng request thanh toán sang bản mới?",
      "Bản shadow xử lý request thật: nó ghi DB hay gọi cổng thanh toán thì giao dịch xảy ra lần hai dù phản hồi bị bỏ.",
    ],
    [
      "Diffy lọc khác biệt giả bằng cách nào?",
      "Chạy hai instance code cũ cạnh bản mới. Khác biệt giữa hai bản cũ là nhiễu; chỉ phần vượt mức đó mới bị báo.",
    ],
  ],
});
