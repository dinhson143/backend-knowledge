BK.topic({
  id: "streaming-sql-ivm",
  track: "sd",
  section: "sd-deep",
  title: "Streaming SQL & view cập nhật dần",
  goal: "Viết SQL chạy liên tục trên stream và cho sink nhận đúng kiểu changelog",
  needs: ["apache-flink", "kafka-streams", "stream-windowing"],
  tldr: {
    t: "**Streaming SQL** coi stream là một **dynamic table** và chạy trên đó một **continuous query** không bao giờ dừng. Kết quả là một bảng thay đổi theo thời gian, đi ra ngoài thành changelog kiểu **append-only**, **retract** hoặc **upsert**. Query có cập nhật cần sink ghi đè được theo key, và cần **state TTL** để state không lớn mãi.",
    why: "Theo tài liệu Flink, kết quả của continuous query tương đương với kết quả chạy cùng query ở chế độ batch trên snapshot của bảng đầu vào (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/). Để giữ được điều đó, query nào sửa kết quả đã phát phải nhớ mọi dòng đã phát, nên state tăng theo số key.",
  },
  story: {
    problem: "Đội cần bảng đếm click theo người dùng luôn mới. Chạy lại `GROUP BY` trên toàn bộ dữ liệu mỗi phút thì càng ngày càng chậm, còn tự viết job stream bằng code thì tốn công cho một phép đếm.",
    idea: "Viết một câu SQL; engine giữ kết quả trong state và khi có event mới chỉ sửa những dòng bị ảnh hưởng. Cách giữ kết quả của query luôn đúng bằng cách áp từng thay đổi thay vì tính lại gọi là incremental view maintenance (IVM).",
    tradeoff: "Kết quả gồm cả dòng bị sửa chứ không chỉ dòng thêm, nên sink phải hiểu cập nhật. State lớn theo số key; đặt TTL để giới hạn thì kết quả của key đã bị quên có thể sai.",
  },
  diagrams: [
    {
      src: "content/svg/streaming-sql-ivm.svg",
      caption: "Query đếm click theo người dùng: topic thành dynamic table, operator sửa count của Mary từ 1 lên 2 rồi phát -U (Mary, 1) và +U (Mary, 2); sink upsert ghi đè theo key, còn state TTL xoá key nhàn rỗi.",
      source: "https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/",
    },
  ],
  sections: [
    {
      title: "Một click đi qua continuous query",
      intro: "Ví dụ lấy từ tài liệu Flink: đếm click theo người dùng bằng `SELECT user, COUNT(url) FROM clicks GROUP BY user`. Sáu bước dưới đây khớp với số trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Biến topic thành dynamic table** — mỗi record của topic `clicks` trở thành một dòng INSERT trong bảng `clicks`.",
          why: "Dynamic table là khái niệm logic và không nhất thiết được lưu đầy đủ lúc chạy (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/). Với Kafka connector, mỗi record là một INSERT, trừ khi topic chứa change event theo định dạng CDC như Debezium (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/table/kafka/); khi đó record có thể là cập nhật hoặc xoá. Cách lấy change event từ database được trình bày ở bài Outbox & CDC.",
        },
        {
          t: "**Chạy continuous query** — query không bao giờ kết thúc và sinh ra một dynamic table mới chứa kết quả.",
          why: "Người viết nghĩ như với SQL thường, vì kết quả tại mỗi thời điểm bằng kết quả batch trên snapshot đầu vào. Việc biến câu SQL thành các operator tính dần là của planner.",
        },
        {
          t: "**Sửa state của đúng key** — click mới của Mary làm operator đổi count của Mary từ 1 lên 2, các key khác giữ nguyên.",
          why: "Join, aggregate và dedup là operator có state: chúng giữ kết quả trung gian trong storage chịu lỗi (fault tolerance) để sửa được khi có dòng mới (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/). Operator chỉ đụng tới key của dòng vừa tới chứ không tính lại cả bảng; đó chính là tính dần.",
        },
        {
          t: "**Phát changelog** — dòng (Mary, 1) đã được phát trước đó, nên operator gửi `-U (Mary, 1)` để rút nó rồi gửi `+U (Mary, 2)`.",
          why: "Flink đánh dấu mỗi dòng bằng một RowKind: `+I` là thêm, `-U` mang nội dung cũ của dòng bị sửa, `+U` mang nội dung mới, `-D` là xoá (https://nightlies.apache.org/flink/flink-docs-release-2.3/api/java/org/apache/flink/types/RowKind.html). Query sửa kết quả đã phát gọi là update query và sinh cả INSERT lẫn UPDATE; query chỉ thêm dòng gọi là append query và chỉ sinh INSERT (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/).",
        },
        {
          t: "**Sink áp changelog** — sink phải nhận được kiểu thay đổi mà query sinh ra; count bị sửa liên tục thì cần sink ghi đè theo key.",
          why: "Mỗi sink khai báo changelog mode, tức tập thay đổi mà nó nhận lúc chạy (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/table/sourcessinks/). Kafka sink thường chạy ở chế độ append, và tài liệu khuyên dùng `upsert-kafka` để ghi kết quả được cập nhật theo thời gian như aggregate (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/table/kafka/). `upsert-kafka` bắt buộc khai `PRIMARY KEY`; nó ghi INSERT và UPDATE_AFTER thành message thường, ghi DELETE thành message có value null (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/table/upsert-kafka/).",
        },
        {
          t: "**Xoá state nhàn rỗi** — key không được cập nhật lâu hơn `table.exec.state.ttl` sẽ bị xoá; click sau đó của key ấy được đếm lại từ đầu.",
          why: "Giá trị mặc định là 0 ms, nghĩa là state không bao giờ bị dọn (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/table/config/). Khi key đã hết hạn, query quên hẳn rằng nó từng thấy key này và coi record tới sau là record đầu tiên của key (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/).",
        },
      ],
    },
    {
      title: "Ba kiểu đổi bảng thành stream",
      intro: "Cùng một bảng kết quả có thể đi ra theo ba cách. Chọn cách nào phụ thuộc vào việc query có sửa dòng cũ không và sink đọc được gì.",
      table: {
        head: ["Kiểu", "Bản ghi gửi đi", "Sink cần gì"],
        rows: [
          {
            cells: ["Append-only", "Chỉ các dòng được thêm.", "Chỉ dùng được khi bảng kết quả không bao giờ sửa hay xoá dòng; sink append là đủ."],
            why: "Window aggregation chỉ phát kết quả cuối của mỗi window, không phát kết quả trung gian (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/window-agg/), nên kết quả của nó đi ra được theo kiểu này. Cách chia window được trình bày ở bài Windowing & Stream Join.",
          },
          {
            cells: ["Retract", "INSERT thành message add, DELETE thành message retract, UPDATE thành một retract cho dòng cũ cộng một add cho dòng mới.", "Sink rút được một dòng đã ghi trước đó; bảng không cần unique key."],
            why: "Mỗi UPDATE tốn hai message (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/). Khi đổi bảng thành DataStream, Flink chỉ hỗ trợ append và retract, không hỗ trợ upsert.",
          },
          {
            cells: ["Upsert", "INSERT và UPDATE thành message upsert, DELETE thành message delete.", "Bảng có unique key, có thể ghép từ nhiều cột; sink ghi đè theo key đó."],
            why: "UPDATE chỉ còn một message nên kiểu này hiệu quả hơn retract (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/). KTable của Kafka Streams đọc record theo cùng nghĩa upsert, xem bài Kafka Streams & State Store.",
          },
        ],
      },
    },
    {
      title: "Query nào làm state phình to",
      intro: "Cùng là SQL nhưng chi phí state rất khác nhau. Dedup bằng `ROW_NUMBER` và TTL của nó có bài riêng là Khử trùng event trong stream.",
      points: [
        {
          t: "**`GROUP BY` không window** — state tăng theo số key và không tự dọn nếu không đặt TTL.",
          why: "Tài liệu Flink lấy ví dụ đếm từ: càng gặp nhiều từ mới, tổng state của query càng tăng (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/). Key do người dùng sinh ra và không có giới hạn có thể làm state lớn tới mức query lỗi (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/).",
        },
        {
          t: "**Regular join giữ cả hai bên mãi mãi** — mọi dòng của hai bảng nằm trong state cho tới khi TTL xoá chúng.",
          why: "Regular join nhận được đầu vào có insert, update và delete, đổi lại phải giữ toàn bộ hai bên trong state (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/joins/). Interval join chỉ nhận bảng append-only có time attribute nên dọn được state cũ mà không đổi kết quả; chi tiết ở bài Windowing & Stream Join.",
        },
        {
          t: "**Window aggregate tự dọn** — state trung gian bị xoá khi không còn cần, nên không phụ thuộc TTL.",
          why: "Window aggregation xoá toàn bộ state trung gian khi không còn cần tới (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/window-agg/), và các thao tác theo window cùng interval join không dùng `table.exec.state.ttl` (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/). Vì vậy nếu nghiệp vụ chấp nhận kết quả theo từng khoảng thời gian thì window là cách rẻ nhất.",
        },
        {
          t: "**Query sửa nhiều dòng cùng lúc** — mỗi event mới có thể buộc engine sửa một phần lớn kết quả, nên không hợp để chạy liên tục.",
          why: "Ví dụ của Flink là xếp hạng người dùng theo lần click cuối: mỗi click có thể đổi hạng của nhiều người khác, nên phần lớn kết quả đã phát phải tính lại và cập nhật (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/dynamic_tables/).",
        },
        {
          t: "**State ẩn** — một câu `SELECT` đơn giản trên nguồn `upsert-kafka` vẫn có operator giữ state.",
          why: "Planner tự thêm operator ChangelogNormalize có state cho nguồn upsert, và cho changelog đầu vào không có UPDATE_BEFORE (https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/sql-table-concepts/overview/). Operator này cần nhớ giá trị trước đó của mỗi key để dựng lại bản ghi `-U`.",
        },
      ],
    },
    {
      title: "Streaming database: view luôn mới",
      intro: "Streaming database như Materialize và RisingWave đưa cùng ý tưởng vào một hệ thống có thể truy vấn trực tiếp: tạo view bằng SQL, hệ thống giữ kết quả mới khi dữ liệu nguồn đổi. Bảng dưới dùng các loại view của Materialize.",
      table: {
        head: ["Loại view", "Kết quả nằm ở đâu", "Dùng khi"],
        rows: [
          {
            cells: ["View thường", "Không lưu; mỗi lần truy cập đều tính lại từ đầu.", "Chỉ cần đặt tên cho một logic dùng chung."],
            why: "View thường không gắn với cluster nào nên tham chiếu được từ mọi cluster (https://materialize.com/docs/fundamentals/concepts/views/).",
          },
          {
            cells: ["Indexed view", "Trong bộ nhớ của một cluster, được cập nhật dần.", "Cần đọc nhanh nhất từ chính cluster giữ index."],
            why: "Tạo index trên view sẽ chạy query của view và giữ kết quả trong bộ nhớ của cluster đó; index chỉ phục vụ cluster nơi nó nằm (https://materialize.com/docs/fundamentals/concepts/views/).",
          },
          {
            cells: ["Materialized view", "Lưu bền trong storage, được cập nhật dần khi có dữ liệu mới.", "Nhiều cluster cùng đọc kết quả."],
            why: "Materialized view phải hydrate khi được tạo hoặc khi cluster của nó khởi động lại, và lúc hydrate cần bộ nhớ tỉ lệ với cả đầu vào lẫn đầu ra (https://materialize.com/docs/fundamentals/concepts/views/). View lớn vì thế có thể làm cluster thiếu bộ nhớ ngay sau khi restart dù lúc chạy ổn định vẫn đủ.",
          },
        ],
      },
      points: [
        {
          t: "**RisingWave giữ state trên object storage** — state, bảng và materialized view nằm trên S3 hoặc kho tương đương; client kết nối qua giao thức Postgres.",
          why: "Khi dữ liệu nguồn đổi, RisingWave chỉ tính lại các kết quả bị ảnh hưởng; dữ liệu nóng có thể được cache trên SSD cục bộ hoặc EBS cho tải cần độ trễ thấp (https://docs.risingwave.com/get-started/intro). Nhờ dùng giao thức Postgres, công cụ như `psql` và JDBC dùng được ngay.",
        },
        {
          t: "**Differential dataflow mở rộng tính dần sang query lặp** — hệ thống giữ lại các thay đổi đã đánh chỉ mục thay vì gộp chúng vào một bản hiện tại rồi bỏ đi.",
          why: "Bài báo CIDR 2013 cho state thay đổi theo các phiên bản có thứ tự bộ phận (partial order) thay vì một dãy tuần tự, nhờ đó cập nhật dần được cả thuật toán lặp như tìm thành phần liên thông mạnh trên đồ thị thay đổi liên tục (https://www.cidrdb.org/cidr2013/Papers/CIDR13_Paper111.pdf).",
        },
      ],
    },
    {
      title: "Chọn cách nào",
      table: {
        head: ["Cách", "Mạnh ở", "Trả giá", "Chọn khi"],
        rows: [
          {
            cells: ["Streaming SQL (Flink SQL)", "Viết logic bằng SQL; planner lo state và changelog.", "Ít quyền điều khiển state; query sửa nhiều dòng một lúc chạy kém.", "Lọc, join, aggregate trên stream và đội quen SQL."],
            why: "Các mục ở trên cho thấy chi phí nằm ở state và kiểu changelog, nên trước khi viết cần biết query là append hay update.",
          },
          {
            cells: ["Job DataStream hoặc Kafka Streams", "Toàn quyền với state, timer và side output.", "Phải tự viết và test từng operator.", "Logic khó diễn đạt bằng SQL, như máy trạng thái theo key."],
            why: "API ở mức này được trình bày ở bài Apache Flink Deep Dive và bài Kafka Streams & State Store.",
          },
          {
            cells: ["Streaming database", "View SQL luôn mới, ứng dụng truy vấn trực tiếp như database.", "Thêm một hệ thống phải vận hành; view lớn tốn bộ nhớ khi hydrate.", "Ứng dụng cần đọc kết quả mới bằng SQL mà không muốn ráp stream processor với kho phục vụ riêng."],
          },
          {
            cells: ["Materialized view batch, `REFRESH` định kỳ", "Đơn giản, có sẵn trong Postgres.", "Mỗi lần refresh chạy lại toàn bộ query; giữa hai lần dữ liệu cũ dần.", "Chấp nhận trễ cỡ một chu kỳ refresh và dữ liệu đủ nhỏ để tính lại."],
            why: "`REFRESH MATERIALIZED VIEW` bỏ nội dung cũ và chạy lại query gốc; muốn không chặn người đọc thì dùng `CONCURRENTLY`, vốn đòi view có unique index (https://www.postgresql.org/docs/current/sql-refreshmaterializedview.html). Vai trò của view này khi mở rộng đường đọc được bàn ở bài Scaling Reads.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Khi vẽ pipeline real-time, nói rõ query là append hay update và sink nhận kiểu changelog nào.",
      why: "Hai câu này quyết định chọn Kafka sink thường hay `upsert-kafka`, có cần primary key hay không, và người đọc đích có thấy bản ghi bị sửa hay không.",
    },
    {
      t: "Đặt TTL theo nghiệp vụ, dài hơn khoảng nghỉ lâu nhất mà một key vẫn còn ý nghĩa, và nói luôn hệ quả: key quay lại sau TTL sẽ được tính lại từ đầu.",
    },
  ],
  cards: [
    ["Ghi `SELECT user, COUNT(url) FROM clicks GROUP BY user` vào Kafka sink thường có ổn không?", "Không. Query sửa count đã phát nên sinh cập nhật, còn Kafka sink thường chỉ append. Dùng `upsert-kafka` với `PRIMARY KEY` là `user`."],
    ["Retract khác upsert ở đâu?", "Retract gửi hai message cho một UPDATE (rút dòng cũ, thêm dòng mới) và không cần key. Upsert gửi một message theo unique key nên gọn hơn."],
    ["Indexed view và materialized view trong Materialize khác nhau thế nào?", "Indexed view giữ kết quả trong bộ nhớ của một cluster và chỉ cluster đó dùng được. Materialized view lưu bền và đọc được từ mọi cluster. Cả hai đều cập nhật dần."],
  ],
});
