BK.topic({
  id: "error-tracking",
  track: "sd",
  section: "sd-core",
  title: "Error Tracking: fingerprint và release",
  goal: "Gom exception thành issue theo fingerprint, gắn release và đọc release health sau deploy",
  needs: ["observability", "structured-logging"],
  tldr: {
    t: "**Error tracking** (theo dõi lỗi) gom hàng nghìn exception thành vài issue theo **fingerprint**, gắn mỗi event với **release** để biết bản nào gây lỗi, lỗi đã sửa có quay lại không.",
    why: "Event cùng fingerprint vào chung một issue; mặc định Sentry tính fingerprint từ stack trace, rồi exception, rồi message (https://docs.sentry.io/concepts/data-management/event-grouping/). Log đếm từng dòng nên một lỗi lặp triệu lần vẫn là triệu dòng; issue cho một dòng kèm số lần, số user, release đầu tiên.",
  },
  story: {
    problem: "Sau deploy, log có 40 nghìn dòng ERROR; không ai biết đó là một bug lặp lại hay mười bug khác nhau.",
    idea: "SDK gửi exception kèm stack trace và release; server gom theo fingerprint thành issue, theo dõi từng issue qua các release.",
    tradeoff: "Gom sai thì hoặc vỡ một bug thành trăm issue, hoặc trộn hai bug vào một; phải chỉnh fingerprint và giữ source map.",
  },
  diagrams: [
    {
      src: "content/svg/error-tracking-grouping.svg",
      caption: "Từ exception tới issue: SDK bắt lỗi kèm release, `before_send` lọc PII, server tính fingerprint, gom vào issue rồi triage theo release.",
      source: "https://docs.sentry.io/concepts/data-management/event-grouping/",
    },
  ],
  table: {
    head: ["Tiêu chí", "Log ERROR", "Error tracking"],
    rows: [
      ["Đơn vị", "Mỗi dòng log là một bản ghi riêng.", "Mỗi issue gom mọi event cùng fingerprint."],
      {
        cells: ["Ngữ cảnh", "Chỉ có các trường bạn tự ghi.", "Stack trace, release, environment, request và breadcrumb."],
        why: "SDK tự gắn `release` và `environment`; Python SDK lấy `release` từ biến `SENTRY_RELEASE` hoặc tự suy ra commit SHA, `environment` mặc định `production` (https://docs.sentry.io/platforms/python/configuration/options/). Breadcrumb là chuỗi sự kiện xảy ra trước lỗi, giống log nhưng có cấu trúc (https://docs.sentry.io/platforms/python/enriching-events/breadcrumbs/).",
      },
      {
        cells: ["Vòng đời", "Không có trạng thái; lỗi cũ và mới trông như nhau.", "Issue có trạng thái như New, Escalating, Regressed, Archived, Resolved."],
        why: "Issue đã resolve mà xuất hiện lại thì chuyển Regressed; archive mặc định kéo dài tới khi event tăng mạnh, lúc đó issue thành Escalating (https://docs.sentry.io/product/issues/states-triage/).",
      },
      ["Dùng để", "Kể chuyện một request cụ thể qua `trace_id`.", "Biết bug nào mới, bug nào nhiều user gặp, bản nào gây ra."],
    ],
  },
  sections: [
    {
      title: "Từ exception tới issue",
      flow: true,
      points: [
        {
          t: "**SDK bắt exception** — tự động với lỗi không bắt, hoặc gọi `capture_exception` với lỗi đã bắt.",
          why: "Event gửi kèm stack trace, `release`, `environment`. `sample_rate` mặc định 1.0 là gửi mọi error event; đặt 0.1 thì chọn ngẫu nhiên 10% (https://docs.sentry.io/platforms/python/configuration/options/).",
        },
        {
          t: "**Lọc PII trước khi gửi** — hook `before_send` sửa event hoặc trả `None` để bỏ hẳn.",
          why: "Đây là chỗ xoá PII thủ công ngay trong process, trước khi dữ liệu rời máy (https://docs.sentry.io/platforms/python/configuration/options/). Nguyên tắc chặn PII giống với log. Xem Structured Logging: mức, chi phí, PII.",
        },
        {
          t: "**Server tính fingerprint** — ưu tiên fingerprint tự đặt, rồi stack trace, rồi type và value của exception, cuối cùng là message.",
          why: "Với stack trace, Sentry chỉ dùng frame thuộc code của bạn (in-app), nên hai trace chỉ khác ở frame thư viện vẫn chung một issue. Mỗi frame dùng tên module, tên file đã bỏ hash bản build, và dòng code đã chuẩn hoá (https://docs.sentry.io/concepts/data-management/event-grouping/).",
        },
        {
          t: "**Event vào issue** — cùng fingerprint thì cộng vào issue cũ, fingerprint mới thì mở issue New.",
          why: "Sentry còn dùng embedding của message và frame in-app để gộp issue mới vào issue cũ gần giống; cơ chế này không áp cho event có fingerprint hoàn toàn tự đặt (https://docs.sentry.io/concepts/data-management/event-grouping/).",
        },
        {
          t: "**Triage theo release** — xem issue mới của bản vừa deploy, resolve trong bản sửa, theo dõi regression.",
          why: "Resolve \"trong bản kế tiếp\" giữ yên event còn sót của bản cũ, còn bản mới hơn gặp lại thì issue thành Regressed (https://docs.sentry.io/product/issues/states-triage/).",
        },
      ],
    },
    {
      title: "Chỉnh cách gom",
      table: {
        head: ["Vấn đề", "Cách sửa", "Ví dụ"],
        rows: [
          {
            cells: ["Một lỗi bị vỡ thành nhiều issue.", "Fingerprint rule ở project gom theo type hoặc message.", "`error.type:ConnectionError -> system-down`."],
            why: "Rule có dạng `matcher:expression -> danh sách giá trị`, dùng glob; nhiều rule cùng khớp thì rule đầu tiên thắng (https://docs.sentry.io/concepts/data-management/event-grouping/fingerprint-rules/).",
          },
          {
            cells: ["Nhiều lỗi khác nhau bị trộn vào một issue.", "Đặt fingerprint trong SDK với các giá trị phân biệt.", "Gọi API ngoài: `[method, path, status]`."],
            why: "Lỗi từ một client RPC thường chung stack trace dù request khác hẳn nhau. Thêm `{{ default }}` vào mảng để giữ cả hash mặc định (https://docs.sentry.io/platforms/python/usage/sdk-fingerprinting/).",
          },
          {
            cells: ["Hai issue cũ thực ra là một bug.", "Merge issue trên giao diện.", "Cùng lỗi timeout ở hai đường gọi."],
            why: "Fingerprint rule, stack trace rule và SDK fingerprint chỉ áp cho event mới, không sửa issue đã tạo; muốn gộp issue có sẵn thì merge trên giao diện (https://docs.sentry.io/concepts/data-management/event-grouping/).",
          },
          {
            cells: ["Decorator thêm frame làm đổi issue.", "Ẩn frame không liên quan khỏi stack trace.", "Python: biến cục bộ `__traceback_hide__ = True`."],
            why: "Thêm một tầng gọi làm đổi stack trace nên đổi fingerprint; Python SDK bỏ qua frame có biến `__traceback_hide__` bằng `True` (https://docs.sentry.io/concepts/data-management/event-grouping/).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: release và fingerprint (Python)",
      intro: "Đặt release bằng commit SHA của bản build, và gom lỗi upstream theo service và status.",
      code: {
        lang: "python",
        lines: [
          "import os",
          "import sentry_sdk",
          "",
          "class UpstreamError(Exception):",
          "    def __init__(self, service, status):",
          "        super().__init__(f\"{service} returned {status}\")",
          "        self.service, self.status = service, status",
          "",
          "def before_send(event, hint):",
          ["    event.get(\"request\", {}).pop(\"cookies\", None)", "Xoá dữ liệu nhạy cảm"],
          "    print(event[\"release\"], event.get(\"fingerprint\"))",
          ["    return None", "Ví dụ chạy offline nên bỏ event; production trả về event"],
          "",
          "sentry_sdk.init(",
          ["    dsn=\"https://public@example.invalid/1\",", "DSN giả cho ví dụ"],
          ["    release=os.environ.get(\"GIT_SHA\", \"shop-api@1.4.2\"),", "Trùng tên release lúc deploy"],
          "    environment=\"production\",",
          "    sample_rate=1.0,",
          "    before_send=before_send,",
          ")",
          "",
          "def call(service, status):",
          "    try:",
          "        raise UpstreamError(service, status)",
          "    except UpstreamError as err:",
          "        with sentry_sdk.new_scope() as scope:",
          ["            scope.fingerprint = [\"upstream\", err.service, str(err.status)]", "503 và 504 thành hai issue"],
          "            sentry_sdk.capture_exception(err)",
          "",
          ["call(\"payment\", 503)", "In: shop-api@1.4.2 ['upstream', 'payment', '503']"],
          "call(\"payment\", 504)",
        ],
      },
    },
    {
      title: "Release health và source map",
      points: [
        {
          t: "**Crash-free sessions** là tỉ lệ session không kết thúc bằng crash; **crash-free users** là tỉ lệ user không gặp crash.",
          why: "Server-mode session gần như ứng với một HTTP request hay RPC call. Session có trạng thái healthy, errored, crashed, unhandled, abnormal; có thể đặt monitor khi tỉ lệ crash-free xuống dưới ngưỡng (https://docs.sentry.io/product/releases/health/).",
        },
        {
          t: "**Session không bị lấy mẫu**, còn error event thì có, nên số crash không khớp số session crashed.",
          why: "SDK gửi mọi session và chỉ bộ lọc IP, release, environment, user agent áp lên session; error event chịu sampling, mọi inbound filter và quota (https://docs.sentry.io/product/releases/health/).",
        },
        {
          t: "**Adoption** cho biết release mới đã nhận bao nhiêu phần traffic, nên so crash-free giữa hai bản mới công bằng.",
          why: "Adoption đếm session hoặc user của release trong 24 giờ qua (https://docs.sentry.io/product/releases/health/). Đọc crash-free khi bản mới mới nhận 1% traffic thì mẫu quá nhỏ.",
        },
        {
          t: "**Suspect commit** là commit gần nhất, dưới một năm tuổi, chạm vào dòng code của frame in-app, kèm tác giả và pull request.",
          why: "Sentry chạy blame trên file và dòng của frame, nên cần tích hợp GitHub hoặc GitLab có code mapping; commit gửi kèm release chỉ là đường dự phòng. PR ghi `fixes <SHORT-ID>` thì issue được resolve khi merge commit vào một release (https://docs.sentry.io/product/issues/suspect-commits/, https://docs.sentry.io/product/releases/associate-commits/).",
        },
        {
          t: "**JavaScript minify cần source map**, nếu không stack trace không đọc được và gom issue sai.",
          why: "Code minify phá hỏng cách gom theo stack trace (https://docs.sentry.io/concepts/data-management/event-grouping/). Công cụ upload chèn cùng một **Debug ID** vào file JS và source map, nên event tự khớp đúng source map. Debug ID không được dùng để xử lý event trong ít nhất 90 ngày thì hết hạn và có thể bị xoá (https://docs.sentry.io/platforms/javascript/sourcemaps/troubleshooting_js/debug-ids/).",
        },
        {
          t: "**Upload source map lúc build, không deploy chúng lên web công khai.**",
          why: "Khi chưa đặt `devtool`, plugin webpack của Sentry tự đặt `hidden-source-map`, upload rồi xoá source map khỏi thư mục build, khi có auth token, organization và project (https://docs.sentry.io/platforms/javascript/sourcemaps/uploading/webpack/). Source map công khai để lộ mã nguồn gốc cho mọi người; đây là suy luận, không phải câu trích tài liệu.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"deploy xong lỗi tăng\" thì nói: so crash-free và issue mới theo release, xem suspect commit, rồi rollback.",
    "Nêu rằng error tracking bổ sung cho log và trace: issue gom lỗi, trace và log kể chi tiết một request.",
  ],
  cards: [
    [
      "Vì sao bundle JS minify làm gom issue sai?",
      "Fingerprint mặc định dựa trên frame của stack trace, và Sentry ghi rõ code minify phá cách gom này. Upload source map để khôi phục frame gốc.",
    ],
    [
      "Vì sao số crash event không khớp số session crashed?",
      "Session không bị lấy mẫu và gần như không bị lọc, còn error event chịu `sample_rate`, inbound filter và quota.",
    ],
    [
      "Thêm fingerprint rule có gộp lại các issue cũ không?",
      "Không: rule chỉ áp cho event mới. Issue có sẵn phải merge bằng tay.",
    ],
  ],
});
