BK.topic({
  id: "data-product-design",
  track: "sd",
  section: "sd-tech",
  title: "Data Product: tiêu chí dùng được",
  goal: "Thiết kế một data product có owner, địa chỉ, schema ổn định, SLO và quyền truy cập",
  needs: ["data-quality-contracts", "data-lineage-catalog", "schema-evolution-compat"],
  tldr: {
    t: "**Data product** là dataset một domain phát hành cho team khác, kèm code, metadata, owner và **SLO**. Thiết kế ngược từ use case, rồi kiểm tám tiêu chí dùng được trước khi phát hành.",
    why: "Trong Data Mesh, một data product gồm ba phần: code (pipeline, API phục vụ dữ liệu và metadata, code áp quyền truy cập), dữ liệu cùng metadata, và hạ tầng để chạy (https://martinfowler.com/articles/data-mesh-principles.html). SLO (service level objective) là mục tiêu đo được, ví dụ dữ liệu trễ tối đa bao lâu. Thiếu owner và SLO thì bảng chỉ là file nằm trong lake, không ai chịu trách nhiệm khi nó sai.",
  },
  story: {
    problem: "Lake có hàng nghìn bảng nhưng analyst không biết bảng nào đúng, ai sửa, còn cập nhật không; họ tự làm sạch lại từ đầu.",
    idea: "Domain nguồn phát hành dữ liệu như một sản phẩm: có tên ổn định, owner, mô tả, SLO công khai và quyền truy cập rõ.",
    tradeoff: "Domain phải nuôi thêm vai trò và pipeline lâu dài; tổ chức nhỏ với một team data thì chi phí này thường không đáng.",
  },
  diagrams: [
    {
      src: "content/svg/data-product-design-backwards.svg",
      caption: "Thiết kế data product Customer Lifetime Value ngược từ use case: viết mô tả một câu, lần ra các nguồn, gán owner, đặt SLO, rồi chỉ mở một output port.",
      source: "https://martinfowler.com/articles/designing-data-products.html",
    },
  ],
  sections: [
    {
      title: "Thiết kế ngược từ use case",
      intro: "Bảy bước theo bài của Kiran Prakash (Thoughtworks). Bắt đầu từ người dùng thật, không bắt đầu từ bảng đang có trong database.",
      flow: true,
      points: [
        {
          t: "**Chọn một use case thật** — ngồi với người dùng và domain expert, nêu quyết định họ cần đưa ra.",
          why: "Ví dụ trong bài: người quản lý quan hệ khách hàng của một hãng bán lẻ thời trang cần biết khách nào giá trị cao, khách nào thấp. Từ đó đề xuất data product Customer Lifetime Value (CLV) chấm điểm từng khách (https://martinfowler.com/articles/designing-data-products.html). Bắt đầu từ bảng có sẵn thì dễ phát hành thứ không ai cần.",
        },
        {
          t: "**Viết mô tả một câu** — data product phải là một khái niệm trọn vẹn, có giá trị khi đứng một mình.",
          why: "Bài đề xuất viết \"mô tả công việc\" cho mỗi data product; cần hơn một hai câu đơn giản thì nó chưa được định nghĩa rõ. Ví dụ Returns: danh sách các lần trả hàng do khách khởi tạo. Bảng chỉ để nối id giữa hai hệ thống không qua được phép thử này vì không ai dùng nó một mình.",
        },
        {
          t: "**Lần ngược ra nguồn** — liệt kê các data product đầu vào, rồi hệ thống gốc phát ra chúng.",
          why: "CLV cần ba nguồn: Customer-Marketing 360, Historical Purchases và Returns; mỗi nguồn lại lần về system of record (hệ thống ghi dữ liệu gốc) của nó. Bước này lộ ra data product nào đã có để dùng lại, cái nào phải làm mới.",
        },
        {
          t: "**Chồng thêm use case** — dùng lại data product sẵn có, chỉ tạo mới khi thiếu; dừng ở khoảng năm use case.",
          why: "Use case thứ hai (gợi ý upsell, cross-sell) dùng lại các nguồn cũ, thêm Product Recommendations và Products, và mở rộng Customer-Marketing 360 với giới tính. Tác giả thấy quá khoảng năm use case thì giá trị thêm giảm dần (https://martinfowler.com/articles/designing-data-products.html).",
        },
        {
          t: "**Gán đúng một domain owner** — chọn domain giữ hệ thống nguồn, cần sản phẩm nhất, hoặc làm được nó.",
          why: "Nguyên tắc của bài: không data product nào có hai domain cùng sở hữu, vì khi dữ liệu sai hai bên sẽ đẩy trách nhiệm cho nhau. Ranh giới domain lấy từ bounded context của DDD hoặc Event Storming. Giai đoạn đầu một team có thể làm hết rồi tách theo domain sau.",
        },
        {
          t: "**Đặt SLO, đo bằng SLI** — SLO quyết định kiến trúc, ví dụ pipeline batch hay real-time.",
          why: "SLI (service level indicator) là con số đo thật, ví dụ độ trễ từ lúc sự kiện xảy ra tới lúc đọc được. Platform đo SLI và công bố lên dashboard hoặc catalog. SLO của data product nguồn thường suy ra từ SLO của data product phía người dùng (https://martinfowler.com/articles/designing-data-products.html).",
        },
        {
          t: "**Chỉ mở một dataset** — bảng trung gian là chi tiết nội bộ; SLO và tương thích chỉ áp cho dataset mở ra.",
          why: "Bài so bảng trung gian với private method của một class: đổi thoải mái vì không ai ngoài domain đọc. Với dữ liệu có cấu trúc, phần mở ra thường là một bảng denormalize; dữ liệu bán cấu trúc thường là một dataset. Cách đổi dataset đó mà không làm vỡ người đọc: xem Tương thích schema & dataflow.",
        },
      ],
    },
    {
      title: "Tám tiêu chí dùng được",
      intro: "Mỗi tiêu chí trả lời một câu hỏi người dùng gặp theo thứ tự: tìm, hiểu, tin, rồi lấy dữ liệu.",
      table: {
        head: ["Tiêu chí", "Người dùng hỏi", "Data product phải có"],
        rows: [
          {
            cells: ["Discoverable", "Có dữ liệu nào phục vụ việc của tôi?", "Mục trong catalog: owner, nguồn gốc, mẫu dữ liệu, chỉ số chất lượng."],
            why: "Trong Data Mesh, chính data product tự đăng metadata lên catalog lúc build, deploy và chạy, thay vì team trung tâm điền tay sau khi dữ liệu đã có (https://martinfowler.com/articles/data-monolith-to-mesh.html). Cách thu metadata tự động: xem Data Lineage & Catalog: OpenLineage.",
          },
          {
            cells: ["Addressable", "Lấy dữ liệu ở địa chỉ nào, mai có đổi không?", "Một địa chỉ duy nhất, lâu dài, theo quy ước chung toàn công ty."],
            why: "Địa chỉ phải đứng yên khi schema đổi, khi có partition thời gian mới hay thêm định dạng mới. Có quy ước chung thì code tìm và đọc mọi data product theo cùng một cách (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
          {
            cells: ["Understandable", "Mỗi dòng, mỗi cột nghĩa là gì?", "Mô tả nghĩa, schema, dữ liệu mẫu và code đọc mẫu."],
            why: "Người dùng phải tự hiểu mà không cần hỏi owner; schema chỉ là điểm bắt đầu. Notebook chạy được, vừa có chữ vừa có code đọc dữ liệu, giúp hiểu nhanh hơn trang tài liệu tĩnh.",
          },
          {
            cells: ["Trustworthy", "Dữ liệu có đúng và đủ mới không?", "SLO công khai, kiểm tra tự động lúc tạo, lineage đi kèm."],
            why: "Owner cam kết mức đúng và mức trễ bằng SLO, rồi làm sạch, kiểm tra toàn vẹn ngay khi tạo dữ liệu (https://martinfowler.com/articles/data-monolith-to-mesh.html). Cách viết check và contract: xem Data Quality & Data Contract.",
          },
          {
            cells: ["Natively accessible", "Tôi đọc bằng công cụ quen thuộc được không?", "Nhiều output port: bảng SQL, file Parquet, Kafka topic tuỳ người dùng."],
            why: "Analyst muốn chạy SQL, data scientist muốn đọc file hoặc stream. Cùng một khái niệm có thể phục vụ qua nhiều định dạng như Kafka topic, CSV hay Parquet trên S3 (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
          {
            cells: ["Interoperable", "Nối với dữ liệu domain khác bằng khoá nào?", "Kiểu dữ liệu chung, id toàn cục cho thực thể chung, trường thời gian chuẩn."],
            why: "Một thực thể như khách hàng xuất hiện ở nhiều domain với id khác nhau (polyseme). Không thống nhất cách định danh và quy ước thời gian thì không join được giữa các domain (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
          {
            cells: ["Secure", "Tôi được xem gì, cột nào bị che?", "Policy truy cập viết thành code, áp tại chính data product mỗi lần đọc."],
            why: "Policy định nghĩa tập trung nhưng được thực thi ở từng data product, chi tiết tới từng dataset (https://martinfowler.com/articles/data-monolith-to-mesh.html). Viết policy thành code thì có version, test và triển khai như code khác.",
          },
          {
            cells: ["Valuable on its own", "Dataset này một mình có trả lời được câu hỏi nào không?", "Một khái niệm nghiệp vụ trọn vẹn, không chỉ là bảng nối."],
            why: "Bảng ánh xạ id giữa hai hệ thống chỉ có nghĩa khi join với bảng khác, nên không nên là data product riêng. Đây cũng là phép thử ở bước viết mô tả một câu (https://martinfowler.com/articles/designing-data-products.html).",
          },
        ],
      },
    },
    {
      title: "SLO thường gặp của data product",
      intro: "Con số ở cột ví dụ là minh hoạ tự đặt, không lấy từ chuẩn nào; mỗi data product chọn ngưỡng theo nhu cầu của người dùng phía sau.",
      table: {
        head: ["SLO", "Đo gì", "Ví dụ"],
        rows: [
          {
            cells: ["Timeliness", "Khoảng trễ từ lúc sự kiện xảy ra tới lúc người dùng đọc được.", "Play event đọc được trong 5 phút."],
            why: "Cùng luồng play event có thể có hai data product: bản gần real-time chấp nhận thiếu hoặc trùng nhiều hơn, bản chậm hơn nhưng chính xác hơn (https://martinfowler.com/articles/data-monolith-to-mesh.html). Người dùng chọn bản hợp với việc của họ.",
          },
          {
            cells: ["Tần suất cập nhật", "Bao lâu thì thay đổi mới được đưa vào dataset.", "Bảng doanh thu cập nhật mỗi giờ."],
            why: "Tần suất và độ trễ là hai con số khác nhau: cập nhật mỗi giờ nhưng mỗi lần chạy mất 3 giờ thì dữ liệu vẫn trễ 3 giờ.",
          },
          {
            cells: ["Completeness", "Tỉ lệ bản ghi hoặc trường bắt buộc có mặt.", "Ít nhất 99,5% đơn hàng có `customer_id`."],
            why: "Đếm dòng và đo tỉ lệ null là hai cách đo phổ biến; cách đặt ngưỡng nằm ở Data Quality & Data Contract.",
          },
          {
            cells: ["Accuracy", "Mức khớp với sự thật nghiệp vụ, kể cả sau khi số liệu được sửa.", "Doanh thu ngày lệch sổ kế toán dưới 0,1%."],
            why: "Dữ liệu tổng hợp có thể được sửa sau, ví dụ khi đơn bị hoàn. Ghi rõ dữ liệu ổn định sau bao lâu để người dùng biết khi nào được dùng số cho báo cáo chính thức.",
          },
          {
            cells: ["Availability", "Output port trả lời được trong bao nhiêu phần trăm thời gian.", "Bảng SQL đọc được 99,9% thời gian."],
            why: "Dữ liệu đúng mà port hay sập thì job downstream vẫn hỏng. Đo bằng SLI như tỉ lệ query thành công, giống SLO của một API.",
          },
        ],
      },
    },
    {
      title: "Mô tả data product bằng ODPS",
      intro: "Open Data Product Standard là chuẩn YAML mô tả một data product, đi cặp với ODCS dùng cho data contract.",
      table: {
        head: ["Phần", "Ghi gì"],
        rows: [
          {
            cells: ["Output ports", "Bắt buộc, ít nhất một; mỗi port trỏ tới một data contract."],
            why: "Spec viết rõ: data product không có output thì vô dụng. `version` của output port lấy theo version của data contract gắn với nó; `inputContracts` ghi các contract mà port phụ thuộc (https://bitol-io.github.io/open-data-product-standard/latest/product-information/).",
          },
          {
            cells: ["Input ports", "Tuỳ chọn; các contract đầu vào mà data product đọc."],
            why: "Khoá của một input port là cặp `name` và `version`, nên đọc hai version của cùng nguồn là hai port riêng (https://bitol-io.github.io/open-data-product-standard/latest/product-information/).",
          },
          {
            cells: ["Team, support", "Thành viên cùng vai trò như owner, và kênh hỗ trợ người dùng."],
            why: "Mỗi thành viên có `username` và `role`, ví dụ owner hoặc data steward, cùng ngày vào, ngày rời và người thay thế (https://bitol-io.github.io/open-data-product-standard/latest/team/). ODPS giấy phép Apache 2.0, bản hiện hành v1.1.0 (https://bitol-io.github.io/open-data-product-standard/latest/home/).",
          },
          {
            cells: ["Management ports", "Cổng quản lý data product: tìm kiếm, quan sát, điều khiển."],
            why: "Trường `content` nhận `discoverability`, `observability` hoặc `control`; `type` là `rest` (mặc định) hoặc `topic`, ví dụ một Kafka topic báo thay đổi (https://bitol-io.github.io/open-data-product-standard/latest/management-ports/). Catalog và dashboard SLO đọc metadata qua các cổng này.",
          },
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Đo bằng mức dùng**: số người dùng, thời gian từ lúc tìm tới lúc dùng được, mức hài lòng; không đo bằng số bảng.",
          why: "Data product owner đặt KPI theo người dùng, ví dụ lead time để người dùng tìm và dùng được dữ liệu, và mức hài lòng qua net promoter score (https://martinfowler.com/articles/data-mesh-principles.html). Đếm số bảng hay số terabyte trong lake chỉ cho con số đẹp, không nói dữ liệu có giúp ai.",
        },
        {
          t: "**Owner là một vai trò trong domain**, chịu trách nhiệm vòng đời: khi nào đổi, sửa, ngừng dataset và schema.",
          why: "Owner nắm roadmap, theo dõi mức hài lòng, cân bằng nhu cầu trái nhau của người dùng (https://martinfowler.com/articles/data-monolith-to-mesh.html). Cạnh owner có data product developer xây và vận hành pipeline.",
        },
        {
          t: "**Nguồn ghi sát sự thật**: giữ sự kiện chi tiết, đừng chỉ giữ số đã tổng hợp.",
          why: "Owner chỉ biết use case của hôm nay. Giữ sự kiện ở mức chi tiết cao thì sau này vẫn tính được góc nhìn mới; chỉ giữ số tổng hợp thì mất thông tin không lấy lại được.",
        },
        {
          t: "**Không đọc thẳng database service**: domain phát hành dữ liệu qua port có contract.",
          why: "Đây là suy luận từ cách microservice giấu dữ liệu: dữ liệu nằm bên trong từng service và chỉ được truy cập qua API của nó (https://martinfowler.com/articles/data-mesh-principles.html). Nếu người dùng đọc thẳng bảng nội bộ, service không còn đổi được schema của chính mình, vì mọi thay đổi làm vỡ người đọc. Phát hành qua sự kiện hoặc bảng riêng có contract thì bảng nội bộ được tự do đổi.",
        },
        {
          t: "**Không cần khi tổ chức nhỏ**: một team data, ít nguồn, ít người dùng thì một warehouse có catalog là đủ.",
          why: "Đây là nhận định rút từ chi phí, không phải quy tắc của Data Mesh. Data product đòi mỗi domain có người, pipeline, SLO và platform tự phục vụ. Chi phí này chỉ đáng khi nút thắt thật sự là team data trung tâm không theo kịp số domain và số use case. Ngay cả khi làm, bài của Thoughtworks cũng khuyên bắt đầu bằng một team nhỏ làm mọi data product cho use case, vì tách cho nhiều team quá sớm làm tăng chi phí phối hợp (https://martinfowler.com/articles/designing-data-products.html).",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi thiết kế data product, bắt đầu bằng use case và người dùng, rồi mới tới nguồn, owner, SLO và output port.",
    "Nêu tám tiêu chí theo hành trình người dùng: tìm, có địa chỉ, hiểu, tin, đọc được, nối được, an toàn, có giá trị.",
  ],
  cards: [
    ["Data product khác một bảng trong data lake ở điểm nào?", "Có owner trong domain, địa chỉ ổn định, mô tả, SLO công khai, quyền truy cập và output port có contract; bảng trong lake thường không ai chịu trách nhiệm."],
    ["Hai domain cùng muốn sở hữu một data product. Xử lý thế nào?", "Chọn đúng một owner: domain giữ hệ thống nguồn, cần nó nhất, hoặc làm được nó. Hai owner thì khi dữ liệu sai sẽ đẩy trách nhiệm cho nhau."],
    ["Pipeline của data product có mười bảng trung gian. Bảng nào cần giữ tương thích?", "Chỉ dataset mở qua output port. Bảng trung gian là chi tiết nội bộ, như private method, đổi tự do."],
  ],
});
