BK.topic({
  id: "code-static-analysis",
  track: "code",
  section: "code-testing",
  title: "Static analysis làm cổng CI",
  goal: "Đặt linter, type checker, SAST thành cổng CI chặn lỗi mới mà nợ cũ không chặn",
  needs: ["code-review"],
  tldr: {
    t: "Static analysis tìm lỗi bằng cách đọc code, không chạy nó: linter, type checker, SAST. Làm cổng CI thì **chặn vi phạm mới**, còn nợ cũ ghi vào **baseline** và trả dần.",
    why: "Linter bắt mẫu lỗi, type checker bắt sai kiểu, SAST bắt mẫu lỗ hổng. OWASP ghi SAST chạy lặp lại được trên nhiều code và chỉ ra đúng file, dòng. Đổi lại nó có nhiều false positive và không thấy lỗi cấu hình vì lỗi đó không nằm trong code (https://community.owasp.org/Source_Code_Analysis_Tools).",
  },
  story: {
    problem: "Bật linter cho repo cũ, CI báo hàng nghìn lỗi; đội tắt cổng đi và lỗi mới lại lọt vào như trước.",
    idea: "Ghi nợ cũ vào baseline, chỉ chặn vi phạm mới; ai sửa nợ cũ thì baseline co lại.",
    tradeoff: "Baseline giấu nợ khỏi mắt; không có người và hạn trả thì nó thành danh sách miễn trừ vĩnh viễn.",
  },
  diagrams: [
    {
      src: "content/svg/code-static-analysis-baseline.svg",
      caption: "Cổng static analysis cho repo có nợ: ghim phiên bản, chụp baseline, chặn vi phạm mới, quét SAST theo diff và toàn repo, prune để baseline co lại.",
      source: "https://eslint.org/docs/latest/use/suppressions",
    },
  ],
  table: {
    head: ["Lớp kiểm", "Bắt được", "Không bắt được"],
    rows: [
      {
        cells: ["Formatter", "Cách trình bày: thụt lề, xuống dòng, khoảng trắng.", "Mọi lỗi đúng sai, vì formatter không xét nghĩa của code."],
        why: "Trong CI chạy formatter ở chế độ chỉ kiểm, không ghi file, để PR chưa format bị fail. Xem Linters, Formatters & CI.",
      },
      {
        cells: ["Linter", "Mẫu lỗi và code smell: biến không dùng, so sánh sai, bắt exception quá rộng.", "Lỗi logic nghiệp vụ và lỗi chỉ lộ ra khi chạy."],
        why: "Linter so code với tập luật viết sẵn, mỗi luật có mức riêng. Ở ESLint, luật mức `warn` không đổi exit code, luật mức `error` làm lệnh thoát mã 1 (https://eslint.org/docs/latest/use/configure/rules).",
      },
      {
        cells: ["Type checker", "Gọi sai kiểu, quên xử lý null, sai chữ ký hàm.", "Code không có type annotation hoặc ép sang kiểu bất kỳ."],
        why: "mypy mặc định không kiểm thân hàm không có annotation; `--check-untyped-defs` bật kiểm giới hạn cho chúng (https://mypy.readthedocs.io/en/stable/getting_started.html). Vì vậy type checker xanh chưa chắc đã kiểm hết code.",
      },
      {
        cells: ["SAST", "Mẫu lỗ hổng đã biết như SQL injection, buffer overflow.", "Lỗi authentication, access control, cấu hình và dùng crypto sai cách."],
        why: "OWASP liệt kê đúng các loại này là khó tự động tìm, và ghi SAST chỉ tự tìm được một phần nhỏ lỗ hổng. Nhiều công cụ SAST cũng khó phân tích code không compile được (https://community.owasp.org/Source_Code_Analysis_Tools).",
      },
    ],
  },
  sections: [
    {
      title: "Dựng cổng cho repo đã có nợ",
      flow: true,
      points: [
        {
          t: "**Ghim phiên bản** công cụ và commit cấu hình luật vào repo.",
          why: "Công cụ lên phiên bản có thể thêm luật hoặc đổi kết quả, làm CI đỏ dù code không đổi. Hướng dẫn mypy cho codebase cũ cũng khuyên ghim phiên bản mypy (https://mypy.readthedocs.io/en/stable/existing_code.html).",
        },
        {
          t: "**Chụp baseline**: ghi mọi vi phạm hiện có vào một file và commit file đó.",
          why: "ESLint `--suppress-all` ghi vi phạm hiện có vào `eslint-suppressions.json` ở gốc repo và tài liệu khuyên commit file này. Chỉ luật mức `error` được ghi, luật `warn` thì không (https://eslint.org/docs/latest/use/suppressions).",
        },
        {
          t: "**Chặn vi phạm mới**: CI fail khi lệnh kiểm thoát mã khác 0.",
          why: "Với baseline, luật vẫn áp cho code mới còn vi phạm cũ không bị báo (https://eslint.org/docs/latest/use/suppressions). ESLint thoát 1 khi có lỗi hoặc warning vượt `--max-warnings`, thoát 2 khi lỗi cấu hình hay lỗi nội bộ (https://eslint.org/docs/latest/use/command-line-interface).",
        },
        {
          t: "**Quét theo diff ở PR**, quét toàn bộ repo theo lịch hoặc trước release.",
          why: "Semgrep diff-aware scan chỉ hiện finding do thay đổi kể từ một Git baseline, đặt bằng `SEMGREP_BASELINE_REF`, thường là `main`. Nó chỉ xét file đã đổi và không phân tích chéo file, nên cần thêm lượt quét toàn bộ (https://docs.semgrep.dev/deployment/customize-ci-jobs).",
        },
        {
          t: "**Co baseline** mỗi khi một vi phạm cũ được sửa.",
          why: "Vi phạm đã sửa để lại suppression thừa; ESLint báo lỗi và thoát mã khác 0 tới khi chạy `--prune-suppressions` (https://eslint.org/docs/latest/use/suppressions). Nhờ vậy file baseline luôn khớp với nợ thật còn lại.",
        },
      ],
    },
    {
      title: "Chặn hay chỉ cảnh báo",
      table: {
        head: ["Mức", "Dùng cho", "Rủi ro"],
        rows: [
          {
            cells: ["Chặn merge", "Luật ít false positive và sửa được ngay: sai kiểu, secret, injection rõ ràng.", "Một luật nhiễu bị chặn đủ lâu thì đội tắt cả cổng."],
            why: "Code scanning của GitHub cho ruleset chọn ngưỡng chặn merge theo từng công cụ: Alerts (None, Errors, Errors and Warnings, All) và Security alerts (None, Critical, High or higher, Medium or higher, All) (https://docs.github.com/en/code-security/code-scanning/managing-your-code-scanning-configuration/set-code-scanning-merge-protection).",
          },
          {
            cells: ["Cảnh báo có trần", "Luật mới đang thử và code smell cần người cân nhắc.", "Warning không ai đọc thì tích lại mãi."],
            why: "`--max-warnings` đặt trần số warning; vượt trần thì ESLint thoát mã 1 (https://eslint.org/docs/latest/use/command-line-interface). Đặt trần bằng số hiện tại rồi hạ dần để warning không tăng.",
          },
          ["Chỉ báo cáo", "Finding cần người xác nhận, như SAST mức thấp.", "Không có người chịu trách nhiệm thì không ai xử lý."],
        ],
      },
    },
    {
      title: "Giữ cổng sạch",
      points: [
        {
          t: "**Tắt luật tại chỗ phải ghi lý do**, ví dụ `// eslint-disable-next-line no-console -- <lý do>`.",
          why: "ESLint cho thêm mô tả sau cấu hình, cách nhau bằng hai dấu `-` trở lên (https://eslint.org/docs/latest/use/configure/rules). `--report-unused-disable-directives` báo comment tắt luật mà dòng đó không còn lỗi (https://eslint.org/docs/latest/use/command-line-interface).",
        },
        {
          t: "**Quality gate tính trên new code**, không trên toàn repo.",
          why: "Gate trên new code để PR nhỏ vẫn qua mà không bị nợ cũ chặn; nợ cũ xử lý bằng kế hoạch riêng. Xem CI/CD an toàn (DevSecOps).",
        },
        {
          t: "**Chạy cùng lệnh, cùng phiên bản** ở máy dev và CI.",
          why: "Hook ở máy chỉ chạy khi dev đã cài và bỏ qua được, nên CI là chốt cuối; lệch phiên bản thì hai nơi cho kết quả khác nhau. Xem Linters, Formatters & CI.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi bật linter cho codebase cũ: baseline nợ cũ, chặn vi phạm mới, co baseline dần, chỉ chặn luật ít false positive.",
  ],
  cards: [
    ["Vì sao không bật mọi luật ở mức error ngay cho repo cũ?", "CI đỏ vì nợ cũ nên đội tắt cổng. Baseline nợ cũ rồi chặn vi phạm mới thì giữ được cổng."],
    ["Diff-aware scan bỏ sót gì?", "Lỗi cần phân tích chéo file và lỗi nằm ở file không đổi; cần quét toàn bộ repo định kỳ."],
    ["SAST sạch có nghĩa là app an toàn không?", "Không. SAST bỏ sót lỗi access control, cấu hình và dùng crypto sai; vẫn cần review, test và các lớp quét khác."],
  ],
});
