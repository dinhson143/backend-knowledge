// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); output dán vào chú thích dòng.
// Ranh giới: deprecate API công khai, semver, parallel change ở code-api-design-code; gỡ flag ở feature-flags.
// Topic này nói về code trong repo của mình: chứng minh không ai gọi, rồi deprecate và xoá.
BK.topic({
  id: "code-dead-code-removal",
  track: "code",
  section: "code-clean",
  title: "Xoá code chết & deprecation nội bộ",
  goal: "Chứng minh code không còn ai gọi rồi deprecate và xoá theo từng bước",
  needs: ["code-api-design-code"],
  tldr: {
    t: "Code là **chi phí**, không phải tài sản. Xoá code chết bằng bằng chứng: công cụ tĩnh tìm ứng viên, số liệu runtime xác nhận, rồi deprecate có hạn và xoá.",
    why: "Google SWE book: giá trị nằm ở chức năng code mang lại, nên code không còn cần thì nên xoá; deprecation là di chuyển có trật tự khỏi hệ thống cũ rồi gỡ nó (https://abseil.io/resources/swe-book/html/ch15.html).",
  },
  story: {
    problem: "Hàm `price_v1` không ai dám xoá; mỗi lần sửa thuế phải sửa cả hai bản và một lần quên.",
    idea: "Đếm số lần gọi thật, đánh dấu deprecated kèm hạn, chuyển caller, rồi xoá trong một commit riêng.",
    tradeoff: "Tốn công đo và chờ đủ chu kỳ; xoá vội thì vỡ một job ít khi chạy.",
  },
  diagrams: [
    {
      src: "content/svg/code-dead-code-removal-steps.svg",
      caption: "Sáu bước xoá `price_v1`: ba bước đầu gom bằng chứng và đánh dấu deprecated có hạn, ba bước sau ép caller chuyển, chặn caller mới trong CI rồi xoá trong commit riêng.",
      source: "https://abseil.io/resources/swe-book/html/ch15.html",
    },
  ],
  table: {
    head: ["Tín hiệu", "Tìm được", "Bỏ sót"],
    rows: [
      {
        cells: ["Linter unused (ruff `F401`, TS `noUnusedLocals`)", "Import, biến cục bộ không dùng.", "Hàm public mà không module nào gọi."],
        why: "Ruff F401 bắt import không dùng; trong `__init__.py`, import có thể là re-export nên giữ bằng alias thừa hoặc `__all__` (https://docs.astral.sh/ruff/rules/unused-import/). `noUnusedLocals` báo biến cục bộ không được đọc (https://www.typescriptlang.org/tsconfig/noUnusedLocals.html).",
      },
      {
        cells: ["Reachability (Go `deadcode`)", "Hàm không đi tới được từ `main`.", "Lời gọi từ assembly hay `go:linkname`."],
        why: "`deadcode` dùng Rapid Type Analysis từ các hàm `main` và init; thêm `-test` để tính cả `main` do `go test` sinh, và `-whylive` in chuỗi gọi giữ một hàm sống (https://go.dev/blog/deadcode).",
      },
      {
        cells: ["Coverage của test", "Dòng mà bộ test không chạy tới.", "Code production vẫn gọi nhưng thiếu test."],
        why: "Dòng không được test chạy là ứng viên, chưa phải bằng chứng: nó có thể là thiếu test. Go `deadcode -test` cũng diễn giải hàm chết trong thư viện là dấu hiệu thiếu test.",
      },
      {
        cells: ["Bộ đếm hoặc log ở runtime", "Số lần nhánh nghi ngờ thật sự được gọi.", "Job chạy theo tháng, quý chưa tới lượt."],
        why: "Chỉ runtime mới thấy lời gọi qua tên: route, DI, cron, deserialize, reflection. Đo đủ một chu kỳ nghiệp vụ dài nhất trước khi kết luận là suy luận thực hành, không phải số liệu có nguồn.",
      },
    ],
  },
  sections: [
    {
      title: "Quy trình xoá an toàn",
      intro: "Sáu bước, mỗi bước release được riêng; dừng ở bất kỳ bước nào vẫn an toàn.",
      flow: true,
      points: [
        {
          t: "**Tìm ứng viên** — chạy linter, công cụ reachability và đọc coverage để có danh sách nghi ngờ.",
          why: "Công cụ tĩnh nhanh và rẻ nhưng không thấy lời gọi động. Go `deadcode` thận trọng với reflection, nhưng không thấy lời gọi từ assembly hay `go:linkname` (https://go.dev/blog/deadcode).",
        },
        {
          t: "**Đo ở runtime** — gắn bộ đếm hoặc log lên nhánh nghi ngờ, chờ đủ chu kỳ và xem bằng không.",
          why: "Bằng không trên dashboard là bằng chứng mạnh hơn \"grep không thấy\", vì runtime thấy cả lời gọi qua tên mà grep bỏ sót. Code bỏ dùng nhưng vẫn gọi được từng gây sự cố thật; xem Feature flag trong vận hành.",
        },
        {
          t: "**Đánh dấu deprecated** — dùng dấu máy đọc được, ghi bản thay thế và hạn xoá.",
          why: "Python 3.13 có `@warnings.deprecated`: phát `DeprecationWarning` lúc gọi và type checker báo ở chỗ dùng (https://docs.python.org/3/library/warnings.html). Go dùng đoạn doc comment bắt đầu `Deprecated:`, staticcheck SA1019 báo chỗ dùng (https://go.dev/wiki/Deprecated). Java có `@Deprecated(since = ..., forRemoval = true)` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Deprecated.html).",
        },
        {
          t: "**Chuyển caller có hạn** — có owner, có ngày; caller không tự chuyển thì owner chuyển hộ.",
          why: "SWE book: deprecation advisory (khuyên, không hạn) hiếm khi làm người dùng chuyển; \"Hope is not a strategy\". Compulsory có hạn và cơ chế ép mới xong, và thiếu owner rõ thì deprecation hiếm khi kết thúc.",
        },
        {
          t: "**Chặn caller mới** — CI biến cảnh báo deprecated thành lỗi để không ai gọi thêm.",
          why: "Python bỏ qua `DeprecationWarning` mặc định, trừ code trong `__main__`; `-W error::DeprecationWarning` hoặc `PYTHONWARNINGS` biến nó thành exception (https://docs.python.org/3/library/warnings.html).",
        },
        {
          t: "**Xoá trong commit riêng** — chỉ xoá, không kèm đổi hành vi; theo dõi lỗi sau deploy để revert nhanh.",
          why: "Commit chỉ xoá thì revert sạch nếu sót một caller. Tách thay đổi cấu trúc khỏi đổi hành vi giống luật của refactoring; xem Refactoring & Code Smell.",
        },
      ],
    },
    {
      title: "Nguyên tắc khi xoá",
      points: [
        {
          t: "**Không comment code thay vì xoá** — git đã giữ lịch sử; code bị comment chỉ thêm nhiễu khi đọc.",
          why: "Code bị comment không được compile, test hay refactor cùng phần còn lại, nên khi bỏ comment ra nó thường đã sai. Đây là quy ước thực hành, không phải luật công cụ.",
        },
        {
          t: "**Cảnh báo làm được, đúng lúc** — nói rõ thay bằng gì, hiện khi người dùng đang sửa chỗ đó.",
          why: "SWE book gọi hai tính chất này là actionable và relevant; cảnh báo quá nhiều gây alert fatigue nên người ta bỏ qua tất cả (https://abseil.io/resources/swe-book/html/ch15.html).",
        },
        {
          t: "**Hyrum's law** — càng nhiều người dùng, càng nhiều người phụ thuộc vào cả hành vi không được hứa.",
          why: "SWE book dùng luật này để giải thích vì sao gỡ hệ thống cũ khó: code của caller \"tình cờ chạy\" chứ không được đảm bảo. Vì vậy đo runtime trước khi xoá, kể cả khi chữ ký hàm trông như không ai dùng.",
        },
        {
          t: "**Xoá cả phần đi kèm** — test, config, flag, metric, migration dở và tài liệu của code đã bỏ.",
          why: "Test của code đã chết vẫn chạy trong CI và vẫn phải sửa khi đổi kiểu dùng chung. Flag còn lại có thể bị dùng lại với nghĩa mới; xem Feature flag trong vận hành.",
        },
      ],
    },
    {
      title: "Ví dụ Python: deprecated có hạn, đếm lời gọi, CI chặn",
      code: {
        lang: "python",
        lines: [
          "import warnings",
          "from collections import Counter",
          ["from warnings import deprecated", "Có từ Python 3.13 (PEP 702)."],
          "",
          ["CALLS = Counter()", "Thực tế là metric gửi về dashboard."],
          "",
          "def price_v2(amount: int) -> int:",
          "    return amount * 110 // 100",
          "",
          ["@deprecated(\"price_v1 is deprecated; use price_v2 (removal: 2027-03)\")", "Thông điệp nói bản thay thế và hạn xoá."],
          "def price_v1(amount: int) -> int:",
          "    CALLS[\"price_v1\"] += 1",
          ["    return price_v2(amount)", "Bản cũ gọi bản mới, chỉ còn một chỗ sửa logic."],
          "",
          ["print(price_v1.__deprecated__)", "In lại thông điệp; công cụ đọc được thuộc tính này."],
          "",
          "with warnings.catch_warnings(record=True) as w:",
          "    warnings.simplefilter(\"always\")",
          "    price_v1(100)",
          ["    print(w[0].category.__name__, w[0].filename == __file__)", "In `DeprecationWarning True`: cảnh báo trỏ vào chỗ gọi."],
          "",
          "with warnings.catch_warnings():",
          ["    warnings.simplefilter(\"error\", DeprecationWarning)", "Giống chạy test với `-W error::DeprecationWarning`."],
          "    try:",
          "        price_v1(100)",
          "    except DeprecationWarning as e:",
          ["        print(\"test fails:\", e)", "Exception ném trước khi thân hàm chạy."],
          "",
          ["print(dict(CALLS))", "In `{'price_v1': 1}`: lần gọi bị chặn không được đếm."],
        ],
      },
    },
  ],
  tips: [
    "Khi được hỏi \"có dám xoá đoạn này không\": nêu bằng chứng tĩnh, bằng chứng runtime, rồi kế hoạch revert.",
    "Mỗi deprecation cần đủ ba thứ: bản thay thế, ngày xoá, người chịu trách nhiệm.",
  ],
  cards: [
    ["Vì sao grep không thấy lời gọi chưa đủ để xoá?", "Code có thể được gọi qua tên: route, DI, cron, reflection, deserialize. Cần số liệu runtime bằng không qua đủ một chu kỳ."],
    ["Advisory khác compulsory deprecation thế nào?", "Advisory chỉ khuyên, không hạn, nên ít ai chuyển. Compulsory có hạn xoá, owner và cơ chế ép như CI chặn caller mới."],
    ["Vì sao xoá code trong commit riêng?", "Commit chỉ xoá dễ review và revert sạch nếu sót một caller; trộn với đổi hành vi thì revert mất cả phần đúng."],
  ],
});
