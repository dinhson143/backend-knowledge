BK.topic({
  id: "gcp-cloud-run",
  track: "cloud",
  section: "cloud-gcp",
  title: "Cloud Run: container serverless",
  goal: "Chạy container trên Cloud Run đúng hợp đồng, chỉnh scale, CPU, revision và quyền truy cập",
  needs: ["gcp-foundations", "aws-lambda", "ecs"],
  tldr: {
    t: "Cloud Run chạy **container bất kỳ nghe `$PORT`** không cần quản lý máy. Mỗi deploy tạo một **revision** bất biến, traffic chia theo %. Một instance nhận **nhiều request cùng lúc** và scale được về 0.",
    why: "Revision gói image và cấu hình, không sửa được sau khi tạo (https://docs.cloud.google.com/run/docs/resource-model). Mặc định một instance nhận tối đa 80 request đồng thời, trần là 1.000 (https://docs.cloud.google.com/run/docs/about-concurrency). Không có request thì instance cuối bị xoá, request sau phải chờ khởi instance mới (https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run).",
  },
  story: {
    problem: "Muốn chạy API dạng container mà không dựng cluster, nhưng Lambda chỉ nhận một request mỗi môi trường và có runtime riêng.",
    idea: "Đưa image lên Cloud Run: nó lo TLS, URL, scale theo request và chia traffic giữa các phiên bản.",
    tradeoff: "Instance có thể bị tắt bất cứ lúc nào và mặc định không có CPU ngoài request, nên code phải stateless.",
  },
  diagrams: [
    {
      src: "content/svg/gcp-cloud-run.svg",
      caption: "CI deploy image thành revision mới, router chia traffic theo %, request qua ingress và IAM rồi vào một instance đang nghe `$PORT` hoặc instance vừa khởi, và instance gọi Cloud SQL, Secret Manager bằng service identity.",
      source: "https://docs.cloud.google.com/run/docs/resource-model",
    },
  ],
  sections: [
    {
      title: "Bốn loại tài nguyên",
      intro: "Chọn loại theo cách workload nhận việc: qua HTTP, chạy tới khi xong, hay tự kéo việc từ hàng đợi.",
      table: {
        head: ["Loại", "Dùng cho", "Scale thế nào"],
        rows: [
          {
            cells: ["Service", "API, web, webhook nhận request HTTP qua một URL riêng.", "Tự scale theo request, về 0 khi không có traffic."],
            why: "Service chạy trong một region và có endpoint HTTPS dạng `*.run.app`, gắn được domain riêng (https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run). Mặc định một service scale tới 1.000 instance, cao hơn thì xin tăng quota.",
          },
          {
            cells: ["Job", "Batch, migration, xử lý file: chạy tới khi xong rồi thoát.", "Mỗi execution chạy nhiều task song song, mặc định tối đa 100."],
            why: "Job không nghe port; container thoát mã 0 là thành công, khác 0 là lỗi (https://docs.cloud.google.com/run/docs/container-contract). Task lỗi được chạy lại theo `maxRetries`, và execution chỉ thành công khi mọi task thành công (https://docs.cloud.google.com/run/docs/resource-model).",
          },
          {
            cells: ["Worker pool", "Consumer kéo việc từ Pub/Sub hoặc Kafka, không cần URL.", "Mặc định không autoscale; chỉnh tay hoặc theo metric ngoài."],
            why: "Worker pool không có endpoint và không phải nghe port; CPU luôn được cấp kể cả lúc rảnh (https://docs.cloud.google.com/run/docs/container-contract). Deploy cũng tạo revision, nhưng chia instance giữa các revision chứ không chia traffic (https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run).",
          },
          {
            cells: ["Instance (Preview)", "Một runtime chạy lâu, có URL riêng và restart policy.", "Không scale ngang, chỉ đúng một instance."],
            why: "Instance là tài nguyên cấp cao nhất, tách khỏi instance của service, và đang ở Preview (https://docs.cloud.google.com/run/docs/resource-model). Google gợi ý dùng nó cho việc chạy dài tới 7 ngày (https://docs.cloud.google.com/run/docs/configuring/billing-settings).",
          },
        ],
      },
    },
    {
      title: "Từ deploy tới response",
      intro: "Sáu bước khớp với sơ đồ: hai bước đầu là phía triển khai, bốn bước sau là đường đi của một request.",
      flow: true,
      points: [
        {
          t: "**Deploy tạo revision** — mỗi lần deploy image hay đổi cấu hình, Cloud Run tạo một revision mới không sửa được.",
          why: "Revision gói image và cấu hình; đổi biến môi trường cũng sinh revision mới, và Cloud Run dần dọn revision không dùng (https://docs.cloud.google.com/run/docs/resource-model). Deploy với `--no-traffic` để tạo revision mà chưa nhận request nào (https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).",
        },
        {
          t: "**Chia traffic theo %** — router chia request giữa các revision; tag cho revision một URL riêng để thử trước.",
          why: "Lệnh `gcloud run services update-traffic SERVICE --to-revisions REV=5` đưa 5% sang revision mới, tổng các % phải bằng 100 (https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration). Tag `green` sinh URL dạng `https://green---myservice-...run.app`. Rollback là đặt lại 100% cho revision cũ; việc này đổi route ngay mà không chạy health check nào.",
        },
        {
          t: "**Qua ingress rồi IAM** — ingress chặn theo nguồn mạng trước, sau đó IAM kiểm người gọi có quyền invoke không.",
          why: "Với ingress `internal`, request từ internet bị chặn trước khi tới bước IAM, kể cả khi service public (https://docs.cloud.google.com/run/docs/securing/ingress). Người gọi cần role `roles/run.invoker`; service public thì tắt invoker IAM check hoặc cấp role cho `allUsers` (https://docs.cloud.google.com/run/docs/securing/managing-access).",
        },
        {
          t: "**Chọn instance hoặc khởi mới** — request vào instance còn chỗ; hết chỗ thì autoscaler khởi instance mới, đó là cold start.",
          why: "Autoscaler tính số instance theo CPU và số request đồng thời, mục tiêu mặc định 60%, rồi lấy kết quả cao nhất (https://docs.cloud.google.com/run/docs/about-instance-autoscaling). Request chờ instance tối đa gấp 3,5 lần thời gian khởi động trung bình hoặc 10 giây, lấy số lớn hơn. Hết thời gian chờ mà không có chỗ thì request nhận lỗi 429.",
        },
        {
          t: "**Container xử lý trên `$PORT`** — app nghe `0.0.0.0:$PORT`, xử lý và trả response trong thời hạn request timeout.",
          why: "Cloud Run tự terminate TLS, nên container chỉ nói HTTP thường; port mặc định 8080 (https://docs.cloud.google.com/run/docs/container-contract). Request timeout mặc định 300 giây, tối đa 3.600 giây; quá hạn thì client nhận 504 (https://docs.cloud.google.com/run/docs/configuring/request-timeout).",
        },
        {
          t: "**Gọi ra bằng service identity** — code lấy token của service account từ metadata server, đi vào VPC qua Direct VPC egress.",
          why: "Client library tự xin access token cho service identity từ metadata server tại `metadata.google.internal` (https://docs.cloud.google.com/run/docs/securing/service-identity). Direct VPC egress cho instance gửi thẳng tới IP nội bộ như Cloud SQL hay Memorystore mà không qua internet (https://docs.cloud.google.com/run/docs/configuring/connecting-vpc).",
        },
      ],
    },
    {
      title: "Hợp đồng container",
      intro: "Cloud Run chạy được image nào cũng được, miễn container giữ đúng mấy điều kiện sau.",
      points: [
        {
          t: "Nghe trên `0.0.0.0` và port trong biến `PORT`, không phải `127.0.0.1`.",
          why: "Cloud Run tiêm port qua biến `PORT`, mặc định 8080; instance phải bắt đầu nghe trong vòng 4 phút sau khi khởi (https://docs.cloud.google.com/run/docs/container-contract). Muốn HTTP/2 đầu-cuối thì container phải nhận h2c (HTTP/2 không mã hoá).",
        },
        {
          t: "Filesystem nằm trong RAM: file ghi ra chiếm memory của instance và mất khi instance dừng.",
          why: "Filesystem mặc định không có giới hạn dung lượng riêng, nên file tạm có thể ăn hết memory; dùng in-memory volume có giới hạn kích thước để chặn (https://docs.cloud.google.com/run/docs/container-contract). Vượt giới hạn memory thì instance bị tắt và request đang chạy nhận HTTP 500.",
        },
        {
          t: "Không giữ state giữa các request; biến global chỉ để tái dùng object tốn kém như client hay pool.",
          why: "Instance có thể tái dùng biến global cho request sau, nhưng không request nào được đảm bảo điều đó (https://docs.cloud.google.com/run/docs/tips/general). State cần giữ phải nằm ở DB, cache hay Cloud Storage.",
        },
        {
          t: "Bắt SIGTERM để dọn dẹp: sau tín hiệu này chỉ còn 10 giây trước SIGKILL.",
          why: "Khi tắt instance, Cloud Run gửi SIGTERM, chờ 10 giây rồi gửi SIGKILL (https://docs.cloud.google.com/run/docs/container-contract). Instance rảnh, kể cả instance giữ bởi min instances, có thể bị tắt bất cứ lúc nào (https://docs.cloud.google.com/run/docs/configuring/billing-settings).",
        },
      ],
    },
    {
      title: "Các nút chỉnh scale",
      intro: "Bốn thiết lập quyết định số instance, độ trễ khởi động và việc request bị cắt.",
      table: {
        head: ["Thiết lập", "Mặc định", "Khi nào chỉnh"],
        rows: [
          {
            cells: ["Concurrency", "80 × số vCPU khi deploy bằng gcloud; tối đa 1.000.", "Hạ xuống khi một request ngốn gần hết CPU hay memory."],
            why: "Concurrency bằng 1 nghĩa là mỗi instance một request, nên lúc traffic tăng vọt phải khởi rất nhiều instance (https://docs.cloud.google.com/run/docs/about-concurrency). Đây là mức trần: instance đã bận CPU thì Cloud Run gửi ít request hơn và scale ra thay vào đó.",
          },
          {
            cells: ["Max instances", "Service nào cũng có trần, kể cả khi không đặt.", "Đặt thấp để bảo vệ DB hoặc API phía sau."],
            why: "Trần tính theo từng revision, nên chia traffic cho hai revision có thể đẩy tổng số instance lên cao hơn (https://docs.cloud.google.com/run/docs/about-instance-autoscaling). Lúc traffic vọt hoặc đang deploy, số instance có thể vượt trần trong thời gian ngắn.",
          },
          {
            cells: ["Min instances", "0, tức service được scale về 0.", "Đặt ≥ 1 khi cold start không chấp nhận được."],
            why: "Instance giữ bởi min instances luôn sẵn sàng và bị tính phí kể cả khi không có request (https://docs.cloud.google.com/run/docs/about-instance-autoscaling). Min instances chỉ áp ở mức service, không áp cho revision có tag, trừ khi đặt ở mức revision (https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).",
          },
          {
            cells: ["Request timeout", "300 giây, tăng được tới 3.600 giây.", "Tăng cho request dài; trên 15 phút thì client phải biết retry."],
            why: "Timeout cắt kết nối nhưng không dừng container, nên code có thể vẫn chạy tiếp request đã bị bỏ (https://docs.cloud.google.com/run/docs/configuring/request-timeout). Pub/Sub push chỉ chờ tối đa 10 phút, Cloud Tasks và Cloud Scheduler tối đa 30 phút, nên timeout dài hơn thế là vô ích với các nguồn đó.",
          },
        ],
      },
    },
    {
      title: "CPU có khi nào: hai kiểu billing",
      intro: "Kiểu billing quyết định container có CPU ngoài lúc xử lý request hay không, nên nó là quyết định kiến trúc.",
      table: {
        head: ["Khía cạnh", "Request-based (mặc định)", "Instance-based"],
        rows: [
          {
            cells: ["CPU được cấp", "Chỉ trong lúc xử lý request, cộng lúc khởi và tắt.", "Suốt vòng đời instance, kể cả lúc rảnh."],
            why: "Với request-based, việc chạy sau khi đã trả response có thể bị bóp CPU (https://docs.cloud.google.com/run/docs/configuring/billing-settings). Với instance-based, autoscaler dùng CPU của cả vòng đời, trừ lúc scale từ 0 và về 0.",
          },
          {
            cells: ["Tính phí khi", "Instance đang xử lý request, kèm phí theo từng request.", "Instance còn sống, không có phí theo request."],
            why: "Đây là khác biệt về cách tính, không bàn giá cụ thể (https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run). Cloud Run có Recommender xem traffic tháng trước và gợi ý chuyển sang instance-based khi rẻ hơn (https://docs.cloud.google.com/run/docs/configuring/billing-settings).",
          },
          {
            cells: ["Hợp với", "Traffic thưa, dồn từng đợt, không có việc nền.", "Traffic đều, có goroutine, thread hay agent chạy nền."],
            why: "Google khuyên instance-based khi app có việc nền như async task, thread hay scheduled job trong framework (https://docs.cloud.google.com/run/docs/configuring/billing-settings). Instance-based cần tối thiểu 512 MiB memory, và nếu dùng health check probe thì phải dùng instance-based.",
          },
        ],
      },
    },
    {
      title: "Ai gọi được, gọi ra bằng gì",
      intro: "Bảo mật của service gồm danh tính khi gọi ra, quyền và mạng khi bị gọi vào, cùng cách lấy secret.",
      table: {
        head: ["Thành phần", "Làm gì", "Lưu ý"],
        rows: [
          {
            cells: ["Service identity", "Service account mà code dùng khi gọi API của Google.", "Mặc định là Compute Engine default, có thể mang role Editor."],
            why: "Google khuyên tạo service account riêng cho từng service với quyền tối thiểu (https://docs.cloud.google.com/run/docs/securing/service-identity). Không đặt `GOOGLE_APPLICATION_CREDENTIALS` trên service dùng service identity; token lấy từ metadata server là đủ.",
          },
          {
            cells: ["Invoker IAM", "Kiểm người gọi có `roles/run.invoker` trên service.", "Service public: tắt invoker check hoặc cấp cho `allUsers`."],
            why: "Google khuyên tắt invoker IAM check bằng `--no-invoker-iam-check`, nhất là khi organization policy chặn chia sẻ ra ngoài domain (https://docs.cloud.google.com/run/docs/securing/managing-access). `allUsers` không gán được ở mức project, phải gán cho từng service.",
          },
          {
            cells: ["Ingress", "`all`, `internal` hoặc `internal-and-cloud-load-balancing`.", "Muốn Cloud Armor, IAP, CDN thì cho vào qua load balancer."],
            why: "`internal-and-cloud-load-balancing` chặn request thẳng tới URL `run.app`, nên traffic từ internet buộc đi qua external Application Load Balancer (https://docs.cloud.google.com/run/docs/securing/ingress). `internal` vẫn cho Cloud Scheduler, Cloud Tasks, Pub/Sub và Workflows cùng project gọi vào.",
          },
          {
            cells: ["Direct VPC egress", "Instance gửi thẳng vào VPC, không qua máy trung gian.", "Tốn nhiều IP hơn và scale từ 0 chậm hơn."],
            why: "Google đánh dấu Direct VPC egress là cách khuyên dùng: không phải quản lý connector, độ trễ thấp và throughput cao hơn (https://docs.cloud.google.com/run/docs/configuring/connecting-vpc). Đổi lại, mỗi instance mới cần tạo network interface trong VPC, nên autoscale chậm hơn.",
          },
          {
            cells: ["Serverless VPC Access", "Connector chạy trên VM Compute Engine để chuyển traffic vào VPC.", "Ít IP hơn nhưng độ trễ cao hơn và phải bảo trì."],
            why: "Connector là tài nguyên riêng, tốn thêm VM và bị trễ khi traffic tăng vọt vì phải khởi thêm connector (https://docs.cloud.google.com/run/docs/configuring/connecting-vpc). Firewall rule cũng thô hơn, vì mọi service dùng chung connector chia chung tag.",
          },
          {
            cells: ["Secret Manager", "Đưa secret vào biến môi trường hoặc mount thành file.", "Biến môi trường đọc lúc khởi; file đọc bản mới nhất."],
            why: "Secret dạng biến môi trường được resolve khi instance khởi, nên nên ghim version cụ thể; lấy secret lỗi thì instance không khởi được (https://docs.cloud.google.com/run/docs/configuring/services/secrets). Mount dạng volume lấy version mới nhất mỗi lần đọc, hợp với xoay vòng secret. Service identity cần role `roles/secretmanager.secretAccessor` trên từng secret.",
          },
        ],
      },
    },
    {
      title: "So với Lambda và ECS Fargate",
      intro: "Ba dịch vụ cùng chạy code không cần quản lý máy, nhưng khác ở đơn vị deploy và cách scale.",
      table: {
        head: ["Khía cạnh", "Cloud Run service", "AWS Lambda", "ECS trên Fargate"],
        rows: [
          {
            cells: ["Đơn vị deploy", "Container image bất kỳ nghe `$PORT`.", "Function theo handler của runtime.", "Task definition gồm một hay nhiều container."],
            why: "Cloud Run chỉ đòi container giữ hợp đồng về port, filesystem và tín hiệu (https://docs.cloud.google.com/run/docs/container-contract). Fargate chạy container mà không phải chọn loại máy hay lo xếp container lên cluster (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html).",
          },
          {
            cells: ["Request mỗi đơn vị", "Nhiều request đồng thời, mặc định 80.", "Một request mỗi execution environment.", "Tuỳ app, task là process chạy liên tục."],
            why: "Lambda cấp một execution environment riêng cho mỗi request đồng thời; môi trường bận thì không nhận request khác (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html). Cloud Run gom nhiều request vào một instance nên cần ít instance hơn cho cùng lượng traffic (https://docs.cloud.google.com/run/docs/about-concurrency).",
          },
          {
            cells: ["Cách scale", "Tự scale theo CPU và request đồng thời.", "Mỗi request thiếu chỗ sinh một environment mới.", "Application Auto Scaling theo metric bạn chọn."],
            why: "ECS Service Auto Scaling dùng target tracking, step scaling, lịch hoặc dự đoán, dựa trên metric CloudWatch gửi mỗi phút (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html). Cloud Run tự tính số instance mà không cần viết policy (https://docs.cloud.google.com/run/docs/about-instance-autoscaling).",
          },
          {
            cells: ["Về 0 khi rảnh", "Có, request đầu chịu cold start.", "Có, environment rảnh có thể bị thu hồi.", "Được nếu min capacity là 0, nhưng scale ra chờ metric."],
            why: "Với min capacity 0, ECS chờ có một điểm dữ liệu metric rồi mới scale ra (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html). Lambda có provisioned concurrency để giữ môi trường khởi sẵn (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html), tương tự min instances của Cloud Run.",
          },
          {
            cells: ["Thời gian tối đa", "Request timeout tối đa 60 phút.", "Timeout tối đa 30 phút.", "Không giới hạn, task chạy tới khi dừng."],
            why: "Cloud Run giới hạn ở 3.600 giây mỗi request (https://docs.cloud.google.com/run/docs/configuring/request-timeout). Timeout của Lambda mặc định 3 giây và tăng được tới 1.800 giây (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Chạy việc nền sau khi trả response với request-based billing: việc đó gần như không có CPU.",
          why: "Sau khi gửi response, CPU bị tắt hoặc bóp mạnh, nên thread nền chạy chậm hoặc treo (https://docs.cloud.google.com/run/docs/tips/general). Hoặc chờ việc async xong rồi mới trả response, hoặc chuyển sang instance-based, hoặc đẩy việc qua Cloud Tasks hay worker pool (https://docs.cloud.google.com/run/docs/configuring/billing-settings).",
        },
        {
          t: "Scale nhanh làm bùng số kết nối DB: mỗi instance mở pool riêng.",
          why: "Mỗi instance mở được tới 100 kết nối tới Cloud SQL, nên tổng tăng theo số instance và dễ vượt giới hạn của DB (https://docs.cloud.google.com/sql/docs/postgres/connect-run). Đặt max instances, giới hạn kích thước pool trên mỗi instance và cân nhắc Managed Connection Pooling.",
        },
        {
          t: "Pool kết nối với request-based billing dễ giữ kết nối chết, vì thread bảo trì pool không có CPU.",
          why: "Khi instance rảnh, CPU bị bóp nên pool không kiểm tra kết nối được; request sau dùng phải kết nối cũ và lỗi (https://docs.cloud.google.com/sql/docs/postgres/connect-run). Google khuyên dùng instance-based billing và thư viện pool tự nối lại.",
        },
        {
          t: "Cold start khi scale từ 0 hay lúc traffic vọt, nhất là khi app khởi động nặng.",
          why: "Instance rảnh chỉ được giữ tối đa 15 phút rồi bị xoá (https://docs.cloud.google.com/run/docs/about-instance-autoscaling). Đặt min instances, bật startup CPU boost và giảm dependency để rút ngắn khởi động (https://docs.cloud.google.com/run/docs/tips/general).",
        },
        {
          t: "Ghi file tạm mà không xoá: filesystem trong RAM đầy dần rồi instance bị OOM.",
          why: "File trong filesystem chiếm memory và có thể còn lại qua nhiều request trên cùng instance (https://docs.cloud.google.com/run/docs/tips/general). Xoá file sau khi dùng, hoặc mount in-memory volume có giới hạn kích thước.",
        },
        {
          t: "Request quá timeout trả 504 nhưng code vẫn chạy tiếp và có thể làm hỏng request khác.",
          why: "Cloud Run chỉ đóng kết nối, không dừng container (https://docs.cloud.google.com/run/docs/configuring/request-timeout). Đặt timeout cao hơn thời gian xử lý thật, hoặc tự theo dõi thời gian còn lại để dừng sớm và dọn dẹp.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Deploy bản mới với `--no-traffic` và một tag, thử qua URL của tag, rồi mới chuyển dần % traffic.",
      why: "Revision có tag nhận URL riêng nhưng không nhận traffic chung cho tới khi bạn chuyển (https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).",
    },
    {
      t: "Mỗi service một service account riêng có quyền tối thiểu, không dùng Compute Engine default.",
      why: "Account mặc định có thể được tự cấp role Editor, quá rộng cho một service (https://docs.cloud.google.com/run/docs/securing/service-identity).",
    },
  ],
  cards: [
    [
      "Service ghi log phân tích trong goroutine sau khi trả response, nhưng log thường mất. Vì sao?",
      "Request-based billing chỉ cấp CPU trong lúc xử lý request. Chờ việc xong rồi trả response, hoặc dùng instance-based billing.",
    ],
    [
      "Traffic tăng gấp mười, Cloud SQL báo hết kết nối. Chỉnh gì trên Cloud Run?",
      "Đặt max instances và giới hạn pool mỗi instance sao cho tích của chúng nằm dưới giới hạn kết nối của DB.",
    ],
    [
      "Concurrency của Cloud Run khác gì concurrency của Lambda?",
      "Một instance Cloud Run nhận nhiều request cùng lúc, mặc định 80. Một environment của Lambda chỉ xử lý một request mỗi lúc.",
    ],
  ],
});
