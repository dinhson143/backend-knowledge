BK.topic({
  id: "dimensional-modeling",
  track: "sd",
  section: "sd-tech",
  title: "Star schema & Dimensional Modeling",
  goal: "Thiết kế bảng fact, dimension và xử lý dimension đổi theo thời gian (SCD)",
  needs: ["olap-columnar", "data-modeling"],
  tldr: {
    t: "**Dimensional modeling** chia dữ liệu analytics thành bảng **fact** (mỗi dòng một sự kiện, có cột số để cộng) và **dimension** (ngữ cảnh để lọc, nhóm), nối thành hình sao.",
    why: "Gần như mọi câu hỏi BI có cùng dạng: lọc và nhóm theo vài thuộc tính mô tả, rồi tổng hợp một cột số. Star schema đặt đúng hai vai đó vào hai loại bảng, nên query chỉ cần một tầng JOIN từ fact ra từng dimension (https://learn.microsoft.com/en-us/power-bi/guidance/star-schema).",
  },
  diagrams: [
    {
      src: "content/svg/dimensional-modeling-star-scd2.svg",
      caption: "Star schema bán hàng và một lần nạp SCD type 2: nhân viên đổi vùng sinh phiên bản mới, đơn cũ vẫn giữ khoá của phiên bản cũ.",
      source: "https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-load-tables",
    },
  ],
  story: {
    problem: "Analyst JOIN mười bảng chuẩn hoá của OLTP để tính doanh thu theo vùng; nhân viên đổi vùng làm số năm ngoái đổi theo.",
    idea: "Một bảng fact bán hàng ở giữa, mỗi dimension một bảng phẳng, và lưu phiên bản mới khi thuộc tính quan trọng đổi.",
    tradeoff: "Cần ETL dựng khoá thay thế và phiên bản; dimension phẳng lặp dữ liệu; nhiều phiên bản làm analyst khó đọc.",
  },
  table: {
    head: ["", "Bảng fact", "Bảng dimension"],
    rows: [
      {
        cells: ["Lưu gì", "Sự kiện hoặc phép đo: dòng đơn hàng, tồn kho cuối ngày.", "Thực thể mô tả: sản phẩm, khách, cửa hàng, ngày."],
        why: "Dimension trả lời \"ai, cái gì, ở đâu, khi nào\"; fact trả lời \"bao nhiêu\". Một bảng trộn cả hai vai thì vừa to vừa khó lọc, nên Microsoft khuyên mỗi bảng chỉ giữ một vai (https://learn.microsoft.com/en-us/power-bi/guidance/star-schema).",
      },
      ["Cột chính", "Khoá tới từng dimension và các measure dạng số.", "Một khoá thay thế và nhiều thuộc tính dạng chữ."],
      {
        cells: ["Kích thước", "Hẹp nhưng rất nhiều dòng, có thể tới hàng tỷ.", "Ít dòng hơn nhiều, nhưng có thể rộng hàng trăm cột."],
        why: "Fact lớn dần theo thời gian vì mỗi sự kiện thêm một dòng; dimension chỉ thêm dòng khi có thực thể mới hoặc phiên bản mới (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables).",
      },
      ["Vai trong query", "Bị tổng hợp: `SUM`, `COUNT`, `AVG`.", "Dùng để lọc và nhóm: `WHERE`, `GROUP BY`."],
      {
        cells: ["Chuẩn hoá", "Chỉ giữ khoá, không chép thuộc tính mô tả.", "Thường denormalize: phẳng cả cây danh mục vào một bảng."],
        why: "Dimension nhỏ so với fact, nên lặp `category` trên mỗi dòng sản phẩm tốn ít mà bỏ được một tầng JOIN. Đây là cách áp lựa chọn denormalize của Data modeling vào kho analytics.",
      },
    ],
  },
  sections: [
    {
      title: "Thiết kế bốn bước",
      intro: "Kimball chốt bốn quyết định theo thứ tự; bước sau dựa vào bước trước, nhất là grain.",
      flow: true,
      points: [
        {
          t: "**Chọn business process** — một quy trình nghiệp vụ sinh sự kiện, như đặt hàng hay nhập kho.",
          why: "Mỗi quy trình thường thành một bảng fact riêng, nên chọn theo quy trình chứ không theo phòng ban hay theo bảng nguồn (https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/four-4-step-design-process/).",
        },
        {
          t: "**Khai báo grain** — nói rõ một dòng fact là gì, ví dụ một dòng sản phẩm trong một đơn.",
          why: "Grain (độ mịn) quyết định dimension nào gắn được và measure nào hợp lệ. Lưu ở grain mịn nhất thì cuộn lên được; lưu sẵn theo tháng thì không tách ngược ra ngày được (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables). Trộn hai grain trong một bảng làm `SUM` đếm trùng.",
        },
        {
          t: "**Chọn dimension** — mọi thuộc tính mô tả đúng một dòng ở grain đã chọn.",
          why: "Mẹo của Microsoft: nghe chữ \"theo\" trong yêu cầu. \"Doanh thu theo nhân viên, theo tháng, theo danh mục\" nghĩa là cần dimension nhân viên, ngày và sản phẩm (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
        },
        {
          t: "**Chọn fact** — các con số mà quy trình đo được ở grain đó, như số lượng và thành tiền.",
          why: "Số không thuộc grain, như chỉ tiêu theo quý, phải vào bảng fact khác có grain quý. Ép nó vào fact theo dòng đơn thì phải chia nhỏ một con số không có thật.",
        },
      ],
    },
    {
      title: "Loại bảng fact",
      table: {
        head: ["Loại", "Một dòng là", "Ví dụ"],
        rows: [
          {
            cells: ["Transaction", "Một sự kiện, ghi xong không sửa trừ khi sửa lỗi.", "Mỗi dòng sản phẩm trong đơn bán."],
            why: "Loại phổ biến nhất, thường ở grain mịn nhất và measure cộng được theo mọi dimension (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables).",
          },
          {
            cells: ["Periodic snapshot", "Trạng thái chụp theo chu kỳ cố định.", "Tồn kho cuối ngày của mỗi sản phẩm."],
            why: "Dùng khi phân tích chỉ cần xu hướng: một ngày có thể có hàng triệu lần xuất nhập, nhưng câu hỏi chỉ là tồn cuối ngày. Measure ở đây là semi-additive.",
          },
          {
            cells: ["Accumulating snapshot", "Một quy trình có mốc, dòng được cập nhật khi qua từng mốc.", "Đơn hàng: đặt, đóng gói, giao, nhận."],
            why: "Bảng có nhiều khoá ngày, mỗi khoá một mốc; mốc chưa tới thì trỏ vào dòng N/A. Measure thường là thời gian giữa các mốc, cho thấy quy trình nghẽn ở đâu.",
          },
          {
            cells: ["Factless", "Chỉ có khoá dimension, không có measure.", "Sinh viên dự một buổi học."],
            why: "Đếm số dòng chính là phép đo. Microsoft cũng dùng bảng này làm bridge table cho quan hệ nhiều-nhiều giữa hai dimension (https://learn.microsoft.com/en-us/power-bi/guidance/star-schema).",
          },
        ],
      },
      points: [
        {
          t: "**Measure không luôn cộng được** — số dư tồn kho cộng theo sản phẩm được, nhưng cộng theo ngày thì sai.",
          why: "Additive cộng theo mọi dimension (số lượng bán); semi-additive chỉ cộng theo một số dimension (số dư, doanh thu nhiều tiền tệ); non-additive không cộng được (đơn giá, tỷ lệ). Tỷ lệ nên lưu tử số và mẫu số rồi chia lúc query (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables).",
        },
      ],
    },
    {
      title: "Thiết kế dimension",
      points: [
        {
          t: "**Surrogate key** — khoá số nguyên do kho tự sinh, khác business key của hệ nguồn.",
          why: "Khoá thay thế tách kho khỏi thay đổi ở nguồn, gộp được nhiều nguồn trùng ID, và là điều kiện để giữ nhiều phiên bản của cùng một nhân viên. Số nguyên nhỏ cũng làm fact hẹp hơn (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
        },
        {
          t: "**Dimension ngày** — một dòng mỗi ngày, khoá dạng `YYYYMMDD`, kèm năm, quý, tuần, ngày lễ.",
          why: "Hệ nguồn hiếm khi có bảng lịch, nên kho tự sinh. Đây là ngoại lệ duy nhất mà khoá mang nghĩa: số `20260701` vừa sắp đúng thứ tự vừa đọc được (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
        },
        {
          t: "**Conformed dimension** — một dimension dùng chung cho nhiều bảng fact, như ngày và sản phẩm.",
          why: "Fact bán hàng và fact tồn kho cùng trỏ tới một bảng sản phẩm thì so sánh chéo được: \"bán bao nhiêu so với tồn bao nhiêu\" khớp đúng một định nghĩa sản phẩm.",
        },
        {
          t: "**Role-playing** — một dimension được fact trỏ tới nhiều lần với vai khác nhau.",
          why: "Fact bán có ngày đặt, ngày giao, ngày nhận; chỉ có một bảng ngày, vai được chọn bằng cột khoá dùng để JOIN.",
        },
        {
          t: "**Degenerate và junk** — số đơn hàng để thẳng trong fact; nhiều cờ ít giá trị gộp thành một dimension.",
          why: "Số đơn không có thuộc tính nào khác nên tạo bảng riêng chỉ tốn chỗ. Junk dimension là tích Descartes của các cờ như trạng thái đơn và trạng thái giao, giúp fact bớt nhiều cột khoá nhỏ (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
        },
        {
          t: "**Star hay snowflake** — mặc định để dimension phẳng; chỉ tách thành nhiều bảng chuẩn hoá khi có lý do.",
          why: "Snowflake chuẩn hoá cây sản phẩm thành ba bảng sản phẩm, nhóm con, nhóm, nên query đi chuỗi JOIN dài hơn. Microsoft chỉ khuyên dùng khi dimension rất lớn, khi có fact ở grain nhóm, hoặc khi cần lịch sử ở cấp nhóm.",
        },
      ],
    },
    {
      title: "Slowly Changing Dimension (SCD)",
      intro: "Thuộc tính dimension đổi chậm và không theo lịch, như vùng của nhân viên. Mỗi cột chọn một cách xử lý.",
      table: {
        head: ["Kiểu", "Khi giá trị đổi", "Báo cáo quá khứ", "Dùng cho"],
        rows: [
          {
            cells: ["Type 0", "Giữ nguyên giá trị ban đầu.", "Luôn theo giá trị gốc.", "Điểm tín dụng ban đầu, cột của dimension ngày."],
            why: "Kimball dùng Type 0 cho thuộc tính mang nghĩa \"gốc\", như điểm tín dụng ban đầu hay khoá bền (durable key). Phần lớn cột của dimension ngày cũng vậy, vì thứ trong tuần của một ngày không bao giờ đổi (https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/type-0/).",
          },
          {
            cells: ["Type 1", "Ghi đè dòng hiện có.", "Viết lại theo giá trị mới.", "Email, số điện thoại, sửa lỗi gõ."],
            why: "Không giữ lịch sử, nên doanh thu cũ của nhân viên đổi vùng sẽ cộng sang vùng mới như thể họ luôn ở đó. Microsoft khuyên dùng Type 1 cho đa số thuộc tính (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
          },
          {
            cells: ["Type 2", "Đóng dòng cũ, thêm dòng mới với surrogate key mới.", "Đúng như lúc sự kiện xảy ra.", "Vùng bán, hạng khách, giá niêm yết."],
            why: "Cần ít nhất ba cột thêm: ngày bắt đầu, ngày kết thúc và cờ dòng hiện tại (https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/type-2/). Grain của fact lúc này là phiên bản nhân viên, không còn là nhân viên.",
          },
          {
            cells: ["Type 3", "Thêm cột giữ giá trị trước đó.", "Chỉ so được giá trị hiện tại với giá trị liền trước.", "Đổi vùng một lần theo kế hoạch."],
            why: "Chỉ giữ lịch sử giới hạn và khó dùng trong semantic model, nên ít gặp; Microsoft gợi ý cân nhắc Type 2 trước.",
          },
        ],
      },
      points: [
        {
          t: "**Đổi liên tục thì vào fact** — giá cổ phiếu hay giá bán theo giờ nên làm measure trong fact, không làm SCD.",
          why: "Type 2 cho thuộc tính đổi nhiều lần mỗi ngày làm dimension phình theo số lần đổi. Đưa giá trị vào fact thì mỗi sự kiện tự mang giá trị đúng lúc nó xảy ra (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables).",
        },
        {
          t: "**Snapshot bỏ sót bước giữa** — chụp bảng định kỳ chỉ thấy trạng thái lúc chạy; đổi hai lần giữa hai lần chạy thì mất lần đầu.",
          why: "dbt snapshot cài Type 2 bằng `dbt_valid_from` và `dbt_valid_to`, nhưng docs ghi rõ nó chỉ ghi trạng thái thấy được ở lần chạy kế tiếp (https://docs.getdbt.com/docs/build/snapshots). Cần mọi thay đổi thì đọc từ CDC thay vì chụp bảng.",
        },
      ],
    },
    {
      title: "Một lần nạp với SCD type 2",
      intro: "Dimension phải nạp xong trước fact, vì fact cần tra surrogate key của đúng phiên bản. Năm bước khớp với sơ đồ.",
      flow: true,
      points: [
        {
          t: "**So business key** — đưa dữ liệu nguồn vào staging, JOIN với dimension theo `emp_id` để tìm dòng mới và dòng đổi.",
          why: "Staging giảm tải cho hệ nguồn và cho phép chạy lại ETL mà không kéo lại dữ liệu. Dòng chưa có thì insert; dòng có mà thuộc tính Type 1 đổi thì update tại chỗ (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-load-tables).",
        },
        {
          t: "**Đóng phiên bản cũ** — đặt `valid_to` bằng ngày xử lý và `is_current = false` cho dòng đang hiện hành.",
          why: "Dòng cũ không bị xoá, nên mọi fact đang trỏ vào surrogate key `101` vẫn thấy vùng Bắc. Nguồn không lưu lịch sử thì ETL phải chạy đều để ngày hiệu lực sát ngày đổi thật.",
        },
        {
          t: "**Thêm phiên bản mới** — insert dòng với surrogate key mới, `valid_from` bằng `valid_to` của dòng cũ, `is_current = true`.",
          why: "Hai khoảng nối liền nhau dạng [from, to) nên mỗi ngày thuộc đúng một phiên bản. Dòng hiện hành đặt `valid_to` là `9999-12-31` để query khoảng ngày không phải xử lý NULL.",
        },
        {
          t: "**Nạp fact, tra surrogate key** — mỗi đơn mới lấy khoá của phiên bản hiện hành; nạp lại lịch sử thì tra theo ngày đơn.",
          why: "Đơn tháng 3 trỏ `101`, đơn tháng 8 trỏ `205`. Không tìm thấy khoá thì vẫn insert fact với dòng Unknown (khoá `-1`), hoặc tạo inferred member chỉ có business key rồi bổ sung sau (https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-load-tables).",
        },
        {
          t: "**Query theo phiên bản** — JOIN fact với dimension qua surrogate key rồi nhóm theo vùng.",
          why: "Doanh thu tháng 3 vẫn tính cho Bắc vì fact giữ khoá cũ. Muốn gom mọi phiên bản của một người thì nhóm theo `emp_id`; muốn quy hết về vùng hiện tại thì JOIN thêm dòng `is_current`.",
        },
      ],
    },
    {
      title: "Khi nào không dùng star schema",
      points: [
        {
          t: "**OLTP** — luồng giao dịch cần chuẩn hoá để ghi một chỗ; star schema chỉ dành cho đọc analytics.",
          why: "Star schema lặp thuộc tính trong dimension và nạp theo lô, nên không giữ được ràng buộc ghi từng dòng như lược đồ chuẩn hoá của Data modeling.",
        },
        {
          t: "**Bảng rộng hoặc nested** — kho cột như BigQuery có thể gộp quan hệ cha con vào một bảng bằng `STRUCT` và `ARRAY`.",
          why: "BigQuery khuyên denormalize bằng nested và repeated field khi dữ liệu có quan hệ phân cấp và luôn được đọc cùng nhau. Cùng trang đó cũng nói star schema vốn đã tối ưu cho analytics, nên làm phẳng thêm có thể không nhanh hơn bao nhiêu (https://docs.cloud.google.com/bigquery/docs/best-practices-performance-nested).",
        },
        {
          t: "**Dữ liệu ít, ít người dùng** — vài bảng và một dashboard thì view trên bản sao đọc là đủ.",
          why: "Lợi ích của star schema là định nghĩa dùng chung cho nhiều nhóm và nhiều bảng fact. Với một báo cáo duy nhất, chi phí dựng và vận hành ETL, surrogate key, SCD lớn hơn lợi ích.",
        },
      ],
    },
  ],
  tips: [
    "Câu đầu tiên khi được hỏi thiết kế kho analytics: \"Grain của bảng fact là một dòng gì?\" rồi mới kể dimension.",
    "Nhắc SCD type 2 khi báo cáo phải đúng theo quá khứ, và nói rõ fact trỏ surrogate key chứ không trỏ business key.",
  ],
  cards: [
    [
      "Vì sao fact trỏ surrogate key thay vì `emp_id` của nguồn?",
      "Một `emp_id` có nhiều phiên bản trong SCD type 2; chỉ surrogate key chỉ đúng phiên bản lúc sự kiện xảy ra.",
    ],
    [
      "Tồn kho cuối ngày cộng theo 30 ngày có đúng không?",
      "Không. Đó là measure semi-additive: cộng theo sản phẩm được, theo thời gian thì lấy trung bình hoặc giá trị cuối kỳ.",
    ],
    [
      "Nhân viên đổi vùng, dùng SCD type 1 thì báo cáo năm ngoái ra sao?",
      "Doanh thu cũ của họ chuyển hết sang vùng mới, vì dòng dimension bị ghi đè.",
    ],
  ],
});
