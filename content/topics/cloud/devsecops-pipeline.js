BK.topic({
  id: "devsecops-pipeline",
  track: "cloud",
  section: "cloud-k8s",
  title: "CI/CD an toàn (DevSecOps)",
  goal: "Thiết kế pipeline nhanh, chặn lỗ hổng sớm và không giữ khoá dài hạn",
  needs: ["image-delivery"],
  tldr: {
    t: "Pipeline an toàn chặn lỗi **càng sớm càng rẻ** (shift-left), chạy test theo mức thay đổi, xin token ngắn hạn qua **OIDC** thay vì lưu khoá, và bảo vệ chính CI.",
    why: "CI có quyền đẩy image và triển khai nên là mục tiêu tấn công. Action bên thứ ba bị chèn mã hoặc khoá tĩnh bị lộ cho kẻ tấn công cùng quyền đó (https://docs.github.com/en/actions/reference/security/secure-use).",
  },
  story: {
    problem: "Secret nằm trong repo, action ghim theo tag bị đổi mã, khoá cloud sống lâu trong biến CI: lộ một lần là mất production.",
    idea: "Quét sớm trên phần thay đổi, ghim phụ thuộc theo hash, quyền tối thiểu bằng token cho một job, cổng duyệt trước production.",
    tradeoff: "Mỗi lớp kiểm thêm thời gian và false positive; phải chia theo mức thay đổi để PR vẫn phản hồi nhanh.",
  },
  sections: [
    {
      title: "Từ commit tới production",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Làm gì", "Chặn được gì"],
        rows: [
          {
            cells: ["Pre-merge", "Secret scan, lint workflow, test theo diff, quality gate", "Lỗi và lộ secret trước khi vào nhánh chính"],
            why: "Chỉ chạy kiểm rẻ và nhanh trên phần đổi để PR có phản hồi trong vài phút. Phần nặng hơn dồn về các bước sau.",
          },
          {
            cells: ["Build một lần", "Build image, scan CVE, sinh SBOM, push", "Lỗ hổng đã biết trong image và dependency"],
            why: "Image đã build được dùng lại ở mọi môi trường, không build lại (bài `image-delivery`). Lỗ hổng mới công bố sau này cần quét lại định kỳ.",
          },
          {
            cells: ["Smoke test hardened", "Chạy image non-root, rootfs chỉ đọc, bỏ capability", "App cần quyền thừa hoặc ghi đĩa trái phép"],
            why: "Docker hỗ trợ `--user`, `--read-only`, `--cap-drop ALL` (https://docs.docker.com/engine/containers/run/). Kiểm trước khi push để bắt lỗi sớm, đúng với cấu hình `securityContext` ở cluster.",
          },
          {
            cells: ["Deploy môi trường thấp", "Triển khai tự động dev, qa, staging bằng đúng digest", "Lỗi tích hợp trước khi tới production"],
          },
          {
            cells: ["Cổng duyệt tay", "Người có quyền xác nhận trước production", "Triển khai production ngoài ý muốn"],
            why: "GitHub Environments cho khai báo required reviewers; job chỉ chạy sau khi được duyệt (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment).",
          },
          {
            cells: ["Release production", "Snapshot DB, chạy migration, rolling update", "Mất dữ liệu khi migration lỗi"],
          },
        ],
      },
    },
    {
      title: "Thứ tự release có database",
      flow: true,
      points: [
        {
          t: "**Snapshot DB** ngay trước khi đổi schema.",
          why: "Snapshot thủ công là điểm khôi phục nếu migration làm hỏng dữ liệu (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_CreateSnapshot.html). Rollback code không hoàn tác được thay đổi dữ liệu.",
        },
        {
          t: "**Chạy migration** như một job riêng, dùng đúng digest sẽ triển khai.",
          why: "Job chờ xong rồi mới rollout nên app mới không khởi động trên schema cũ. Migration phải tương thích ngược theo kiểu expand/contract (bài `deployment-safety`) vì bản app cũ còn chạy trong lúc rolling update.",
        },
        "**Rolling update** các deployment sang cùng digest.",
        "**Smoke test** sau triển khai; lỗi thì quay về digest cũ.",
      ],
    },
    {
      title: "Chiến lược test theo thay đổi",
      table: {
        head: ["Thay đổi", "Test chạy", "Đánh đổi"],
        rows: [
          ["Không đổi code chạy", "Bỏ qua test", "Nhanh nhất; cần quy tắc path đúng"],
          ["Đổi logic thuần", "Unit test, không cần Docker", "Vài chục giây; không bắt lỗi tích hợp"],
          ["Đổi tầng persistence", "Integration test nhắm vào adapter bị đổi", "Chậm hơn vì dựng DB thật trong container"],
          ["Đổi migration hoặc release candidate", "Toàn bộ test suite", "Chậm nhất; là cổng cuối chống sót"],
        ],
      },
      points: [
        {
          t: "**Chọn test theo path** là heuristic, nên luôn giữ toàn bộ suite ở cổng cuối.",
          why: "Quy tắc theo thư mục có thể bỏ sót phụ thuộc ngầm giữa module. Chạy full suite trước release bù lại phần sót mà vẫn giữ PR nhanh.",
        },
        {
          t: "**Test pyramid**: nhiều unit test nhanh, ít integration test dựng DB thật bằng container.",
          why: "Testcontainers dựng DB thật cho test rồi dọn sau (https://testcontainers.com/). Mỗi lớp test dựng DB và chạy migration nên chậm; tái dùng container giữa các lớp để giảm thời gian.",
        },
        {
          t: "**Quality gate áp lên new code**: coverage, bug, lỗ hổng, trùng lặp tính trên phần mới.",
          why: "SonarQube định nghĩa gate trên new code để commit nhỏ vẫn qua mà không bị nợ cũ chặn (https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates). Nợ cũ xử lý bằng kế hoạch riêng.",
        },
      ],
    },
    {
      title: "Shift-left: quét ở đâu, bắt gì",
      table: {
        head: ["Lớp quét", "Đối tượng", "Chặn khi"],
        rows: [
          ["Secret scan", "Diff của commit và PR", "Thấy khoá, token, mật khẩu"],
          ["IaC và Dockerfile scan", "Terraform, Dockerfile, manifest K8s", "Cấu hình sai: chạy root, mở rộng quyền"],
          ["SAST", "Mã nguồn của bạn", "Mẫu code lỗ hổng mức cao"],
          ["SCA", "Thư viện phụ thuộc", "CVE nặng có bản vá"],
          ["Image scan", "Image sau build", "CVE CRITICAL hoặc HIGH có bản vá"],
        ],
      },
      points: [
        {
          t: "**Chặn theo mức và theo có bản vá**, tránh chặn vì lỗi chưa ai sửa được.",
          why: "Trivy có `--severity` chọn mức và `--ignore-unfixed` bỏ lỗi chưa có bản vá; mặc định Trivy thoát mã 0 kể cả khi thấy lỗi nên cần `--exit-code 1` (https://trivy.dev/latest/docs/configuration/filtering/, https://trivy.dev/latest/docs/configuration/others/). Lỗi chưa có bản vá nên theo dõi và đánh giá riêng.",
        },
        {
          t: "**Sinh SBOM** để tra nhanh image nào chứa thư viện bị CVE.",
          why: "SBOM liệt kê thành phần; khi CVE mới công bố, tra SBOM đã lưu thay vì quét lại mọi image (https://cyclonedx.org/specification/overview/).",
        },
      ],
    },
    {
      title: "Bảo vệ chính CI",
      points: [
        {
          t: "**Ghim action theo commit SHA** đầy đủ, không theo tag.",
          why: "Tag đổi được nên tác giả action (hoặc kẻ chiếm tài khoản) có thể thay mã sau khi bạn tin nó. SHA bất biến; lấy SHA từ repo gốc, không phải fork (https://docs.github.com/en/actions/reference/security/secure-use).",
        },
        {
          t: "**`permissions` tối thiểu** cho `GITHUB_TOKEN`, mặc định chỉ đọc, nâng quyền theo từng job.",
          why: "Token bị lộ hay bị action độc dùng thì thiệt hại bị giới hạn bởi quyền đã cấp. Tài liệu khuyến nghị quyền tối thiểu (https://docs.github.com/en/actions/reference/security/secure-use).",
        },
        {
          t: "**`persist-credentials: false`** khi checkout nếu các bước sau không cần push.",
          why: "Mặc định `actions/checkout` lưu token cho các lệnh git ở bước sau dùng; từ v6 token nằm trong file riêng dưới `$RUNNER_TEMP` (https://github.com/actions/checkout). Tắt đi thì script hoặc action về sau không lấy được token đó.",
        },
        {
          t: "**`concurrency`** hủy lượt chạy cũ của cùng PR.",
          why: "Khoá `concurrency` với `cancel-in-progress` bỏ lượt chạy cũ khi có commit mới (https://docs.github.com/en/actions/using-jobs/using-concurrency), giảm tải runner và chi phí.",
        },
        {
          t: "**Tách job theo `paths`** để chỉ chạy phần liên quan thay đổi.",
          why: "Bộ lọc `paths` ở `on.push` và `on.pull_request` bỏ qua workflow khi file đổi không khớp. Nếu check đó là required thì workflow bị bỏ qua làm check nằm ở Pending và chặn merge (https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks).",
        },
      ],
    },
    {
      title: "Xác thực cloud cho CI",
      table: {
        head: ["Cách", "Khoá lưu ở đâu", "Rủi ro"],
        rows: [
          ["Khoá tĩnh trong secret CI", "Biến bí mật của CI, sống lâu", "Lộ là dùng được tới khi xoay"],
          ["OIDC federation", "Không lưu; token ngắn hạn mỗi lượt chạy", "Thấp; hạn chế bằng điều kiện trust"],
          ["Runner tự quản trong VPC", "Instance profile hoặc pod identity", "Phải vận hành và vá runner"],
        ],
      },
      points: [
        {
          t: "**OIDC**: job xin token JWT từ nhà cung cấp CI, cloud đổi lấy credential ngắn hạn.",
          why: "Workflow cần `permissions: id-token: write` (https://docs.github.com/en/actions/reference/security/oidc). Không có khoá dài hạn nào để lộ.",
        },
        {
          t: "**Giới hạn trust policy** theo repo, nhánh hoặc environment qua claim `sub`.",
          why: "Cloud kiểm điều kiện trên claim của token; nếu chỉ tin issuer thì repo nào của nhà cung cấp cũng đổi được token. Role chỉ cho phép đúng hành động cần, ví dụ push và promote một repo registry.",
        },
      ],
    },
    {
      title: "Registry và cache",
      points: [
        {
          t: "**Bật tag immutability** để không ai đè tag đã push.",
          why: "ECR từ chối push đè tag đã có khi bật immutable (https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html). Tag kiểu con trỏ như `latest` thì khai vào exclusion filter (`IMMUTABLE_WITH_EXCLUSION`).",
        },
        {
          t: "**Scan on push** và mã hoá repository bằng KMS.",
          why: "ECR quét khi push (https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html) nên kết quả sẵn trước khi triển khai. Policy IAM chỉ cho CI push, môi trường chạy chỉ pull.",
        },
        {
          t: "**Build cache** cho build tool, Docker layer và package để build nhanh.",
          why: "Docker dùng lại layer chưa đổi nên sắp xếp Dockerfile cho phần ít đổi lên trước (https://docs.docker.com/build/cache/). Runner thuần hosted mất cache mỗi lượt nếu không dùng cache từ xa.",
        },
      ],
    },
    {
      title: "Nhánh nhiều môi trường",
      points: [
        {
          t: "**Branch pollution**: nhánh integration chung ôm code dở của feature khác nên không đưa riêng một feature lên trước được.",
        },
        {
          t: "**Rẽ feature từ nhánh baseline production**, chọn lọc feature đưa sang qa; hotfix từ main rồi back-merge.",
          why: "Trunk-based kèm feature flag tránh được nhiều nhánh dài ngày nhưng đòi flag kỷ luật và dọn flag. Nhiều môi trường dài hạn thì thứ tự merge phải rõ.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi về CI an toàn thì kể bốn lớp: quét sớm, OIDC không khoá tĩnh, ghim phụ thuộc, cổng duyệt cộng snapshot trước migration.",
    },
    "SLSA mô tả mức tin cậy chuỗi build; nhắc nó khi được hỏi về provenance (https://slsa.dev/spec/v1.0/levels).",
  ],
  cards: [
    [
      "Vì sao ghim GitHub Action theo SHA thay vì tag?",
      "Tag đổi được nên mã có thể bị thay sau khi bạn tin tưởng. SHA đầy đủ bất biến, nên mã chạy đúng bản đã duyệt.",
    ],
    [
      "OIDC giải quyết gì so với khoá cloud lưu trong secret CI?",
      "Không có khoá dài hạn để lộ: mỗi lượt chạy nhận credential ngắn hạn, giới hạn theo repo hoặc nhánh trong trust policy.",
    ],
    [
      "Vì sao snapshot DB trước migration dù đã có rollback code?",
      "Rollback code không hoàn tác dữ liệu đã đổi. Snapshot là điểm khôi phục khi migration làm hỏng dữ liệu.",
    ],
  ],
});
