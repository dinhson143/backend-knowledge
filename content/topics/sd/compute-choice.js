BK.topic({
  id: "compute-choice",
  track: "sd",
  section: "sd-tech",
  title: "Chọn compute: VM, container, serverless",
  goal: "Chọn VM, container hay serverless function theo thời gian chạy, state và mức kiểm soát",
  needs: ["managed-vs-self-hosted"],
  tldr: {
    t: "Ba mức **compute**: VM bạn quản cả OS, container chạy image trên orchestrator, **serverless function** chạy theo event. Chọn theo bốn tiêu chí: cold start, thời gian chạy tối đa, state, mức kiểm soát.",
    why: "Càng lên mức trên, nhà cloud gánh thêm phần vận hành và bạn mất dần quyền kiểm soát. Với EC2 bạn tự cập nhật và vá guest OS (https://aws.amazon.com/compliance/shared-responsibility-model/). Lambda được thiết kế cho việc ngắn, không giữ hay dựa vào state giữa các lần gọi (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html).",
  },
  story: {
    problem: "Chọn compute theo thói quen thì gặp job dài bị cắt giữa chừng, hoặc trả tiền máy chạy không cả đêm.",
    idea: "Đặt từng workload lên bốn tiêu chí, rồi chọn mức thấp nhất vẫn đáp ứng đủ.",
    tradeoff: "Mức càng cao càng ít việc vận hành nhưng càng nhiều giới hạn cứng phải thiết kế quanh.",
  },
  diagrams: [
    {
      src: "content/svg/compute-choice-decision.svg",
      caption: "Cây chọn compute theo thứ tự câu hỏi: trần 30 phút mỗi lần gọi, quyền host, tải có về 0 hay không; còn lại chọn container.",
      source: "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "VM (EC2)", "Container (ECS trên Fargate)", "Serverless function (Lambda)"],
    rows: [
      {
        cells: ["Cold start", "Boot cả OS nên chậm nhất; thường để chạy sẵn.", "Kéo image rồi mới start; image lớn thì lâu.", "Chỉ khi phải tạo execution environment mới."],
        why: "Fargate tải trọn image trước khi start container, trừ khi image có SOCI index để lazy load (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html). AWS nêu cold start Lambda thường dưới 1% số lần gọi, kéo dài từ dưới 100 ms tới hơn 1 giây (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html). Ý VM chậm nhất là suy luận của site.",
      },
      {
        cells: ["Thời gian chạy tối đa", "Chạy tới khi bạn dừng; Spot có thể bị thu hồi.", "Service giữ task chạy liên tục, không có trần mỗi lần gọi.", "Mỗi lần gọi tối đa 30 phút, mặc định 3 giây."],
        why: "Tài liệu Fargate không nêu trần thời gian chạy cho task; ý đó là suy luận của site. Timeout Lambda chỉnh từ 1 tới 1.800 giây (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html). Spot nhận cảnh báo hai phút trước khi bị dừng hoặc terminate (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html).",
      },
      {
        cells: ["State cục bộ", "Đĩa gắn với máy giữ được state, nhưng máy khó thay.", "Ổ ephemeral theo task; state lâu dài để EFS hoặc EBS.", "`/tmp` tạm thời; không dựa vào state giữa các lần gọi."],
        why: "Fargate từ platform 1.4.0 cấp ít nhất 20 GiB ephemeral, tăng tới 200 GiB; state bền dùng volume EFS hoặc EBS (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-task-storage.html). Lambda cho `/tmp` từ 512 MB tới 10.240 MB và vẫn có thể bỏ môi trường sau vài giờ dù đang bận (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
      },
      {
        cells: ["Mức kiểm soát", "Chọn OS, kernel, agent; tự vá guest OS.", "Kiểm soát image; không chọn host, không chạy `privileged`.", "Chỉ code và cấu hình; CPU tăng theo bộ nhớ đã chọn."],
        why: "Task Fargate không nhận tham số `privileged`, `gpu`, và chỉ thêm được capability `CAP_SYS_PTRACE` (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html). Lambda cấp bộ nhớ 128 MB tới 10.240 MB; ở 1.769 MB function có tương đương một vCPU (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html).",
      },
      {
        cells: ["Hợp với", "Phần mềm cần OS riêng, quyền host, tự chạy database.", "Service HTTP chạy liên tục, worker đọc queue.", "Việc ngắn theo event, tải lúc có lúc không."],
        why: "Suy luận của site từ bốn dòng trên: workload chạm giới hạn của mức trên thì lùi xuống mức dưới.",
      },
    ],
  },
  sections: [
    {
      title: "Chọn theo thứ tự câu hỏi",
      intro: "Mỗi câu loại bớt một mức; câu sau chỉ hỏi khi câu trước chưa quyết được.",
      flow: true,
      points: [
        {
          t: "**Vượt trần một lần gọi?** — job dài hơn 30 phút hoặc giữ kết nối lâu thì bỏ function.",
          why: "Trần 30 phút áp cho mỗi lần gọi Lambda (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html). Việc dài vẫn dùng function được nếu chia bước có checkpoint; Lambda durable functions chạy được tới một năm (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html). Xem Durable Execution.",
        },
        {
          t: "**Có cần quyền host không?** — kernel module, container `privileged`, agent cấp OS thì chọn VM.",
          why: "Fargate chặn `privileged` và hầu hết Linux capability (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html). Container trên node EC2 tự quản là mức giữa nếu vẫn muốn đóng gói bằng image. Xem ECS hay EKS?.",
        },
        {
          t: "**Tải có lúc về 0 không?** — tải thất thường, theo event thì nghiêng về function.",
          why: "Function chỉ chạy khi có event, nên giờ rảnh không giữ máy nào. Đổi lại lần gọi đầu sau lúc rảnh có cold start. Suy luận của site.",
        },
        {
          t: "**Còn lại chọn container** — service chạy liên tục, cần image tự build.",
          why: "Container giữ được tiến trình lâu và kết nối pool, không phải vá OS khi chạy trên Fargate. Xem Container là gì?.",
        },
      ],
    },
    {
      title: "Giới hạn chính thức nên thuộc",
      table: {
        head: ["Dịch vụ", "Giới hạn", "Giá trị"],
        rows: [
          {
            cells: ["Lambda", "Timeout mỗi lần gọi", "Mặc định 3 giây, tối đa 1.800 giây (30 phút)."],
            why: "Ngoại lệ duy nhất: function chạy trên Lambda Managed Instances, khi gọi async hoặc qua event source mapping (trừ Amazon MQ, DocumentDB), được tới 5.400 giây (90 phút) (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html).",
          },
          {
            cells: ["Lambda", "Payload gọi đồng bộ", "6 MB mỗi chiều request và response; gọi async 1 MB."],
            why: "Response streaming cho tới 200 MB (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html). File lớn nên đi thẳng vào blob store thay vì qua thân request.",
          },
          {
            cells: ["Lambda", "Concurrency mặc định", "1.000 execution đồng thời mỗi region, xin tăng được."],
            why: "Quota tính chung cho mọi function trong account ở region đó. Account mới có thể bắt đầu với quota thấp hơn, AWS tự nâng theo mức dùng (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html). Xem AWS Lambda & Serverless.",
          },
          {
            cells: ["Cloud Run service", "Timeout mỗi request", "Mặc định 5 phút, tối đa 60 phút."],
            why: "Nguồn: https://docs.cloud.google.com/run/docs/configuring/request-timeout.",
          },
          {
            cells: ["Cloud Run job", "Timeout mỗi task", "Mặc định 10 phút, tối đa 168 giờ (7 ngày)."],
            why: "Job chạy tới hết việc rồi dừng, không phục vụ request, nên trần dài hơn service nhiều. Task dùng GPU có trần thấp hơn, 12 giờ (https://docs.cloud.google.com/run/docs/configuring/task-timeout).",
          },
          {
            cells: ["Fargate", "Kích thước task lớn nhất", "32 vCPU, tối đa 244 GB bộ nhớ, chỉ Linux."],
            why: "Mức 8, 16 và 32 vCPU cần Linux platform 1.4.0 trở lên (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Serverless container** như Fargate, Cloud Run nằm giữa: chạy image mà không quản máy.",
      why: "Cloud Run mặc định min instances là 0 nên scale về 0 và có cold start khi tải quay lại; đặt min instances giữ sẵn instance ấm theo kiểu best-effort (https://docs.cloud.google.com/run/docs/configuring/min-instances).",
    },
    {
      t: "**Một hệ thường trộn nhiều mức** — API trên container, xử lý ảnh trên function, database dùng managed.",
      why: "Suy luận của site: chọn compute theo từng workload, không theo cả hệ. Xem Managed Service hay tự vận hành.",
    },
  ],
  tips: [
    "Chọn function thì nói luôn ba giới hạn: timeout mỗi lần gọi, concurrency của region, payload đồng bộ.",
    "Mặc định container cho service chạy liên tục; chỉ lùi về VM khi nêu được quyền host cụ thể cần dùng.",
  ],
  cards: [
    ["Job xử lý video chạy 2 giờ nên đặt ở đâu?", "Không phải một lần gọi Lambda vì trần 30 phút; dùng container hoặc Cloud Run job (tối đa 168 giờ), hoặc chia bước."],
    ["Bốn tiêu chí chọn compute là gì?", "Cold start, thời gian chạy tối đa, state cục bộ, mức kiểm soát host và OS."],
    ["Khi nào phải lùi về VM?", "Khi cần quyền host như kernel module, container privileged, agent cấp OS, hoặc tự chạy phần mềm cần OS riêng."],
  ],
});
