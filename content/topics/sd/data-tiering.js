BK.topic({
  id: "data-tiering",
  track: "sd",
  section: "sd-core",
  title: "Tiering dữ liệu hot, warm, cold",
  goal: "Chia dữ liệu theo tuổi và tần suất đọc vào kho phù hợp, chuyển tầng tự động",
  needs: ["sharding", "capacity-estimation"],
  tldr: {
    t: "Dữ liệu càng cũ càng ít được đọc. **Tiering** đặt dữ liệu mới ở kho nhanh (**hot**), dữ liệu cũ ở kho rẻ và chậm hơn (warm, **cold**), và một rule chuyển tầng theo tuổi.",
    why: "Elasticsearch định nghĩa tầng theo cách dữ liệu được dùng. Hot nhận ghi và giữ dữ liệu mới nhất; warm ít đọc, hiếm khi sửa; cold ít đọc, không sửa; frozen hiếm khi đọc (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers). Phần tiết kiệm đến từ chỗ dữ liệu cũ, vốn chiếm phần lớn dung lượng, nằm ở tầng rẻ.",
  },
  story: {
    problem: "Log, đơn hàng, metric tăng mãi; giữ hết trên ổ nhanh của DB chính thì chi phí và thời gian backup tăng theo.",
    idea: "Tách theo tuổi: dữ liệu mới ở kho nhanh, dữ liệu cũ chuyển dần xuống kho rẻ hơn và chậm hơn.",
    tradeoff: "Đọc dữ liệu cold chậm và có phí truy xuất, thời gian lưu tối thiểu; query phải biết dữ liệu ở tầng nào.",
  },
  diagrams: [
    {
      src: "content/svg/data-tiering-lifecycle.svg",
      caption: "Bốn chặng của dữ liệu theo tuổi từ hot tới xoá, kèm việc cần chuẩn bị từ đầu và các bẫy chi phí của object storage.",
      source: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html",
    },
  ],
  table: {
    head: ["Tầng", "Dữ liệu", "Kho thường dùng", "Đọc"],
    rows: [
      {
        cells: ["Hot", "Mới nhất, nhận ghi và đọc nhiều.", "DB chính trên SSD, kèm cache.", "Mili giây, đọc trực tiếp."],
        why: "Node hot của Elasticsearch gánh tải ghi index cho dữ liệu chuỗi thời gian như log, metric, và giữ dữ liệu mới, đọc nhiều nhất (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers).",
      },
      {
        cells: ["Warm", "Ít đọc, hiếm khi sửa.", "Node rẻ hơn hoặc object storage lớp truy cập thưa.", "Vẫn đọc trực tiếp; object storage tính thêm phí truy xuất."],
        why: "Google Cloud Storage mô tả Nearline cho dữ liệu đọc hoặc sửa trung bình một lần mỗi tháng hoặc ít hơn, đổi lấy thời gian lưu tối thiểu 30 ngày và phí truy cập (https://docs.cloud.google.com/storage/docs/storage-classes).",
      },
      {
        cells: ["Cold", "Hiếm khi đọc, không sửa.", "Object storage, snapshot đọc được, file nén.", "Chậm hơn, giữ ít hoặc không có replica."],
        why: "Tầng cold của Elasticsearch giữ index dạng searchable snapshot, không cần replica nên giảm khoảng 50% dung lượng đĩa; tầng frozen chứa được gấp tới 20 lần tầng warm (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers). Coldline của GCS dành cho dữ liệu đọc tối đa một lần mỗi quý, lưu tối thiểu 90 ngày.",
      },
      {
        cells: ["Archive", "Giữ vì luật, audit hoặc DR, gần như không đọc.", "Lớp lưu trữ như S3 Glacier Deep Archive.", "Phải restore trước, mất phút tới giờ."],
        why: "Object ở S3 Glacier Flexible Retrieval và Deep Archive không đọc được ngay; phải restore một bản tạm trước (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html). Không phải lớp archive nào cũng chậm: Archive của GCS vẫn đọc trong mili giây nhưng lưu tối thiểu 365 ngày (https://docs.cloud.google.com/storage/docs/storage-classes).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời dữ liệu theo tuổi",
      intro: "Một bản ghi đi qua bốn chặng, từ lúc ghi tới lúc bị xoá theo hạn giữ.",
      flow: true,
      points: [
        {
          t: "**Ghi vào tầng hot** — mọi ghi mới vào kho nhanh, chia partition theo thời gian ngay từ đầu.",
          why: "Partition theo thời gian để chuyển hay xoá cả khối: PostgreSQL nói `DROP TABLE` hay `DETACH PARTITION` nhanh hơn nhiều so với `DELETE` hàng loạt và tránh overhead của VACUUM. Tài liệu cũng nêu dữ liệu ít dùng có thể chuyển sang kho rẻ, chậm hơn (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
        },
        {
          t: "**Hết cửa sổ nóng: chuyển warm** — job hoặc lifecycle rule chuyển dữ liệu cũ hơn N ngày sang kho rẻ hơn.",
          why: "S3 Lifecycle chuyển object giữa storage class theo số ngày, và mặc định không chuyển object dưới 128 KB vì phí request chuyển có thể vượt phần tiết kiệm (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html). Kafka tiered storage làm tương tự cho log: `local.retention.ms` quy định segment ở đĩa broker bao lâu rồi chỉ còn ở remote tier (https://kafka.apache.org/41/operations/tiered-storage/).",
        },
        {
          t: "**Chuyển cold hoặc archive** — dữ liệu chỉ còn giữ cho audit, luật hay DR thì gộp, nén rồi đẩy xuống kho lưu trữ.",
          why: "Mỗi object chuyển vào S3 Glacier Flexible Retrieval hay Deep Archive thêm 40 KB metadata, nên AWS khuyên gộp nhiều object nhỏ thành ít object lớn trước khi archive (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html).",
        },
        {
          t: "**Hết hạn giữ thì xoá** — xoá theo retention, không để dữ liệu nằm mãi ở tầng rẻ nhất.",
          why: "Xoá hoặc chuyển ra trước thời gian lưu tối thiểu vẫn bị tính phí phần còn lại: 90 ngày với Glacier Flexible Retrieval, 180 ngày với Deep Archive (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html). Vì vậy hạn giữ quyết định nên chọn lớp nào. Xoá hàng loạt và legal hold: xem Retention & Deletion quy mô lớn.",
        },
      ],
    },
    {
      title: "Chọn tiêu chí chuyển tầng",
      table: {
        head: ["Tiêu chí", "Cách làm", "Hợp khi", "Rủi ro"],
        rows: [
          {
            cells: ["Theo tuổi", "Rule cố định, ví dụ quá 30 ngày thì chuyển.", "Dữ liệu chuỗi thời gian: log, đơn hàng, metric.", "Bản ghi cũ bỗng được đọc lại vẫn nằm ở tầng chậm."],
            why: "Rule theo tuổi đơn giản và đoán trước được chi phí, nhưng không nhìn mẫu truy cập thật. S3 cũng không cho một rule chuyển tiếp trước khi hết thời gian lưu tối thiểu của lớp trước (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html).",
          },
          {
            cells: ["Theo lần đọc cuối", "Kho theo dõi truy cập, lâu không đọc thì hạ tầng.", "Không đoán được mẫu truy cập.", "Tốn phí theo dõi; object nhỏ không được theo dõi."],
            why: "S3 Intelligent-Tiering hạ object xuống Infrequent Access sau 30 ngày liên tục không đọc, xuống Archive Instant Access sau 90 ngày; đọc lại thì đưa về Frequent Access. Object dưới 128 KB luôn ở Frequent Access (https://docs.aws.amazon.com/AmazonS3/latest/userguide/intelligent-tiering-overview.html).",
          },
          {
            cells: ["Theo trạng thái nghiệp vụ", "Chỉ chuyển khi bản ghi đã đóng: đơn đã giao, ticket đã đóng.", "Bản ghi còn mở vẫn bị sửa.", "Ứng dụng phải tự chuyển và cập nhật nơi trỏ tới."],
            why: "Suy luận: bản ghi còn sửa mà nằm ở tầng chỉ đọc thì mỗi lần sửa phải kéo về hot. Lấy trạng thái cuối làm mốc thì chỉ dữ liệu không còn đổi mới bị chuyển.",
          },
        ],
      },
    },
    {
      title: "Đọc qua nhiều tầng",
      points: [
        {
          t: "**Route theo khoảng thời gian** — query có mốc thời gian chỉ chạm tầng chứa khoảng đó.",
          why: "Suy luận từ cách chia theo tuổi: query không có mốc thời gian phải quét mọi tầng và chậm bằng tầng chậm nhất. Vì vậy API cho dữ liệu cũ thường bắt buộc khoảng thời gian.",
        },
        {
          t: "**Đọc archive bằng job nền** — gửi yêu cầu restore, báo cho người dùng khi xong.",
          why: "S3 xử lý một yêu cầu restore mỗi object một lúc; bản restore tạm chỉ sống số ngày ghi trong yêu cầu rồi bị xoá (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html). Intelligent-Tiering Archive Access restore chuẩn mất 3–5 giờ (https://docs.aws.amazon.com/AmazonS3/latest/userguide/intelligent-tiering-overview.html).",
        },
        {
          t: "**Tiering không thay backup** — chuyển tầng là di chuyển, không phải sao chép.",
          why: "Dữ liệu ở tầng cold vẫn là bản duy nhất nếu không có bản sao khác, nên xoá nhầm hay lỗi ở đó là mất. Xem Backup Strategy & Immutable Backup.",
        },
      ],
    },
  ],
  tips: [
    "Nói ba con số: cửa sổ hot bao nhiêu ngày, dữ liệu cũ cần đọc nhanh tới đâu, giữ tổng cộng bao lâu.",
    "Chia partition theo thời gian ngay từ thiết kế ban đầu, vì chuyển hay xoá cả partition rẻ hơn xoá từng dòng.",
  ],
  cards: [
    [
      "Vì sao không chuyển mọi dữ liệu sang lớp rẻ nhất ngay?",
      "Lớp rẻ có thời gian lưu tối thiểu, phí truy xuất và phí chuyển mỗi object; dữ liệu còn được đọc thì tốn hơn.",
    ],
    [
      "Vì sao nên gộp file nhỏ trước khi archive?",
      "Mỗi object archive thêm metadata cố định và một request chuyển; object nhỏ thì phần phụ vượt phần tiết kiệm.",
    ],
    [
      "Vì sao partition theo thời gian giúp tiering?",
      "Chuyển hay xoá cả partition là một thao tác nhanh, không phải `DELETE` từng dòng rồi chờ VACUUM.",
    ],
  ],
});
