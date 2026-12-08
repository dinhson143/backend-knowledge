BK.topic({
  id: "money-ledger",
  track: "sd",
  section: "sd-core",
  title: "Money, Ledger & Reconciliation",
  goal: "Lưu, chia tiền không mất xu và giữ ledger khớp với báo cáo của PSP",
  needs: ["idempotency"],
  tldr: {
    t: "Tiền là **minor unit nguyên kèm mã ISO 4217**. Ledger **double-entry append-only**: entry của mỗi transaction tổng bằng 0, sai thì ghi entry đảo. Reconciliation với PSP khớp theo id.",
    why: "Minor unit là đơn vị nhỏ nhất như cent, entry là bút toán, reconciliation là đối soát. Float, nhân 100 cố định hay làm tròn từng phần đều làm lệch vài xu, và vài xu đủ để sổ không khớp ngân hàng. Fowler gọi luật bảo toàn: tiền chỉ được chuyển giữa các account, không tự sinh hay mất (https://martinfowler.com/eaaDev/AccountingTransaction.html).",
  },
  story: {
    problem: "Chia 100 cent cho 3 người, mỗi phần 33 cent, mất 1 cent; cuối tháng sổ lệch với báo cáo PSP.",
    idea: "Tiền là value object nguyên; mọi chuyển động là các entry cân bằng, không sửa; định kỳ đối soát với nguồn bên ngoài.",
    tradeoff: "Nhiều dòng hơn vì mỗi lần sửa thêm hai entry, số dư phải tính hoặc cache, và cần job đối soát.",
  },
  diagrams: [
    {
      src: "content/svg/money-ledger-reconciliation.svg",
      caption: "Job đối soát khớp báo cáo payout của PSP với ledger double-entry theo id; dòng lệch được phân loại rồi sửa bằng entry điều chỉnh mới, khớp năm bước đối soát với PSP.",
      source: "https://docs.stripe.com/reports/payout-reconciliation",
    },
  ],
  table: {
    head: ["Sai lầm", "Hỏng thế nào", "Làm đúng"],
    rows: [
      {
        cells: ["Lưu amount không kèm currency", "Cộng nhầm USD với JPY mà không báo lỗi", "Value object `Money(amount, currency)`; khác currency thì ném lỗi"],
        why: "Fowler nêu hai lỗi kinh điển: cộng dollar với yen mà không tính chênh lệch tiền tệ, và làm tròn làm mất xu; ngôn ngữ phổ biến không có sẵn kiểu Money (https://martinfowler.com/eaaCatalog/money.html). Đổi tiền là thao tác riêng có tỉ giá, không phải phép cộng.",
      },
      {
        cells: ["Nhân 100 cố định để ra minor unit", "JPY, VND lệch 100 lần; BHD, KWD mất một chữ số", "Tra số chữ số lẻ theo mã ISO 4217"],
        why: "Danh sách ISO 4217 ghi minor unit: USD 2, JPY 0, VND 0, BHD 3, KWD 3 (https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml). Xem Integer, Float & Decimal cho cơ chế float và Decimal.",
      },
      {
        cells: ["Tin PSP dùng đúng số chữ số của ISO", "ISK tính theo ISO thì lệch 100 lần với Stripe", "Bảng exponent riêng cho từng PSP, có test ở biên"],
        why: "ISO ghi ISK và UGX có 0 chữ số lẻ, nhưng Stripe vẫn nhận chúng dạng hai chữ số lẻ với phần lẻ luôn `00`: 5 ISK gửi `500`. HUF và TWD charge được hai chữ số lẻ, nhưng payout thủ công phải chia hết cho 100 (https://docs.stripe.com/currencies).",
      },
      {
        cells: ["Trộn major unit với minor unit", "Đối soát so `10.99` với `1099` rồi báo lệch", "Tên trường mang đơn vị, như `amount_minor`"],
        why: "Balance transaction của Stripe API dùng minor unit, còn cột `gross`, `fee`, `net` của báo cáo payout reconciliation dùng major unit (https://docs.stripe.com/reports/payout-reconciliation). Đổi đơn vị một lần ở chỗ đọc dữ liệu vào.",
      },
      {
        cells: ["Làm tròn từng phần rồi cộng lại", "Tổng các phần khác tổng gốc vài xu", "Chia bằng số nguyên, phát phần dư theo quy tắc cố định"],
        why: "Mỗi lần làm tròn về minor unit mất dưới một đơn vị, cộng nhiều phần thì lệch cộng dồn. Stripe xử lý UGX lẻ sau proration bằng cách làm tròn rồi ghi phần chênh vào customer balance (https://docs.stripe.com/currencies): chênh lệch được ghi lại, không biến mất.",
      },
      {
        cells: ["So `BigDecimal` bằng `equals`", "`2.0` và `2.00` không bằng nhau, thành hai key trong `HashMap`", "So bằng `compareTo` hoặc chuẩn hoá scale khi lưu"],
        why: "Javadoc: `equals` chỉ coi hai `BigDecimal` bằng nhau khi cùng giá trị và cùng scale, nên 2.0 khác 2.00; `compareTo` coi chúng bằng nhau (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html). `divide` không có scale và rounding mode ném `ArithmeticException` khi thương vô hạn, như 1 chia 3.",
      },
    ],
  },
  sections: [
    {
      title: "Chia tiền không mất xu",
      intro: "Chia theo tỉ lệ (split bill, hoa hồng, trả góp) hoàn toàn bằng số nguyên minor unit, rồi phát phần dư.",
      flow: true,
      points: [
        {
          t: "**Tính phần sàn** — mỗi phần bằng `total * ratio // sum(ratios)` trên số nguyên.",
          why: "Không có float nào trong phép tính. Phép chia lấy sàn làm tổng các phần luôn nhỏ hơn hoặc bằng tổng gốc.",
        },
        {
          t: "**Tính phần dư** — dư bằng tổng gốc trừ tổng các phần sàn.",
          why: "Mỗi phần chỉ mất dưới một đơn vị khi lấy sàn, phần tỉ lệ 0 không mất gì, nên phần dư nhỏ hơn số tỉ lệ khác 0.",
        },
        {
          t: "**Phát phần dư** — cộng 1 minor unit cho từng phần có tỉ lệ khác 0, theo thứ tự cố định.",
          why: "Thứ tự xác định (phần đầu tiên, hoặc theo id) để chạy lại ra đúng kết quả cũ. Dinero.js chia 1003 theo `[50, 50]` ra 502 và 501, và bỏ qua tỉ lệ 0 khi phát dư (https://www.dinerojs.com/docs/api/mutations/allocate).",
        },
        {
          t: "**Kiểm tổng** — tổng các phần phải bằng tổng gốc trước khi ghi entry.",
          why: "Đây là bất biến rẻ nhất để chặn lỗi chia. Ledger double-entry cũng từ chối transaction không cân.",
        },
      ],
    },
    {
      title: "Ví dụ: chia 100 cent cho 3 người",
      code: {
        lang: "python",
        lines: [
          "def allocate(total, ratios):",
          ["    s = sum(ratios)", "`total` là số nguyên minor unit."],
          ["    parts = [total * r // s for r in ratios]", "Phần sàn."],
          ["    remainder = total - sum(parts)", "Nhỏ hơn số tỉ lệ khác 0."],
          ["    eligible = [i for i, r in enumerate(ratios) if r > 0]", "Tỉ lệ 0 không nhận phần dư."],
          "    for i in eligible[:remainder]:",
          ["        parts[i] += 1", "Phát dư theo thứ tự cố định."],
          ["    assert sum(parts) == total", "Không mất xu nào."],
          "    return parts",
          "",
          ["print([100 // 3] * 3)", "→ [33, 33, 33]: tổng 99, mất 1 cent."],
          ["print(allocate(100, [1, 1, 1]))", "→ [34, 33, 33]"],
          ["print(allocate(1003, [50, 50]))", "→ [502, 501]"],
          ["print(allocate(1003, [0, 50, 50]))", "→ [0, 502, 501]"],
        ],
      },
    },
    {
      title: "Double-entry ledger",
      points: [
        {
          t: "**Transaction** gồm ít nhất hai **entry** có tổng bằng 0; không cân thì từ chối ghi.",
          why: "Two-legged có đúng hai entry ngược dấu; multi-legged cho nhiều entry, tổng vẫn bằng 0. Fowler khuyên bắt đầu từ two-legged vì dễ làm nhất, đổi sang multi-legged sau cũng dễ (https://martinfowler.com/eaaDev/AccountingTransaction.html). Kiểm tổng trong cùng DB transaction với lệnh ghi entry.",
        },
        {
          t: "**Số dư là dẫn xuất** từ entry; nếu cache số dư thì cập nhật cùng transaction.",
          why: "TigerBeetle lưu `debits_posted` và `credits_posted` cho mỗi account, ứng dụng tự tính số dư (https://docs.tigerbeetle.com/coding/data-modeling/). Số dư tính lại được từ entry, nên dùng nó để kiểm cache.",
        },
        {
          t: "**Không UPDATE, không DELETE entry**: sửa sai bằng entry đảo rồi entry đúng.",
          why: "Reversal adjustment: entry đảo cùng ngày phát sinh, cùng số tiền, ngược dấu, rồi ghi entry đúng; mỗi entry sửa thành ba (https://martinfowler.com/eaaDev/ReversalAdjustment.html). Lịch sử giữ nguyên lỗi gốc và thời điểm sửa.",
        },
        {
          t: "Entry sửa mang **mã lý do** và **id của transaction gốc**.",
          why: "TigerBeetle gợi ý đặt `code` riêng cho correction và dùng chung `user_data_128` để nối với bản gốc (https://docs.tigerbeetle.com/coding/recipes/correcting-transfers/). Báo cáo lọc được cặp đảo, audit lần ngược được.",
        },
        {
          t: "**Mỗi account một currency**; đổi tiền là hai transfer liên kết qua liquidity account của từng currency.",
          why: "TigerBeetle chỉ cho chuyển giữa account cùng ledger; hai transfer cùng thành công hoặc cùng thất bại, tỉ giá nằm trong hai số tiền (https://docs.tigerbeetle.com/coding/recipes/currency-exchange/). Stripe `exchange_rate` JPY sang USD gấp 100 lần tỉ giá thường vì nhân trên minor unit (https://docs.stripe.com/api/balance_transactions/object).",
        },
        {
          t: "**Asset scale** của ledger chọn một lần; đổi về sau rất tốn.",
          why: "Amount trong TigerBeetle là số nguyên 128 bit, scale 2 nghĩa là cent. Account và transfer bất biến nên đổi scale phải tạo ledger mới rồi chép account sang (https://docs.tigerbeetle.com/coding/data-modeling/).",
        },
      ],
    },
    {
      title: "Đối soát với PSP",
      intro: "Đối soát so ledger của bạn với báo cáo của PSP theo kỳ; chỗ lệch được sửa bằng entry điều chỉnh.",
      flow: true,
      points: [
        {
          t: "**Kéo báo cáo** — lấy mọi balance transaction của kỳ, gồm payment, refund, dispute và fee.",
          why: "Báo cáo itemized của Stripe liệt kê từng giao dịch nằm trong một payout (https://docs.stripe.com/reports/payout-reconciliation). Dữ liệu báo cáo có lịch xử lý riêng, nên payout có thể về trước khi báo cáo sẵn sàng.",
        },
        "**Chuẩn hoá đơn vị** — đổi số tiền trong báo cáo về minor unit trước khi so.",
        {
          t: "**Khớp theo id** — payment theo `payment_intent_id` hoặc metadata, payout theo `automatic_payout_id`.",
          why: "Stripe khuyên khớp theo `automatic_payout_id`, không giả định ngày báo cáo trùng ngày tiền về; lịch payout, cuối tuần, ngày lễ làm lệch ngày. Gắn id nội bộ vào metadata để nối dòng báo cáo với bản ghi của mình.",
        },
        {
          t: "**Phân loại lệch** — chỉ PSP có, chỉ ledger có, hoặc cùng có nhưng khác số tiền.",
          why: "Nguyên nhân hay gặp: mất webhook, PaymentIntent kẹt ở trạng thái `processing`, phí hoặc tỉ giá chưa ghi. Đây là gợi ý điều tra, mỗi ca vẫn phải xác minh với PSP.",
        },
        {
          t: "**Ghi entry điều chỉnh** — không sửa entry cũ; ca chưa rõ chuyển người xử lý.",
          why: "Stripe tính `net` bằng `amount - fee` (https://docs.stripe.com/api/balance_transactions/object). Fee phải là entry riêng vào account chi phí thì tổng mới khớp số tiền về ngân hàng.",
        },
      ],
    },
    {
      title: "Idempotency key phía PSP",
      intro: "Xem Payment System cho ba tầng idempotency; mục này là giới hạn của key phía PSP.",
      table: {
        head: ["Thuộc tính", "Stripe (API v1)", "Adyen"],
        rows: [
          ["Header", "`Idempotency-Key`", "`idempotency-key`"],
          {
            cells: ["Độ dài key", "Tối đa 255 ký tự", "Tối đa 64 ký tự"],
            why: "Stripe (https://docs.stripe.com/api/idempotent_requests), Adyen (https://docs.adyen.com/development-resources/api-idempotency). Key sinh từ id dài thì có thể vượt giới hạn của Adyen.",
          },
          {
            cells: ["Thời gian giữ key", "Có thể bị xoá sau 24 giờ", "Hiệu lực 7 đến 14 ngày"],
            why: "Stripe: key bị xoá rồi dùng lại thì tạo request mới. Adyen: key hiệu lực 7 đến 14 ngày sau lần gửi đầu.",
          },
          {
            cells: ["Request cùng key đang chạy", "Không lưu kết quả, được retry", "HTTP 422 hoặc 409, mã lỗi 704"],
            why: "Stripe chỉ lưu kết quả khi endpoint đã bắt đầu chạy; request đụng request đồng thời thì không lưu. Adyen trả header `transient-error: true` khi được retry cùng key.",
          },
        ],
      },
      points: [
        {
          t: "Retry sau khi PSP đã xoá key là một **charge mới**; quá hạn thì hỏi trạng thái PSP trước.",
          why: "Job retry có backoff dài hoặc reconciler chạy hôm sau dễ vượt 24 giờ của Stripe. Lúc đó key không còn bảo vệ, chỉ truy vấn trạng thái mới cho biết tiền đã trừ chưa.",
        },
        {
          t: "Key của Adyen **không được kiểm chéo region**; một intent nên gọi một endpoint region.",
          why: "Adyen lưu key theo company account và không kiểm trùng giữa các region (https://docs.adyen.com/development-resources/api-idempotency). Failover sang region khác cùng key vẫn có thể xử lý hai lần.",
        },
        {
          t: "Kho idempotency của PSP có thể sập: Adyen trả HTTP 503, mã lỗi 703.",
          why: "Adyen cho hai lựa chọn: tạm dừng rồi retry, hoặc gửi không kèm header và mất bảo vệ. Với lệnh charge, tạm dừng an toàn hơn.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi lưu tiền: nói **bigint minor unit kèm currency**, chỗ làm tròn, và cách phát phần dư khi chia.",
  ],
  cards: [
    ["Chia 100 cent cho 3 người thế nào?", "Mỗi phần 33 cent, dư 1 cent cộng cho phần đầu: 34, 33, 33. Tổng vẫn 100."],
    ["Sửa một entry ghi sai số tiền trong ledger?", "Ghi entry đảo cùng số tiền ngược dấu, rồi entry đúng; cả hai trỏ về transaction gốc."],
    ["Vì sao không khớp payout theo ngày tiền về?", "Lịch payout, cuối tuần, ngày lễ làm lệch ngày; khớp theo `automatic_payout_id`."],
  ],
  related: ["idem-retry", "saga"],
});
