BK.topic({
  id: "reverse-etl-data-sharing",
  track: "sd",
  section: "sd-tech",
  title: "Reverse ETL & chia sẻ dữ liệu",
  goal: "Đưa kết quả từ warehouse về app/SaaS và chia sẻ dữ liệu cho bên ngoài không cần chép",
  needs: ["data-pipelines", "olap-columnar", "outbox-cdc"],
  tldr: {
    t: "**Reverse ETL** chép kết quả đã tính trong warehouse ngược về app nghiệp vụ như CRM. **Data sharing** cho bên khác query thẳng bảng của bạn, không chép, chỉ đọc.",
    why: "Kết quả nằm trong warehouse thì chỉ analyst thấy; người bán hàng làm việc trong CRM. Còn gửi file cho đối tác thì mỗi bên giữ một bản lệch nhau và không thu hồi được.",
  },
  story: {
    problem: "Model chấm điểm lead nằm trong warehouse, nhưng đội sales chỉ mở CRM nên không ai dùng điểm đó.",
    idea: "Sync bảng điểm vào một field của CRM sau mỗi lần model chạy, chỉ gửi những lead đổi điểm.",
    tradeoff: "Thêm một đường ghi vào hệ thống khác: chịu rate limit API, lỗi từng dòng, và vòng phản hồi nếu model sai.",
  },
  diagrams: [
    {
      src: "content/svg/reverse-etl-data-sharing-flow.svg",
      caption: "Reverse ETL diff kết quả model với lần trước rồi upsert phần đổi vào CRM; data sharing cho bên nhận database chỉ đọc trỏ vào storage của bên chia sẻ.",
      source: "https://docs.hightouch.com/syncs/cdc",
    },
  ],
  table: {
    head: ["Cách đưa dữ liệu ra", "Dữ liệu tới đâu", "Hợp khi", "Điểm yếu"],
    rows: [
      {
        cells: ["Dashboard hoặc file export", "Người xem mở công cụ BI hoặc file Excel.", "Người dùng cần nhìn số, không cần hành động.", "Không nằm trong công cụ họ làm việc hằng ngày."],
        why: "File gửi qua email thành nhiều bản rời: ai sửa bản nào thì chỉ bản đó đổi, và khi muốn thu hồi quyền thì gần như không làm được.",
      },
      {
        cells: ["Reverse ETL", "Chép vào CRM, công cụ marketing, hệ thống hỗ trợ.", "Người dùng hành động ngay trong app nghiệp vụ.", "Có bản sao thứ hai, trễ theo chu kỳ sync."],
        why: "Lead score trong CRM được sales dùng ngay khi gọi khách. Đổi lại, warehouse thành nguồn ghi của một hệ khác, nên lỗi model đi thẳng vào thao tác nghiệp vụ.",
      },
      {
        cells: ["Data sharing", "Bên nhận query bảng gốc qua database chỉ đọc.", "Đối tác hay team khác cần dữ liệu thô để tự phân tích.", "Hai bên phải cùng nền tảng hoặc cùng giao thức."],
        why: "Snowflake ghi rõ không có dữ liệu nào bị chép hay truyền giữa các account; chia sẻ đi qua lớp dịch vụ và metadata (https://docs.snowflake.com/en/user-guide/data-sharing-intro).",
      },
      {
        cells: ["API từ store riêng", "App gọi API đọc từ cache hoặc DB phục vụ.", "Mỗi request cần kết quả trong vài mili giây.", "Phải dựng và vận hành thêm một store."],
        why: "Đây là suy luận từ cách warehouse được thiết kế: lưu theo cột, tối ưu cho query quét nhiều dòng. Nó không nhắm tới hàng nghìn lookup theo khoá mỗi giây với độ trễ mili giây. Vì vậy nên nạp kết quả vào Redis hay một DB key-value rồi để app đọc từ đó.",
      },
    ],
  },
  sections: [
    {
      title: "Một lần sync reverse ETL",
      intro: "Bộ sync (Hightouch, Census hay script tự viết) chạy theo lịch hoặc sau khi model dựng xong, qua bốn bước.",
      flow: true,
      points: [
        {
          t: "**Chạy query của model** — lấy toàn bộ kết quả hiện tại, ví dụ bảng `lead_score` có khoá chính `lead_id`.",
          why: "Model là một câu SQL hay dbt model, không phải bảng nguồn có log ghi. Khoá chính là thứ duy nhất để ghép dòng giữa các lần chạy, nên trùng khoá sẽ làm sót dòng.",
        },
        {
          t: "**So với snapshot lần trước** — ghép theo khoá chính, chia dòng thành thêm, đổi, xoá, rồi lưu snapshot mới.",
          why: "Warehouse không sinh được log thay đổi cho một câu query tuỳ ý, nên log-based CDC như ở Outbox & CDC không dùng được. Bộ sync phải diff toàn bộ kết quả trước và sau (https://docs.hightouch.com/syncs/cdc).",
          note: "Hightouch lưu snapshot trong bucket riêng hoặc ngay trong warehouse (schema planner), chỉ giữ bản mới nhất.",
        },
        {
          t: "**Gửi phần thay đổi** — upsert theo khoá vào app đích, theo batch và trong giới hạn rate limit của API.",
          why: "Chỉ gửi dòng đổi thì một triệu lead với vài nghìn điểm mới chỉ tốn vài nghìn lệnh ghi. Upsert theo khoá giúp gửi lại cùng một dòng không sinh bản ghi trùng.",
        },
        {
          t: "**Thử lại dòng lỗi** — dòng bị từ chối được ghi theo khoá chính và gửi lại ở các lần chạy sau.",
          why: "Hightouch thử lại trong cùng lần chạy với backoff, mặc định năm lần; lỗi 400, 401, 403, 422 không thử lại. Dòng vẫn lỗi được thử ở mọi lần chạy sau cho tới khi thành công hoặc rời khỏi kết quả model (https://docs.hightouch.com/syncs/retries).",
        },
      ],
    },
    {
      title: "Chọn sync mode",
      intro: "Mode quyết định bộ sync được phép làm gì với bản ghi đã có ở app đích.",
      table: {
        head: ["Mode", "Làm gì ở app đích", "Dùng khi"],
        rows: [
          ["Insert", "Chỉ thêm dòng có khoá chưa từng gửi.", "Ghi event hoặc lead mới, không sửa bản cũ."],
          ["Update", "Chỉ sửa bản ghi đã tồn tại.", "Bổ sung field như điểm lead cho contact có sẵn."],
          ["Upsert", "Sửa bản ghi đã có và thêm bản ghi mới.", "Đồng bộ một thuộc tính cho toàn bộ tập khách."],
          {
            cells: ["All (Mirror)", "Ghi đè toàn bộ đích bằng kết quả model.", "Đích phải khớp hoàn toàn với model, như một danh sách audience."],
            why: "Mode này không dùng diff nên mỗi lần chạy gửi lại mọi dòng; tốn lệnh ghi hơn nhiều nhưng không lệch khi ai đó sửa tay ở đích (https://docs.hightouch.com/syncs/types-and-modes).",
          },
        ],
      },
    },
    {
      title: "Chia sẻ không chép: provider tới consumer",
      intro: "Snowflake, BigQuery Analytics Hub và Delta Sharing khác tên gọi nhưng cùng một luồng ba bước.",
      flow: true,
      points: [
        {
          t: "**Provider tạo share** — chọn bảng hoặc view được chia sẻ và cấp quyền cho account bên nhận.",
          why: "Bảng vẫn nằm trong storage của provider và provider trả tiền lưu trữ. Ở Snowflake, view thường chỉ được đưa vào share khi tắt `SECURE_OBJECTS_ONLY`; mặc định dùng secure view. Định nghĩa của secure view chỉ hiện cho role sở hữu nó, người khác không xem được qua `SHOW VIEWS` hay `GET_DDL` (https://docs.snowflake.com/en/user-guide/views-secure).",
        },
        {
          t: "**Consumer gắn share** — bên nhận tạo một database chỉ đọc trỏ tới share, không tốn storage của mình.",
          why: "BigQuery gọi đây là linked dataset: một con trỏ chỉ đọc tới dataset gốc, tạo ra mà không nhân bản dữ liệu (https://docs.cloud.google.com/bigquery/docs/analytics-hub-introduction). Bên nhận không sửa, xoá hay thêm dữ liệu được.",
        },
        {
          t: "**Consumer query bằng compute của mình** — đọc thẳng dữ liệu hiện tại của provider, thay đổi thấy ngay.",
          why: "Snowflake: consumer chỉ trả tiền warehouse dùng để query, còn object mới thêm vào share hiện ra ngay cho mọi consumer. Vì không có bản sao nên không có lịch sync và không có dữ liệu cũ nằm lại ở bên nhận (https://docs.snowflake.com/en/user-guide/data-sharing-intro).",
        },
      ],
    },
    {
      title: "Nền tảng đóng hay giao thức mở",
      table: {
        head: ["Cách chia sẻ", "Bên nhận cần gì", "Giới hạn chính"],
        rows: [
          {
            cells: ["Snowflake Secure Data Sharing", "Account Snowflake, hoặc reader account do provider tạo.", "Direct share chỉ trong cùng region."],
            why: "Muốn chia sẻ khác region hay khác cloud phải dùng listing có auto-fulfillment. Reader account chỉ đọc được dữ liệu của provider đã tạo nó và không chạy DML (https://docs.snowflake.com/en/user-guide/data-sharing-intro).",
          },
          {
            cells: ["BigQuery Analytics Hub", "Project Google Cloud để đăng ký listing.", "Subscriber trả tiền query, publisher trả tiền lưu."],
            why: "Publisher đưa listing vào một exchange; subscriber duyệt, xin quyền, rồi nhận linked dataset chỉ đọc trong project của mình.",
          },
          {
            cells: ["Delta Sharing", "Client bất kỳ đọc được Parquet, cộng file profile.", "Lọc theo predicate chỉ là gợi ý."],
            why: "Profile chứa `endpoint` và `bearerToken`. Server trả URL ký sẵn tới từng file dữ liệu, có hạn dùng; client phải tự áp lại filter vì server có thể trả thừa file (https://github.com/delta-io/delta-sharing/blob/main/PROTOCOL.md).",
          },
        ],
      },
    },
    {
      title: "Bẫy và khi không nên dùng",
      points: [
        {
          t: "**Vòng phản hồi** — reverse ETL ghi vào hệ thống mà chính nó lại ingest, nên lỗi model có thể tự khuếch đại.",
          why: "Ví dụ model tính giá thầu quảng cáo, đẩy về nền tảng ads, rồi đọc lại số click để tính tiếp: bug làm giá thầu tăng dần thì mỗi vòng lại tăng thêm. Cần trần giá trị, cảnh báo khi số dòng đổi bất thường và nút dừng sync.",
        },
        {
          t: "**Tranh field với người dùng** — sync ghi đè field mà nhân viên cũng sửa tay thì sửa tay bị mất.",
          why: "Bộ sync chỉ biết kết quả model, không biết ai sửa gì ở đích. Dành riêng field cho dữ liệu từ warehouse, ví dụ `lead_score_dw`, và chỉ cho sync ghi vào đó.",
        },
        {
          t: "**Không hợp đọc realtime** — app cần kết quả mỗi request thì phục vụ từ cache hay DB, không gọi warehouse.",
          why: "Reverse ETL trễ ít nhất một chu kỳ model và sync. Dữ liệu cần mới trong vài giây thì đi đường event hoặc CDC từ nguồn, không vòng qua warehouse.",
        },
        {
          t: "**Chia sẻ là phân quyền** — dữ liệu không qua pipeline nên mọi kiểm soát nằm ở share.",
          why: "Bên nhận tự viết query, nên provider phải chọn đúng cột và dòng bằng secure view hoặc row filter trước khi chia sẻ. Gắn thẳng bảng gốc có PII vào share là lộ toàn bộ.",
        },
      ],
    },
  ],
  tips: [
    "Đề hỏi “đưa điểm hay segment về CRM” thì nói reverse ETL: diff theo khoá, upsert, retry, kèm cảnh báo vòng phản hồi.",
    "Đề hỏi “cho đối tác dữ liệu hằng ngày” thì đề xuất data sharing chỉ đọc thay cho file export.",
  ],
  cards: [
    [
      "Vì sao reverse ETL phải diff kết quả thay vì đọc log thay đổi?",
      "Kết quả là một query tuỳ ý trong warehouse, không có log ghi. Bộ sync so kết quả mới với snapshot lần trước theo khoá chính.",
    ],
    [
      "Data sharing khác gửi file export cho đối tác thế nào?",
      "Bên nhận đọc thẳng bảng gốc qua database chỉ đọc: không có bản sao lệch, thay đổi thấy ngay, bên nhận tự trả compute.",
    ],
    [
      "Rủi ro lớn nhất khi model ghi ngược vào nền tảng ads là gì?",
      "Vòng phản hồi: kết quả sai bị đọc lại và khuếch đại. Cần trần giá trị, cảnh báo và nút dừng sync.",
    ],
  ],
});
