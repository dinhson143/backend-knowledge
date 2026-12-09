BK.topic({
  id: "order-state-machine",
  track: "sd",
  section: "sd-patterns",
  title: "State machine trạng thái nghiệp vụ",
  goal: "Mô hình hoá vòng đời đơn bằng state machine và chuyển trạng thái bằng ghi có điều kiện",
  needs: ["db-locking", "pattern-multi-step", "idempotency"],
  tldr: {
    t: "Vòng đời đơn là một **state machine** với bảng chuyển hợp lệ. Mỗi lần chuyển là **ghi có điều kiện** `UPDATE … WHERE status = 'cũ'`; 0 dòng nghĩa là event đã muộn.",
    why: "State machine (máy trạng thái) gồm tập trạng thái hữu hạn và các cạnh được phép đi giữa chúng. Ghi có điều kiện là compare-and-set: so trạng thái cũ và đổi sang trạng thái mới trong cùng một lệnh, nên hai request song song không cùng thắng. Ở Read Committed, PostgreSQL bắt lệnh `UPDATE` thứ hai chờ lệnh đầu commit rồi đánh giá lại `WHERE` trên bản mới của dòng (https://www.postgresql.org/docs/current/transaction-iso.html).",
  },
  story: {
    problem: "Webhook báo thanh toán thành công tới sau khi job đã huỷ đơn, và code mở lại đơn đã huỷ.",
    idea: "Gom mọi lần đổi trạng thái vào một hàm: tra bảng chuyển, ghi có điều kiện, lưu lịch sử cùng transaction.",
    tradeoff: "Phải thiết kế trạng thái trước, viết job quét đơn kẹt, và xử lý riêng mọi event tới sai lúc.",
  },
  diagrams: [
    {
      src: "content/svg/order-state-machine-cas.svg",
      caption: "Vòng đời đơn hàng: các chuyển hợp lệ, hai event tranh nhau đổi một đơn bằng `UPDATE … WHERE status`, bên thua nhận 0 dòng và event muộn bị bỏ.",
      source: "https://www.postgresql.org/docs/current/transaction-iso.html",
    },
  ],
  table: {
    head: ["Từ trạng thái", "Sự kiện", "Sang trạng thái", "Ghi chú"],
    rows: [
      {
        cells: ["`CREATED`", "`checkout`", "`PENDING_PAYMENT`", "Tạo ý định thanh toán ở PSP ngay khi biết số tiền."],
        why: "PSP (payment service provider) là bên xử lý thẻ như Stripe. Stripe khuyên tạo PaymentIntent ngay khi biết số tiền để ghi lại mọi lần thử thanh toán; lúc đầu nó ở `requires_payment_method` (https://docs.stripe.com/payments/paymentintents/lifecycle).",
      },
      {
        cells: ["`PENDING_PAYMENT`", "`payment_succeeded`", "`PAID`", "Chỉ webhook hoặc kết quả truy vấn PSP được kích hoạt chuyển này."],
        why: "Stripe nói PaymentIntent ở `succeeded` nghĩa là tiền đã về tài khoản và có thể giao hàng. Trang redirect phía trình duyệt có thể bị đóng hoặc giả mạo, nên không dùng nó để đổi trạng thái.",
      },
      {
        cells: ["`PENDING_PAYMENT`", "`payment_failed`", "`PENDING_PAYMENT`", "Đơn giữ nguyên trạng thái để khách thử phương thức khác."],
        why: "Khi bị từ chối, PaymentIntent của Stripe quay về `requires_payment_method` để thử lại. Mỗi lần thử thất bại chỉ cần một dòng trong bảng lịch sử, không cần trạng thái riêng.",
      },
      {
        cells: ["`PENDING_PAYMENT`", "`expire` từ job quét", "`CANCELLED`", "Quá hạn giữ hàng thì huỷ đơn và trả tồn kho."],
        why: "Stripe chỉ cho huỷ PaymentIntent trước khi nó tới `processing` hoặc `succeeded`, trừ vài phương thức ghi nợ ngân hàng. Vì vậy job phải hỏi PSP trước khi huỷ (xem mục quét đơn kẹt).",
      },
      {
        cells: ["`PAID`", "`ship`", "`SHIPPED`", "Sau bước này đơn không huỷ được, chỉ còn hoàn tiền."],
        why: "Giao hàng là pivot: bước không quay lại được, như trong Bản đồ Multi-step Processes. Mọi sửa sai sau pivot là transition mới đi tiếp, không phải lùi trạng thái.",
      },
      {
        cells: ["`PAID` hoặc `SHIPPED`", "`refund`", "`REFUNDED`", "Đây là trạng thái cuối, không có cạnh đi ra."],
        why: "Một transition có thể đi từ nhiều trạng thái: viết `WHERE status IN ('PAID', 'SHIPPED')`. `CANCELLED` và `REFUNDED` là trạng thái cuối, mọi event tới sau đều bị từ chối.",
      },
    ],
  },
  sections: [
    {
      title: "Một lần chuyển trạng thái",
      intro: "Mọi nguồn (API, webhook, job) gọi chung một hàm `transition(order, event)`. Hàm đi qua năm bước, tất cả trong một transaction trừ bước cuối.",
      flow: true,
      points: [
        {
          t: "**Tra bảng chuyển** — tìm cặp (trạng thái hiện tại, sự kiện); không có trong bảng thì từ chối ngay.",
          why: "Bảng chuyển là dữ liệu đặt ở một chỗ trong code, nên đọc là thấy hết vòng đời. Nếu mỗi handler tự `SET status`, trạng thái nhảy theo đường không ai thiết kế và không ai review được.",
        },
        {
          t: "**Ghi có điều kiện** — một lệnh `UPDATE` chỉ đổi trạng thái khi status vẫn là giá trị cũ.",
          why: "Ví dụ `UPDATE orders SET status = 'PAID' WHERE id = ? AND status = 'PENDING_PAYMENT'`. Điều kiện `status` đóng vai trò version: không cần `SELECT … FOR UPDATE` trước. Ở Read Committed, lệnh thứ hai chờ lệnh đầu commit rồi kiểm lại `WHERE` trên dòng mới, thấy status đã khác nên không sửa gì (https://www.postgresql.org/docs/current/transaction-iso.html). Database Locking giải thích các loại lock khác.",
        },
        {
          t: "**Đọc số dòng bị sửa** — 1 dòng là thắng; 0 dòng thì đọc lại trạng thái để phân loại.",
          why: "PostgreSQL trả `UPDATE 0` khi không dòng nào khớp và không coi đó là lỗi (https://www.postgresql.org/docs/current/sql-update.html), nên code phải tự kiểm. Đã ở trạng thái đích nghĩa là event trùng, trả thành công; ở trạng thái khác nghĩa là event muộn, ghi log rồi bỏ.",
        },
        {
          t: "**Ghi lịch sử cùng transaction** — thêm dòng `(order_id, from, to, event_id, actor, at)` vào bảng chỉ-thêm.",
          why: "Chung transaction nên không có lần chuyển nào thiếu dấu vết. Unique index trên `event_id` chặn xử lý một event hai lần, theo cách Idempotency mô tả. Bảng này trả lời được câu hỏi hỗ trợ khách hay gặp: ai huỷ đơn và lúc nào.",
        },
        {
          t: "**Phát tác dụng phụ sau commit** — email, trừ kho, gọi service khác đi qua outbox, không gọi trong transaction.",
          why: "Gửi email trong transaction rồi transaction rollback thì khách vẫn nhận email cho thay đổi không tồn tại. Ghi message vào bảng outbox cùng transaction, worker gửi sau: xem Outbox & CDC.",
        },
      ],
    },
    {
      title: "Event trùng, muộn và sai thứ tự",
      intro: "Stripe không đảm bảo thứ tự webhook và retry tới ba ngày ở live mode (https://docs.stripe.com/webhooks), nên mỗi tình huống dưới đây đều xảy ra thật.",
      table: {
        head: ["Tình huống", "Trạng thái lúc event tới", "Xử lý"],
        rows: [
          {
            cells: ["Webhook `payment_succeeded` tới lần hai", "`PAID`", "Trả 200 và không làm gì thêm."],
            why: "Stripe ghi rõ endpoint có thể nhận cùng một event nhiều lần; lưu `event.id` đã xử lý rồi bỏ qua lần sau. Trả lỗi ở đây chỉ làm Stripe gửi lại mãi.",
          },
          {
            cells: ["`payment_succeeded` tới sau khi job đã huỷ đơn", "`CANCELLED`", "Không mở lại đơn; tạo lệnh hoàn tiền và báo động."],
            why: "Tiền đã trừ nhưng đơn đã huỷ và tồn kho đã trả. Mở lại trạng thái cuối làm hỏng mọi giả định của consumer khác, nên sửa sai bằng một hành động mới là hoàn tiền.",
          },
          {
            cells: ["`payment_failed` tới sau `payment_succeeded`", "`PAID`", "Bỏ qua, vì kết quả thành công đã chốt."],
            why: "Hai event của hai lần thử khác nhau có thể tới đảo thứ tự. Stripe dặn không dùng trường `created` để xếp thứ tự vì nó tính theo giây và có thể trùng; nghi ngờ thì gọi API lấy trạng thái hiện tại.",
          },
          {
            cells: ["Event của bước sau tới trước bước trước", "`PENDING_PAYMENT`", "Kéo trạng thái thật từ nguồn rồi chuyển theo đó."],
            why: "Stripe gợi ý dùng API lấy object còn thiếu khi event sau tới trước. Với nguồn nội bộ, trả lỗi để bên gửi retry cũng được, miễn là có giới hạn số lần thử.",
          },
        ],
      },
    },
    {
      title: "Quét đơn kẹt",
      intro: "Mất webhook hoặc crash giữa chừng làm đơn nằm mãi ở trạng thái chờ. Một job định kỳ dọn chúng qua bốn bước.",
      flow: true,
      points: [
        {
          t: "**Tìm đơn quá hạn** — lọc `status = 'PENDING_PAYMENT'` và `updated_at` cũ hơn hạn giữ hàng.",
          why: "Cần index trên `(status, updated_at)` để job không quét cả bảng. Lấy theo lô có giới hạn để một đợt dồn sau sự cố không khoá DB lâu.",
        },
        {
          t: "**Hỏi nguồn sự thật** — gọi PSP lấy trạng thái thanh toán trước khi quyết định huỷ.",
          why: "Phương thức bất đồng bộ như ghi nợ ngân hàng có thể ở `processing` vài ngày (https://docs.stripe.com/payments/paymentintents/lifecycle). Huỷ mù theo đồng hồ sẽ huỷ cả đơn khách đã trả tiền.",
        },
        {
          t: "**Chuyển bằng cùng hàm** — job gọi `transition()` như webhook, không tự `UPDATE` riêng.",
          why: "Job và webhook muộn có thể chạy cùng lúc trên một đơn. Cả hai đi qua cùng ghi có điều kiện nên chỉ một bên thắng, bên kia nhận 0 dòng.",
        },
        {
          t: "**Chuyển người xử lý** — đơn kẹt quá vài lần quét thì vào hàng đợi cho người kiểm tra.",
          why: "Có ca máy không tự quyết được, như PSP trả trạng thái lạ. Đếm số lần quét trong bảng lịch sử để biết khi nào dừng tự động.",
        },
      ],
    },
    {
      title: "Trạng thái nằm ở đâu",
      table: {
        head: ["Cách", "Trạng thái nằm ở", "Hợp khi"],
        rows: [
          {
            cells: ["Cột `status` và bảng chuyển trong DB nghiệp vụ", "Dòng của đơn, cạnh dữ liệu nghiệp vụ.", "Vòng đời ngắn, nhiều nơi cần query đơn theo trạng thái."],
            why: "Đây là cách của topic này. API, báo cáo và job quét đều đọc thẳng một cột có index.",
          },
          {
            cells: ["Workflow engine như Step Functions, Temporal", "History của execution trong engine.", "Quy trình nhiều bước gọi service, có timer dài và retry."],
            why: "Step Functions gọi workflow là state machine: mỗi bước là một state, chạy tới trạng thái cuối `Succeed` hoặc `Fail` (https://docs.aws.amazon.com/step-functions/latest/dg/concepts-statemachines.html). Engine giữ tiến độ quy trình, nhưng vẫn nên ghi status đơn vào DB để API query được. Xem Durable Execution.",
          },
          {
            cells: ["Event sourcing", "Chuỗi event; trạng thái là kết quả gộp các event.", "Lịch sử đầy đủ chính là nguồn sự thật."],
            why: "Bảng lịch sử ở trên chỉ là bản ghi phụ; event sourcing đảo lại để event là dữ liệu chính. Đổi lại phải dựng projection để query: xem Event Sourcing chuyên sâu.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Đọc rồi mới ghi** bằng hai lệnh riêng làm hai request cùng thấy `PENDING_PAYMENT` và cùng ghi.",
          why: "Đây là lỗi check-then-act: khoảng giữa `SELECT` và `UPDATE` không có gì bảo vệ. Đưa điều kiện vào `WHERE` của chính lệnh ghi.",
        },
        {
          t: "**Mở lại trạng thái cuối** để sửa sai thay vì tạo transition mới như hoàn tiền.",
          why: "Consumer khác đã phản ứng với trạng thái cuối, ví dụ kho đã nhả hàng. Quay lui làm các hệ đó lệch nhau mà không có event nào báo.",
        },
        {
          t: "**Đổi tên giá trị status** đã phát hành; chỉ được thêm giá trị mới.",
          why: "Báo cáo, consumer và bảng lịch sử lưu chuỗi trạng thái cũ. Thêm `CHECK (status IN (...))` để DB từ chối giá trị gõ sai.",
        },
        {
          t: "**Không cần state machine** khi dữ liệu chỉ có bật hoặc tắt và chuyển nào cũng hợp lệ.",
          why: "Bảng chuyển và lịch sử chỉ đáng công khi có chuyển bị cấm hoặc có tiền, hàng gắn với trạng thái.",
        },
      ],
    },
  ],
  tips: [
    "Gặp đề thanh toán hay đặt chỗ, vẽ sơ đồ trạng thái trước rồi nói `UPDATE … WHERE status = 'cũ'` cho từng cạnh.",
    { t: "Kể thêm ca webhook thành công tới sau khi đơn đã huỷ và cách bạn hoàn tiền.", why: "Ca này cho thấy bạn biết event không theo thứ tự và trạng thái cuối không được mở lại." },
  ],
  cards: [
    ["Hai webhook cùng đổi một đơn, làm sao chỉ một bên thắng?", "Ghi `UPDATE … WHERE id = ? AND status = 'cũ'`; bên tới sau nhận 0 dòng và đọc lại trạng thái."],
    ["`UPDATE` trả 0 dòng nghĩa là gì?", "Trạng thái đã đổi: đang ở trạng thái đích thì là event trùng, ở trạng thái khác thì là event muộn."],
    ["Job thấy đơn chờ thanh toán quá hạn, có huỷ ngay không?", "Không; hỏi PSP trước, vì thanh toán bất đồng bộ có thể đang xử lý vài ngày."],
  ],
});
