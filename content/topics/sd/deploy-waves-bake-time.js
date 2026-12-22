// Nguồn chính: AWS Builders' Library "Automating safe, hands-off deployments" (nay ở AWS Builder Center).
// Ranh giới: chọn metric và đọc kết quả canary ở canary-analysis; rollout config ở dynamic-config;
// rollout theo nhóm cluster bằng Argo CD ở k8s-multi-cluster. Topic này nói về hình dạng pipeline nhiều region.
BK.topic({
  id: "deploy-waves-bake-time",
  track: "sd",
  section: "sd-core",
  title: "Wave Deployment & Bake Time",
  goal: "Chia deploy production thành wave theo AZ và region, có bake time và alarm tự rollback",
  needs: ["deployment-safety", "canary-analysis"],
  tldr: {
    t: "**Wave deployment**: pipeline đưa thay đổi lần lượt qua từng nhóm region, nhóm sau lớn hơn. Mỗi wave mở đầu bằng **one-box**, rồi **bake time** (chờ có điều kiện) trước khi sang wave sau.",
    why: "Lỗi chỉ lộ dưới traffic thật thì chỉ chạm một AZ của một region trước khi alarm kêu. AWS mô tả pipeline mẫu năm wave, mặc định khoảng bốn, năm ngày làm việc để tới mọi region (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
  },
  story: {
    problem: "Deploy cùng lúc ra mọi region: một lỗi chỉ lộ dưới traffic thật làm hỏng cả hệ thống toàn cầu.",
    idea: "Chia production thành wave tăng dần, mỗi wave có one-box, bake time và alarm tự rollback.",
    tradeoff: "Thay đổi cần nhiều ngày mới tới mọi region, kể cả bản vá gấp nếu không có đường riêng.",
  },
  diagrams: [
    {
      src: "content/svg/deploy-waves-bake-time-pipeline.svg",
      caption: "Pipeline theo wave từ pre-production tới mọi region, mỗi chặng có bake time và alarm tự rollback.",
      source: "https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments",
    },
  ],
  sections: [
    {
      title: "Một thay đổi đi qua pipeline",
      intro: "Pipeline mẫu của AWS. Mỗi bước chỉ bắt đầu khi bước trước hết bake time mà không alarm nào kêu.",
      flow: true,
      points: [
        {
          t: "**Pre-production** — alpha, beta chạy test chức năng; gamma giống production nhất, có one-box riêng.",
          why: "Gamma deploy ra nhiều region và chạy cùng bộ canary test liên tục như production. One-box ở gamma giữ code mới một thời gian, ví dụ 30 phút hoặc một giờ, trong khi phần còn lại chạy code cũ (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Wave 1** — một region ít request, deploy từng AZ hoặc từng cell một.",
          why: "Region ít traffic giới hạn số khách bị ảnh hưởng nếu lỗi lọt qua gamma. Từng AZ một nghĩa là một lần hỏng chỉ chạm một đơn vị cách ly lỗi (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Wave 2** — một region nhiều request, vẫn từng AZ hoặc cell một.",
          why: "AWS ghi hai wave đầu tạo nhiều tự tin nhất về thay đổi. Region đông traffic lộ lỗi chỉ xuất hiện ở tải cao hoặc tổ hợp request hiếm mà region nhỏ không có (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Wave 3 và 4** — ba region song song, rồi tối đa 12 region song song.",
          why: "Sau khi hai wave đầu qua, pipeline tăng số region mỗi wave để thay đổi tới đích trong vài ngày thay vì vài tuần. Mỗi wave vẫn mở đầu bằng one-box.",
        },
        {
          t: "**Wave 5** — mọi region còn lại.",
          why: "Số wave và cách chia khác nhau theo service; năm wave là ví dụ của bài AWS, không phải con số bắt buộc.",
        },
      ],
    },
    {
      title: "Bake time tối thiểu",
      intro: "Bake time tính cả thời gian trôi qua lẫn số điểm dữ liệu metric đã thu, ví dụ ít nhất 100 request tới API Create.",
      table: {
        head: ["Sau giai đoạn", "Chờ ít nhất", "Vì sao lâu cỡ đó"],
        rows: [
          {
            cells: ["Mỗi one-box", "Một giờ.", "One-box nhận tối đa khoảng 10% request, cần đủ dữ liệu."],
            why: "AWS: one-box thường phục vụ tối đa mười phần trăm request của region hoặc AZ, và tự rollback khi có tác động xấu (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
          },
          {
            cells: ["Wave region đầu tiên", "12 giờ.", "Phủ cả giờ cao điểm và thấp điểm của region."],
            why: "Đây là lần đầu code chạy toàn bộ một region production. Lỗi theo chu kỳ ngày, như job chạy đêm hay peak buổi tối, cần đủ thời gian để xuất hiện; câu này là suy luận từ con số 12 giờ.",
          },
          {
            cells: ["Mỗi wave region sau", "Hai tới bốn giờ.", "Thay đổi đã có bằng chứng từ các wave trước."],
          },
        ],
      },
    },
    {
      title: "Chặn và rollback tự động",
      points: [
        {
          t: "**Alarm của one-box** dùng cùng metric như service nhưng chỉ lọc theo one-box.",
          why: "Lỗi của 1/10 fleet bị pha loãng trong metric chung của cả region. Metric gồm fault rate, latency P50, P90, P99, CPU, memory, disk, lỗi trong log và health check hỏng (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Aggregate alarm** gom alarm của mọi microservice trong đội; một alarm kêu là mọi deploy đang chạy ở region đó rollback.",
          why: "Lỗi của service A có thể hiện ra ở service B gọi nó. Rollback mọi deploy đang chạy rẻ hơn mất thời gian đoán thay đổi nào gây lỗi.",
        },
        {
          t: "**Anomaly detection** trên metric chuẩn bắt cả lỗi không vượt ngưỡng cố định, như request về 0.",
          why: "Request đột ngột về 0 không làm tăng tỉ lệ lỗi, nên alarm ngưỡng lỗi không kêu. AWS kể thêm latency hay fault tăng vọt là tín hiệu rollback (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Deployment blocker** — aggregate alarm đang kêu thì không cho deploy mới vào production.",
          why: "Deploy chồng lên một sự cố làm khó tìm nguyên nhân. AWS cho developer override blocker khi deploy chính là bản sửa sự cố (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Time window** — không deploy ban đêm, ngày lễ, cuối tuần; nhiều đội bỏ cả thứ Sáu và chiều muộn.",
          why: "AWS ghi người trực thường phản ứng chậm hơn vào ban đêm, ngày lễ và cuối tuần. Pipeline tự dừng ở ranh giới wave và chờ cửa sổ kế tiếp (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Rolling theo lô** thay tối đa 33% box của service trong region mỗi lần, giữ ít nhất 66% capacity khoẻ.",
          why: "Một số đội deploy lô chỉ 5%, còn khi rollback thì thay 33% box mỗi lần để quay lại nhanh (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments). Rolling thay box thế nào: xem Zero-downtime Deployment.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Config hoặc dữ liệu toàn cầu** đi đường riêng, không qua wave, nên một lỗi chạm mọi region cùng lúc.",
          why: "Wave chỉ bảo vệ những gì đi qua pipeline. Config push, feature flag, file sinh tự động cũng cần lan theo từng bước. Xem Dynamic Config: rollout như deploy.",
        },
        {
          t: "**Bake time chỉ tính giờ**: region nhỏ lúc đêm có quá ít request để alarm có ý nghĩa.",
          why: "Đó là lý do AWS đặt thêm điều kiện số điểm dữ liệu. Không đủ request thì không chứng minh được gì, dù đã chờ đủ giờ (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
        {
          t: "**Bản vá gấp bỏ qua pipeline** bằng deploy tay ra mọi region.",
          why: "AWS cho rút bake time với thay đổi gấp, nhưng cần Principal Engineer xem xét và vẫn đi qua các giai đoạn pipeline, có người theo dõi sát (https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi deploy toàn cầu an toàn: nêu wave tăng dần, one-box mỗi wave, bake time có điều kiện số liệu, alarm tự rollback.",
      why: "Canary trong một region chỉ là một phần. Người phỏng vấn muốn nghe cách giới hạn blast radius theo AZ và region ở mức pipeline.",
    },
    "Rollout cho nhiều cluster Kubernetes theo nhóm label: xem Multi-cluster & ApplicationSet.",
  ],
  cards: [
    [
      "Vì sao wave đầu tiên chọn region ít request và deploy từng AZ một?",
      "Lỗi lọt qua pre-production chỉ chạm một AZ của một region nhỏ, ít khách bị ảnh hưởng trước khi alarm kêu.",
    ],
    [
      "Bake time chỉ đặt là một giờ có đủ không?",
      "Chưa đủ. Phải kèm số điểm dữ liệu tối thiểu, vì lúc ít traffic một giờ có thể không đủ request để alarm có ý nghĩa.",
    ],
    [
      "Aggregate alarm khác alarm của từng service thế nào?",
      "Nó gom alarm của mọi microservice trong đội; một cái kêu là rollback mọi deploy đang chạy ở region đó và chặn deploy mới.",
    ],
  ],
});
