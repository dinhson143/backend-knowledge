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
          why: "Cooldown là khoảng chờ vài ngày sau khi version mới ra thì bot mới mở PR. Nhờ vậy team không nhận phải bản lỗi hoặc bản bị gỡ ngay sau khi phát hành. Tên tham số của Dependabot và Renovate nằm ở mục Cập nhật tự động.",
        },
        {
          t: "**Lockfile chốt version và hash** của cả cây, kể cả transitive.",
          why: "Mỗi mục trong `package-lock.json` có `integrity` là chuỗi Subresource Integrity sha512 hoặc sha1 (https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json). Registry hay proxy trả file khác cùng version thì hash không khớp và cài thất bại.",
        },
        {
          t: "**CI cài bằng `npm ci`** — chế độ frozen: lock lệch manifest thì fail, không âm thầm resolve lại.",
          why: "`npm ci` xoá `node_modules`, báo lỗi khi lock không khớp `package.json` và không ghi lại lockfile (https://docs.npmjs.com/cli/v11/commands/npm-ci). Dùng `npm install` trong CI thì lockfile có thể bị sửa, cây cài ra khác bản đã review. Bản Python: xem venv, pip, uv & pyproject.toml.",
        },
        {
          t: "**Review diff lockfile**, nhất là package transitive mới.",
          why: "Một dòng đổi trong manifest có thể kéo vào hàng chục package; package lạ trong lockfile là chỗ package độc lọt vào mà `package.json` không cho thấy.",
        },
        {
          t: "**Auto-merge chỉ patch có test đủ tin**; major cần người đọc changelog.",
          why: "Major theo SemVer là thay đổi không tương thích (https://semver.org/), nên cần người đọc breaking change. Auto-merge chuyển rủi ro sang test suite: test yếu thì bản lỗi vào thẳng nhánh chính.",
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
          t: "**Go không cần lockfile**: minimal version selection lấy, với mỗi module, version cao nhất trong các yêu cầu của mọi `go.mod`; `go.sum` giữ hash.",
          why: "Đó là version thấp nhất thoả mọi yêu cầu; bản mới hơn không ai yêu cầu thì không được chọn, nên bản mới phát hành không làm đổi build list (https://go.dev/ref/mod#minimal-version-selection). Hash lần đầu tải được đối chiếu với checksum database, trừ module khớp `GOPRIVATE` hoặc `GONOSUMDB` (https://go.dev/ref/mod).",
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
          t: "**Bật cả version lẫn security update**: Dependabot chạy chúng thành hai luồng riêng.",
          why: "Cooldown chỉ áp cho version update. Nếu team chỉ bật security update, version sẽ tụt lại dần; tới lúc cần vá CVE thì phải nhảy nhiều major cùng lúc, dễ vỡ.",
        },
      ],
    },
    {
      title: "Vòng đời hỗ trợ của runtime và base image",
      intro: "Runtime và distro của base image cũng có ngày **EOL** (end of life): qua ngày đó không còn bản vá bảo mật, dù lockfile và bot vẫn chạy đều.",
      points: [
        {
          t: "**Python: mỗi bản sống 5 năm** — 2 năm đầu nhận bugfix, sau đó chỉ nhận bản vá bảo mật.",
          why: "Từ 3.13, sau 2 năm (trước đó là 18 tháng) Python chỉ nhận security fix và không phát hành binary mới (https://devguide.python.org/versions/). Đủ 5 năm sau ngày ra mắt thì ngừng hẳn, ví dụ 3.11 dự kiến EOL vào 2027-10. Khi service còn chạy một bản đã sang pha chỉ vá bảo mật thì nên lên kế hoạch nâng ngay.",
        },
        {
          t: "**Node: production chỉ dùng bản LTS**; mỗi bản LTS được sửa lỗi nghiêm trọng trong khoảng 30 tháng.",
          why: "Node.js khuyến nghị production chỉ chạy Active LTS hoặc Maintenance LTS (https://nodejs.org/en/about/previous-releases). Tới Node 26, bản có số major lẻ hết hỗ trợ sau 6 tháng và chỉ bản số chẵn lên LTS. Từ Node 27, mỗi năm một major và major nào cũng lên LTS sau 6 tháng ở pha Current.",
        },
        {
          t: "**Distro của base image hết hạn** — tag cũ vẫn build được nhưng không còn bản vá.",
          why: "Debian LTS kéo dài mỗi bản stable lên ít nhất 5 năm; Debian 11 (bullseye) hết LTS ngày 2026-08-31, Debian 12 (bookworm) tới 2028-06-30 (https://wiki.debian.org/LTS). Image dựng trên bullseye vẫn chạy bình thường nên dễ bị quên, trong khi CVE mới của OS không còn được vá. Cách vá image cho cả fleet: xem Patch OS & Node Image cho fleet.",
        },
        {
          t: "**Giữ danh mục version đang chạy** của từng service, cảnh báo trước EOL vài tháng và giao việc nâng cho người phụ trách.",
          why: "Nâng major runtime thường kéo theo đổi base image, sửa code dùng API bị bỏ và chạy lại test hiệu năng, nên không tự xong qua một PR của bot. Để sát ngày EOL thì team phải nâng vội hoặc chạy tiếp trên bản không còn bản vá. Database engine trên dịch vụ managed như RDS cũng có hạn hỗ trợ riêng: xem Managed Service hay tự vận hành.",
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
