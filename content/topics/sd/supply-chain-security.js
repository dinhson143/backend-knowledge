BK.topic({
  id: "supply-chain-security",
  track: "sd",
  section: "sd-core",
  title: "Software Supply Chain Security",
  goal: "Triage CVE theo khả năng bị khai thác và chặn package độc trước khi vào build",
  needs: ["dependency-management", "devsecops-pipeline"],
  tldr: {
    t: "**Software supply chain** là mọi code, tool, dependency đi vào artifact. Hai việc chính: **triage CVE** theo khả năng bị khai thác thật, và chặn **package độc** trước khi cài.",
    why: "OWASP Top 10 2025 xếp Software Supply Chain Failures ở A03, mở rộng từ thành phần có lỗ hổng sang mọi lỗi trong quá trình build, phân phối, cập nhật (https://top10.owasp.org/2025/A03_2025-Software_Supply_Chain_Failures).",
  },
  story: {
    problem: "Scanner báo 400 CVE, team không biết vá cái nào trước; cùng lúc một package mới cài lặng lẽ gửi token CI ra ngoài.",
    idea: "Xếp CVE theo bằng chứng bị khai thác và việc code có chạm tới; giới hạn nguồn package và script lúc cài.",
    tradeoff: "Triage tốn công người đọc từng CVE; khoá nguồn và script làm việc thêm thư viện mới chậm hơn.",
  },
  diagrams: [
    {
      src: "content/svg/supply-chain-security-cve-triage.svg",
      caption: "Triage một CVE: có trong cây không, mức khẩn theo KEV và EPSS, code có chạm tới không, quyết định rồi ghi lại bằng VEX.",
      source: "https://www.cisa.gov/known-exploited-vulnerabilities",
    },
  ],
  sections: [
    {
      title: "Tín hiệu để xếp ưu tiên CVE",
      table: {
        head: ["Tín hiệu", "Trả lời câu hỏi", "Giới hạn"],
        rows: [
          {
            cells: ["CVSS Base", "Lỗi nặng tới đâu trong tình huống xấu nhất", "Không biết lỗi có bị khai thác hay có chạm tới không"],
            why: "CVSS (Common Vulnerability Scoring System) chấm mức nặng của lỗ hổng. Base score phản ánh đặc tính nội tại và giả định tác động xấu nhất hợp lý trên mọi môi trường. Spec khuyên bổ sung metric Threat và Environmental (https://www.first.org/cvss/v4.0/specification-document).",
          },
          {
            cells: ["CISA KEV", "Lỗi đã bị khai thác ngoài thực tế chưa", "Chỉ có lỗi đã thấy bị khai thác và có cách khắc phục rõ"],
            why: "KEV (Known Exploited Vulnerabilities) là danh mục CISA giữ các lỗ hổng đã bị khai thác. Ba điều kiện vào KEV: có CVE ID, có bằng chứng khai thác chủ động, có hướng khắc phục rõ (https://www.cisa.gov/known-exploited-vulnerabilities). CISA khuyên dùng KEV làm đầu vào cho việc xếp ưu tiên (https://www.cisa.gov/known-exploited-vulnerabilities-catalog).",
          },
          {
            cells: ["EPSS", "Xác suất bị khai thác trong 30 ngày tới", "Ước lượng thống kê, không biết hệ thống của bạn"],
            why: "EPSS (Exploit Prediction Scoring System) là mô hình machine learning, công bố hằng ngày một xác suất 0 đến 1 cho mỗi CVE (https://www.first.org/epss/).",
          },
          {
            cells: ["Reachability", "Code của bạn có gọi tới hàm lỗi không", "Cần tool phân tích call graph cho đúng ngôn ngữ đó"],
            why: "`govulncheck` chỉ báo lỗ hổng khi code của bạn gọi, kể cả gián tiếp, tới hàm có lỗi (https://go.dev/doc/security/vuln/). Scanner chỉ đọc lockfile thì báo mọi package có trong cây.",
          },
        ],
      },
    },
    {
      title: "Triage một CVE",
      flow: true,
      points: [
        {
          t: "**Có trong cây không**: tra SBOM hoặc lockfile của từng artifact đang chạy.",
          why: "Trivy nhận SBOM CycloneDX hoặc SPDX làm đầu vào qua lệnh `trivy sbom` (https://trivy.dev/docs/latest/target/sbom/), nên khỏi build lại để biết image nào dính. Sinh và gắn SBOM: xem Build, tag, push, deploy.",
        },
        {
          t: "**Xếp mức khẩn**: có trong KEV hoặc EPSS cao đi trước, CVSS cao mà không ai khai thác đi sau.",
          why: "KEV là bằng chứng lỗi đã bị khai thác thật, EPSS ước lượng khả năng sắp bị khai thác; CVSS chỉ đo độ nặng nếu bị khai thác. Ngưỡng EPSS và hạn vá mỗi mức là chính sách của từng team, không có con số chuẩn. Cách đặt SLA vá: xem Vulnerability Management & Disclosure.",
        },
        {
          t: "**Kiểm chạm tới**: code có gọi hàm lỗi, với input kẻ tấn công điều khiển được không.",
          why: "Tài liệu Go nêu ví dụ: crash trong parser là nghiêm trọng khi parse input người dùng, nhưng gần như vô hại khi chỉ parse file cấu hình cục bộ (https://go.dev/doc/security/vuln/).",
        },
        {
          t: "**Quyết định**: nâng version, chặn bằng cấu hình, hoặc ghi nhận không ảnh hưởng.",
          why: "Chưa có bản vá thì OWASP khuyên cân nhắc virtual patch và theo dõi thành phần không còn được bảo trì (https://top10.owasp.org/2025/A03_2025-Software_Supply_Chain_Failures). Nâng version qua bot và lockfile: xem Dependency Management.",
        },
        {
          t: "**Ghi lại bằng VEX**: trạng thái và lý do, để scanner lần sau không báo lại.",
          why: "VEX (Vulnerability Exploitability eXchange) là tài liệu nói một sản phẩm có bị một CVE ảnh hưởng không. OpenVEX có bốn trạng thái `not_affected`, `affected`, `fixed`, `under_investigation`; `not_affected` bắt buộc kèm justification như `vulnerable_code_not_in_execute_path` hoặc impact statement (https://github.com/openvex/spec/blob/main/OPENVEX-SPEC.md). Trivy lọc kết quả theo VEX bằng `--vex` (https://trivy.dev/docs/latest/supply-chain/vex/).",
        },
      ],
    },
    {
      title: "Package độc vào bằng đường nào",
      table: {
        head: ["Kiểu tấn công", "Cách vào", "Chặn bằng"],
        rows: [
          {
            cells: ["Typosquatting", "Tên gần giống package phổ biến, gõ nhầm là cài", "Review lockfile diff, allowlist package mới"],
            why: "Năm 2017 PyPI gỡ 11 package như `urlib3`, `setup-tools`; chúng gửi tên user và hostname ra ngoài rồi vẫn cài module thật để khó phát hiện (https://mail.python.org/archives/list/security-announce@python.org/thread/ZM2SFUWSPAFD4NTUKK22BHLGXLC6TMEZ/).",
          },
          {
            cells: ["Dependency confusion", "Đăng lên registry công khai đúng tên package nội bộ, version cao hơn", "Mỗi package chỉ lấy từ một index đã định"],
            why: "pip không ưu tiên index nào mà chọn version tốt nhất trên mọi index, nên `--extra-index-url` có rủi ro này (https://pip.pypa.io/en/stable/cli/pip_install/). uv mặc định dừng ở index đầu tiên có package để chặn nó (https://docs.astral.sh/uv/concepts/indexes/).",
          },
          {
            cells: ["Chiếm tài khoản maintainer", "Token hoặc tài khoản bị lộ, kẻ tấn công phát hành version độc", "Cooldown version mới, MFA, trusted publishing"],
            why: "Worm Shai-Hulud (9/2025) đăng nhập npm bằng danh tính developer bị nhiễm, tiêm mã vào package khác và đăng version độc; hơn 500 package bị ảnh hưởng (https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem). CISA khuyên ghim version an toàn, xoay credential, bắt MFA chống phishing.",
          },
          {
            cells: ["Maintainer độc hoặc bị cài cắm", "Mã độc nằm trong bản phát hành chính thức", "SBOM để khoanh vùng nhanh, staged rollout"],
            why: "CVE-2024-3094: tarball upstream của xz từ 5.6.0 chứa mã khiến build liblzma lấy object dựng sẵn giấu trong file test (https://nvd.nist.gov/vuln/detail/CVE-2024-3094). Quét CVE không bắt được loại này trước khi nó bị công bố.",
          },
          {
            cells: ["Install script", "`preinstall`, `postinstall` chạy code tuỳ ý lúc cài", "Tắt script của dependency, chỉ bật cho package đã duyệt"],
            why: "Script chạy với quyền của máy cài, kể cả runner CI đang giữ token. `ignore-scripts` của npm tắt chúng (https://docs.npmjs.com/cli/v11/commands/npm-ci); pnpm chỉ chạy build script của dependency có trong `allowBuilds` (https://pnpm.io/supply-chain-security).",
          },
        ],
      },
    },
    {
      title: "Chặn ở phía cài và phát hành",
      points: [
        {
          t: "**Ánh xạ scope hoặc index nội bộ rõ ràng**, không để package manager tự chọn giữa nhiều nguồn.",
          why: "npm gắn scope với registry bằng `npm config set @myco:registry=…`, mọi package trong scope đó lấy từ registry ấy (https://docs.npmjs.com/cli/v11/using-npm/scope). uv có `explicit = true` để index chỉ phục vụ package được ghim vào nó (https://docs.astral.sh/uv/concepts/indexes/).",
        },
        {
          t: "**Cooldown ngay ở package manager**, không chỉ ở bot cập nhật.",
          why: "npm có `min-release-age` (số ngày) chỉ cài version đã ra đủ lâu (https://docs.npmjs.com/cli/v11/using-npm/config); pnpm có `minimumReleaseAge` tính theo phút (https://pnpm.io/supply-chain-security). Cooldown ở bot: xem Dependency Management.",
        },
        {
          t: "**Phát hành bằng trusted publishing**: CI đổi token OIDC lấy credential ngắn hạn, không lưu API token.",
          why: "Token publish của PyPI cấp theo cách này chỉ sống 15 phút (https://docs.pypi.org/trusted-publishers/). npm hỗ trợ GitHub Actions, GitLab CI/CD, CircleCI, tự sinh provenance trên hai nền đầu và khuyên tắt publish bằng token (https://docs.npmjs.com/trusted-publishers).",
        },
        {
          t: "**Kiểm chữ ký và provenance** của package đã tải bằng `npm audit signatures`.",
          why: "Lệnh kiểm chữ ký registry và provenance attestation của package đã cài (https://docs.npmjs.com/cli/v11/commands/npm-audit). Package từng có provenance mà bản mới mất nó có thể là dấu hiệu bị chiếm; pnpm `trustPolicy: no-downgrade` chặn cài trong trường hợp này (https://pnpm.io/supply-chain-security).",
        },
        {
          t: "**Runner CI cài dependency không nên giữ secret deploy** ở cùng job.",
          why: "Install script hay mã độc lúc test đọc được biến môi trường của job. Shai-Hulud nhắm đúng token GitHub và key cloud trên máy bị nhiễm (https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem). OIDC và quyền tối thiểu: xem CI/CD an toàn (DevSecOps).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi xử lý báo cáo scanner nhiều CVE: nói có trong cây, KEV/EPSS, reachability, quyết định, ghi VEX.",
      why: "Người phỏng vấn muốn nghe bạn không vá theo CVSS từ trên xuống, mà theo bằng chứng bị khai thác và việc code có chạm tới.",
    },
  ],
  cards: [
    ["CVSS 9.8 nhưng code không gọi hàm lỗi. Xử lý thế nào?", "Xác minh không chạm tới, ghi VEX `not_affected` kèm justification, vẫn nâng version theo lịch thường."],
    ["Dependency confusion là gì?", "Đăng package công khai trùng tên package nội bộ, version cao hơn; package manager tìm trên nhiều index nên chọn bản công khai."],
    ["Quét CVE có bắt được vụ xz-utils trước khi công bố không?", "Không. Mã độc nằm trong bản phát hành chính thức và chưa có CVE; SBOM giúp khoanh vùng nhanh khi được công bố."],
  ],
});
