BK.topic({
  id: "event-sourcing",
  track: "sd",
  section: "sd-core",
  title: "Event Sourcing chuyên sâu",
  goal: "Dựng aggregate từ event, chặn ghi đè bằng version, dùng snapshot và rebuild projection",
  needs: ["streams", "cqrs"],
  tldr: {
    t: "Mỗi **aggregate** là một stream event. Command nạp stream, kiểm luật, rồi append kèm **expected version**; stream đã đổi thì nạp lại và thử lại. Snapshot rút ngắn lần nạp, projection dựng lại bằng replay.",
    why: "Event store là nguồn sự thật, nên trạng thái hiện tại, snapshot và read model đều là bản dẫn xuất tính lại được (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
  },
  story: {
    problem: "Hai request cùng nạp một suất diễn, cùng thấy còn 5 ghế, cùng append `SeatsReserved` và bán quá số ghế.",
    idea: "Append chỉ thành công khi stream còn đúng version đã đọc; event store từ chối bên đến sau.",
    tradeoff: "Phải vẽ ranh giới aggregate cẩn thận, quản lý snapshot và checkpoint, và chấp nhận read model trễ.",
  },
  diagrams: [
    {
      src: "content/svg/event-sourcing-expected-version.svg",
      caption: "Hai request cùng đặt ghế: cả hai đọc version 7, chỉ append đầu tiên khớp expected version; bên sau nạp lại, kiểm luật lại và từ chối vì hết ghế.",
      source: "https://docs.kurrent.io/clients/node/v1.3/appending-events",
    },
    {
      src: "content/svg/event-sourcing-rebuild.svg",
      caption: "Rebuild projection qua bốn bước: dừng processor, reset checkpoint và xoá view, replay chỉ ghi view với handler side effect bị tắt, rồi bắt kịp event mới.",
      source: "https://docs.axoniq.io/axon-framework-reference/4.11/events/event-processors/streaming/",
    },
  ],
  sections: [
    {
      title: "Aggregate, stream và version",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Aggregate", "Nhóm entity phải nhất quán cùng nhau, chỉ sửa qua aggregate root."],
            why: "Microsoft: những entity cần nhất quán trong một transaction tạo thành aggregate, và root là lối vào duy nhất để sửa (https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/microservice-domain-model).",
          },
          {
            cells: ["Stream", "Chuỗi event có thứ tự của đúng một aggregate, khoá bằng aggregate id."],
            why: "Dựng trạng thái bằng cách replay stream gọi là rehydration. Mỗi stream độc lập nên event store chia shard tự nhiên theo entity id (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
          },
          {
            cells: ["Version (revision)", "Số thứ tự event cuối của stream, tăng sau mỗi lần append."],
            why: "Client nhớ revision lúc đọc rồi gửi kèm lần append sau; đó là cách KurrentDB làm optimistic concurrency (https://docs.kurrent.io/clients/node/v1.3/appending-events).",
          },
          {
            cells: ["Tham chiếu aggregate khác", "Chỉ giữ id của aggregate khác, không giữ object của nó."],
            why: "Microsoft khuyên không điều hướng trực tiếp giữa các aggregate, chỉ giữ khoá ngoại. Một lần append chỉ kiểm version của một stream, nên dữ liệu của aggregate khác không được bảo vệ.",
          },
        ],
      },
    },
    {
      title: "Xử lý một command",
      intro: "Năm bước từ command tới read model. Bước ba là chỗ chặn hai request ghi đè nhau.",
      flow: true,
      points: [
        {
          t: "**Nạp stream** — đọc snapshot mới nhất nếu có, rồi các event sau nó, nhớ version cuối.",
          why: "Không có snapshot thì replay từ event đầu tiên. Version cuối là thứ duy nhất cần mang sang bước append.",
        },
        {
          t: "**Quyết định** — aggregate kiểm luật trên trạng thái vừa dựng, trả về event mới hoặc từ chối.",
          why: "Bước này không ghi gì nên test được kiểu given-when-then: cho event quá khứ, gửi command, so event mới sinh ra (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
        },
        {
          t: "**Append kèm expected version** — store chỉ ghi khi version hiện tại bằng version đã đọc.",
          why: "KurrentDB có bốn lựa chọn: `any` không kiểm, `no_stream`, `stream_exists`, hoặc một revision cụ thể; sai trạng thái thì ném exception. Tạo stream mới dùng `no_stream` để hai request không cùng tạo (https://docs.kurrent.io/clients/node/v1.3/appending-events).",
        },
        {
          t: "**Bị từ chối thì thử lại** — nạp lại stream, kiểm luật lần nữa, rồi append.",
          why: "Azure mô tả đúng vòng này: nạp lại entity, đánh giá lại, thử lại. Append lại mà không kiểm luật thì chỉ là ghi đè mù, vì luật có thể đã sai trên trạng thái mới.",
        },
        {
          t: "**Cập nhật projection** — subscriber đọc event mới theo vị trí và ghi read model.",
          why: "Giao event thường là at-least-once, nên handler phải idempotent; Azure gợi ý lưu sequence cuối đã xử lý cho mỗi consumer (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
        },
      ],
    },
    {
      title: "Event store trên database quan hệ",
      intro: "Event store chuyên dụng có sẵn kiểm version. Trên DB quan hệ, khoá chính `(stream_id, version)` cho cùng hiệu ứng.",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE events (",
          "  stream_id  TEXT    NOT NULL,",
          "  version    INTEGER NOT NULL,",
          "  type       TEXT    NOT NULL,",
          "  data       TEXT    NOT NULL,",
          ["  PRIMARY KEY (stream_id, version)", "Hai event không thể cùng chiếm một version của một stream."],
          ");",
          "INSERT INTO events VALUES ('order-42', 1, 'OrderPlaced', '{\"seats\":5}');",
          ["INSERT INTO events VALUES ('order-42', 2, 'SeatsReserved', '{\"seats\":2}');", "Request A đọc version 1, ghi version 2."],
          ["INSERT INTO events VALUES ('order-42', 2, 'SeatsReserved', '{\"seats\":3}');", "Request B cũng đọc version 1: trùng khoá, bị từ chối."],
        ],
      },
      points: [
        {
          t: "Khoá chính là cách tự dựng; theo Azure, trên DB quan hệ bạn phải tự làm phần đọc theo stream, kiểm concurrency và snapshot.",
          why: "Hai request cùng đọc một version sẽ cùng ghi version kế tiếp, nên `INSERT` đến sau trùng khoá chính và bị database từ chối. Bên bị từ chối nạp lại stream, kiểm luật rồi thử lại như vòng đã mô tả ở mục trước. Store chuyên dụng có sẵn các việc đó (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
        },
      ],
    },
    {
      title: "Snapshot",
      points: [
        {
          t: "**Snapshot chỉ là tối ưu** — stream vẫn là nguồn sự thật; xoá hết snapshot vẫn dựng lại được.",
          why: "Snapshot là trạng thái đã serialize tại một vị trí trong stream; nạp snapshot rồi chỉ replay event sau nó (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
        },
        {
          t: "**Chụp theo số event** — ví dụ mỗi N event, cân dung lượng snapshot với thời gian nạp.",
          why: "Axon có trigger theo số event, và khuyên chạy snapshotter ở thread khác vì mặc định nó chụp ngay trên thread gọi (https://docs.axoniq.io/axon-framework-reference/4.11/tuning/event-snapshots/).",
        },
        {
          t: "**Đổi aggregate thì bỏ snapshot** — tăng revision của snapshot, store bỏ qua bản cũ và replay.",
          why: "Snapshot cũ deserialize vào class mới sẽ sai hoặc lỗi. Axon dùng `@Revision` trên class aggregate để lọc snapshot cũ mà không phải xoá (https://docs.axoniq.io/axon-framework-reference/4.11/tuning/event-snapshots/).",
        },
      ],
    },
    {
      title: "Rebuild projection",
      intro: "Bốn bước dựng lại một read model sau khi sửa bug hoặc đổi schema view.",
      flow: true,
      points: [
        {
          t: "**Dừng projection trên mọi node** — reset chỉ chạy khi processor không hoạt động.",
          why: "Axon bắt mọi node tắt processor trước khi `resetTokens`; còn node chạy thì nó nhận lại segment vừa nhả (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-processors/streaming/).",
        },
        {
          t: "**Reset checkpoint và dọn view** — đưa vị trí về đầu, xoá dữ liệu view cũ.",
          why: "Axon gọi các method `@ResetHandler` khi reset, chỗ hợp để xoá bảng projection.",
        },
        {
          t: "**Replay với side effect tắt** — chỉ ghi view, không gửi email hay gọi PSP lần nữa.",
          why: "Axon có `@DisallowReplay` cho handler gửi email, SMS, và `ReplayStatus` để handler biết event đang được replay (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-processors/streaming/).",
        },
        {
          t: "**Bật lại và bắt kịp** — projection đọc tới event mới nhất rồi chạy như thường.",
          why: "Muốn UI không thấy view rỗng thì dựng vào bảng mới với checkpoint riêng, bắt kịp rồi đổi đọc sang bảng đó. Cách này chạy được vì projection mới chỉ là một subscriber khác bắt đầu từ vị trí 0.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Event ghi ý định** — `SeatsReserved(2)`, không phải `RemainingSeatsChanged(42)`.",
      why: "Event theo trạng thái biến store thành change log không mang nghĩa nghiệp vụ; event theo ý định cho audit rõ và dựng được read model mới về sau (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
    },
    {
      t: "**Sửa sai bằng compensating event** — event đã lưu không bao giờ bị sửa.",
      why: "`ReservationCanceled` bù cho `SeatsReserved`; cả hai cùng nằm trong stream. Bug sinh event sai thì cần event bù hoặc upcaster lúc replay. Xem Event Versioning & Crypto-Shredding.",
    },
    {
      t: "**Lỗi người phục hồi được** — bug trong code chỉ làm hỏng view; sửa code rồi replay từ event là view đúng lại.",
      why: "Ở bảng CRUD, một bản deploy lỗi ghi đè giá trị cũ nên giá trị đúng mất hẳn; event store chỉ append nên event gốc vẫn còn sau sự cố. Nathan Marz gọi đây là chịu lỗi người (human fault tolerance) và coi nó quan trọng hơn chịu lỗi máy (https://nathanmarz.com/blog/how-to-beat-the-cap-theorem.html). Fowler mô tả cùng cách: sửa logic rồi xử lý lại các event đã lưu (https://martinfowler.com/eaaDev/EventSourcing.html).",
    },
    {
      t: "**Version chỉ bảo vệ một stream** — luật xuyên hai aggregate cần saga hoặc xử lý bù.",
      why: "Azure lấy ví dụ tồn kho giảm đúng lúc khách đặt món đó: ứng dụng phải tự hoà giải, như báo khách hoặc tạo back order (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
    },
    {
      t: "**Checkpoint lưu cùng DB với view** — commit vị trí và thay đổi view chung một transaction.",
      why: "Axon khuyên để token store cùng database với view model. Crash giữa chừng thì view và vị trí không lệch nhau, nên không áp một event hai lần (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-processors/streaming/).",
    },
    {
      t: "**Dùng cục bộ** — chỉ cho phần cần audit hoặc replay như ledger, xử lý đơn; phần CRUD giữ bảng thường.",
      why: "Azure nói pattern này không hợp CRUD đơn giản, MVP, hay view cần nhất quán realtime, và chuyển vào hoặc ra khỏi nó rất tốn kém.",
    },
  ],
  tips: [
    "Bị hỏi hai request cùng sửa một aggregate: nói expected version, bị từ chối thì nạp lại, kiểm luật, append lại.",
  ],
  cards: [
    [
      "Vì sao đổi cấu trúc class aggregate thì phải bỏ snapshot cũ?",
      "Snapshot cũ deserialize vào class mới sẽ sai. Tăng revision để store bỏ qua nó và dựng lại từ stream, vốn là nguồn sự thật.",
    ],
    [
      "Rebuild projection gửi lại email cho mọi khách. Sai ở đâu?",
      "Handler có side effect vẫn chạy lúc replay. Lúc replay chỉ được ghi view; tắt các handler gửi email, gọi PSP.",
    ],
    [
      "Expected version có chặn được bán quá tồn kho giữa Order và Inventory không?",
      "Không. Nó chỉ kiểm một stream. Luật xuyên aggregate cần saga hoặc xử lý bù như back order.",
    ],
  ],
  related: ["seat"],
});
