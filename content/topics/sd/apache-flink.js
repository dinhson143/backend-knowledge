BK.topic({
  id: "apache-flink",
  track: "sd",
  section: "sd-deep",
  title: "Apache Flink Deep Dive",
  goal: "Giải thích checkpoint, savepoint, watermark và exactly-once của Flink",
  needs: ["kafka"],
  tldr: {
    t: "**Flink** xử lý luồng có state: state nằm cạnh operator, **checkpoint** chụp state và vị trí đọc nhất quán. Lỗi: khôi phục rồi đọc lại từ vị trí đã ghi.",
    why: "Chụp state cùng vị trí input cho phép replay đúng chỗ, nên kết quả trong state không đếm trùng.",
  },
  story: {
    problem: "Job đếm theo cửa sổ chạy nhiều tuần; máy chết thì phải đếm lại từ đầu hoặc đếm sai.",
    idea: "Định kỳ chụp state và vị trí đọc, rồi phục hồi từ ảnh chụp đó.",
    tradeoff: "State lớn đòi backend trên đĩa chậm hơn; exactly-once ra ngoài cần sink hợp tác.",
  },
  diagrams: [
    {
      src: "content/svg/apache-flink-checkpoint.svg",
      caption: "JobManager nhận job, cấp task slot và kích hoạt checkpoint; barrier đi từ source, operator chụp keyed state sang checkpoint storage, sink commit khi checkpoint xong, lỗi thì khôi phục rồi đọc lại từ offset đã lưu.",
      source: "https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/flink-architecture/",
    },
  ],
  table: {
    head: ["", "HashMapStateBackend", "EmbeddedRocksDBStateBackend"],
    rows: [
      {
        cells: ["State nằm ở", "Heap JVM", "Đĩa cục bộ, dạng byte"],
        why: "Backend mặc định lưu object trên heap; RocksDB lưu mảng byte đã serialize trong thư mục dữ liệu của TaskManager (https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/state_backends/).",
      },
      {
        cells: ["Giới hạn dung lượng", "Bộ nhớ cụm", "Dung lượng đĩa"],
        why: "RocksDB chỉ giới hạn bởi đĩa, mỗi key và mỗi value tối đa 2^31 byte (cùng nguồn).",
      },
      {
        cells: ["Tốc độ", "Nhanh", "Chậm hơn do serialize"],
        why: "Mỗi lần truy cập RocksDB phải serialize hoặc deserialize.",
      },
      ["Incremental checkpoint", "Không", "Có"],
    ],
  },
  sections: [
    {
      title: "Một job chạy và chụp checkpoint",
      flow: true,
      points: [
        {
          t: "**Gửi job** — client chuẩn bị dataflow rồi gửi tới Dispatcher của JobManager.",
          why: "Client không thuộc runtime, chỉ chuẩn bị và gửi dataflow; Dispatcher khởi động một JobMaster cho mỗi job (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/flink-architecture/).",
        },
        {
          t: "**Cấp slot, chạy task** — JobMaster xin task slot qua ResourceManager rồi đặt task lên TaskManager.",
          why: "Task slot là đơn vị cấp tài nguyên nhỏ nhất; số slot quyết định bao nhiêu task chạy cùng lúc trên một TaskManager.",
        },
        {
          t: "**Chèn barrier** — JobManager kích hoạt checkpoint, source chèn barrier vào luồng cùng offset hiện tại.",
          why: "Barrier đánh dấu điểm chụp và không vượt record, nên mọi record trước barrier thuộc checkpoint này (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/).",
        },
        {
          t: "**Chụp state** — operator nhận barrier thì ghi keyed state sang checkpoint storage.",
          why: "Aligned checkpoint chờ barrier từ mọi input rồi mới chụp. Unaligned cho barrier vượt record đang bay và lưu chúng vào checkpoint, vẫn exactly-once.",
        },
        {
          t: "**Commit đầu ra** — checkpoint xong thì sink commit giao dịch Kafka đang mở.",
          why: "Sink ghi vào giao dịch Kafka và chỉ commit khi checkpoint hoàn tất, nên consumer `read_committed` không thấy kết quả của lần chạy bị huỷ.",
        },
        {
          t: "**Khôi phục khi lỗi** — nạp state từ checkpoint gần nhất, source đọc lại từ offset đã lưu.",
          why: "State và vị trí đọc được chụp cùng nhau, nên đọc lại từ offset đó cho ra đúng kết quả như chưa từng lỗi. Phần đã xử lý sau checkpoint bị làm lại.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Keyed state** như kho key/value nhúng: operator chỉ truy cập entry của key đang xử lý.",
      why: "Flink chia state theo **key group**, số này bằng max parallelism, và dùng chúng để chia lại state khi đổi parallelism (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/).",
    },
    {
      t: "**Checkpoint** là ảnh chụp nhất quán của vị trí luồng và state. Flink chèn **barrier** vào luồng đánh dấu điểm chụp; barrier không vượt record.",
      why: "Barrier chia luồng thành record thuộc checkpoint này và checkpoint sau, nên mỗi operator chụp state khi barrier tới thì bản chụp khớp một vị trí đọc duy nhất. Khi lỗi, Flink đặt lại state và đọc lại từ vị trí đó. Mặc định checkpointing tắt, phải bật.",
    },
    {
      t: "**Aligned** checkpoint chờ barrier từ mọi input rồi mới chụp. **Unaligned** cho barrier vượt record đang bay, lưu chúng vào checkpoint, vẫn exactly-once.",
      why: "Unaligned rút ngắn checkpoint khi backpressure nhưng tăng I/O tới state storage, và chỉ bật được ở chế độ exactly-once (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/checkpointing/). Bỏ hẳn alignment là chế độ at-least-once: record tới sau barrier vào snapshot rồi bị replay, nên đếm trùng.",
    },
    {
      t: "**Savepoint** là checkpoint do bạn kích hoạt, không tự hết hạn, dời được, dùng để nâng cấp job hoặc đổi parallelism.",
      why: "Đặt `uid(String)` cho mọi operator, nếu không ID tự sinh đổi theo cấu trúc chương trình và không phục hồi được savepoint cũ (https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/savepoints/).",
    },
    {
      t: "**Watermark(t)** nói event time đã tới t: không còn phần tử nào có timestamp ≤ t. Phần tử tới sau đó là **late**.",
      why: "Tiến độ theo event time phụ thuộc dữ liệu, không phụ thuộc đồng hồ máy (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/). Xem Windowing & Stream Join.",
    },
    {
      t: "**`forBoundedOutOfOrderness(bound)`** phát watermark bằng timestamp lớn nhất đã thấy trừ bound; **`withIdleness`** tránh một input im lặng giữ watermark lại.",
      why: "Watermark là giá trị nhỏ nhất trên các input song song, nên input im lặng làm cả luồng đứng.",
    },
    {
      t: "**Exactly-once ra Kafka** dùng giao dịch Kafka, commit khi checkpoint xong. Consumer cần `isolation.level=read_committed` mới chỉ thấy phần đã commit.",
      why: "`transaction.timeout.ms` phải lớn hơn thời gian checkpoint tối đa cộng thời gian khởi động lại, nếu không có thể mất dữ liệu (https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/datastream/kafka/).",
    },
  ],
  tips: [
    "Nói rõ guarantee của checkpoint là về state của Flink; hiệu ứng ra hệ ngoài cần sink giao dịch hoặc idempotent.",
  ],
  cards: [
    ["Aligned và unaligned checkpoint khác gì?", "Aligned chờ barrier từ mọi input; unaligned cho barrier vượt và lưu record đang bay vào checkpoint: nhanh khi backpressure, tốn I/O hơn, vẫn exactly-once."],
    ["State lớn lưu ở đâu?", "EmbeddedRocksDB: đĩa cục bộ, serialize, hỗ trợ incremental checkpoint; HashMap chỉ vừa bộ nhớ."],
    ["Một partition Kafka im lặng làm window không đóng, vì sao?", "Watermark là giá trị nhỏ nhất trên các input song song, input im lặng giữ nó đứng yên. Sửa bằng `withIdleness`."],
  ],
});
