BK.topic({
  id: "stream-deduplication",
  track: "sd",
  section: "sd-deep",
  title: "Khử trùng event trong stream",
  goal: "Loại event trùng trong pipeline stream bằng id sự kiện, state có TTL và sink upsert",
  needs: ["apache-flink", "kafka-transactions", "idempotency"],
  tldr: {
    t: "Event trùng sinh ra từ retry và replay. Job giữ **id đã thấy** trong keyed state có **TTL**, bỏ id lặp trước khi aggregate; sink **upsert** chặn phần trùng còn lọt.",
    why: "State chỉ nhớ id trong khoảng TTL, nên bản trùng tới muộn hơn khoảng đó vẫn đi qua. Sink ghi đè theo khoá là lớp cuối, không phụ thuộc job nhớ được bao lâu.",
  },
  story: {
    problem: "Producer retry gửi lại cùng một click; job đếm click theo phút cộng hai lần và báo cáo sai.",
    idea: "Mỗi event mang id ổn định; job nhớ id đã thấy một thời gian và bỏ bản lặp.",
    tradeoff: "Nhớ lâu thì state lớn; nhớ ngắn thì bản trùng tới muộn lọt qua.",
  },
  diagrams: [
    {
      src: "content/svg/stream-deduplication-keyed-state.svg",
      caption: "Event e7 tới hai lần: lần đầu được ghi vào state và đi tiếp, lần hai bị bỏ; hết TTL thì id bị xoá và sink upsert chặn bản trùng tới muộn.",
      source: "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/#state-time-to-live-ttl",
    },
  ],
  table: {
    head: ["Cách khử trùng", "Chặn trùng ở đâu", "Chọn khi"],
    rows: [
      {
        cells: ["Keyed state có TTL", "Trong job, trước window hoặc aggregate.", "Cần logic riêng: bỏ, đếm hoặc gửi bản trùng sang side output."],
        why: "DataStream API cho toàn quyền: `keyBy(eventId)` rồi giữ một `ValueState` cờ đã thấy, gắn `StateTtlConfig` để tự xoá (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/#state-time-to-live-ttl). Đổi lại phải tự viết và test operator.",
      },
      {
        cells: ["Flink SQL `ROW_NUMBER`", "Trong job, theo cột khoá trong `PARTITION BY`.", "Pipeline viết bằng SQL, cần giữ bản đầu hoặc bản cuối."],
        why: "Planner nhận ra mẫu `ROW_NUMBER() … WHERE rownum = 1` và dịch thành operator dedup; viết lệch mẫu thì optimizer không dịch được (https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/deduplication/). State do `table.exec.state.ttl` quản lý.",
      },
      {
        cells: ["Sink upsert theo khoá", "Ở đích ghi, sau mọi xử lý.", "Luôn có, làm lớp cuối; đủ khi không aggregate."],
        why: "Postgres `ON CONFLICT DO UPDATE` cho kết quả INSERT hoặc UPDATE nguyên tử kể cả khi nhiều phiên ghi cùng lúc (https://www.postgresql.org/docs/current/sql-insert.html). Upsert không sửa được tổng đã cộng trùng ở bước trước, nên job có aggregate vẫn cần dedup trong job.",
      },
    ],
  },
  sections: [
    {
      title: "Dedup bằng keyed state có TTL",
      intro: "Sáu bước, từ lúc event có id tới lúc id bị quên. Checkpoint giữ state này qua lỗi như bài Apache Flink Deep Dive đã nói.",
      flow: true,
      points: [
        {
          t: "**Gắn id ở producer** — mỗi event mang id duy nhất, sinh một lần và giữ nguyên khi gửi lại.",
          why: "CloudEvents yêu cầu cặp `source` + `id` là duy nhất cho mỗi event, và cho phép consumer coi hai event cùng cặp này là trùng (https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md). Nếu consumer tự sinh id thì mỗi bản gửi lại có id mới và không còn gì để so.",
        },
        {
          t: "**`keyBy` theo id** — mọi bản của cùng một event về chung một task.",
          why: "Keyed state chỉ nhìn thấy entry của key đang xử lý, nên hai bản trùng phải cùng key thì mới so được với nhau. Chia theo id cũng giúp job chạy song song vì các id khác nhau rải đều trên task.",
        },
        {
          t: "**Tra state đã thấy** — operator đọc cờ của id hiện tại trong `ValueState`.",
          why: "State nằm cạnh operator nên tra cứu không qua mạng. Với RocksDB, mỗi entry có TTL tốn thêm 8 byte để lưu timestamp (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/#state-time-to-live-ttl).",
        },
        {
          t: "**Lần đầu thì ghi rồi phát** — đặt cờ cho id, chuyển event xuống window hoặc aggregate.",
          why: "Kiểu cập nhật TTL mặc định là `OnCreateAndWrite`: đồng hồ TTL bắt đầu khi tạo entry và chỉ làm mới khi ghi. Bật `OnReadAndWrite` thì mỗi lần thấy bản trùng lại kéo dài thời gian nhớ.",
        },
        {
          t: "**Đã thấy thì bỏ** — event trùng không đi tiếp; có thể đếm hoặc gửi sang side output.",
          why: "Đếm số bản trùng cho biết producer đang retry nhiều cỡ nào. Tỉ lệ trùng tăng đột ngột thường là dấu hiệu producer hoặc broker có sự cố.",
        },
        {
          t: "**Hết TTL thì quên** — id bị xoá; bản trùng tới sau đó đi qua và sink upsert chặn.",
          why: "TTL chỉ tính theo processing time, không theo event time (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/#state-time-to-live-ttl). Vì vậy độ dài TTL phải phủ khoảng thời gian tối đa giữa hai bản gửi của cùng event.",
        },
      ],
    },
    {
      title: "Flink SQL: giữ bản đầu theo khoá",
      intro: "Mẫu truy vấn phải đúng y hệt để planner nhận ra đây là dedup. `ASC` giữ bản đầu, `DESC` giữ bản cuối.",
      code: {
        lang: "sql",
        lines: [
          "SELECT event_id, user_id, amount",
          "FROM (",
          ["  SELECT *, ROW_NUMBER() OVER (", "đánh số từ 1 trong mỗi nhóm"],
          ["    PARTITION BY event_id", "khoá dedup"],
          ["    ORDER BY proc_time ASC) AS row_num", "phải là cột time attribute"],
          "  FROM clicks)",
          ["WHERE row_num = 1", "bắt buộc để planner dịch thành dedup"],
        ],
      },
      points: [
        {
          t: "**`table.exec.state.ttl` mặc định 0** — state dedup không bao giờ hết hạn và lớn theo số id.",
          why: "Giá trị 0 ms nghĩa là state không bao giờ hết hạn (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/). Đặt TTL thì Flink quên hẳn key đã lâu không cập nhật, nên bản trùng tới sau đó được coi là event mới.",
        },
        {
          t: "**Giữ bản cuối** — kết quả thành luồng cập nhật, nên sink phải ghi đè theo khoá.",
          why: "Tài liệu Flink gọi dedup là trường hợp riêng của Top-N với N bằng 1 (https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/deduplication/), còn kết quả Top-N là kết quả cập nhật. Dòng nào thay đổi thì được gửi xuống dưới dạng bản ghi retract/update, nên sink cần hỗ trợ cập nhật theo cùng khoá (https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/topn/). Trang dedup không nói riêng về dạng output; việc giữ bản cuối sinh cập nhật là suy ra từ đó, vì mỗi bản mới tới phải thay bản đã phát.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Dedup trước aggregate** — window đã cộng trùng thì sink upsert không sửa được.",
      why: "Upsert ghi đè cả dòng tổng, không biết trong tổng có bao nhiêu event trùng. Bỏ trùng ngay sau source thì mọi bước sau nhận dữ liệu sạch.",
    },
    {
      t: "**Ước state theo TTL** — số id xấp xỉ lưu lượng nhân TTL; ví dụ minh hoạ: 10.000 event/giây giữ một giờ là 36 triệu id.",
      why: "Mỗi id sống trong state khoảng bằng TTL, nên số entry xấp xỉ tốc độ tới nhân TTL (10.000 × 3.600 giây = 36 triệu). Con số này là phép nhân để ước lượng, không phải số đo; state cỡ này hợp với RocksDB backend trên đĩa hơn heap.",
    },
    {
      t: "**Replay dữ liệu cũ vượt TTL** — job quên id nên event cũ đi qua lần nữa.",
      why: "Replay một ngày dữ liệu với TTL một giờ thì phần lớn id đã bị xoá. Lúc đó chỉ sink upsert theo id hoặc khoá kết quả giữ được kết quả đúng.",
    },
    {
      t: "**TTL không nằm trong checkpoint** — khôi phục với TTL dài hơn nhiều có thể làm sai dữ liệu.",
      why: "Cấu hình TTL chỉ chi phối job đang chạy, không được lưu trong checkpoint hay savepoint. Tài liệu Flink cảnh báo khôi phục với TTL dài hơn hẳn bản gốc có thể gây lỗi dữ liệu (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/#state-time-to-live-ttl).",
    },
    {
      t: "**Không cần dedup trong job** — khi không aggregate và sink đã ghi theo id sự kiện.",
      why: "Mỗi event chỉ thành một dòng có khoá là id, nên ghi lại chỉ đè lên chính nó. Thêm state dedup lúc này chỉ tốn bộ nhớ mà không chặn thêm lỗi nào.",
    },
  ],
  tips: [
    "Bài ad click hay thanh toán: nói nguồn sinh trùng, khoá dedup, TTL bao lâu và sink upsert làm lớp cuối.",
  ],
  cards: [
    [
      "Producer bật idempotence rồi, sao job vẫn phải dedup?",
      "Idempotence chỉ chặn trùng trong một phiên producer; app gửi lại event, hoặc replay, vẫn sinh bản trùng.",
    ],
    [
      "TTL dedup một giờ, bản trùng tới sau hai giờ. Chuyện gì xảy ra?",
      "Id đã bị quên nên event đi qua job; sink upsert theo id phải chặn nó.",
    ],
    [
      "Vì sao không dedup ở sink thay cho trong job?",
      "Window đã cộng bản trùng thì tổng sai; upsert chỉ ghi đè dòng, không trừ được phần cộng thừa.",
    ],
  ],
});
