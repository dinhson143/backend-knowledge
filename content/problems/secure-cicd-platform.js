BK.problem({
  id: "secure-cicd-platform",
  level: 3,
  title: "Pipeline CI/CD an toàn cho nhiều service qua nhiều môi trường",
  summary: "Bản chạy ở prod phải đúng từng bit là bản đã test, CI không giữ khóa dài hạn, và release có DB luôn quay lui được.",
  topics: ["devsecops-pipeline", "image-delivery", "deployment-safety", "k8s-operations", "secrets-management"],
  fr: [
    "Hàng chục service (monorepo hoặc nhiều repo) build ra image và deploy qua dev, qa, staging, prod",
    "Test và quét bảo mật chạy theo phần code thay đổi",
    "Tự deploy dev/qa/staging; lên prod cần người duyệt tay",
    "Migration DB chạy trước rollout; rollback được cả service lẫn lịch sử release",
  ],
  nfr: [
    {
      t: "**Bản prod là bản đã test** (build once, promote by digest)",
      why: "Build lại cho từng môi trường có thể cho ra binary khác dù cùng commit (base image, dependency, cache đã đổi). Promote nghĩa là gắn tham chiếu mới tới cùng digest, nên mọi bảo đảm test ở staging còn nguyên (https://12factor.net/build-release-run).",
    },
    {
      t: "**Không khóa tĩnh trong CI**; quyền theo từng job",
      why: "Khóa dài hạn lưu trong CI là thứ bị đánh cắp khi một workflow hay action bị chiếm. OIDC (OpenID Connect) cho job đổi token danh tính lấy token cloud ngắn hạn, chỉ dùng trong một job và gắn với repo, nhánh, environment; role chỉ làm đúng việc của bước đó (https://docs.github.com/en/actions/concepts/security/openid-connect).",
    },
    {
      t: "Feedback PR nhanh, cổng cuối đầy đủ",
      why: "Chọn test theo diff giữ PR ở mức vài phút, nhưng heuristic theo đường dẫn có thể sót. Vì vậy release candidate luôn chạy full suite ở staging trước khi được phép promote.",
    },
    {
      t: "Truy vết và quay lui được",
      why: "Từ digest phải lần ra commit, SBOM, kết quả scan, người duyệt. Rollback app là đổi lại digest; DB thì không quay lui bằng cách deploy lại, nên cần snapshot và migration tương thích hai chiều.",
    },
  ],
  capacity: "Giả định: 40 service, 30 dev, 150 PR/ngày, 60 merge/ngày. Mỗi merge build 1–3 service bị ảnh hưởng, tức khoảng 120 image/ngày; mỗi image 300 MB thì kho lưu thêm khoảng 36 GB/ngày trước dedup layer (layer chung chỉ lưu một lần) và lifecycle policy dọn bản cũ. Prod release 5 lần/ngày. Test selection giảm PR trung bình từ 25 phút xuống dưới 5 phút; số phút CI chủ yếu tiêu ở full suite trên staging, không ở PR.",
  entities: ["Service", "Build (commit → image digest)", "Attestation (SBOM, kết quả scan, chữ ký)", "Environment", "Release (digest + migration + người duyệt)"],
  api: [
    "CI: push/PR → workflow theo `paths` filter, token OIDC cho từng job",
    "Registry: push `repo:<commit>` → trả digest; promote = thêm tag/tham chiếu trỏ cùng digest",
    "CD: deploy(service, env, digest) → rollout, trả trạng thái",
    "Release prod: approve → snapshot → migration job (cùng digest) → rolling update",
  ],
  hldWhy: [
    "**CI** build đúng một lần theo commit và chạy test + scan trên chính artifact đó, vì chỉ artifact đó mới được đi tiếp.",
    "**Registry** bất biến lưu digest kèm SBOM và chữ ký, để promote là thao tác tham chiếu chứ không phải build lại.",
    "**CD** nhận (service, env, digest) và là nơi duy nhất có quyền tới cluster, nên CI không cầm khóa cluster.",
    "**Cổng duyệt tay** đứng trước prod, tách quyền duyệt khỏi quyền người viết code.",
    "**Migration job** chạy trước rollout bằng cùng digest và sau snapshot, vì code mới và schema mới phải khớp từng bước.",
  ],
  hld: {
    id: "hld-secure-cicd",
    title: "HLD — Pipeline CI/CD an toàn",
    h: 430,
    scenario: "Một commit thành một digest duy nhất; digest đó đi qua các môi trường và chỉ đổi cấu hình, không build lại.",
    context: "Chuỗi tin cậy đi từ commit, build một lần, scan, tạo SBOM và ký, promote theo digest, duyệt tay, snapshot, migration rồi mới rollout. Để ý ô Registry luôn giữ cùng một digest.",
    nodes: [
      { id: "dev", x: 70, y: 80, label: "Dev / PR" },
      { id: "ci", x: 280, y: 80, label: "CI", s: "test theo diff" },
      { id: "reg", x: 510, y: 80, label: "Registry", s: "digest bất biến" },
      { id: "sec", x: 280, y: 250, label: "Scan + SBOM", s: "secret · CVE · IaC" },
      { id: "cd", x: 510, y: 250, label: "CD controller", w: 140 },
      { id: "gate", x: 720, y: 250, label: "Cổng duyệt", s: "prod" },
      { id: "stg", x: 720, y: 80, label: "dev / qa / staging", w: 150 },
      { id: "prod", x: 510, y: 380, label: "Prod + DB", s: "snapshot · migration" },
    ],
    links: [
      ["dev", "ci"],
      ["ci", "reg"],
      ["ci", "sec"],
      ["reg", "cd"],
      ["cd", "stg"],
      ["cd", "gate"],
      ["gate", "prod"],
      ["cd", "prod"],
    ],
    variants: [
      {
        name: "Từ commit tới prod",
        steps: [
          {
            note: "PR chạy test theo diff, **chưa** build cho prod.",
            msgs: [["dev", "ci", "PR · đổi service A"], ["ci", "sec", "secret scan trên diff", "ok"]],
            detail: "Lọc `paths` để chỉ service A chạy; chỉ đổi tài liệu thì bỏ test, đổi persistence thì thêm integration test liên quan. Token job chỉ có quyền đọc (`permissions` tối thiểu, https://docs.github.com/en/actions/reference/security/secure-use).",
          },
          {
            note: "Merge: build **một lần**, ra digest `sha256:aaa`.",
            msgs: [["ci", "reg", "push A:commit → digest aaa", "ok"], ["ci", "sec", "CVE scan + SBOM trên aaa"]],
            set: { reg: "A@sha256:aaa" },
            detail: "Job build đổi token OIDC lấy quyền push đúng repo A, không có khóa lưu sẵn. Scan chạy trên chính image đã push, nên kết quả gắn với digest, không gắn với tag.",
          },
          {
            note: "Scan xanh thì **ký + đính SBOM** vào digest; tự deploy dev/qa/staging.",
            msgs: [["sec", "reg", "attest SBOM + ký aaa", "ok"], ["reg", "cd", "digest aaa"], ["cd", "stg", "deploy aaa", "ok"]],
            detail: "CD kiểm chữ ký trước khi chạy; không có chữ ký thì không deploy. Staging chạy full suite và smoke test trên đúng `aaa`.",
          },
          {
            note: "Lên prod: **duyệt tay**, rồi promote cùng digest.",
            msgs: [["cd", "gate", "xin duyệt aaa"], ["gate", "cd", "approved bởi người khác", "ok"], ["cd", "prod", "rollout aaa", "ok"]],
            set: { prod: "A@aaa" },
            lesson: "Prod chạy đúng artifact đã test; thứ thay đổi giữa các môi trường chỉ là config.",
            detail: "Environment có required reviewers giữ job deploy cho tới khi được duyệt; bật \"Prevent self-review\" để người kích hoạt run không tự duyệt (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment).",
          },
        ],
      },
      {
        name: "Build lại cho mỗi môi trường",
        steps: [
          {
            note: "Mỗi môi trường tự build từ commit.",
            msgs: [["ci", "reg", "build staging → bbb"], ["ci", "reg", "build prod → ccc", "warn"]],
            set: { reg: "bbb ≠ ccc" },
            bad: ["reg"],
            detail: "Cùng commit nhưng base image đã được cập nhật hoặc dependency không ghim đã nhích phiên bản, nên `ccc` khác `bbb`.",
          },
          {
            note: "Test pass trên `bbb` nhưng prod chạy `ccc`.",
            msgs: [["cd", "prod", "deploy ccc", "err"]],
            bad: ["prod"],
            lesson: "Test bản này, chạy bản khác: mọi bảo đảm ở staging mất giá trị.",
            detail: "Lỗi chỉ xuất hiện ở prod và không tái hiện được ở staging. Cách đúng là promote theo digest để loại cả lớp lỗi này.",
          },
        ],
      },
      {
        name: "Release có DB và rollback",
        steps: [
          {
            note: "Sau duyệt: **snapshot** DB trước khi đụng schema.",
            msgs: [["cd", "prod", "snapshot DB", "ok"]],
            set: { prod: "snapshot xong" },
            detail: "Snapshot là điểm quay lui cuối cùng nếu migration làm hỏng dữ liệu; RDS restore snapshot ra một instance mới chứ không ghi đè instance cũ, và dữ liệu ghi sau snapshot không có trong bản restore (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_RestoreFromSnapshot.html).",
          },
          {
            note: "Migration job chạy bằng **đúng digest** `aaa`, rồi mới rolling update.",
            msgs: [["cd", "prod", "migration job · aaa", "ok"], ["cd", "prod", "rolling update aaa", "ok"]],
            set: { prod: "schema mới · A@aaa" },
            detail: "Migration ở dạng expand: chỉ thêm cột/bảng để code cũ vẫn chạy được trong lúc rollout (https://martinfowler.com/bliki/ParallelChange.html). Contract (xóa cột cũ) để ở release sau.",
          },
          {
            note: "Sự cố: **rollback app** về digest cũ, schema giữ nguyên.",
            msgs: [["cd", "prod", "rollout undo → digest cũ", "warn"]],
            set: { prod: "A@digest cũ · schema mới" },
            lesson: "Rollback app rẻ còn rollback schema thì không, nên expand/contract giữ cho app cũ chạy được trên schema mới.",
            detail: "Digest cũ còn trong registry nhờ lifecycle policy giữ các bản đã từng lên prod. Nếu migration làm hỏng dữ liệu thì mới phải restore từ snapshot, và đó là quyết định có chủ ý chứ không phải rollback thường.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Bảo đảm bản prod là bản đã test?",
      bad: "Build lại từ cùng commit ở mỗi môi trường.",
      good: "Build một lần, deploy theo tag bất biến.",
      great: "Promote theo digest, ký và đính SBOM vào digest, CD kiểm chữ ký.",
      why: {
        bad: "Cùng commit chưa chắc cùng binary: base image, dependency không ghim và cache đều có thể đổi giữa hai lần build. Test ở staging không còn nói gì về prod.",
        good: "Tag bất biến khiến push trùng tag bị từ chối, nên không ai ghi đè được bản đã test (https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html). Nhưng đó là cài đặt của từng repository, và CD vẫn không kiểm được image có thật sự đi qua test và scan hay không.",
        great: "Digest là hash nội dung nên không thể trỏ sang nội dung khác (https://kubernetes.io/docs/concepts/containers/images/). Chữ ký và attestation gắn vào digest cho phép CD từ chối thứ chưa qua pipeline (https://docs.sigstore.dev/cosign/verifying/verify/).",
      },
    },
    {
      q: "CI xác thực với cloud thế nào?",
      bad: "Lưu access key dài hạn làm secret của CI.",
      good: "Key riêng cho CI, xoay vòng định kỳ.",
      great: "OIDC: token ngắn hạn, role riêng theo repo, nhánh và job; deploy tách khỏi build.",
      why: {
        bad: "Một workflow hay action bên thứ ba bị chiếm là mất khóa dùng được vô thời hạn, và khóa dùng chung nên không biết ai đã dùng.",
        good: "Giảm thời gian lộ nhưng vẫn là khóa tĩnh nằm trong CI, rotation chỉ thu hẹp cửa sổ chứ không xóa bỏ rủi ro.",
        great: "Trust policy của role kiểm `sub` (repo, ref, environment) nên chỉ job hợp lệ mới lấy được token, và token chỉ dùng được trong một job (https://docs.github.com/en/actions/concepts/security/openid-connect). Quyền tới cluster nằm ở CD, CI chỉ push được image.",
      },
    },
    {
      q: "Test nhanh mà không sót lỗi?",
      bad: "Chạy toàn bộ test cho mọi PR.",
      good: "Chạy test theo đường dẫn thay đổi.",
      great: "Chọn theo diff ở PR, full suite ở release candidate, quality gate chỉ trên code mới.",
      why: {
        bad: "Với giả định 150 PR/ngày, mỗi PR chờ khoảng 25 phút. Feedback chậm như vậy làm dev gộp thay đổi lớn và né CI, nên lỗi bị phát hiện muộn hơn chứ không sớm hơn.",
        good: "Nhanh, nhưng quan hệ phụ thuộc không nằm hết trong cây thư mục (thư viện chung, migration), nên heuristic đường dẫn có thể bỏ sót.",
        great: "Cổng cuối đầy đủ bù cho chỗ sót của heuristic. Gate trên new code để commit nhỏ pass mà không bị nợ cũ chặn (https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates).",
      },
    },
    {
      q: "Migration DB và rollout đi theo thứ tự nào?",
      bad: "Deploy app trước rồi chạy migration thủ công.",
      good: "Migration job chạy trước rollout.",
      great: "Snapshot → migration expand cùng digest → rollout; contract ở release sau.",
      why: {
        bad: "Trong lúc rollout, code mới chạy trên schema cũ và lỗi cột thiếu; thao tác thủ công còn dễ quên hoặc chạy hai lần.",
        good: "Schema sẵn trước khi code mới tới. Nhưng migration phá vỡ (đổi tên, xóa cột) làm app cũ đang chạy hỏng, và rollback app không còn chạy được.",
        great: "Chỉ thêm ở bước expand nên cả hai phiên bản app cùng chạy được, rollback app an toàn (https://martinfowler.com/bliki/ParallelChange.html). Snapshot là lưới cuối cho trường hợp migration hỏng dữ liệu.",
      },
    },
  ],
  sims: ["k8s-reconcile", "docker-build-cache"],
  tiers: [
    {
      title: "Build, test, deploy tự động",
      angle: "Thiết kế tối thiểu: một service, một môi trường, merge là chạy lên.",
      points: [
        {
          t: "Merge vào nhánh chính thì build image một lần, gắn tag theo commit.",
          why: "Gắn tag theo commit giúp lần ngược từ bản đang chạy về code. Build một lần là nguyên tắc tách build và release (https://12factor.net/build-release-run).",
        },
        "Unit test chạy trước khi build; test fail thì không có image.",
        "Deploy dev tự động; config theo môi trường nằm ngoài image.",
      ],
    },
    {
      title: "Hàng chục service, nhiều môi trường",
      angle: "Số service và môi trường tăng: không thể build và test mọi thứ cho mọi thay đổi.",
      points: [
        {
          t: "Lọc theo `paths` và chọn test theo diff; full suite chỉ ở release candidate.",
          why: "Đổi một service thì chỉ build và test service đó cùng phần bị ảnh hưởng. Heuristic có thể sót nên staging chạy full suite trước khi cho promote.",
        },
        {
          t: "Promote theo digest qua dev, qa, staging, prod.",
          why: "Mỗi môi trường chỉ đổi digest mà môi trường đó trỏ tới. Kiểm digest tồn tại trước khi promote để không deploy tham chiếu hỏng.",
        },
        "Cache build (layer, dependency) và chạy song song theo service để thời gian CI không tăng tuyến tính theo số service.",
      ],
    },
    {
      title: "Release hỏng vẫn quay lui được",
      angle: "Từ đường chạy thuận sang đường lỗi: pipeline, rollout và DB đều có thể chết giữa chừng.",
      points: [
        {
          t: "Rollout theo kiểu rolling có probe; lỗi thì `rollout undo` về digest cũ.",
          why: "Readiness probe giữ pod lỗi ngoài Service, nên rolling update không thay tiếp pod cũ khi pod mới chưa sẵn sàng. Kubernetes chỉ báo Deployment kẹt sau `progressDeadlineSeconds`, không tự rollback, nên pipeline phải gọi `rollout undo` (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Digest cũ phải còn trong registry nên lifecycle policy không được xóa bản đã lên prod.",
        },
        {
          t: "Thứ tự release có DB: duyệt, snapshot, migration expand, rollout.",
          why: "Migration chỉ thêm nên app cũ lẫn mới cùng chạy, và rollback app không cần đụng schema; snapshot dành cho lúc dữ liệu hỏng. Xem Zero-downtime Deployment.",
        },
        "Migration job chết giữa chừng thì dừng release, không rollout; job phải idempotent hoặc có khóa chống chạy hai lần.",
        "Hotfix khẩn: vẫn đi qua staging bằng đường rút gọn (test tối thiểu), không bỏ cổng ký và scan.",
      ],
    },
    {
      title: "Chuỗi tin cậy và phân quyền CI",
      angle: "Kẻ tấn công không còn là lỗi ngẫu nhiên mà là chính pipeline bị chiếm.",
      points: [
        {
          t: "OIDC thay khóa tĩnh; role theo job, trust policy kiểm repo, nhánh, environment.",
          why: "Build chỉ có quyền push image; deploy mới có quyền tới cluster và nằm ở CD riêng. Một workflow bị chiếm không với tới prod (https://docs.github.com/en/actions/concepts/security/openid-connect).",
        },
        {
          t: "Ghim action theo commit SHA, `permissions` tối thiểu, không persist credential của checkout.",
          why: "Tag của action có thể bị dời sang mã khác, còn SHA thì không. Quyền mặc định của token có thể rộng hơn nhu cầu (https://docs.github.com/en/actions/reference/security/secure-use).",
        },
        {
          t: "Ký image, đính SBOM; CD chỉ deploy digest có chữ ký hợp lệ.",
          why: "SBOM (danh sách thành phần phần mềm) và chữ ký biến câu hỏi \"bản này từ đâu, chứa gì\" thành thứ máy kiểm được. Khung SLSA chia thành các mức bảo đảm tăng dần, gồm cả provenance là bản ghi image được build ở đâu, từ commit nào (https://slsa.dev/spec/v1.2/). Xem Software Supply Chain Security.",
        },
        "Cổng duyệt tay trước prod: người duyệt khác người merge; mọi lần duyệt có log.",
        "Shift-left: quét secret trên diff, quét IaC/Dockerfile, SCA, quét CVE image chặn mức nghiêm trọng đã có bản vá.",
      ],
    },
    {
      title: "Chi phí CI và tiến hoá quy trình",
      angle: "Hệ thống chạy ổn, câu hỏi chuyển sang chi phí vận hành và thay đổi mô hình làm việc.",
      points: [
        {
          t: "Runner: hosted để khỏi vận hành, self-hosted khi cần tới tài nguyên private và cache bền.",
          why: "Self-hosted gọi thẳng service trong mạng riêng và tái dùng cache, đổi lại phải tự vá và cô lập runner giữa các job. Self-hosted runner gần như không nên dùng cho repo công khai (https://docs.github.com/en/actions/reference/security/secure-use).",
        },
        {
          t: "Lifecycle policy cho registry: giữ digest đã lên prod, dọn phần còn lại.",
          why: "Registry phình theo số commit. Quy tắc dọn theo tuổi và số lượng, nhưng phải loại trừ digest đang chạy hoặc là điểm rollback (https://docs.aws.amazon.com/AmazonECR/latest/userguide/LifecyclePolicies.html).",
        },
        {
          t: "Từ nhánh tích hợp chung sang trunk-based và feature flag.",
          why: "Nhánh tích hợp chung ôm code dở của feature khác nên không tách riêng một feature để lên trước. Feature flag tách deploy khỏi release (https://martinfowler.com/articles/feature-toggles.html).",
        },
        "Monorepo hay nhiều repo: monorepo cần build theo đồ thị phụ thuộc, nhiều repo cần cách đồng bộ phiên bản thư viện chung.",
      ],
    },
  ],
});
