BK.topic({
  id: "offline-sync",
  track: "sd",
  section: "sd-patterns",
  title: "Đồng bộ offline-first client–server",
  goal: "Thiết kế đồng bộ cho app chạy offline: outbox, kéo thay đổi theo cursor, xoá và xung đột",
  needs: ["crdt-conflict-resolution", "idempotency", "pattern-realtime"],
  tldr: {
    t: "App **offline-first** cho UI đọc và ghi DB cục bộ. Có mạng thì client đẩy **outbox** lên rồi **kéo các thay đổi sau cursor** về.",
    why: "Android coi nguồn dữ liệu cục bộ là nguồn sự thật chính tắc (canonical source of truth) của app. Các tầng trên chỉ đọc từ nguồn này, nên dữ liệu nhất quán dù có mạng hay không (https://developer.android.com/topic/architecture/data-layer/offline-first). Mạng chỉ còn hai việc: đẩy thay đổi của máy lên và kéo thay đổi của nơi khác về. Outbox là bảng các thay đổi chờ gửi, mỗi mục mang một mutation id (mã riêng của lần sửa đó); cursor là mốc đánh dấu client đã đồng bộ tới đâu.",
  },
  story: {
    problem: "App ghi chú gọi API mỗi lần lưu; trong thang máy request treo, user thoát app và mất ghi chú vừa gõ.",
    idea: "Lưu vào DB trên máy và xếp thay đổi vào outbox; job nền gửi lên khi có mạng rồi kéo phần còn thiếu về.",
    tradeoff: "Phải tự lo chống trùng khi gửi lại, xung đột giữa thiết bị, ghi nhận lần xoá và đồng bộ lại khi cursor quá cũ.",
  },
  diagrams: [
    {
      src: "content/svg/offline-sync.svg",
      caption: "Sáu bước đánh số như mục Một vòng đồng bộ: ghi cục bộ cùng outbox, đẩy outbox kèm mutation id, server chống trùng và ghi change log, kéo thay đổi sau cursor, áp vào DB cục bộ, rồi báo thiết bị khác qua push để nó tự kéo (`/mutations`, `/changes` chỉ là tên ví dụ).",
      source: "https://developer.android.com/topic/architecture/data-layer/offline-first",
    },
  ],
  sections: [
    {
      title: "Một vòng đồng bộ",
      intro: "Sáu bước, chạy lại mỗi khi có mạng hoặc có tin báo thay đổi. Bước 1 không cần mạng; bước 2 và 4 phải chịu được mạng rớt.",
      flow: true,
      points: [
        {
          t: "**Ghi cục bộ cùng outbox** — app ghi bản ghi mới và một mục outbox vào DB trên máy trong cùng một transaction; UI cập nhật ngay.",
          why: "Android gọi cách này là lazy write: ghi nguồn cục bộ trước rồi xếp thay đổi để báo lên mạng sớm nhất có thể (https://developer.android.com/topic/architecture/data-layer/offline-first). Ghi hai thứ trong một transaction để không có bản ghi nào đổi mà thiếu mục outbox, giống ý tưởng ở bài Outbox & CDC nhưng nằm trên thiết bị.",
        },
        {
          t: "**Đẩy outbox khi có mạng** — job nền gửi các mục theo đúng thứ tự, mỗi mục mang một **mutation id** do client sinh ra.",
          why: "Nếu mất mạng sau khi server đã áp thay đổi nhưng trước khi client nhận được xác nhận (ack), client sẽ gửi lại. Nhờ mutation id, server nhận ra đây là lần gửi lặp; cách làm chi tiết ở bài Idempotency. Android khuyên dùng queue lưu trong Room hoặc DataStore và một worker xả tuần tự khi cần giữ thứ tự (https://developer.android.com/topic/architecture/data-layer/offline-first).",
        },
        {
          t: "**Server áp từng mutation** — bỏ qua mutation id đã thấy, so version client gửi kèm, rồi nhận, gộp hoặc từ chối và ghi vào change log.",
          why: "Change log là danh sách thay đổi của mỗi user hoặc mỗi nhóm dữ liệu, có số thứ tự `seq` tăng dần. Mọi thay đổi, kể cả lần xoá, phải vào change log thì thiết bị khác mới kéo về được. Luật xử lý xung đột nằm ở mục Chọn luật xung đột.",
        },
        {
          t: "**Kéo thay đổi sau cursor** — client gửi cursor đã lưu; server trả các thay đổi sau điểm đó theo từng trang, trang cuối kèm cursor mới.",
          why: "Google Calendar chỉ trả `nextSyncToken` ở trang cuối; các trang trước trả `nextPageToken` để client đi tiếp (https://developers.google.com/workspace/calendar/api/guides/sync). CloudKit gọi cursor là server change token: lần đầu gửi `nil` để lấy toàn bộ, mỗi batch trả một token mới (https://developer.apple.com/documentation/cloudkit/ckfetchrecordzonechangesoperation).",
        },
        {
          t: "**Áp vào DB cục bộ** — ghi thay đổi, lưu cursor mới và xoá các mục outbox đã được ack trong cùng một transaction.",
          why: "Lưu cursor tách khỏi dữ liệu thì app bị tắt giữa chừng sẽ bỏ sót hoặc kéo lặp một trang. UI đang quan sát DB cục bộ nên tự vẽ lại; Android nhấn mạnh repository chỉ báo cho người đọc bằng cách cập nhật nguồn cục bộ trước (https://developer.android.com/topic/architecture/data-layer/offline-first).",
        },
        {
          t: "**Báo thiết bị khác** — server gửi tin \"có thay đổi\" qua dịch vụ push; thiết bị kia tự kéo theo cursor của nó.",
          why: "Android gợi ý nhận data message của FCM trong `onMessageReceived()` rồi xếp một WorkManager request để đồng bộ (https://developer.android.com/topic/architecture/data-layer/offline-first). Tin push chỉ là tín hiệu, có thể đến trễ hoặc mất; dữ liệu thật vẫn đi qua change log, nên app cũng kéo khi mở lên. Khi app đang mở, server có thể đẩy thay đổi qua kết nối trực tiếp; cách làm ở bài Realtime Updates.",
        },
      ],
    },
    {
      title: "Ba cách ghi khi offline",
      intro: "Không phải thao tác nào cũng được ghi offline. Chọn theo từng loại dữ liệu, không chọn một cách cho cả app.",
      table: {
        head: ["Cách ghi", "Làm gì", "Hợp khi"],
        rows: [
          {
            cells: ["Chỉ ghi online", "Gửi lên server trước, thành công mới cập nhật DB cục bộ.", "Thao tác phải xảy ra gần như tức thì, như chuyển tiền."],
            why: "Mất mạng thì báo lỗi hoặc tắt nút ghi; Android gợi ý báo user là đang offline (https://developer.android.com/topic/architecture/data-layer/offline-first).",
          },
          {
            cells: ["Queued write", "Xếp vào queue, có mạng thì gửi với exponential backoff.", "Dữ liệu không cần tới server bằng mọi giá, như analytics và log."],
            why: "Android nêu ba điều kiện: không bắt buộc phải ghi lên mạng, không gấp về thời gian, không cần báo user khi thất bại (https://developer.android.com/topic/architecture/data-layer/offline-first).",
          },
          {
            cells: ["Lazy write", "Ghi DB cục bộ trước, rồi xếp thay đổi để gửi lên sớm nhất.", "Dữ liệu quan trọng do user tạo, như việc cần làm, ghi chú."],
            why: "Đây là cách của sơ đồ trên. Android lưu ý cách này không đơn giản vì có thể xung đột với dữ liệu trên server khi app có mạng trở lại (https://developer.android.com/topic/architecture/data-layer/offline-first).",
          },
        ],
      },
    },
    {
      title: "Cursor, lần xoá và đồng bộ lại",
      points: [
        {
          t: "**Cursor là chuỗi mờ**: client chỉ lưu và gửi lại, không đọc nội dung hay so sánh hai cursor.",
          why: "Apple dặn không suy ra hành vi hay thứ tự từ nội dung token, và token của từng loại thao tác không dùng lẫn cho nhau (https://developer.apple.com/documentation/cloudkit/ckfetchrecordzonechangesoperation). Giữ mờ thì server đổi cách đánh số mà client không hỏng.",
        },
        {
          t: "**Lần xoá là một thay đổi** (tombstone): change log ghi \"đã xoá id X\" để thiết bị khác xoá bản của nó.",
          why: "Xoá hẳn bản ghi thì change log không còn gì để trả, thiết bị đang offline giữ bản cũ mãi. Google Calendar luôn trả mục đã xoá trong kết quả đồng bộ tăng dần để client gỡ khỏi bộ nhớ (https://developers.google.com/workspace/calendar/api/guides/sync); CouchDB đánh dấu `\"deleted\": true` trong changes feed (https://docs.couchdb.org/en/stable/api/database/changes.html). Vì sao tombstone tốn chỗ được giải thích ở bài Conflict Resolution & CRDT.",
        },
        {
          t: "**Change log được nén**: server có thể chỉ trả trạng thái mới nhất của mỗi bản ghi, bỏ các bước giữa.",
          why: "CouchDB chỉ đảm bảo trả thay đổi mới nhất của mỗi document, các trạng thái giữa có thể bị bỏ qua (https://docs.couchdb.org/en/stable/api/database/changes.html). Vì vậy client không được dựa vào change log để dựng lại lịch sử từng lần sửa.",
        },
        {
          t: "**Cursor hết hạn**: server báo lỗi riêng, client xoá dữ liệu cục bộ rồi đồng bộ lại toàn bộ từ đầu.",
          why: "Server chỉ giữ change log và tombstone trong một thời gian. Google Calendar trả HTTP 410 khi sync token không còn hợp lệ và yêu cầu xoá sạch kho của client rồi đồng bộ lại (https://developers.google.com/workspace/calendar/api/guides/sync); CloudKit có mã lỗi `changeTokenExpired` (https://developer.apple.com/documentation/cloudkit/ckerror/code/changetokenexpired). Trước khi xoá, client phải đẩy hết outbox, nếu không sẽ mất thay đổi chưa gửi.",
        },
        {
          t: "**Pull-based hay push-based**: kéo khi mở màn hình thì nhẹ; giữ bản sao đầy đủ thì offline được lâu.",
          why: "Theo Android, pull-based dễ làm nhưng kéo lại dữ liệu chưa đổi và dễ gặp cache rỗng khi offline lâu. Push-based chỉ kéo phần đã đổi và offline được lâu, nhưng server phải hỗ trợ đồng bộ và quản lý version khó hơn (https://developer.android.com/topic/architecture/data-layer/offline-first). Có thể trộn: feed kéo khi xem, hồ sơ user giữ bản đầy đủ.",
        },
      ],
    },
    {
      title: "Chọn luật xung đột",
      intro: "Xung đột xảy ra khi hai thiết bị cùng sửa một bản ghi lúc offline. Bảng này chỉ giúp chọn luật; cơ chế gộp nằm ở bài Conflict Resolution & CRDT.",
      table: {
        head: ["Luật", "Server làm gì", "Hợp khi", "Mất gì"],
        rows: [
          {
            cells: ["Last write wins", "Giữ bản ghi có mốc thời gian mới hơn.", "Dữ liệu một người sửa, như cài đặt.", "Lần sửa cũ hơn bị bỏ mà không báo."],
            why: "Android nêu đây là cách phổ biến cho mobile: thiết bị gắn timestamp, server bỏ dữ liệu cũ hơn trạng thái hiện tại (https://developer.android.com/topic/architecture/data-layer/offline-first). Firestore cũng dùng last write wins cho nhiều thay đổi trên cùng document (https://firebase.google.com/docs/firestore/manage-data/enable-offline). Đồng hồ của thiết bị có thể lệch nên lần sửa thật sự sau cùng vẫn có thể thua; xem bài Clocks & Event Ordering.",
          },
          {
            cells: ["Ghi có điều kiện", "Chỉ áp khi version gửi kèm bằng version hiện tại, sai thì từ chối.", "Không được ghi đè im lặng, như hoá đơn.", "User phải xem và sửa lại."],
            why: "Giống `If-Match` của HTTP: điều kiện sai thì server không được thực hiện method và có thể trả 412; mục đích là chống lost update (https://www.rfc-editor.org/rfc/rfc9110#name-if-match). Client nhận từ chối thì giữ mục outbox, kéo bản mới rồi hỏi user.",
          },
          {
            cells: ["Gộp theo field", "So từng field với bản gốc, chỉ xung đột khi hai bên sửa cùng field.", "Bản ghi nhiều field ít khi bị sửa cùng chỗ.", "Client phải gửi bản gốc hoặc danh sách field đã sửa."],
            why: "Một người sửa tiêu đề, người kia sửa hạn chót thì cả hai cùng được giữ. Đây là luật do app tự viết, nên tự chọn cách xử lý khi trùng field.",
          },
          {
            cells: ["CRDT", "Gộp theo kiểu dữ liệu, mọi bản sao tự hội tụ.", "Văn bản cùng soạn, danh sách, bộ đếm.", "Phức tạp và tốn metadata."],
            why: "CRDT (Conflict-free Replicated Data Type) gộp không cần phối hợp; chi tiết và đánh đổi ở bài Conflict Resolution & CRDT.",
          },
        ],
      },
    },
    {
      title: "Đồng bộ nền dưới giới hạn của hệ điều hành",
      points: [
        {
          t: "**Android**: dùng WorkManager với ràng buộc có mạng; job sống qua khi app tắt và máy khởi động lại.",
          why: "WorkManager lưu việc đã xếp trong một SQLite nội bộ và xếp lại sau khi reboot (https://developer.android.com/develop/background-work/background-tasks/persistent). Ràng buộc `NetworkType.CONNECTED` làm job chờ tới khi có mạng; mẫu Now in Android dùng unique work với `ExistingWorkPolicy.KEEP` để chỉ một sync worker chạy tại một thời điểm (https://developer.android.com/topic/architecture/data-layer/offline-first).",
        },
        {
          t: "**Định kỳ tối thiểu 15 phút**: Android không cho đồng bộ định kỳ dày hơn; muốn nhanh hơn thì dựa vào push.",
          why: "Khoảng lặp tối thiểu của `PeriodicWorkRequest` là 15 phút, và giờ chạy thật còn phụ thuộc ràng buộc và tối ưu của hệ thống (https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work).",
        },
        {
          t: "**Retry do hệ thống lo**: worker trả `Result.retry()` thay vì tự lặp.",
          why: "Mặc định là `EXPONENTIAL` với độ trễ 30 giây, tối thiểu 10 giây (https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work). Request bị từ chối vì chưa được xác thực thì không retry cho tới khi có thông tin đăng nhập hợp lệ (https://developer.android.com/topic/architecture/data-layer/offline-first).",
        },
        {
          t: "**iOS không hứa giờ chạy**: task nền chỉ có mốc sớm nhất, hệ thống tự chọn lúc chạy thật.",
          why: "Với `earliestBeginDate`, hệ thống chỉ đảm bảo task không bắt đầu sớm hơn mốc đó, không đảm bảo chạy đúng giờ (https://developer.apple.com/documentation/backgroundtasks/bgtaskrequest/earliestbegindate). Vì vậy app phải đẩy outbox ngay khi người dùng mở app, không chỉ chờ task nền.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Mở đầu bằng câu hỏi: dữ liệu nào được sửa offline, và hai thiết bị cùng sửa thì ai thắng.",
      why: "Hai câu trả lời này quyết định cách ghi (bảng Ba cách ghi khi offline) và luật xung đột; còn lại outbox và cursor gần như giống nhau ở mọi app.",
    },
    {
      t: "Cho UI biết bản ghi nào còn chờ gửi để hiện dấu \"đang đồng bộ\".",
      why: "Firestore gọi listener ngay khi ghi cục bộ, trước khi gửi lên backend, và gắn `metadata.hasPendingWrites` cho document còn thay đổi chưa gửi (https://firebase.google.com/docs/firestore/query-data/listen).",
    },
  ],
  cards: [
    ["Client gửi outbox, mất mạng trước khi nhận ack rồi gửi lại. Làm sao server không áp hai lần?", "Mỗi mục outbox mang mutation id do client sinh. Server lưu id đã áp và bỏ qua id lặp, nhưng vẫn trả kết quả như lần đầu."],
    ["Vì sao xoá trên server phải để lại tombstone?", "Thiết bị đồng bộ bằng cách kéo thay đổi sau cursor. Xoá hẳn thì không còn thay đổi nào để trả, thiết bị offline giữ bản cũ mãi."],
    ["Server báo cursor hết hạn. Client làm gì?", "Đẩy hết outbox trước, rồi xoá dữ liệu cục bộ và đồng bộ lại toàn bộ từ đầu để lấy cursor mới."],
  ],
});
