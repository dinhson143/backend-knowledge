BK.topic({
  id: "geo-partitioning",
  track: "sd",
  section: "sd-core",
  title: "Geo-partitioning & Data Residency",
  goal: "Đặt mỗi bản ghi ở home region để ghi nhanh và giữ dữ liệu trong vùng pháp lý",
  needs: ["multi-region", "sharding"],
  tldr: {
    t: "**Geo-partitioning** chia dữ liệu theo vị trí: mỗi bản ghi có **home region** giữ replica, ghi ở đó nhanh như DB một region. Query chạm nhiều home region thì chậm như gọi chéo region.",
    why: "Partition key ở đây là region chứ không phải hash, nên một lần ghi chỉ cần consensus giữa các replica trong một region. CockroachDB gọi kiểu này là bảng `REGIONAL BY ROW`, home region lưu trong cột ẩn `crdb_region` (https://docs.cockroachlabs.com/docs/stable/table-localities). Data residency là dùng cùng cơ chế để giữ dữ liệu trong một vùng pháp lý.",
  },
  story: {
    problem: "User ở Frankfurt ghi vào DB đặt ở Mỹ, mỗi lần ghi chịu round-trip xuyên Đại Tây Dương.",
    idea: "Gắn mỗi user với một home region, đặt replica dữ liệu của user ở đó, định tuyến request về đúng region.",
    tradeoff: "Query toàn cầu, unique toàn cục và dời user sang region khác đều thành bài toán xuyên vùng.",
  },
  diagrams: [
    {
      src: "content/svg/geo-partitioning-home-region.svg",
      caption: "Dòng của user ở Frankfurt có home region EU: gateway định tuyến về EU, ghi chạy consensus trong EU, region khác đọc stale ở gần hoặc gọi về nhà.",
      source: "https://docs.cockroachlabs.com/docs/stable/table-localities",
    },
  ],
  table: {
    head: ["Cách đặt dữ liệu", "Đọc", "Ghi", "Hợp với"],
    rows: [
      {
        cells: ["Một home region cho cả bảng", "Nhanh ở home region, chậm ở nơi khác.", "Nhanh ở home region, chậm ở nơi khác.", "Dữ liệu chủ yếu dùng ở một vùng."],
        why: "CockroachDB gọi là `REGIONAL BY TABLE`, home region mặc định là primary region của database (https://docs.cockroachlabs.com/docs/stable/table-localities).",
      },
      {
        cells: ["Home region theo từng bản ghi", "Nhanh từ home region của dòng đó.", "Nhanh từ home region của dòng đó.", "Dữ liệu của user, tenant, đơn hàng theo vùng."],
        why: "`crdb_region` mặc định là region của gateway node chèn dòng. Bảng và index đều được partition theo cột này (https://docs.cockroachlabs.com/docs/stable/table-localities).",
      },
      {
        cells: ["Replicate tới mọi region", "Nhanh ở mọi region.", "Chậm vì phải replicate tới mọi region.", "Dữ liệu tham chiếu ít đổi: danh mục, cấu hình."],
        why: "CockroachDB gọi là bảng `GLOBAL` và khuyên dùng cho dữ liệu đọc nhiều, hiếm đổi (https://docs.cockroachlabs.com/docs/stable/table-localities).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một bản ghi có home region",
      intro: "Từ lúc tạo tới lúc đọc từ nơi khác, bản ghi của user đi qua bốn bước.",
      flow: true,
      points: [
        {
          t: "**Gán home region lúc tạo** — chọn theo nơi user đăng ký hoặc theo nghĩa vụ lưu trữ của hợp đồng.",
          why: "Mặc định theo gateway thì tiện nhưng có thể sai: user đăng ký khi đang du lịch sẽ bị gán region khác. Dữ liệu cần residency nên gán tường minh từ hồ sơ user.",
        },
        {
          t: "**Định tuyến request về home region** — gateway tra bảng user → region rồi chuyển tiếp.",
          why: "DNS chỉ đoán vị trí theo resolver, không biết home region của user. Bảng tra nhỏ, đọc nhiều nên có thể replicate tới mọi region. Xem DNS Traffic Routing & Failover.",
        },
        {
          t: "**Ghi chạy consensus trong home region** — mọi replica bỏ phiếu của dòng đó nằm trong region nhà.",
          why: "Ghi không phải chờ region khác nên latency như database một region. Đổi lại mất cả region thì dòng đó không ghi được, trừ khi replica trải qua nhiều region trong cùng vùng pháp lý.",
        },
        {
          t: "**Đọc từ region khác** — đọc stale ở bản sao gần, hoặc gọi về home region để có bản mới nhất.",
          why: "CockroachDB cho đọc stale độ trễ thấp từ mọi region, đọc nhất quán thì nhanh ở home region (https://docs.cockroachlabs.com/docs/stable/regional-tables). Nếu residency cấm bản sao ở ngoài vùng thì không còn bản đọc stale gần.",
        },
      ],
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Query theo key đặt local trước** — tìm ở region hiện tại, chỉ hỏi region khác khi chưa đủ kết quả.",
          why: "CockroachDB gọi là locality optimized search, áp cho lookup unique key hoặc query có `LIMIT` (https://docs.cockroachlabs.com/docs/stable/table-localities). Query không có key như báo cáo toàn cầu vẫn phải scatter tới mọi region.",
        },
        {
          t: "**Báo cáo toàn cầu qua pipeline** — gom số liệu tổng hợp hoặc đã ẩn danh về kho phân tích.",
          why: "Chạy query phân tích xuyên vùng trên DB giao dịch vừa chậm vừa có thể đưa dữ liệu cá nhân ra khỏi vùng.",
        },
        {
          t: "**Rehoming là dời dữ liệu** — user chuyển nước thì dòng của họ phải chuyển replica.",
          why: "CockroachDB có auto-rehoming: bật lên thì `UPDATE` hoặc `UPSERT` đặt home region thành region của gateway ghi (https://docs.cockroachlabs.com/docs/stable/table-localities). Không hợp với dữ liệu cần residency cố định.",
        },
        {
          t: "**Residency phải tính cả bản phụ** — index, log, backup, metadata có thể chứa dữ liệu ra khỏi vùng.",
          why: "CockroachDB nêu cột được index có thể lộ ra meta range và system table, log có rò rỉ xuyên vùng, và các bước của họ là \"cần nhưng chưa đủ\" (https://docs.cockroachlabs.com/docs/stable/data-domiciling).",
        },
        {
          t: "**Residency và region survival** — đặt replica ở nhiều region trong cùng vùng pháp lý.",
          why: "Super region của CockroachDB buộc mọi replica của bảng regional chỉ nằm trong các region thành viên, và vẫn hỗ trợ region survival khi super region có ít nhất 3 region (https://docs.cockroachlabs.com/docs/stable/data-domiciling).",
        },
        {
          t: "**Residency khác transfer** — đặt DB ở EU chưa đủ nếu nơi khác vẫn truy cập dữ liệu đó.",
          why: "Chương V GDPR đặt điều kiện cho việc chuyển dữ liệu cá nhân sang nước thứ ba hoặc tổ chức quốc tế (https://gdpr-info.eu/chapter-5/). EDPB coi processor ở nước thứ ba truy cập từ xa dữ liệu lưu ở EU, kể cả để hỗ trợ, là transfer (https://edpb.europa.eu/system/files/2023-02/edpb_guidelines_05-2021_interplay_between_the_application_of_art3-chapter_v_of_the_gdpr_v2_en_0.pdf). Xem Privacy Engineering & GDPR.",
        },
        {
          t: "**Sản phẩm hỗ trợ sẵn** — CockroachDB `REGIONAL BY ROW`, Spanner geo-partitioning theo placement key.",
          why: "Spanner geo-partitioning đang ở Preview, chỉ cho Enterprise Plus, tối đa 20 instance partition mỗi instance, và cam kết data residency ở mức placement (https://docs.cloud.google.com/spanner/docs/geo-partitioning).",
        },
      ],
    },
  ],
  tips: [
    "Bài có user toàn cầu thì nói rõ dữ liệu nào có home region, dữ liệu nào replicate mọi nơi, query nào xuyên vùng.",
  ],
  cards: [
    ["Geo-partitioning khác replicate toàn cầu thế nào?", "Geo-partitioning đặt mỗi bản ghi ở một home region nên ghi nhanh tại đó. Replicate toàn cầu đọc nhanh mọi nơi nhưng ghi chậm."],
    ["User EU ghi vào DB, request tới region Mỹ thì sao?", "Gateway chuyển về home region EU; ghi vẫn chạy consensus ở EU, chỉ thêm một chặng chuyển tiếp."],
    ["Đặt DB ở EU đã đủ data residency chưa?", "Chưa: index, log, backup, metadata và truy cập từ xa đều có thể đưa dữ liệu ra ngoài vùng."],
  ],
});
