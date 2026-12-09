BK.topic({
  id: "dynamic-config",
  track: "sd",
  section: "sd-core",
  title: "Dynamic Config: rollout như deploy",
  goal: "Đổi config lúc chạy an toàn: validate ngữ nghĩa, rollout dần, giữ bản tốt, rollback nhanh",
  needs: ["twelve-factor-config", "feature-flags"],
  tldr: {
    t: "**Dynamic config** (config đổi lúc chạy, không build lại) là một lần deploy. Validate ngữ nghĩa trước khi áp, **rollout dần** có bake time, app giữ **last-known-good** khi bản mới hỏng.",
    why: "Google SRE workbook ghi nhận \"configuration changes tend to dominate outage root causes over time\" (https://sre.google/workbook/configuration-specifics/). Config thường đi đường tắt: không review, không canary, nhân bản tức thì tới mọi instance.",
  },
  story: {
    problem: "Tháng 6/2025, một policy có trường trống nhân bản toàn cầu trong vài giây, làm Service Control của Google Cloud crash ở mọi region.",
    idea: "Config đi qua review, validate, canary và bake như binary; app từ chối config hỏng và giữ bản cũ.",
    tradeoff: "Đổi config chậm hơn, và vẫn cần một đường khẩn cấp có kiểm soát cho lúc sự cố.",
  },
  diagrams: [
    {
      src: "content/svg/dynamic-config-rollout.svg",
      caption: "Một thay đổi config đi qua review, validate, version bất biến và rollout dần; app từ chối config hỏng và chạy tiếp bản cũ.",
      source: "https://sre.google/workbook/configuration-specifics/",
    },
  ],
  sections: [
    {
      title: "Đường đi của một thay đổi config",
      intro: "Năm bước từ lúc sửa tới lúc chạy khắp hệ thống. Bước sau chỉ chạy khi bước trước qua.",
      flow: true,
      points: [
        {
          t: "**Lưu trong version control** — mọi thay đổi config có review, lịch sử và người chịu trách nhiệm.",
          why: "SRE workbook khuyên lưu config trong version control để review được thay đổi và giữ lịch sử, nhờ đó rollback dễ và tin được (https://sre.google/workbook/configuration-specifics/). Sửa tay trên production thì không ai biết bản đang chạy là gì.",
        },
        {
          t: "**Validate ngữ nghĩa** — ngoài cú pháp, kiểm schema, khoảng giá trị, ràng buộc giữa các trường; trường lạ là lỗi.",
          why: "SRE workbook nhắc parse được JSON không bắt được nhiều lỗi, và khuyên không bỏ qua tên trường lạ vì có thể là gõ sai (https://sre.google/workbook/configuration-specifics/). AWS AppConfig có validator JSON Schema và Lambda; validator Lambda chạy khi gọi `StartDeployment` (https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-configuration-and-profile-validators.html).",
        },
        {
          t: "**Đóng thành version bất biến** — mỗi bản có số version; rollback là trỏ lại version cũ.",
          why: "ConfigMap từ 1.19 đặt được `immutable: true`, và Kustomize gắn suffix theo nội dung vào tên ConfigMap sinh ra (https://kubernetes.io/docs/concepts/configuration/configmap/ và https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). Tên đổi theo nội dung làm pod template đổi, nên Deployment rollout; `rollout undo` chỉ mang config cũ về khi ConfigMap cũ chưa bị xoá.",
        },
        {
          t: "**Rollout dần, có bake time** — áp cho một phần nhỏ, theo dõi alarm, rồi mới mở rộng.",
          why: "AppConfig có kiểu tăng linear hoặc exponential, và trong bake time tự rollback khi CloudWatch alarm kêu (https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-deployment-strategy.html). Sau sự cố 6/2025, Google cam kết lan dữ liệu nhân bản toàn cầu theo từng bước để kịp validate (https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW).",
        },
        {
          t: "**Áp nguyên khối, giữ bản tốt** — config mới không hợp lệ thì app từ chối, báo lỗi, chạy tiếp bản cũ.",
          why: "Nginx nhận HUP thì kiểm cú pháp, thử áp; thất bại thì rollback và chạy tiếp config cũ (https://nginx.org/en/docs/control.html). Envoy trả NACK kèm `error_detail` và version đang dùng; NACK không có nghĩa mọi resource trong bản đó bị bỏ (https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol).",
        },
      ],
    },
    {
      title: "App nhận config mới bằng cách nào",
      table: {
        head: ["Cách", "Đổi lúc chạy", "Rollback"],
        rows: [
          {
            cells: ["Env var hoặc file trong image", "Không, phải restart hoặc build lại.", "Rollout lại bản trước."],
          },
          {
            cells: ["ConfigMap mount thành file", "Có, file đổi sau một độ trễ; app phải tự reload.", "Sửa ConfigMap về nội dung cũ."],
            why: "Độ trễ và các trường hợp không cập nhật (env, `subPath`) xem bài Kubernetes căn bản. Mỗi pod thấy file mới vào lúc khác nhau, nên không có canary và không biết pod nào đang chạy bản nào.",
          },
          {
            cells: ["ConfigMap kèm checksum trong pod template", "Không, mỗi lần đổi sinh rollout pod mới.", "`kubectl rollout undo`."],
            why: "Helm gợi ý annotation `checksum/config` lấy `sha256sum` của ConfigMap; đổi config làm pod template đổi nên Deployment rolling update theo chiến lược sẵn có (https://helm.sh/docs/howto/charts_tips_and_tricks/).",
          },
          {
            cells: ["Config service (app poll)", "Có, trong chu kỳ poll.", "Deploy lại version cũ trên dịch vụ."],
            why: "AppConfig là ví dụ: có validator, deployment strategy và rollback theo alarm (https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-deployment-strategy.html). App vẫn phải có giá trị mặc định khi không gọi được dịch vụ.",
          },
          {
            cells: ["Control plane đẩy (xDS)", "Có, ngay khi control plane đẩy.", "Control plane đẩy lại version cũ."],
            why: "Envoy báo ACK hoặc NACK cho từng lần cập nhật, nên control plane biết proxy nào đã nhận version nào (https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Tin config do hệ thống mình sinh ra** như dữ liệu an toàn, không validate kích thước và nội dung.",
          why: "Ngày 18/11/2025, file feature của Cloudflare Bot Management bị nhân đôi số dòng do query thiếu lọc, vượt trần 200 feature cấp sẵn và làm proxy panic (https://blog.cloudflare.com/18-november-2025-outage/). Cloudflare cam kết kiểm file nội bộ như input từ user.",
        },
        {
          t: "**Nhánh code chờ config mới**: binary rollout qua mọi bước an toàn nhưng chưa từng chạy nhánh đó.",
          why: "Nhánh kiểm quota mới của Google Service Control rollout từng region mà không lộ lỗi, vì chỉ policy mới mới đi vào nhánh đó; nhánh không có xử lý lỗi và không sau feature flag (https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW).",
        },
        {
          t: "**Nhân bản toàn cầu tức thì**: lỗi config tới mọi region trước khi kịp phát hiện.",
          why: "Metadata policy của Google nhân bản toàn cầu trong vài giây, nên mọi region crash gần như cùng lúc (https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW). Tốc độ lan của config phải chậm hơn tốc độ phát hiện lỗi.",
        },
        {
          t: "**Sửa ConfigMap mà Deployment không đổi**: app đọc config lúc khởi động sẽ chạy lệch bản giữa pod cũ và mới.",
          why: "Helm mô tả đúng trường hợp này: deployment spec không đổi thì app tiếp tục chạy config cũ và cụm ở trạng thái không nhất quán (https://helm.sh/docs/howto/charts_tips_and_tricks/). Đúng với env var, `subPath`, hoặc app chỉ đọc file một lần; pod restart sau đó nhận bản mới còn pod cũ giữ bản cũ.",
        },
        {
          t: "**Lỗi chập chờn cũng do config**: config sinh định kỳ có thể lúc tốt lúc hỏng.",
          why: "File của Cloudflare sinh lại mỗi năm phút, chỉ hỏng khi query chạy trên node đã nhận quyền mới, nên mạng lúc hồi lúc sập và ban đầu bị nghi là DDoS (https://blog.cloudflare.com/18-november-2025-outage/).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Phân tích sự cố: hỏi ngay có thay đổi config nào gần đây không, kể cả config do máy sinh, không chỉ deploy code.",
      why: "Timeline deploy thường chỉ ghi binary. Config push, policy, file dữ liệu sinh tự động cũng là thay đổi và cần nằm trên cùng timeline.",
    },
    "Feature flag là một dạng dynamic config; vòng đời và cách gỡ flag xem bài Feature flag trong vận hành.",
  ],
  cards: [
    [
      "App nhận config mới không hợp lệ thì nên làm gì?",
      "Từ chối, báo lỗi và metric, chạy tiếp bản tốt cuối cùng. Không áp một nửa, không crash.",
    ],
    [
      "Vì sao parse JSON thành công chưa đủ để coi config hợp lệ?",
      "Cú pháp đúng vẫn có thể sai nghĩa: giá trị ngoài khoảng, trường gõ sai bị bỏ qua, kích thước vượt trần. Cần validate ngữ nghĩa.",
    ],
    [
      "Sửa ConfigMap xong, làm sao để mọi pod chạy cùng một bản?",
      "Đưa nội dung config vào pod template, như checksum annotation hoặc tên có suffix, để Deployment rollout và rollback được.",
    ],
  ],
});
