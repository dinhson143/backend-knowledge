BK.topic({
  id: "privacy-engineering",
  track: "sd",
  section: "sd-core",
  title: "Privacy Engineering & GDPR",
  goal: "Phân loại dữ liệu cá nhân, tự xoá theo hạn và xoá một người khỏi mọi hệ thống",
  needs: ["structured-logging", "event-versioning-erasure"],
  tldr: {
    t: "**Privacy engineering** (bảo vệ dữ liệu cá nhân bằng thiết kế): biết dữ liệu cá nhân nằm ở đâu, chỉ thu cái cần, **hết hạn tự xoá**, xoá được một người khỏi **mọi bản sao**.",
    why: "GDPR Điều 5(1)(c) đòi dữ liệu giới hạn ở mức cần cho mục đích; 5(1)(e) đòi không giữ ở dạng nhận ra người lâu hơn mức cần (https://gdpr-info.eu/art-5-gdpr/). Điều 25(2) đòi mặc định chỉ xử lý dữ liệu cần thiết, tính cả lượng thu, mức xử lý, thời gian lưu và ai truy cập được (https://gdpr-info.eu/art-25-gdpr/).",
  },
  story: {
    problem: "User yêu cầu xoá tài khoản; bảng `users` đã xoá nhưng tên vẫn còn trong search index, log, warehouse, backup và CRM.",
    idea: "Gắn nhãn dữ liệu từ schema, mỗi loại có hạn giữ, và một job xoá đi qua danh mục mọi nơi lưu.",
    tradeoff: "Danh mục nơi lưu phải luôn đúng; backup và log bất biến chỉ xoá theo vòng đời, không xoá ngay được.",
  },
  diagrams: [
    {
      src: "content/svg/privacy-engineering-erasure.svg",
      caption: "Xoá một người qua mọi hệ thống: tra danh mục nơi lưu, tách ngoại lệ phải giữ, xoá ở nguồn rồi lan event xoá tới bản sao và vendor.",
      source: "https://gdpr-info.eu/art-17-gdpr/",
    },
  ],
  sections: [
    {
      title: "Phân loại dữ liệu",
      intro: "Nhãn đặt trên từng cột hoặc field ngay trong schema. Nhãn quyết định ai đọc được, có vào log không và giữ bao lâu.",
      table: {
        head: ["Loại", "Ví dụ", "Xử lý"],
        rows: [
          {
            cells: ["Định danh trực tiếp", "Tên, email, số điện thoại, số CCCD", "Mã hoá, giới hạn quyền đọc, không ghi vào log"],
            why: "GDPR Điều 4(1) định nghĩa dữ liệu cá nhân là mọi thông tin liên quan tới người nhận ra được, trực tiếp hoặc gián tiếp, như tên, số định danh (https://gdpr-info.eu/art-4-gdpr/).",
          },
          {
            cells: ["Định danh gián tiếp", "IP, device id, cookie id, vị trí, `user_id` nội bộ", "Vẫn là dữ liệu cá nhân, cùng hạn giữ và luồng xoá"],
            why: "Điều 4(1) kể cả dữ liệu vị trí và online identifier (https://gdpr-info.eu/art-4-gdpr/). NIST SP 800-122 lấy ví dụ log chỉ có IP: admin ghép với log đăng nhập chứa user id và IP là nhận ra người (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-122.pdf).",
          },
          {
            cells: ["Dữ liệu nhạy cảm", "Sức khoẻ, sinh trắc học, tôn giáo, xu hướng tính dục", "Kho hoặc key riêng, quyền đọc hẹp nhất, có lý do pháp lý riêng"],
            why: "GDPR Điều 9(1) cấm xử lý nhóm này trừ các ngoại lệ ở 9(2); danh sách còn có nguồn gốc chủng tộc, quan điểm chính trị, công đoàn, dữ liệu di truyền (https://gdpr-info.eu/art-9-gdpr/). Luật Bảo vệ dữ liệu cá nhân Việt Nam số 91/2025/QH15, hiệu lực 1/1/2026, cũng có nhóm dữ liệu cá nhân nhạy cảm (https://sbv.gov.vn/en/w/tri%E1%BB%83n-khai-thi-h%C3%A0nh-lu%E1%BA%ADt-b%E1%BA%A3o-v%E1%BB%87-d%E1%BB%AF-li%E1%BB%87u-c%C3%A1-nh%C3%A2n-1).",
          },
          {
            cells: ["Không phải dữ liệu cá nhân", "Số liệu tổng hợp đủ lớn, cấu hình hệ thống", "Ngoài GDPR, nhưng phải chứng minh không ai nhận ra người"],
            why: "Recital 26 nói GDPR không áp dụng cho thông tin ẩn danh; phép thử là mọi phương tiện có khả năng hợp lý được dùng để nhận ra người. Phép thử tính cả chi phí và thời gian (https://gdpr-info.eu/recitals/no-26/).",
          },
        ],
      },
      points: [
        {
          t: "**Mức bảo vệ theo ngữ cảnh** — cùng bộ field tên, địa chỉ, điện thoại có thể là mức thấp hoặc cao.",
          why: "NIST SP 800-122 chấm PII confidentiality impact level (thấp, vừa, cao) theo khả năng định danh, số lượng bản ghi, độ nhạy từng field và ngữ cảnh dùng. Ví dụ của NIST: danh sách nhận bản tin và danh sách cảnh sát chìm cùng field nhưng khác hẳn mức hại khi lộ (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-122.pdf). Phân loại mọi loại dữ liệu, không chỉ dữ liệu cá nhân, là bài riêng. Xem Data Classification & DLP.",
        },
      ],
    },
    {
      title: "Retention: xoá tự động theo hạn",
      intro: "Hạn giữ đặt theo từng loại dữ liệu, rồi giao cho cơ chế hết hạn của từng kho. Cơ chế nào cũng có độ trễ hoặc ngoại lệ riêng.",
      table: {
        head: ["Kho", "Cơ chế", "Bẫy"],
        rows: [
          {
            cells: ["DynamoDB", "TTL attribute kiểu Number, epoch giây", "Xoá trong vài ngày sau hạn; query vẫn thấy item hết hạn"],
            why: "AWS nói item hết hạn thường bị xoá trong vài ngày và khuyên dùng filter expression để loại chúng khỏi Scan, Query. Global tables chép lệnh xoá TTL sang mọi replica (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/howitworks-ttl.html).",
          },
          {
            cells: ["S3", "Lifecycle `Expiration`", "Bucket có versioning chỉ được thêm delete marker; version cũ còn nguyên"],
            why: "Expiration chỉ tác động lên current version; xoá hẳn version cũ cần `NoncurrentVersionExpiration`. Object Lock chặn lifecycle xoá version cũ, và việc xoá chạy bất đồng bộ nên có độ trễ (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-expire-general-considerations.html).",
          },
          {
            cells: ["CloudWatch Logs", "Retention theo log group", "Mặc định giữ vĩnh viễn; xoá thật có thể trễ tới 72 giờ"],
            why: "Log group tạo mới có retention Never Expire tới khi bạn đặt hạn. Account-level retention policy áp hạn cho cả nhóm log group theo prefix; policy có hiệu lực sau 24 giờ (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html).",
          },
          {
            cells: ["Elasticsearch", "Delete API hoặc xoá cả index theo thời gian", "Doc xoá chỉ bị đánh dấu, còn trên đĩa tới khi segment merge"],
            why: "Lucene không xoá doc khỏi segment mà đánh dấu tombstone; merge tạo segment mới không chứa doc đã xoá. Force merge với `only_expunge_deletes` gom segment có hơn 10% doc đã xoá (https://www.elastic.co/guide/en/elasticsearch/reference/8.15/indices-forcemerge.html).",
          },
        ],
      },
    },
    {
      title: "Xoá một người qua mọi hệ thống",
      intro: "Bảy bước của một job xoá theo user id. Thứ tự giữ cho bản sao dẫn xuất không được nạp lại từ nguồn chưa xoá.",
      flow: true,
      points: [
        {
          t: "**Ghi nhận yêu cầu** — xác minh người yêu cầu, lưu request id và hạn trả lời.",
          why: "GDPR Điều 12(3) cho một tháng kể từ khi nhận yêu cầu, gia hạn thêm hai tháng nếu phức tạp, và phải báo lý do gia hạn trong tháng đầu (https://gdpr-info.eu/art-12-gdpr/).",
        },
        {
          t: "**Tra danh mục nơi lưu** — liệt kê mọi kho và bên nhận đang giữ dữ liệu của user id đó.",
          why: "Điều 30(1) đòi bản ghi hoạt động xử lý gồm loại dữ liệu, bên nhận, chuyển ra nước ngoài và, nếu được, hạn xoá từng loại (https://gdpr-info.eu/art-30-gdpr/). Danh mục sinh từ nhãn trong schema thì không lệch với code.",
        },
        {
          t: "**Xử lý ngoại lệ phải giữ** — dữ liệu luật bắt giữ thì tách ra, chặn mọi mục đích khác.",
          why: "Điều 17(3) loại trừ trường hợp xử lý cần để tuân thủ nghĩa vụ pháp lý hoặc để lập, thực hiện, bảo vệ yêu cầu pháp lý (https://gdpr-info.eu/art-17-gdpr/). Loại nào thuộc ngoại lệ là việc của bộ phận pháp lý, không phải engineer tự quyết.",
        },
        {
          t: "**Xoá ở nguồn, phát event xoá** — DB chính xoá trước, rồi phát event cho mọi consumer.",
          why: "Thứ tự này suy ra từ cơ chế đồng bộ: dọn cache hay index trước thì job đồng bộ có thể chép lại bản ghi từ nguồn chưa xoá. Phát event cùng transaction với lệnh xoá thì không mất event: xem Outbox & CDC. Với event store bất biến: xem Event Versioning & Crypto-Shredding.",
        },
        {
          t: "**Dọn bản sao dẫn xuất** — cache, search index, warehouse, file export đều nhận event và xoá.",
          why: "Mỗi bản sao là một consumer có trách nhiệm xoá riêng và báo đã xong về job. Riêng search index chỉ đánh dấu doc là đã xoá; doc vẫn nằm trên đĩa cho tới khi segment được merge.",
        },
        {
          t: "**Báo processor và bên nhận** — gọi API xoá của vendor xử lý dữ liệu thay bạn: email, analytics, CRM.",
          why: "Điều 19 đòi báo việc xoá cho từng bên đã nhận dữ liệu, trừ khi không thể hoặc tốn công không tương xứng (https://gdpr-info.eu/art-19-gdpr/). Controller là bên quyết định mục đích xử lý; processor xử lý thay controller. Điều 28(3)(e) buộc processor hỗ trợ controller đáp ứng quyền của chủ thể dữ liệu (https://gdpr-info.eu/art-28-gdpr/).",
        },
        {
          t: "**Backup hết hạn theo vòng đời** — không sửa backup hay log bất biến; giữ danh sách id đã xoá để chạy lại sau restore.",
          why: "Backup thường bất biến hoặc chỉ ghi theo lịch, nên bản ghi của người đã xoá nằm đó tới khi backup hết hạn. Restore một backup cũ sẽ đưa họ trở lại, vì vậy danh sách id đã xoá phải sống lâu hơn backup cũ nhất. Đây là cách làm kỹ thuật suy ra từ cơ chế, không phải điều văn bản luật ghi.",
        },
      ],
    },
    {
      title: "Pseudonymization hay anonymization",
      table: {
        head: ["Tiêu chí", "Pseudonymization", "Anonymization"],
        rows: [
          {
            cells: ["Cách làm", "Thay định danh bằng mã; key hoặc bảng map giữ riêng", "Biến đổi tới khi không ai nhận ra người nữa"],
            why: "Điều 4(5) định nghĩa pseudonymisation: không gán được dữ liệu cho người nếu thiếu thông tin bổ sung, và thông tin đó phải giữ riêng, có biện pháp bảo vệ (https://gdpr-info.eu/art-4-gdpr/).",
          },
          {
            cells: ["GDPR còn áp dụng?", "Có, ít nhất với bên giữ key hoặc bảng map", "Không"],
            why: "Recital 26 coi dữ liệu pseudonymised là thông tin về người nhận ra được (https://gdpr-info.eu/recitals/no-26/). Bản nháp EDPB Guidelines 01/2025, đưa ra tham vấn đầu 2025, nói nó vẫn là dữ liệu cá nhân nếu controller hay ai khác nối lại được người (https://edpb.europa.eu/news/news/2025/edpb-adopts-pseudonymisation-guidelines-and-paves-way-improve-cooperation_en). Phán quyết CJEU C-413/23 P ngày 4/9/2025 nói bên nhận không có phương tiện hợp lý để nhận ra người thì có thể không coi là dữ liệu cá nhân (https://curia.europa.eu/juris/liste.jsf?num=C-413/23).",
          },
          {
            cells: ["Phải chống", "Lộ key hoặc bảng map", "Singling out, linkability, inference"],
            why: "WP29 là nhóm tư vấn của EU, tiền thân EDPB. Opinion 05/2014 của họ nêu ba rủi ro: tách riêng được bản ghi một người, nối hai bản ghi của cùng người, suy ra thuộc tính từ thuộc tính khác. Xoá field định danh thôi thường chưa đủ (https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2014/wp216_en.pdf).",
          },
          {
            cells: ["Dùng khi", "Cần nối lại người sau này: support, phân tích theo user", "Chỉ cần xu hướng: báo cáo tổng hợp, dữ liệu công bố"],
            why: "Điều 25(1) nêu pseudonymisation làm ví dụ biện pháp bảo vệ từ thiết kế (https://gdpr-info.eu/art-25-gdpr/); Điều 32(1)(a) nêu nó cùng mã hoá là biện pháp bảo mật (https://gdpr-info.eu/art-32-gdpr/). Nó giảm rủi ro nhưng không đưa dữ liệu ra khỏi GDPR.",
          },
        ],
      },
    },
    {
      title: "Data residency",
      intro: "Đưa dữ liệu ra ngoài EEA (EU cùng Iceland, Liechtenstein, Na Uy) cần cơ sở ở Chương V GDPR. Phổ biến nhất là adequacy decision hoặc safeguard.",
      table: {
        head: ["Luồng dữ liệu", "Có là transfer?"],
        rows: [
          {
            cells: ["Vendor ở nước thứ ba truy cập từ xa DB đặt ở EU để support", "Có, kể cả chỉ xem trên màn hình"],
            why: "Adequacy decision là quyết định của Uỷ ban châu Âu rằng nước nhận bảo vệ đủ mức, khi đó không cần xin phép riêng (https://gdpr-info.eu/art-45-gdpr/). EDPB là hội đồng các cơ quan bảo vệ dữ liệu EU. Guidelines 05/2021 của EDPB coi truy cập từ xa từ nước thứ ba và lưu trên cloud ngoài EEA là transfer, khi đủ ba tiêu chí. Example 11 là processor ngoài EU truy cập dữ liệu ở EU (https://edpb.europa.eu/system/files/2023-02/edpb_guidelines_05-2021_interplay_between_the_application_of_art3-chapter_v_of_the_gdpr_v2_en_0.pdf).",
          },
          {
            cells: ["Nhân viên công ty mang laptop ra nước ngoài, truy cập DB công ty", "Không, nhưng vẫn chịu đủ GDPR"],
            why: "Nhân viên là một phần của controller nên không có bên nhận khác; Example của EDPB về nhân viên công tác nước ngoài kết luận không phải transfer (https://edpb.europa.eu/system/files/2023-02/edpb_guidelines_05-2021_interplay_between_the_application_of_art3-chapter_v_of_the_gdpr_v2_en_0.pdf).",
          },
          {
            cells: ["Log, trace, error report gửi tới SaaS ngoài EEA", "Có nếu chứa dữ liệu cá nhân"],
            why: "Đây là áp tiêu chí \"gửi hoặc làm sẵn cho bên khác ở nước thứ ba\" vào telemetry, là suy luận chứ EDPB không nêu ví dụ này. Không có adequacy decision thì Điều 46(2) cho dùng safeguard như standard contractual clauses (điều khoản mẫu do Uỷ ban ban hành) hoặc binding corporate rules (https://gdpr-info.eu/art-46-gdpr/).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Hash không key chưa ẩn danh** — email hay số CCCD hash bằng SHA-256 bị đảo bằng cách hash thử mọi giá trị.",
      why: "WP29 chỉ ra hash nhanh dễ bị brute force và bảng tính sẵn; salt công khai cũng chưa đủ. Keyed hash với key bí mật khó đảo hơn nhiều, nhưng kết quả vẫn là pseudonymised (https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2014/wp216_en.pdf).",
    },
    {
      t: "**Mỗi dataset một key pseudonym** — cùng key ở hai nơi thì hai dataset nối được với nhau.",
      why: "WP29 khuyên tránh dùng cùng key cho nhiều database để giảm linkability (https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2014/wp216_en.pdf). NIST mô tả mẫu bảng đối chiếu nằm ở hệ thống riêng, chỉ người được phép mới truy cập (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-122.pdf).",
    },
    {
      t: "**Minimization bắt đầu ở API** — chỉ cần biết đủ 18 tuổi thì đừng lưu ngày sinh đầy đủ.",
      why: "Điều 25(2) đặt mặc định ở lượng dữ liệu thu (https://gdpr-info.eu/art-25-gdpr/). Field không lưu thì không phải phân loại, không phải xoá, không lộ được.",
    },
    {
      t: "**Hạn giữ trừ độ trễ xoá** — TTL và lifecycle xoá muộn hơn hạn vài giờ tới vài ngày.",
      why: "Ví dụ cam kết xoá sau 30 ngày thì đặt TTL ngắn hơn 30 ngày, để cả độ trễ xoá vẫn nằm trong hạn. Khi đọc, lọc bỏ bản ghi đã hết hạn mà chưa bị xoá. Độ trễ xoá của từng kho nằm ở bảng Retention.",
    },
    {
      t: "**Crypto-shredding không thay danh mục** — bản đã giải mã trong cache, index, warehouse không biến mất khi xoá key.",
      why: "Xoá key chỉ làm bản mã hoá không đọc được; mọi bản sao lưu dạng rõ vẫn cần luồng xoá riêng. Xem Event Versioning & Crypto-Shredding.",
    },
    {
      t: "**Snapshot production cho test phải che** — restore vào vùng cô lập, mask dữ liệu cá nhân rồi mới giao cho team test.",
      why: "Test tải và so query plan cần dữ liệu đủ cỡ và đúng phân bố thật, thứ dữ liệu sinh ngẫu nhiên thường không giữ được. NIST SP 800-122 mục 4.2 nói PII (thông tin định danh cá nhân) trong môi trường test phải được bảo vệ ngang production, nên tốn thêm thời gian và chi phí. Thay bằng dữ liệu đã ẩn danh mà vẫn giữ tính chất hữu ích thì bớt gánh đó. NIST cũng lưu ý có loại khó ẩn danh, như sinh trắc học (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-122.pdf). Mask là thay giá trị thật bằng giá trị giả cùng định dạng; nếu vẫn giữ mã nối giữa các bảng thì kết quả thường chỉ là pseudonymised, vẫn là dữ liệu cá nhân.",
    },
  ],
  tips: [
    "Bị hỏi xoá tài khoản: kể danh mục nơi lưu, event xoá cho bản sao, báo processor, rồi backup hết hạn theo vòng đời.",
    "Gặp câu \"dữ liệu đã hash nên ẩn danh\": nói pseudonymised vẫn là dữ liệu cá nhân theo Recital 26.",
  ],
  cards: [
    [
      "Bật S3 Lifecycle `Expiration` 30 ngày trên bucket có versioning. Dữ liệu đã bị xoá hẳn chưa?",
      "Chưa. Expiration chỉ thêm delete marker; version cũ còn tới khi có `NoncurrentVersionExpiration`.",
    ],
    [
      "DB đặt ở region EU thì có tránh được transfer không?",
      "Không chắc. Vendor ngoài EEA truy cập từ xa để support là transfer; telemetry chứa dữ liệu cá nhân gửi ra ngoài cũng vậy.",
    ],
    [
      "Vì sao xoá ở DB nguồn trước rồi mới dọn cache và search index?",
      "Suy ra từ cơ chế đồng bộ: dọn bản sao trước thì job đồng bộ có thể chép lại bản ghi từ nguồn chưa xoá.",
    ],
  ],
  related: ["outbox"],
});
