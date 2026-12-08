BK.topic({
  id: "vuln-management",
  track: "sd",
  section: "sd-core",
  title: "Vulnerability Management & Disclosure",
  goal: "Đặt SLA vá theo rủi ro, nhận báo cáo lỗ hổng qua security.txt và công bố có phối hợp",
  needs: ["supply-chain-security"],
  tldr: {
    t: "**Vulnerability management** là vòng lặp nhận lỗ hổng, gán owner, xếp mức, khắc phục trong **SLA** và xác minh. Báo cáo từ bên ngoài vào qua **`security.txt`** và disclosure policy.",
    why: "Scanner chỉ là một nguồn; pentest, bug bounty và nhà nghiên cứu bên ngoài cũng báo lỗi, nên cần một quy trình chung cho mọi nguồn. Cách xếp ưu tiên một CVE bằng KEV, EPSS, reachability: xem Software Supply Chain Security.",
  },
  story: {
    problem: "Lỗ hổng nằm trong ticket không ai nhận, không hạn chót; nhà nghiên cứu báo lỗi không biết gửi ai nên đăng thẳng lên mạng.",
    idea: "Mỗi lỗ hổng có owner, mức và hạn khắc phục theo policy; có một kênh nhận báo cáo công khai và quy trình công bố.",
    tradeoff: "SLA chặt kéo team khỏi việc tính năng; ngoại lệ dễ dãi thì SLA chỉ còn trên giấy.",
  },
  diagrams: [
    {
      src: "content/svg/vuln-management-lifecycle.svg",
      caption: "Vòng đời một lỗ hổng từ mọi nguồn vào một hàng đợi, gán owner, đặt hạn theo policy, khắc phục rồi xác minh mới đóng.",
      source: "https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk",
    },
  ],
  sections: [
    {
      title: "Vòng đời một lỗ hổng",
      flow: true,
      points: [
        {
          t: "**Nhận** — gom phát hiện từ scanner, pentest, bug bounty và báo cáo bên ngoài vào một hàng đợi.",
          why: "Mỗi nguồn có định dạng riêng; gộp về một chỗ mới đếm được tồn đọng và tuổi của từng lỗ hổng. Trùng lặp giữa các scanner cần gộp theo CVE và asset để không tính hai lần.",
        },
        {
          t: "**Gán asset và owner** — biết lỗ hổng nằm ở service, image hay host nào và team nào sửa.",
          why: "Không có inventory thì không biết lỗ hổng có đang chạy ở production hay không. SBOM giúp trả lời câu này cho dependency: xem Software Supply Chain Security.",
        },
        {
          t: "**Xếp mức và đặt hạn** theo policy, kèm bằng chứng bị khai thác và mức phơi ra Internet.",
          why: "CVSS v4 chia mức None 0.0, Low 0.1–3.9, Medium 4.0–6.9, High 7.0–8.9, Critical 9.0–10.0, và khuyên bổ sung metric Threat, Environmental thay vì dùng Base một mình (https://www.first.org/cvss/v4.0/specification-document).",
        },
        {
          t: "**Khắc phục** — vá, giảm thiểu bằng cấu hình hoặc cô lập, hoặc gỡ thành phần lỗi.",
          why: "CISA BOD 26-04 định nghĩa remediation là loại bỏ lỗ hổng bằng vá, ngừng hệ thống hoặc hành động khác, không chỉ có vá (https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk). Vá cả fleet bằng image mới: xem Patch OS & Node Image cho fleet.",
        },
        {
          t: "**Xác minh rồi mới đóng** — quét lại hoặc kiểm version đang chạy, không đóng theo lời báo của ticket.",
          why: "Merge bản vá chưa có nghĩa là bản vá đã deploy tới mọi môi trường. Đóng theo kết quả quét lại giữ số liệu tồn đọng đúng với thực tế.",
        },
      ],
    },
    {
      title: "Những quyết định cần ghi vào policy SLA",
      table: {
        head: ["Quyết định", "Cách làm hay gặp"],
        rows: [
          {
            cells: ["Mức nào hạn bao lâu", "Bảng hạn theo mức, mức tính từ cả mức nặng lẫn bằng chứng khai thác."],
            why: "Không có con số chuẩn chung; BOD 26-04 là ví dụ cho cơ quan liên bang Mỹ. Nó xếp hạn theo bốn yếu tố: asset có phơi ra công khai không, CVE có trong KEV không. Hai yếu tố còn lại: khai thác tự động hoá được không, kẻ tấn công chiếm một phần hay toàn bộ asset (https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk).",
          },
          {
            cells: ["Hạn gấp nhất", "Vài ngày cho lỗi đang bị khai thác trên asset phơi ra Internet."],
            why: "Mức gấp nhất của BOD 26-04 là khắc phục trong ba ngày và làm forensic triage; mức thấp nhất là sửa ở lần nâng cấp lớn hoặc rebuild kế tiếp (https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk). BOD 22-01 với hạn cố định cho mọi mục KEV đã bị thu hồi.",
          },
          {
            cells: ["Đồng hồ chạy từ lúc nào", "Từ lúc lỗ hổng được biết, không phải lúc ticket được nhận."],
            why: "BOD 26-04 tính hạn từ lúc CISA thêm lỗ hổng vào KEV hoặc lúc cơ quan phát hiện nó trên asset, mốc nào tới trước (https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk).",
          },
          {
            cells: ["Khi nào đổi hạn", "Rút ngắn hạn ngay khi lỗ hổng vào KEV hoặc asset bị phơi ra."],
            why: "Mức của một lỗ hổng không cố định: EPSS cập nhật hằng ngày và danh mục KEV được thêm dần. Policy nên nói ai được đánh lại mức và đánh lại khi nào.",
          },
          {
            cells: ["Ngoại lệ", "Có người chịu rủi ro ký, có biện pháp bù và có ngày hết hạn."],
            why: "Ngoại lệ không hạn biến lỗ hổng thành rủi ro vĩnh viễn không ai nhìn lại. Đây là thực hành quản trị, không phải con số của một chuẩn cụ thể.",
          },
        ],
      },
    },
    {
      title: "Cửa nhận báo cáo: security.txt",
      intro: "RFC 9116 định nghĩa file `/.well-known/security.txt` để nhà nghiên cứu biết gửi báo cáo cho ai.",
      table: {
        head: ["Trường", "Bắt buộc", "Ghi gì"],
        rows: [
          {
            cells: ["`Contact`", "Có", "Email hoặc URL nhận báo cáo lỗ hổng."],
            why: "RFC 9116 §2.5.3: trường này phải luôn có mặt (https://www.rfc-editor.org/rfc/rfc9116).",
          },
          {
            cells: ["`Expires`", "Có", "Thời điểm file hết hiệu lực, nên dưới một năm tính từ hiện tại."],
            why: "RFC 9116 §2.5.5: phải có đúng một lần, định dạng RFC 3339, khuyên dưới một năm để file không cũ (https://www.rfc-editor.org/rfc/rfc9116).",
          },
          {
            cells: ["`Policy`", "Không", "Link tới vulnerability disclosure policy: phạm vi, cách báo, cam kết phản hồi."],
            why: "RFC 9116 §2.5.7 và §3.1: tổ chức nên dùng trường này để nói phạm vi và chi tiết quy trình công bố (https://www.rfc-editor.org/rfc/rfc9116).",
          },
          {
            cells: ["`Encryption`", "Không", "Link tới khoá công khai để người báo mã hoá nội dung."],
            why: "Báo cáo lỗ hổng chứa chi tiết khai thác được, nên không nên đi qua kênh không mã hoá (https://cheatsheetseries.owasp.org/cheatsheets/Vulnerability_Disclosure_Cheat_Sheet.html).",
          },
          {
            cells: ["`Canonical`", "Không", "URL chính thức của file, dùng khi file được ký."],
            why: "RFC 9116 §2.3 khuyên ký file bằng OpenPGP cleartext signature và dùng `Canonical` để chữ ký xác thực cả vị trí file (https://www.rfc-editor.org/rfc/rfc9116).",
          },
        ],
      },
      points: [
        {
          t: "**Phục vụ qua HTTPS**, `Content-Type: text/plain; charset=utf-8`, ở đường dẫn `/.well-known/`.",
          why: "RFC 9116 §3 bắt buộc scheme `https`; có thể giữ bản ở thư mục gốc cho hệ cũ, nhưng khi có cả hai thì bản `/.well-known/` thắng (https://www.rfc-editor.org/rfc/rfc9116).",
        },
        {
          t: "**Disclosure policy có phạm vi, safe harbor và mốc phản hồi**, và cam kết không kiện người báo thiện chí.",
          why: "OWASP gợi ý nêu hệ thống trong phạm vi, safe harbor cho kiểm thử thiện chí và mốc phản hồi đầu, triage (https://cheatsheetseries.owasp.org/cheatsheets/Vulnerability_Disclosure_Cheat_Sheet.html). Nội dung pháp lý cần luật sư duyệt.",
        },
        {
          t: "**Bug bounty chỉ thêm sau khi quy trình disclosure đã chạy ổn**.",
          why: "OWASP nói bounty tốn kém và nặng việc, chỉ nên dùng khi tổ chức đã có quy trình disclosure trưởng thành (https://cheatsheetseries.owasp.org/cheatsheets/Vulnerability_Disclosure_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "Công bố có phối hợp (coordinated disclosure)",
      flow: true,
      points: [
        {
          t: "**Xác nhận đã nhận và triage** trong mốc đã hứa ở policy.",
          why: "Người báo không nhận được phản hồi dễ tự công bố trước khi có bản vá. Mốc phản hồi do policy của bạn đặt.",
        },
        {
          t: "**Sửa ở nơi riêng tư** — draft advisory và fork riêng tạm thời, chưa lộ chi tiết.",
          why: "GitHub repository security advisory cho phép thảo luận riêng và sửa trong temporary private fork trước khi công khai (https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/about-repository-security-advisories).",
        },
        {
          t: "**Xin CVE ID** từ một CNA (CVE Numbering Authority) để mọi scanner gọi lỗi cùng một tên.",
          why: "GitHub là CNA; xin CVE không làm advisory thành công khai, và GitHub thường duyệt trong 72 giờ (https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/about-repository-security-advisories).",
        },
        {
          t: "**Phát hành bản vá rồi công bố advisory** ghi version bị ảnh hưởng, version đã sửa và ghi công người báo.",
          why: "OWASP khuyên advisory liệt kê version bị ảnh hưởng và đã sửa, xin CVE khi phù hợp, ghi công người báo (https://cheatsheetseries.owasp.org/cheatsheets/Vulnerability_Disclosure_Cheat_Sheet.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi về quản lý lỗ hổng: nói nguồn nhận, owner, mức theo rủi ro, hạn, xác minh, ngoại lệ có hạn.",
      why: "Người phỏng vấn muốn thấy một vòng khép kín có số đo tuổi lỗ hổng, không chỉ chạy scanner.",
    },
    {
      t: "Nhà nghiên cứu thường có hạn công bố riêng; Google Project Zero công bố sau 90 ngày dù đã vá hay chưa.",
      why: "Policy của Project Zero đặt hạn 90 ngày và công bố khi hết hạn bất kể lúc nào lỗi được sửa; lỗi đang bị khai thác thì công bố sau 7 ngày. Policy ghi kế hoạch rút hạn xuống 60 ngày từ 2/2/2027 (https://projectzero.google/vulnerability-disclosure-policy.html).",
    },
  ],
  cards: [
    ["Hai trường bắt buộc trong `security.txt`?", "`Contact` và `Expires`; `Expires` nên dưới một năm để file không cũ."],
    ["Bản vá đã merge, có đóng lỗ hổng được chưa?", "Chưa. Đóng khi quét lại hoặc version đang chạy ở mọi môi trường xác nhận đã sửa."],
    ["Ngoại lệ SLA hợp lý cần gì?", "Người chịu rủi ro ký, biện pháp bù như cô lập hoặc chặn cấu hình, và ngày hết hạn để xét lại."],
  ],
});
