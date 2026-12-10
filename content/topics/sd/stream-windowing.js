BK.topic({
  id: "stream-windowing",
  track: "sd",
  section: "sd-deep",
  title: "Windowing & Stream Join",
  goal: "Chọn loại window, xử lý dữ liệu tới muộn và join hai luồng sự kiện theo thời gian",
  needs: ["streams", "apache-flink"],
  tldr: {
    t: "**Window** cắt luồng vô hạn thành khúc hữu hạn để đếm và cộng: tumbling, hopping, session. Dùng **event time** để kết quả lặp lại được; watermark cộng **allowed lateness** quyết định lúc đóng window.",
    why: "Processing time là đồng hồ máy đang chạy operator, nên kết quả phụ thuộc tốc độ tới và sự cố. Event time là lúc sự kiện xảy ra trên thiết bị, cho kết quả nhất quán kể cả khi xử lý lại dữ liệu cũ (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/).",
  },
  story: {
    problem: "Đếm click theo phút bằng giờ máy chủ: consumer trễ mười phút thì click dồn sai phút, replay ra số khác.",
    idea: "Gán click vào window theo timestamp trong event, chờ watermark rồi mới chốt số của window.",
    tradeoff: "Chờ event tới muộn làm kết quả trễ hơn, và giữ window mở lâu tốn state.",
  },
  diagrams: [
    {
      src: "content/svg/stream-windowing-lifecycle.svg",
      caption: "Window một phút theo event time với lateness 30 giây: tạo, cộng dồn, phát khi watermark qua cuối window, phát lại với phần tử muộn, rồi dọn state.",
      source: "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/",
    },
  ],
  table: {
    head: ["Window", "Cắt luồng thế nào", "Hợp khi"],
    rows: [
      {
        cells: ["Tumbling", "Kích thước cố định, không chồng nhau.", "Báo cáo theo mỗi phút, mỗi giờ."],
        why: "Mỗi phần tử thuộc đúng một window. Flink cho thêm offset để căn window theo múi giờ, ví dụ `Duration.ofHours(-8)` (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
      },
      {
        cells: ["Hopping", "Kích thước cố định, trượt theo bước nhỏ hơn kích thước.", "Trung bình động: 10 phút, cập nhật mỗi phút."],
        why: "Bước nhỏ hơn kích thước thì một phần tử thuộc nhiều window. Flink gọi loại này là sliding window; Kafka Streams gọi là hopping và dành tên sliding cho window căn theo timestamp record (https://kafka.apache.org/42/streams/developer-guide/dsl-api/).",
      },
      {
        cells: ["Session", "Gom phần tử cùng key tới khi có khoảng lặng dài hơn gap.", "Phiên dùng app, phiên xem video."],
        why: "Session không có điểm đầu và cuối cố định. Flink tạo một window cho mỗi phần tử rồi gộp các window gần nhau hơn gap (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
      },
      {
        cells: ["Global", "Mọi phần tử cùng key vào một window.", "Tự định điều kiện chốt, ví dụ đủ 100 phần tử."],
        why: "Global window mặc định dùng `NeverTrigger` nên không bao giờ tự phát kết quả; phải gắn trigger riêng (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một window theo event time",
      intro: "Năm bước từ lúc phần tử đầu tiên tới tới lúc window bị xoá. Watermark xem Apache Flink Deep Dive.",
      flow: true,
      points: [
        {
          t: "**Gán window** — phần tử đầu tiên rơi vào khoảng thời gian thì window đó được tạo.",
          why: "Assigner tính window từ timestamp của phần tử, không từ giờ máy. Hopping gán một phần tử vào nhiều window cùng lúc.",
        },
        {
          t: "**Cộng dồn state** — window giữ tổng, đếm hoặc danh sách phần tử theo từng key.",
          why: "`ReduceFunction`, `AggregateFunction` cộng dồn từng phần tử khi nó tới; `ProcessWindowFunction` phải buffer mọi phần tử của window tới lúc phát (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/). Đếm hay cộng thì dùng loại đầu.",
        },
        {
          t: "**Watermark qua cuối window** — trigger mặc định phát kết quả lần đầu.",
          why: "Assigner event time mặc định dùng `EventTimeTrigger`, phát khi watermark vượt qua thời điểm cuối window (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
        },
        {
          t: "**Trong allowed lateness** — phần tử tới muộn vẫn được cộng và làm window phát lại kết quả.",
          why: "Allowed lateness mặc định là 0 trong Flink (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/). Kafka Streams gọi là grace period: window 09:00–10:00 có grace 10 phút nhận record sai thứ tự tới 10:10 (https://kafka.apache.org/42/streams/developer-guide/dsl-api/).",
        },
        {
          t: "**Quá hạn thì dọn** — xoá state window; phần tử tới sau đó bị bỏ hoặc vào side output.",
          why: "Flink xoá window khi watermark qua cuối window cộng allowed lateness. `sideOutputLateData` gom phần tử bị coi là muộn để xử lý riêng thay vì mất (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
        },
      ],
    },
    {
      title: "Join hai luồng",
      table: {
        head: ["Kiểu join", "Ghép khi", "Lưu ý"],
        rows: [
          {
            cells: ["Window join", "Hai phần tử cùng key, cùng một window.", "Phần tử không có cặp trong window thì không ra gì."],
            why: "Window join của Flink chạy như inner join. Với sliding window, một cặp có thể ghép ở window này mà không ghép ở window kia (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/joining/).",
          },
          {
            cells: ["Interval join", "Timestamp của b nằm trong khoảng quanh timestamp của a.", "Chỉ event time, chỉ inner join."],
            why: "Điều kiện là `b.timestamp ∈ [a.timestamp + lowerBound; a.timestamp + upperBound]`, hai cận mặc định tính cả biên (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/joining/). Hợp với ghép click và impression trong vài phút.",
          },
          {
            cells: ["Stream-table join", "Mỗi event tra giá trị hiện tại của bảng theo key.", "Cập nhật bảng không tự sinh output."],
            why: "Trong Kafka Streams chỉ record phía stream kích hoạt join; record của KTable chỉ cập nhật state phía phải. KStream-KStream join thì luôn có window để state không lớn mãi (https://kafka.apache.org/42/streams/developer-guide/dsl-api/).",
          },
          {
            cells: ["Table-table join", "Join hai bảng theo cùng key; bảng nào cập nhật cũng tính lại kết quả.", "Không có window; kết quả là một bảng luôn phản ánh trạng thái hiện tại."],
            why: "Kafka Streams materialize cả hai KTable vào state store cục bộ và join lại mỗi khi một bên có record mới. Output là một KTable chứa kết quả hiện tại của join (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Nhờ vậy join này duy trì được một materialized view, tức bảng kết quả được tính sẵn và tự cập nhật. Ví dụ: cache timeline được ghép từ bảng follow và bảng tweet, ai follow thêm hay đăng tweet mới thì timeline đổi theo.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Window theo key** — `keyBy` rồi mới window thì chạy song song; `windowAll` dồn về một task.",
      why: "Window không theo key thì mọi logic window chạy trên một task duy nhất, tức parallelism 1 (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/).",
    },
    {
      t: "**Kết quả sớm hay chốt** — chọn trước sink nhận nhiều bản cập nhật hay một bản chốt.",
      why: "Kafka Streams `.suppress(Suppressed.untilWindowCloses(unbounded()))` không phát gì cho window tới khi nó đóng rồi phát kết quả cuối (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Không suppress thì sink nhận nhiều bản và phải upsert theo key window.",
    },
    {
      t: "**Hopping nhân state** — kích thước chia bước bằng số window một phần tử thuộc về.",
      why: "Window 10 phút bước 1 phút làm mỗi phần tử vào 10 window, nên state và số lần ghi lớn gấp khoảng 10 lần tumbling cùng kích thước. Đây là suy ra từ định nghĩa window, không phải số đo.",
    },
    {
      t: "**Join phụ thuộc thời gian** — bảng đổi theo thời gian thì chạy lại join có thể ra kết quả khác lần đầu.",
      why: "KTable không versioned chỉ giữ giá trị mới nhất của mỗi key, nên event được ghép với giá trị có trong bảng lúc xử lý. Khi replay, event cũ bị ghép với giá trị bảng đã đổi và cho kết quả khác. Versioned KTable giữ nhiều phiên bản theo timestamp, nên event được ghép với record có timestamp lớn nhất không vượt quá timestamp của event (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Flink SQL làm tương tự bằng temporal join `FOR SYSTEM_TIME AS OF` trên versioned table (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/joins/). Cách khác là gắn ID phiên bản của dòng trong bảng vào event lúc ghi, giống cách SCD (slowly changing dimension) giữ từng phiên bản của một dimension; xem topic Star schema & Dimensional Modeling.",
    },
    {
      t: "**Đặt lateness theo dữ liệu thật** — đo độ trễ giữa event time và lúc tới, rồi chọn mức chịu được.",
      why: "Lateness quá nhỏ thì bỏ nhiều phần tử muộn; quá lớn thì giữ state lâu và kết quả cuối ra trễ. Đếm số phần tử vào side output để biết đang mất bao nhiêu.",
    },
  ],
  tips: [
    "Bài đếm theo thời gian (ad click, top K): nói rõ event time, loại window, lateness và sink upsert theo key window.",
  ],
  cards: [
    [
      "Vì sao đếm theo processing time cho số khác khi replay?",
      "Replay dồn dữ liệu nhiều ngày vào vài giờ, nên window theo giờ máy gom sai; event time gom như lần đầu.",
    ],
    [
      "Window đã phát kết quả, một event muộn tới trong allowed lateness. Chuyện gì xảy ra?",
      "Event được cộng vào window và window phát lại kết quả mới; sink phải ghi đè bản cũ.",
    ],
    [
      "Stream-table join: bảng giá đổi, có ra output mới không?",
      "Không. Chỉ event phía stream kích hoạt join; đổi bảng chỉ ảnh hưởng event tới sau.",
    ],
  ],
  related: ["kafka-delivery"],
});
