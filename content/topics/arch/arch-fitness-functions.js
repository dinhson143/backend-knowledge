BK.topic({
  id: "arch-fitness-functions",
  track: "arch",
  section: "arch-main",
  title: "Fitness Function cho kiến trúc",
  goal: "Biến đặc tính kiến trúc thành kiểm tra tự động có ngưỡng, chạy trong pipeline",
  needs: ["modular-monolith"],
  tldr: {
    t: "**Fitness function** là phép đo khách quan cho biết kiến trúc còn đạt một đặc tính như latency, ranh giới module tới đâu. Viết nó thành **kiểm tra tự động có ngưỡng** chạy trong pipeline.",
    why: "Thoughtworks định nghĩa fitness function mô tả kiến trúc tiến gần mục tiêu kiến trúc tới đâu, bằng một metric khách quan mà stakeholder quan tâm (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development). Thoughtworks Radar dùng định nghĩa của sách Building Evolutionary Architectures; ý tưởng mượn từ evolutionary computing (https://www.thoughtworks.com/radar/techniques/architectural-fitness-function).",
  },
  story: {
    problem: "Quy ước \"domain không import hạ tầng\" chỉ nằm trong wiki; một năm sau không còn ai giữ.",
    idea: "Mỗi đặc tính quan trọng thành một phép đo có ngưỡng; pipeline đỏ khi vượt ngưỡng.",
    tradeoff: "Tốn công viết và bảo trì; ngưỡng cứng quá có thể chặn cả thay đổi hợp lý.",
  },
  diagrams: [
    {
      src: "content/svg/arch-fitness-functions-pipeline.svg",
      caption: "Bốn bước viết fitness function cho ranh giới module, chạy thành gate trong CI cạnh các gate có ngưỡng khác.",
      source: "https://www.thoughtworks.com/insights/articles/fitness-function-driven-development",
    },
  ],
  table: {
    head: ["Đặc tính", "Ví dụ fitness function", "Chạy ở đâu"],
    rows: [
      {
        cells: ["Cấu trúc code", "Domain không import hạ tầng; module không phụ thuộc vòng.", "Unit test trong CI."],
        why: "ArchUnit kiểm kiến trúc Java bằng test, ví dụ `whereLayer(\"Service\").mayOnlyBeAccessedByLayers(\"Controller\")` (https://www.archunit.org/userguide/html/000_Index.html). Công cụ theo ngôn ngữ xem Modular monolith: giữ ranh giới module.",
      },
      {
        cells: ["Code quality", "Coverage trên 90% thì mới được promote.", "Gate trong CI."],
        why: "Đây là ví dụ của Thoughtworks; con số là ngưỡng của từng team, không phải chuẩn chung (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development).",
      },
      {
        cells: ["Performance", "Một transaction xong dưới 10 giây khi chịu tải.", "Load test tự động trên môi trường giống production."],
        why: "Thoughtworks khuyên chạy load test sớm, thường xuyên, trên môi trường giống production (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development). Xem Load testing.",
      },
      {
        cells: ["Resiliency", "Bản deploy mới có tỉ lệ lỗi dưới 1%.", "Trong lúc rollout bản mới."],
        why: "Test đặt tải liên tục lên service trong lúc rollout bản mới, rồi đếm request thành công và thất bại (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development).",
      },
      {
        cells: ["Security", "SAST và quét image không còn lỗ hổng đã biết vượt mức cho phép.", "Gate trong CI."],
        why: "Kết quả quét đối chiếu với cơ sở dữ liệu lỗ hổng được phân tích tự động thành quality gate (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development).",
      },
      {
        cells: ["Operability", "Service có health endpoint, log parse được, trace ID, runbook, alert.", "Trước khi lên production."],
        why: "Thoughtworks tách hai nhóm: observability (metric, log, health, trace) và operability (runbook, README, alert) (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development). Xem Production Readiness Review.",
      },
      {
        cells: ["Compliance", "Log không chứa PII.", "Gate trong CI hoặc kiểm định kỳ."],
        why: "Luật lấy từ chuẩn pháp lý hoặc chuẩn nội bộ của tổ chức (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development).",
      },
    ],
  },
  sections: [
    {
      title: "Viết một fitness function",
      flow: true,
      points: [
        {
          t: "**Chọn đặc tính** mà product team hoặc stakeholder thực sự quan tâm.",
          why: "Fitness function nên nói rõ ý định của một \"-ility\" như scalability, security (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development). Đặc tính không ai cần thì gate chỉ làm chậm team. Xem Architecture Characteristics & Trade-off.",
        },
        {
          t: "**Định nghĩa phép đo khách quan** và ngưỡng: con số hoặc luật có/không.",
          why: "Phép đo khách quan cho mọi người cùng một câu trả lời đạt hay không. \"Dễ đọc\" không có ngưỡng nên không tự động hoá được.",
        },
        {
          t: "**Tự động hoá trong pipeline** như một gate, không phải bước review tay.",
          why: "Thoughtworks coi đây là phần mở rộng tự nhiên của CI: gate tự động nên không chặn dòng chảy lên production (https://www.thoughtworks.com/insights/articles/fitness-function-driven-development). Ghi gate này vào mục Confirmation của ADR tương ứng; xem Vòng đời ADR & Tech Radar.",
        },
        {
          t: "**Codebase cũ**: đóng băng vi phạm hiện có, chỉ chặn vi phạm mới.",
          why: "`FreezingArchRule` của ArchUnit ghi vi phạm cũ vào `ViolationStore`; lần chạy sau chỉ báo vi phạm mới (https://www.archunit.org/userguide/html/000_Index.html).",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import ast",
          "from pathlib import Path",
          "",
          "FORBIDDEN = {\"app/domain\": (\"app.infra\", \"sqlalchemy\", \"requests\")}",
          ["FROZEN = {(\"app/domain/order.py\", \"app.infra.db\")}", "Vi phạm cũ được đóng băng; chỉ chặn vi phạm mới."],
          "",
          "def imports_of(path):",
          "    tree = ast.parse(path.read_text(encoding=\"utf-8\"))",
          "    for node in ast.walk(tree):",
          "        if isinstance(node, ast.Import):",
          "            yield from (alias.name for alias in node.names)",
          ["        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:", "Bỏ qua import tương đối trong cùng package."],
          "            yield node.module",
          "",
          "def violations(root=\".\"):",
          "    for layer, banned in FORBIDDEN.items():",
          "        for path in sorted(Path(root, layer).rglob(\"*.py\")):",
          "            for module in imports_of(path):",
          "                if module.startswith(banned):",
          "                    yield (path.relative_to(root).as_posix(), module)",
          "",
          ["def test_domain_does_not_import_infra():", "pytest chạy hàm này trong CI như mọi unit test."],
          "    new = set(violations()) - FROZEN",
          "    assert not new, f\"Domain import hạ tầng: {sorted(new)}\"",
        ],
      },
    },
    {
      title: "Evolutionary architecture",
      intro: "Fitness function là một trong ba ý của evolutionary architecture: kiến trúc sống lâu phải đổi theo môi trường của nó.",
      points: [
        {
          t: "**Incremental**: đổi kiến trúc bằng nhiều bước nhỏ, mỗi bước đi nhanh.",
          why: "Evolutionary architecture coi tốc độ đi tới bước kế tiếp là then chốt (https://evolutionaryarchitecture.com/). Bước nhỏ cần deploy thường xuyên và rollback rẻ; xem Zero-downtime Deployment.",
        },
        {
          t: "**Fitness function**: nói rõ thế nào là \"đạt\" và tự động hoá nhiều nhất có thể.",
          why: "Trang gốc: hệ thống phải tối ưu để \"fit\" với môi trường ở mỗi giai đoạn đời của nó (https://evolutionaryarchitecture.com/). Không có phép đo thì không biết mỗi bước nhỏ có làm hỏng đặc tính nào không.",
        },
        {
          t: "**Nhiều chiều**: kiến trúc phải chịu được cả thay đổi kỹ thuật lẫn thay đổi nghiệp vụ.",
          why: "Trang gốc ghi kiến trúc tiến hoá phải hỗ trợ cả thay đổi kỹ thuật lẫn thay đổi domain (https://evolutionaryarchitecture.com/). Ví dụ: đổi database là chiều kỹ thuật, thêm sản phẩm là chiều nghiệp vụ.",
        },
        {
          t: "**Bẫy**: chỉ đo thứ dễ đo rồi bỏ quên đặc tính khó đo như usability.",
          why: "Thoughtworks liệt kê rủi ro: tốn công đầu và bảo trì, luật quá chặt từ chối cả thay đổi hợp lệ, và nghiêng về đặc tính đo được (https://www.thoughtworks.com/insights/decoder/f/fitness-functions).",
        },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn: với mỗi NFR quan trọng, nói luôn fitness function đo nó và nơi nó chạy.", why: "Ví dụ: p99 dưới ngưỡng trong load test trước khi promote, hoặc tỉ lệ lỗi dưới ngưỡng trong lúc canary." },
  ],
  cards: [
    ["Fitness function khác unit test nghiệp vụ thế nào?", "Unit test kiểm tính năng đúng nghiệp vụ; fitness function đo một đặc tính kiến trúc như ranh giới, latency, tỉ lệ lỗi so với ngưỡng."],
    ["Bật luật kiến trúc trên codebase có hàng trăm vi phạm thì làm sao?", "Đóng băng vi phạm hiện có (như `FreezingArchRule`), chỉ chặn vi phạm mới, rồi trả dần."],
    ["Rủi ro của fitness function là gì?", "Tốn công viết và bảo trì, ngưỡng cứng chặn thay đổi hợp lý, và dễ bỏ quên đặc tính khó đo."],
  ],
});
