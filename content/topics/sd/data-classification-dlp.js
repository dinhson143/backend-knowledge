BK.topic({
  id: "data-classification-dlp",
  track: "sd",
  section: "sd-core",
  title: "Data Classification & DLP",
  goal: "Gắn mức nhạy cảm cho dữ liệu, chọn kiểm soát theo nhãn và chặn dữ liệu đi sai chỗ",
  needs: ["privacy-engineering"],
  tldr: {
    t: "**Data classification** gắn cho mỗi loại dữ liệu một **mức tác động** khi bị lộ, sửa hay mất; nhãn quyết định kiểm soát. **DLP** (data loss prevention) chặn dữ liệu nhạy cảm đi sai chỗ.",
    why: "FIPS 199 chấm mỗi loại thông tin theo ba mục tiêu confidentiality, integrity, availability, mỗi mục LOW, MODERATE hoặc HIGH (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf). NIST SP 800-60 Vol. 1 hướng dẫn map loại thông tin và hệ thống vào các mức đó (https://csrc.nist.gov/pubs/sp/800/60/v1/r1/final).",
  },
  story: {
    problem: "Không ai biết bucket nào chứa số CCCD, nên mọi bucket bị đối xử như nhau: hoặc khoá hết, hoặc mở hết.",
    idea: "Gắn nhãn theo mức tác động, mỗi nhãn kéo theo một bộ kiểm soát, rồi quét để tìm dữ liệu nằm sai nhãn.",
    tradeoff: "Nhãn phải được giữ đúng khi dữ liệu bị copy; quét và DLP tốn tiền và có false positive.",
  },
  diagrams: [
    {
      src: "content/svg/data-classification-dlp-fips199.svg",
      caption: "Phân loại theo FIPS 199: chấm từng loại thông tin trên ba trục C, I, A, rồi lấy mức cao nhất mỗi trục làm mức của hệ thống.",
      source: "https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf",
    },
  ],
  table: {
    head: ["Mức (FIPS 199)", "Khi bị lộ, sửa hoặc mất thì"],
    rows: [
      {
        cells: ["LOW", "Ảnh hưởng xấu có giới hạn tới hoạt động, tài sản hoặc cá nhân"],
        why: "Ví dụ của FIPS 199: tổ chức vẫn làm được việc chính nhưng kém hiệu quả rõ rệt, thiệt hại tài chính nhỏ, hại nhỏ tới cá nhân (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf).",
      },
      {
        cells: ["MODERATE", "Ảnh hưởng xấu nghiêm trọng"],
        why: "FIPS 199 mô tả: năng lực giảm đáng kể, thiệt hại tài chính đáng kể, hại đáng kể tới cá nhân nhưng không đe doạ tính mạng (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf).",
      },
      {
        cells: ["HIGH", "Ảnh hưởng xấu nghiêm trọng tới mức thảm khốc"],
        why: "FIPS 199 mô tả: tổ chức không làm được một hoặc nhiều việc chính, thiệt hại tài chính lớn, hoặc hại tới tính mạng (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf).",
      },
    ],
  },
  sections: [
    {
      title: "Phân loại một hệ thống theo NIST",
      intro: "Bốn bước của SP 800-60 Vol. 1. Phân loại dữ liệu cá nhân theo GDPR nằm ở bài khác. Xem Privacy Engineering & GDPR.",
      flow: true,
      points: [
        {
          t: "**Liệt kê loại thông tin** — hệ thống giữ những loại dữ liệu nào: đơn hàng, thẻ, log, hồ sơ nhân sự.",
          why: "Bước 1 của SP 800-60 là Identify Information Types; Volume 2 có danh mục loại thông tin mẫu kèm mức đề xuất (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-60v1r1.pdf).",
        },
        {
          t: "**Chọn mức tạm** — chấm từng loại theo confidentiality, integrity, availability.",
          why: "FIPS 199 viết mỗi loại thành SC = {(confidentiality, mức), (integrity, mức), (availability, mức)}, mức là LOW, MODERATE, HIGH, hoặc NOT APPLICABLE chỉ cho confidentiality (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf). Ba trục tách nhau: giá sản phẩm công khai có confidentiality thấp nhưng integrity có thể cao.",
        },
        {
          t: "**Rà và điều chỉnh** — xem lại mức tạm theo tổ chức, nhiệm vụ, cách dùng và việc chia sẻ dữ liệu.",
          why: "Mức đề xuất ở Volume 2 chỉ là điểm xuất phát; tổ chức chỉnh từng trục theo các yếu tố đặc biệt và ghi lại lý do mỗi lần chỉnh (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-60v1r1.pdf).",
        },
        {
          t: "**Gán mức cho hệ thống** — lấy mức cao nhất của mọi loại thông tin trên mỗi trục.",
          why: "FIPS 199 gọi đây là high water mark: mỗi trục của hệ thống bằng giá trị cao nhất trong các loại thông tin nằm trên nó (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf). SP 800-60 cho phép nâng mức hệ thống cao hơn mọi loại thông tin khi gộp dữ liệu làm lộ nhiều hơn, ví dụ số tài khoản gắn với danh tính một người (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-60v1r1.pdf). Một bảng HIGH lọt vào DB chung kéo cả DB lên HIGH.",
        },
      ],
    },
    {
      title: "Nhãn kéo theo kiểm soát",
      intro: "Bốn nhãn dưới đây là ví dụ thường gặp; mỗi tổ chức tự đặt tên và số nhãn.",
      table: {
        head: ["Nhãn", "Lưu và mã hoá", "Ai đọc", "Ra ngoài"],
        rows: [
          ["Public", "Encryption at rest mặc định", "Mọi người", "Được công bố"],
          ["Internal", "Encryption at rest mặc định", "Nhân viên đã đăng nhập", "Không gửi ra ngoài công ty"],
          {
            cells: ["Confidential", "KMS key riêng theo nhóm dữ liệu", "Theo vai trò, có audit log", "Chỉ qua kênh đã duyệt, DLP giám sát"],
            why: "Key riêng cho phép tách quyền giải mã theo nhóm dữ liệu và xem ai dùng key trong CloudTrail.",
          },
          {
            cells: ["Restricted", "Field-level encryption hoặc tokenization, kho tách riêng", "Vài service được chỉ định, quyền tạm thời", "DLP chặn; không vào log, không vào môi trường dev"],
            why: "Mã hoá từng field và token hoá giữ dữ liệu dạng rõ khỏi DB, backup, log. Xem Field-Level Encryption & Tokenization.",
          },
        ],
      },
      points: [
        {
          t: "**Nhãn thành tag cho ABAC** — policy so tag của principal với tag của resource.",
          why: "AWS gọi đây là ABAC: một policy cho phép thao tác khi tag của principal khớp tag của resource. Resource mới gắn đúng tag là có quyền ngay, không phải sửa policy (https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction_attribute-based-access-control.html).",
        },
      ],
    },
    {
      title: "Tìm dữ liệu nhạy cảm: Amazon Macie",
      points: [
        {
          t: "**Managed data identifier** — bộ nhận diện có sẵn cho PII, dữ liệu tài chính và credential.",
          why: "Macie dùng machine learning và pattern matching để quét object trong S3 general purpose bucket, gồm nhiều loại dữ liệu theo từng quốc gia (https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html).",
        },
        {
          t: "**Custom data identifier** — regex của bạn, thêm từ khoá và khoảng cách để giảm khớp nhầm.",
          why: "Dùng cho mã nội bộ như mã khách hàng hay mã hợp đồng. Allow list khai báo chuỗi Macie bỏ qua, như số điện thoại công khai của công ty hay dữ liệu test (https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html).",
        },
        {
          t: "**Automated discovery hay job** — quét mẫu liên tục toàn bộ bucket, hoặc quét sâu bucket được chọn.",
          why: "Automated sensitive data discovery chọn mẫu đại diện từ inventory bucket để có cái nhìn rộng. Discovery job do bạn chọn bucket, độ sâu lấy mẫu và chạy một lần hay định kỳ (https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html).",
        },
        {
          t: "**Finding vào EventBridge** — tự động gắn lại tag, chặn public hoặc mở ticket khi thấy dữ liệu sai nhãn.",
          why: "Macie đẩy finding sang EventBridge để route tới Lambda hay SNS, và có thể gửi sang Security Hub CSPM. Ngoài finding về dữ liệu, Macie còn có policy finding khi bucket bị mở public (https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html).",
        },
      ],
    },
    {
      title: "DLP: một policy gồm gì",
      intro: "Ví dụ theo Microsoft Purview DLP; sản phẩm DLP khác có khái niệm tương tự.",
      table: {
        head: ["Thành phần", "Ý nghĩa", "Ví dụ"],
        rows: [
          {
            cells: ["Cái cần giám sát", "Loại dữ liệu nhạy cảm hoặc nhãn đã gắn", "Số thẻ, nhãn Restricted"],
            why: "Purview nhận diện bằng từ khoá, regex, hàm kiểm tra như checksum, dữ liệu phụ ở gần và machine learning (https://learn.microsoft.com/en-us/purview/dlp-learn-about-dlp).",
          },
          {
            cells: ["Vị trí", "Nơi policy áp dụng", "Email, kho file, thiết bị người dùng, app cloud"],
            why: "DLP giám sát dữ liệu at rest, in use và in motion; mỗi vị trí có điều kiện cài đặt riêng (https://learn.microsoft.com/en-us/purview/dlp-learn-about-dlp).",
          },
          {
            cells: ["Điều kiện", "Khi nào item khớp policy", "95 số an sinh xã hội gửi cho người nhận ngoài tổ chức"],
            why: "Điều kiện và hành động gom trong một rule. Ví dụ 95 số SSN gửi cho người nhận ngoài tổ chức lấy từ tài liệu Purview (https://learn.microsoft.com/en-us/purview/dlp-learn-about-dlp).",
          },
          {
            cells: ["Hành động", "Làm gì khi khớp", "Cảnh báo, chặn cho phép override có lý do, chặn hẳn, cách ly file"],
            why: "Override yêu cầu người dùng ghi lý do, và mọi hoạt động DLP giám sát được ghi vào audit log (https://learn.microsoft.com/en-us/purview/dlp-learn-about-dlp).",
          },
        ],
      },
      points: [
        {
          t: "**Chạy simulation mode trước khi chặn** — đo khớp nhầm và luồng nghiệp vụ bị ảnh hưởng, rồi mới bật enforce.",
          why: "Purview khuyên triển khai policy ở simulation mode, nơi hành động chưa được áp, rồi tinh chỉnh vị trí, điều kiện, định nghĩa dữ liệu. Policy thường có hiệu lực khoảng một giờ sau khi bật (https://learn.microsoft.com/en-us/purview/dlp-learn-about-dlp).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Bản sao giữ nhãn của nguồn** — export, cache, warehouse chứa dữ liệu Restricted cũng là Restricted.",
      why: "Kiểm soát chỉ hiệu quả khi đi theo dữ liệu; một file CSV export không nhãn sẽ thoát khỏi mọi rule. Vì vậy cần quét định kỳ thay vì tin nhãn gắn tay.",
    },
    {
      t: "**Phân loại trước, biện pháp sau** — không mã hoá field cho mọi cột, không khoá mọi bucket như nhau.",
      why: "Mức tác động theo FIPS 199 cho biết nên tốn bao nhiêu cho mỗi loại dữ liệu (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.199.pdf).",
    },
  ],
  tips: [
    "Hỏi bảo vệ dữ liệu: bắt đầu bằng phân loại và nhãn, rồi mới nói mã hoá, quyền, DLP cho từng nhãn.",
    "Nhắc high water mark khi được hỏi vì sao tách dữ liệu thẻ ra service riêng.",
  ],
  cards: [
    [
      "High water mark trong FIPS 199 là gì?",
      "Mỗi trục C, I, A của hệ thống lấy mức cao nhất trong các loại thông tin hệ thống đó giữ.",
    ],
    [
      "Vì sao dữ liệu ít nhạy khi đứng riêng lại có thể phải nâng mức?",
      "Gộp nhiều bản ghi hoặc ghép với danh tính làm lộ nhiều hơn từng phần; SP 800-60 gọi là aggregation.",
    ],
    [
      "Vì sao bật DLP ở simulation mode trước?",
      "Để đo khớp nhầm và luồng nghiệp vụ bị chặn trước khi hành động chặn có hiệu lực.",
    ],
  ],
});
