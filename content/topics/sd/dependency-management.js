BK.topic({
  id: "dependency-management",
  track: "sd",
  section: "sd-core",
  title: "Dependency Management",
  goal: "Chốt cây dependency bằng lockfile và cập nhật đều đặn bằng Dependabot hoặc Renovate",
  tldr: {
    t: "Manifest khai báo **range** chấp nhận; **lockfile** chốt version và hash của cả cây, kể cả transitive. CI cài đúng lockfile; bot mở PR cập nhật nhỏ, đều, có test.",
    why: "Lockfile chỉ có giá trị khi được cập nhật chủ động, nếu không nó giữ nguyên cả lỗ hổng đã có bản vá.",
  },
  story: {
    problem: "Build tuần trước xanh, hôm nay đỏ dù không ai sửa code: một dependency transitive vừa ra bản mới khớp range.",
    idea: "Lockfile làm mọi lần cài giống nhau; thay đổi version chỉ vào qua PR có test, do bot mở theo lịch.",
    tradeoff: "Phải review và merge PR cập nhật liên tục; để dồn lâu thì nâng major thành dự án riêng.",
  },
  diagrams: [
    {
      src: "content/svg/dependency-management-update-pr.svg",
      caption: "Một bản cập nhật dependency đi vào nhánh chính: bot mở PR, lockfile chốt version và hash, CI cài đúng lockfile, review diff rồi merge.",
      source: "https://docs.npmjs.com/cli/v11/commands/npm-ci",
    },
  ],
  sections: [
    {
      title: "Một bản cập nhật đi vào nhánh chính",
      flow: true,
      points: [
        {
          t: "**Bot mở PR theo lịch**, sau thời gian cooldown.",
          why: "Dependabot `cooldown` và Renovate `minimumReleaseAge` chờ vài ngày sau khi version mới ra mới đề xuất, tránh bản lỗi hoặc bị gỡ ngay sau phát hành (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference).",
        },
        {
          t: "**Lockfile chốt version và hash** của cả cây, kể cả transitive.",
          why: "Mỗi mục trong `package-lock.json` có `integrity` là chuỗi Subresource Integrity (https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json). Registry trả file khác cùng version thì hash không khớp và cài thất bại.",
        },
        {
          t: "**CI cài bằng `npm ci`** — lock lệch manifest thì fail.",
          why: "`npm ci` không ghi lại lockfile (https://docs.npmjs.com/cli/v11/commands/npm-ci). Dùng `npm install` trong CI thì lockfile có thể bị sửa, cây cài ra khác bản đã review.",
        },
        {
          t: "**Review diff lockfile**, nhất là package transitive mới.",
          why: "Một dòng đổi trong manifest có thể kéo vào hàng chục package; package lạ trong lockfile là chỗ package độc lọt vào mà `package.json` không cho thấy.",
        },
        {
          t: "**Auto-merge chỉ patch có test đủ tin**; major cần người đọc changelog.",
          why: "Major theo SemVer là thay đổi không tương thích (https://semver.org/). Auto-merge chuyển rủi ro sang test suite: test yếu thì bản lỗi vào thẳng nhánh chính.",
        },
      ],
    },
    {
      title: "Range trong manifest: chỗ hay hiểu sai",
      table: {
        head: ["Khai báo", "Khớp với", "Bẫy"],
        rows: [
          {
            cells: ["`^1.2.3`", "`>=1.2.3 <2.0.0`", "Minor mới tự vào khi cài lại không có lockfile"],
            why: "Caret cho phép mọi thay đổi không đụng phần tử khác 0 đầu tiên của `[major, minor, patch]` (https://github.com/npm/node-semver). Không có lockfile thì mỗi lần cài có thể ra cây khác.",
          },
          {
            cells: ["`^0.2.3`", "`>=0.2.3 <0.3.0`", "Hẹp hơn nhiều người nghĩ: chỉ nhận patch"],
            why: "Phần tử khác 0 đầu tiên là minor nên caret khoá minor (https://github.com/npm/node-semver). SemVer coi `0.y.z` là giai đoạn phát triển ban đầu, API có thể đổi bất cứ lúc nào (https://semver.org/#spec-item-4).",
          },
          {
            cells: ["`~1.2.3`", "`>=1.2.3 <1.3.0`", "Vẫn nhận patch mới, không phải ghim cứng"],
            why: "Tilde chỉ cho đổi patch khi có khai minor (https://github.com/npm/node-semver). Patch sai vẫn làm vỡ build, nên lockfile vẫn cần.",
          },
          {
            cells: ["`1.2.3` (exact)", "Đúng một version", "Chỉ ghim dependency trực tiếp, transitive vẫn trôi"],
            why: "Package bạn ghim tự khai range cho dependency của nó. Chỉ lockfile chốt được cả cây.",
          },
        ],
      },
    },
    {
      title: "Lockfile và cài trong CI",
      points: [
        {
          t: "**App commit lockfile**; library phát hành range, không phát hành lockfile.",
          why: "npm không publish `package-lock.json` và bỏ qua nó nếu nằm ngoài project gốc (https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json). Library ghim chặt thì app dùng nó bị khoá theo, dễ trùng lặp hoặc xung đột version.",
        },
        {
          t: "**CI cài ở chế độ frozen**: lockfile lệch manifest thì fail, không âm thầm resolve lại.",
          why: "`npm ci` xoá `node_modules`, báo lỗi khi lock không khớp `package.json`, không ghi lại lock (https://docs.npmjs.com/cli/v11/commands/npm-ci). `npm install` trong CI có thể sửa lockfile và cài cây khác bản đã review. Bản Python: xem venv, pip, uv & pyproject.toml.",
        },
        {
          t: "**Lockfile ghi hash** của từng artifact để kiểm file tải về đúng bản đã khoá.",
          why: "Mỗi mục trong `package-lock.json` có trường `integrity` là chuỗi Subresource Integrity sha512 hoặc sha1 (https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json). Registry hay proxy trả file khác cùng version thì hash không khớp.",
        },
        {
          t: "**Go không cần lockfile**: minimal version selection chọn version thấp nhất thoả mọi `go.mod`; `go.sum` giữ hash.",
          why: "MVS lấy version cao nhất trong các yêu cầu tối thiểu, nên bản mới phát hành không làm đổi build list (https://go.dev/ref/mod#minimal-version-selection). Hash lần đầu tải được đối chiếu với checksum database, trừ module khớp `GOPRIVATE` hoặc `GONOSUMDB` (https://go.dev/ref/mod).",
        },
        {
          t: "**Review diff của lockfile** trong PR, nhất là package transitive mới xuất hiện.",
          why: "Một dòng đổi trong manifest có thể kéo vào hàng chục package mới. Package lạ trong lockfile là chỗ package độc lọt vào mà không ai thấy trong `package.json`.",
        },
      ],
    },
    {
      title: "Cập nhật tự động: Dependabot và Renovate",
      table: {
        head: ["Thiết lập", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["Dependabot `groups`, Renovate `groupName`", "Gom nhiều cập nhật vào một PR", "Bot mở quá nhiều PR lẻ"],
            why: "Mặc định Dependabot mở một PR cho mỗi dependency; `groups` gom theo pattern, loại dependency hoặc `update-types` (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference). Renovate gom mọi cập nhật cùng `groupName` vào một branch và PR (https://docs.renovatebot.com/configuration-options/). Major nên để PR riêng vì hay cần sửa code.",
          },
          {
            cells: ["Dependabot `cooldown`, Renovate `minimumReleaseAge`", "Chờ vài ngày sau khi version mới ra mới đề xuất", "Muốn tránh bản lỗi hoặc bị gỡ ngay sau phát hành"],
            why: "Dependabot mặc định chờ 3 ngày cho version update, không áp cho security update (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference). Package npm mới tạo, chưa ai phụ thuộc, có thể bị unpublish trong 72 giờ đầu (https://docs.npmjs.com/policies/unpublish). Renovate chờ riêng cho từng version (https://docs.renovatebot.com/configuration-options/).",
          },
          {
            cells: ["Renovate `lockFileMaintenance`", "Tạo lại lockfile định kỳ để nâng cả transitive", "Transitive cũ không ai khai trực tiếp"],
            why: "Renovate xoá lockfile, chạy package manager để tạo lại với version mới nhất trong range, rồi mở PR; mặc định tắt (https://docs.renovatebot.com/configuration-options/). Không bật thì transitive chỉ đổi khi dependency trực tiếp đổi.",
          },
          {
            cells: ["Dependabot `open-pull-requests-limit`", "Giới hạn số PR version update đang mở", "PR cũ dồn lại làm bot ngừng đề xuất"],
            why: "Mặc định là 5 PR version update; security update có giới hạn riêng cố định 10 (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference). Để PR dồn đủ giới hạn thì không có cập nhật mới nào được đề xuất.",
          },
        ],
      },
      points: [
        {
          t: "**Auto-merge patch chỉ khi có test đủ tin**; major luôn cần người đọc changelog.",
          why: "Auto-merge chuyển rủi ro sang test suite: test yếu thì bản lỗi vào thẳng nhánh chính. Major theo SemVer là thay đổi không tương thích (https://semver.org/), nên cần đọc breaking change.",
        },
        {
          t: "**Bật cả version lẫn security update**: Dependabot chạy chúng thành hai luồng riêng.",
          why: "Cooldown chỉ áp cho version update; security update có giới hạn PR riêng (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference). Team chỉ bật security update thì tụt version dần, tới lúc vá CVE phải nhảy nhiều major cùng lúc.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Ghim exact mọi thứ rồi không ai nâng: lỗ hổng có bản vá vẫn nằm đó nhiều tháng.",
          why: "OWASP Top 10 2025 liệt kê vá theo chu kỳ tháng hoặc quý và không theo dõi dependency transitive là dấu hiệu supply chain yếu (https://top10.owasp.org/2025/A03_2025-Software_Supply_Chain_Failures).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi “quản lý dependency thế nào” thì kể: range, lockfile có hash, CI frozen, bot cập nhật có cooldown.",
      why: "Thêm hai ý để thể hiện kinh nghiệm vận hành: gom PR cho đỡ ồn, và chỉ auto-merge patch khi test suite đủ tin.",
    },
  ],
  cards: [
    ["`^0.2.3` khớp những version nào?", "`>=0.2.3 <0.3.0`: chỉ patch, vì với `0.y.z` caret khoá minor."],
    ["Ghim exact version trong `package.json` có đủ để build lặp lại không?", "Không. Dependency transitive vẫn theo range của package khác; chỉ lockfile chốt cả cây."],
    ["Vì sao chờ vài ngày rồi mới nhận version mới?", "Cho cộng đồng thời gian phát hiện bản lỗi hoặc bị chiếm trước khi nó vào build; package npm mới tạo còn có thể bị unpublish trong 72 giờ."],
  ],
});
