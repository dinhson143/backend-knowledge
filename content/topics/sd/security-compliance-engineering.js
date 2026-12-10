BK.topic({
  id: "security-compliance-engineering",
  track: "sd",
  section: "sd-core",
  title: "SOC 2, ISO 27001, PCI DSS cho kỹ sư",
  goal: "Biến yêu cầu SOC 2, ISO 27001, PCI DSS thành control có bằng chứng tự sinh",
  needs: ["sec-audit-logging", "prod-access-control", "privacy-engineering"],
  tldr: {
    t: "Compliance là chứng minh cho bên thứ ba rằng **control** chạy thật. Kỹ sư ép control bằng cấu hình để log thành **bằng chứng**, và **thu hẹp scope** để ít hệ thống phải chứng minh.",
    why: "Control là một biện pháp kiểm soát cụ thể, ví dụ mọi thay đổi production phải có người duyệt. Báo cáo SOC 2 Type 2 đánh giá control có được thiết kế đúng và chạy hiệu quả suốt một khoảng thời gian, không chỉ tại một ngày (https://learn.microsoft.com/en-us/compliance/regulatory/offering-soc-2). Vì vậy một ảnh chụp màn hình không đủ: cần bản ghi liên tục cho cả kỳ. PCI DSS còn bắt tổ chức tự xác nhận lại scope ít nhất 12 tháng một lần (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf).",
  },
  story: {
    problem: "Khách doanh nghiệp đòi báo cáo SOC 2, và đội mất hàng tuần chụp màn hình để chứng minh mọi thay đổi đều được review.",
    idea: "Ép control bằng hệ thống như branch protection và IdP, để log và cấu hình của chính hệ thống trở thành bằng chứng.",
    tradeoff: "Control do máy ép làm chậm thao tác khẩn cấp, nên cần đường break-glass có ghi log và review lại sau.",
  },
  diagrams: [
    {
      src: "content/svg/security-compliance-engineering.svg",
      caption: "Một control thay đổi production đi từ yêu cầu của framework, qua branch protection và CI, thành bản ghi được thu tự động, rồi tới auditor kiểm cả kỳ.",
      source: "https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf",
    },
  ],
  table: {
    head: ["Framework", "Áp cho ai", "Kết quả", "Ai đánh giá"],
    rows: [
      {
        cells: ["SOC 2", "Công ty cung cấp dịch vụ (service organization) cho khách hàng", "Báo cáo attestation Type 1 hoặc Type 2", "Công ty kiểm toán CPA độc lập"],
        why: "CPA (certified public accountant) là kiểm toán viên công chứng; báo cáo do một công ty CPA độc lập ký. Attestation là việc kiểm toán viên kiểm tra rồi đưa ý kiến bằng văn bản về control của bên được kiểm. SOC là bộ báo cáo attestation do AICPA, hiệp hội kế toán công chứng Mỹ, đặt ra để khách đánh giá rủi ro khi thuê ngoài dịch vụ. SOC 2 xét năm nhóm: Security, Availability, Processing Integrity, Confidentiality, Privacy (https://learn.microsoft.com/en-us/compliance/regulatory/offering-soc-2). Type 2 xét control có chạy hiệu quả suốt một kỳ hay không; Type 1 chỉ xét tại một ngày, không nhìn lại kỳ nào.",
      },
      {
        cells: ["ISO/IEC 27001:2022", "Tổ chức muốn ISMS của mình được chứng nhận", "Certificate cho ISMS trong phạm vi đã khai", "Certification body được công nhận (accredited)"],
        why: "ISMS (information security management system) là hệ thống quản lý đưa an toàn thông tin vào kiểm soát của ban lãnh đạo. ISO/IEC 27001 quy định cách lập, giám sát và cải tiến nó, còn ISO/IEC 27002 hướng dẫn cách làm từng control (https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-iso-27001). Chứng nhận chỉ phủ phạm vi dịch vụ và địa điểm đã khai (https://aws.amazon.com/compliance/iso-27001-faqs/).",
      },
      {
        cells: ["PCI DSS v4.0.1", "Bên lưu, xử lý hoặc truyền dữ liệu thẻ", "ROC hoặc SAQ, kèm AOC", "QSA, hoặc tự đánh giá qua SAQ"],
        why: "PCI DSS áp cho bên lưu, xử lý, truyền cardholder data và bên có thể ảnh hưởng tới an toàn của CDE, tức cardholder data environment (https://www.pcisecuritystandards.org/standards/pci-dss/). ROC (Report on Compliance) do QSA, assessor được công nhận, lập; SAQ là bảng tự đánh giá. SAQ và AOC (Attestation of Compliance, bản xác nhận kết quả) nộp cho bên quản lý chương trình tuân thủ như payment brand hay acquirer (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). Bản v4.0 hết hiệu lực (retired) từ 31/12/2024, v4.0.1 không thêm hay bớt requirement nào (https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1).",
      },
      {
        cells: ["HIPAA Security Rule", "Covered entity và business associate giữ ePHI", "Nghĩa vụ theo luật Mỹ về bảo vệ ePHI", "Tổ chức tự đánh giá định kỳ"],
        why: "ePHI là thông tin sức khoẻ cá nhân ở dạng điện tử. Luật bắt phân tích rủi ro và đánh giá kỹ thuật định kỳ xem policy có đáp ứng yêu cầu không (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.308). Policy và các văn bản mà luật bắt phải lập, như kết quả đánh giá rủi ro, phải được giữ 6 năm; con số này không phải hạn giữ audit log (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.316).",
      },
    ],
  },
  sections: [
    {
      title: "Một control đi tới báo cáo audit",
      intro: "Lấy control thay đổi production làm ví dụ: sáu bước từ câu chữ của framework tới lúc auditor kiểm tra. Bước 3 và 4 là phần việc của kỹ sư.",
      flow: true,
      points: [
        {
          t: "**Đọc yêu cầu** — PCI DSS 6.5.1 đòi mỗi thay đổi production có lý do, đánh giá bảo mật, người duyệt, test và cách quay lại.",
          why: "Câu chữ của 6.5.1 liệt kê lý do và mô tả thay đổi, tác động bảo mật, phê duyệt của người có thẩm quyền và test không làm giảm an toàn. Nó còn đòi thủ tục đưa hệ thống về trạng thái an toàn khi lỗi (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). Framework nói cần đạt gì, không nói dùng công cụ nào.",
        },
        {
          t: "**Viết thành control chung** — một câu nội bộ như \"mọi merge vào main cần một người khác duyệt\" phủ nhiều framework.",
          why: "ISO/IEC 27001 bắt tổ chức tự xác định control qua xử lý rủi ro, rồi so với 93 control ở Annex A để không bỏ sót; control không bắt buộc lấy từ Annex A (https://committee.iso.org/files/live/sites/jtc1sc27/files/resources/Journal%202025.pdf). Statement of Applicability (SoA) ghi kết quả so sánh đó. Một control chung tránh việc mỗi framework đòi một quy trình riêng.",
        },
        {
          t: "**Ép bằng hệ thống** — branch protection bắt review và CI pass; không ai merge thẳng được.",
          why: "GitHub cho đặt số approval tối thiểu, gỡ approval cũ khi có commit mới, và bắt lần push cuối phải do người khác duyệt (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Mặc định rule không áp cho admin; phải bật \"Do not allow bypassing the above settings\" thì admin cũng bị chặn.",
        },
        {
          t: "**Hệ thống tự ghi bản ghi** — PR, người duyệt, kết quả CI và lần deploy đều có timestamp và danh tính.",
          why: "Bản ghi sinh ra từ chính luồng làm việc nên không ai phải nhớ ghi lại. PCI DSS 6.5.4 còn đòi tách vai trò giữa production và pre-production để chỉ thay đổi đã review mới được deploy (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf).",
        },
        {
          t: "**Thu bằng chứng liên tục** — job định kỳ kéo bản ghi và cấu hình vào kho không sửa được.",
          why: "AWS Audit Manager làm việc này: gom CloudTrail thành bằng chứng hoạt động người dùng, chụp kết quả AWS Config và Security Hub, lưu ở nơi không bị sửa. Dịch vụ này nay không nhận khách mới, khách cũ vẫn dùng được (https://docs.aws.amazon.com/audit-manager/latest/userguide/what-is.html). Conformance pack của AWS Config chạy rule kiểm tra cấu hình, nhưng AWS ghi rõ nó không bảo đảm tuân thủ một chuẩn nào (https://docs.aws.amazon.com/config/latest/developerguide/operational-best-practices-for-pci-dss-v4-including-global-resource-types.html).",
        },
        {
          t: "**Auditor kiểm cả kỳ** — xem bằng chứng của toàn kỳ quan sát, ghi exception (lần control không chạy đúng), rồi ra báo cáo hoặc certificate.",
          why: "Microsoft kiểm SOC 2 Type 2 cho Office 365 theo kỳ 12 tháng liền nhau, không để hở giữa hai kỳ; bridge letter giữa kỳ chỉ là tự khai, không phải kết quả audit (https://learn.microsoft.com/en-us/compliance/regulatory/offering-soc-2). Các exception, kèm phản hồi của ban lãnh đạo, nằm ở cuối báo cáo; một lần admin bypass review cũng có thể bị ghi vào đó.",
        },
      ],
    },
    {
      title: "Control, bằng chứng và hệ thống sinh ra nó",
      intro: "Số requirement lấy từ SAQ D của PCI DSS v4.0; v4.0.1 giữ nguyên các số này. SOC 2 và ISO 27001 cũng đòi control cùng loại.",
      table: {
        head: ["Control", "Yêu cầu tiêu biểu", "Bằng chứng", "Hệ thống sinh ra"],
        rows: [
          {
            cells: ["Change management", "Mỗi thay đổi production có duyệt, test, cách quay lại (6.5.1)", "PR đã duyệt, CI pass, bản ghi deploy", "Branch protection và pipeline CD"],
            why: "PCI DSS v4.0.1 không thêm hay bớt requirement so với v4.0 (https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1). Cách ghi và tra thay đổi khi có sự cố nằm ở Change management trong vận hành; ở đây chỉ cần mỗi thay đổi để lại dấu vết gắn với người duyệt.",
          },
          {
            cells: ["Joiner, mover, leaver", "Quyền được duyệt khi cấp (7.2.3), thu hồi ngay khi nghỉ (8.2.5)", "Thời điểm khoá tài khoản so với ngày nghỉ", "IdP nhận sự kiện từ hệ thống nhân sự"],
            why: "PCI DSS 7.2.3 đòi quyền được người có thẩm quyền duyệt. 8.2.5 đòi thu hồi ngay khi nghỉ, 8.2.6 đòi gỡ hoặc tắt tài khoản không dùng trong 90 ngày (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). IdP (identity provider) là nơi quản lý đăng nhập tập trung. Khi mọi app đăng nhập qua một IdP, khoá một chỗ là mất quyền ở mọi app; tài khoản local trong DB hay máy chủ là chỗ hay sót.",
          },
          {
            cells: ["Access review", "Rà mọi tài khoản ít nhất 6 tháng một lần (7.2.4)", "Danh sách quyền, người duyệt, quyền đã gỡ", "Export từ IdP và IAM, ticket review"],
            why: "7.2.4 gồm cả tài khoản của bên thứ ba, đòi xử lý quyền không phù hợp và ban lãnh đạo xác nhận quyền còn đúng (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). Cách giảm quyền thường trực bằng truy cập tạm thời nằm ở Production Access & Break-glass.",
          },
          {
            cells: ["Audit log", "Giữ 12 tháng, 3 tháng gần nhất phân tích được ngay (10.5.1)", "Cấu hình retention, log được bảo vệ khỏi sửa", "CloudTrail và kho log có retention"],
            why: "HIPAA cũng bắt có cơ chế ghi và xem hoạt động trên hệ thống chứa ePHI (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.312). Ghi gì và chống sửa log ra sao: xem Audit log và log bảo mật.",
          },
          {
            cells: ["Mã hoá", "PAN không đọc được khi lưu (3.5.1), mã hoá khi qua mạng công cộng (4.2.1)", "Cấu hình KMS, TLS policy, kết quả rule kiểm tra", "KMS, load balancer, AWS Config rule"],
            why: "PAN (primary account number) là số thẻ đầy đủ. 3.5.1 chấp nhận hash một chiều mạnh, cắt ngắn, index token hoặc mã hoá mạnh có quy trình quản lý key; 4.2.1 áp khi PAN đi qua mạng mở, công cộng (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). Chọn giữa các cách đó: xem Field-Level Encryption & Tokenization.",
          },
          {
            cells: ["Nhà cung cấp", "Theo dõi trạng thái PCI DSS của nhà cung cấp mỗi 12 tháng (12.8.4)", "Danh sách subprocessor, AOC hoặc báo cáo SOC 2 từng bên", "Vendor inventory, kho hợp đồng"],
            why: "AOC của PCI DSS có hiệu lực một năm từ ngày ký (https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-pci-dss). Báo cáo SOC 2 của nhà cung cấp có mục user entity responsibilities: control phía bạn phải tự làm thì hệ thống mới đạt chuẩn (https://learn.microsoft.com/en-us/compliance/regulatory/offering-soc-2).",
          },
        ],
      },
    },
    {
      title: "Thu hẹp scope PCI DSS",
      intro: "Mọi hệ thống trong scope phải chịu đủ requirement, nên thiết kế để dữ liệu thẻ chạm ít service nhất.",
      points: [
        {
          t: "**CDE là điểm xuất phát** — CDE (cardholder data environment) gồm hệ thống lưu, xử lý, truyền dữ liệu thẻ; scope còn rộng hơn.",
          why: "Hướng dẫn scoping của PCI SSC xếp hệ thống theo thứ bậc: CDE trước, rồi connected-to và security-impacting; chỉ hệ thống không khớp tiêu chí nào của hai nhóm trên mới ra khỏi scope (https://listings.pcisecuritystandards.org/documents/Guidance-PCI-DSS-Scoping-and-Segmentation_v1_1.pdf).",
        },
        {
          t: "**Connected-to cũng trong scope** — hệ thống có đường mạng tới CDE như máy jump, CI, monitoring đều phải đánh giá.",
          why: "Hệ thống có kết nối hay truy cập tới hoặc từ CDE được tính là connected-to; PCI SSC nêu rằng xâm nhập các hệ thống này thường dẫn tới xâm nhập CDE (https://listings.pcisecuritystandards.org/documents/Guidance-PCI-DSS-Scoping-and-Segmentation_v1_1.pdf).",
        },
        {
          t: "**Segmentation thu hẹp scope** — không bắt buộc, nhưng thiếu nó thì mạng phẳng kéo cả mạng vào scope.",
          why: "Segmentation đúng nghĩa là hệ thống ngoài scope không ảnh hưởng được CDE kể cả khi kẻ tấn công có quyền admin trên nó (https://listings.pcisecuritystandards.org/documents/Guidance-PCI-DSS-Scoping-and-Segmentation_v1_1.pdf). PCI DSS 11.4.5 đòi pentest segmentation ít nhất 12 tháng một lần và sau mỗi thay đổi control hay cách segmentation (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf).",
        },
        {
          t: "**Token hoá thu hẹp scope** — đa số service chỉ thấy token; service đổi được token ra PAN vẫn trong scope.",
          why: "Cơ chế và giới hạn của tokenization theo PCI SSC đã nằm ở Field-Level Encryption & Tokenization. Ở góc compliance, mỗi service bỏ được PAN là một service bớt phải chịu đủ bộ requirement.",
        },
        {
          t: "**Script thanh toán cũng trong scope** — mọi script chạy trên payment page phải được duyệt, kiểm toàn vẹn và có lý do.",
          why: "PCI DSS 6.4.3 đòi xác nhận từng script được phép, bảo đảm toàn vẹn và giữ inventory kèm lý do cần mỗi script (https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). Requirement này là future-dated và bắt buộc từ 31/3/2025 (https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Không thừa hưởng chứng nhận cloud** — AWS hay Azure đạt chuẩn chỉ phủ phần họ vận hành, không phủ hệ thống của bạn.",
          why: "AWS ghi rõ tổ chức của bạn không tự động được chứng nhận theo AWS (https://aws.amazon.com/compliance/iso-27001-faqs/). Azure ghi PCI DSS của Azure không tự chuyển thành PCI DSS cho dịch vụ bạn xây trên đó (https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-pci-dss). Ranh giới trách nhiệm: xem Shared responsibility & phạm vi dịch vụ.",
        },
        {
          t: "**Addressable không phải tuỳ chọn** — HIPAA cho phép không làm một biện pháp addressable chỉ khi ghi lý do và làm biện pháp thay thế.",
          why: "HIPAA chia biện pháp thành required (bắt buộc) và addressable (phải xét có hợp lý với tổ chức không). Mã hoá ePHI và tự động logout là addressable (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.312). Với mục addressable, tổ chức phải đánh giá; nếu không hợp lý thì ghi lại vì sao và làm biện pháp tương đương khi hợp lý (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.306).",
        },
        {
          t: "**Business associate kéo theo hợp đồng** — bên giữ ePHI thay bạn cần BAA, và họ cũng cần BAA với nhà thầu phụ.",
          why: "BAA (business associate agreement) là hợp đồng bằng văn bản cam kết bảo vệ ePHI. Covered entity chỉ được để business associate giữ ePHI khi có cam kết đó, và business associate phải có cam kết tương tự từ subcontractor (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.308).",
        },
        {
          t: "**Type 1 thiếu kỳ quan sát** — báo cáo Type 1 chỉ nói control được thiết kế và có mặt tại một ngày.",
          why: "Type 2 đánh giá control chạy hiệu quả suốt kỳ; Type 1 không nhìn lại kỳ nào (https://learn.microsoft.com/en-us/compliance/regulatory/offering-soc-2). Khi đọc báo cáo của nhà cung cấp, xem loại báo cáo, kỳ quan sát và phần exception.",
        },
        {
          t: "**Admin bypass là lỗ bằng chứng** — một lần admin merge thẳng không qua review có thể bị ghi thành exception.",
          why: "Rule branch protection mặc định không áp cho người có quyền admin (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Break-glass là quyền khẩn cấp được vượt control. Hãy bật chặn bypass và cho mọi bản sửa gấp đi qua break-glass có ghi log; nếu auditor vẫn ghi exception, bạn có sẵn bản ghi để giải thích.",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi thiết kế thanh toán, nói CDE và cách thu hẹp scope trước khi nói mã hoá.",
    "Khi được hỏi chứng minh control, chỉ ra hệ thống nào sinh bằng chứng tự động cho cả kỳ audit.",
  ],
  cards: [
    [
      "SOC 2 Type 1 và Type 2 khác nhau ở đâu?",
      "Type 1 xét thiết kế control tại một ngày. Type 2 xét thêm control có chạy hiệu quả suốt kỳ quan sát.",
    ],
    [
      "Một hệ thống không lưu số thẻ có thuộc scope PCI DSS không?",
      "Có, nếu nó có đường mạng tới CDE hoặc ảnh hưởng được an toàn của CDE.",
    ],
    [
      "Vì sao ép review bằng branch protection tốt hơn quy định trên giấy?",
      "Máy chặn merge chưa duyệt và tự ghi người duyệt, nên bằng chứng có sẵn cho cả kỳ audit.",
    ],
  ],
});
