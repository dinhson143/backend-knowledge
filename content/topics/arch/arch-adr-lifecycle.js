BK.topic({
  id: "arch-adr-lifecycle",
  track: "arch",
  section: "arch-main",
  title: "Vòng đời ADR & Tech Radar",
  goal: "Đưa ADR từ proposed tới superseded, kiểm bằng fitness function và nối với tech radar",
  needs: ["code-design-doc", "arch-fitness-functions"],
  tldr: {
    t: "ADR đi **proposed → accepted → superseded**; bản accepted không sửa, quyết định đổi thì viết ADR mới. Mục **Confirmation** nói cách kiểm code còn theo quyết định, tốt nhất bằng fitness function.",
    why: "Martin Fowler: ADR đã accepted không mở lại hay sửa, mà bị superseded bởi bản mới có link sang (https://martinfowler.com/bliki/ArchitectureDecisionRecord.html). Template MADR 4.0.0 có mục Confirmation tuỳ chọn: kiểm bằng design review, code review hoặc test tự động như ArchUnit (https://adr.github.io/madr/). Các trường cơ bản của ADR: xem Design doc & ADR.",
  },
  story: {
    problem: "Repo có 40 ADR nhưng không ai biết bản nào còn hiệu lực, và code đã lệch khỏi quyết định từ lâu.",
    idea: "Giữ trạng thái và link thay thế cho từng ADR, gắn mỗi quyết định với một phép kiểm tự động.",
    tradeoff: "Thêm việc viết và duy trì kiểm tra; quyết định khó đo chỉ kiểm được bằng review.",
  },
  diagrams: [
    {
      src: "content/svg/arch-adr-lifecycle-states.svg",
      caption: "Các trạng thái của một ADR theo MADR, từ proposed tới superseded, với Confirmation gắn vào bản accepted.",
      source: "https://adr.github.io/madr/",
    },
  ],
  sections: [
    {
      title: "Vòng đời một ADR",
      flow: true,
      points: [
        {
          t: "**Viết bản proposed**: context, decision driver, các option đã cân nhắc kèm ưu nhược.",
          why: "MADR có các mục Context and Problem Statement, Decision Drivers, Considered Options, Pros and Cons of the Options (https://adr.github.io/madr/). Fowler khuyên viết ngắn, thường một trang, tài liệu dài thì link sang (https://martinfowler.com/bliki/ArchitectureDecisionRecord.html).",
        },
        {
          t: "**Xin advice**: hỏi người bị ảnh hưởng và người có chuyên môn, ghi lại lời khuyên.",
          why: "Advice process có một luật: ai cũng được ra quyết định kiến trúc, nhưng phải hỏi ý kiến trước. Người quyết định không bắt buộc làm theo advice, nhưng phải nghe và ghi lại (https://martinfowler.com/articles/scaling-architecture-conversationally.html).",
        },
        {
          t: "**Chốt quyết định**: chuyển sang accepted, hoặc rejected nếu không chọn.",
          why: "MADR ghi status là proposed, rejected, accepted, deprecated hoặc superseded by ADR-NNNN; frontmatter còn có decision-makers, consulted, informed (https://adr.github.io/madr/). Ở architecture advisory forum, quyết định vẫn thuộc người đề xuất; người khác chỉ góp ý (https://martinfowler.com/articles/scaling-architecture-conversationally.html).",
        },
        {
          t: "**Gắn Confirmation**: chỉ ra phép kiểm cho biết code còn đúng quyết định.",
          why: "Quyết định \"domain không import hạ tầng\" kiểm được bằng test kiến trúc trong CI; quyết định về latency kiểm bằng load test có ngưỡng. Xem Fitness Function cho kiến trúc. Quyết định không đo được thì ghi rõ review nào sẽ kiểm.",
        },
        {
          t: "**Bối cảnh đổi thì viết ADR mới**; bản cũ chuyển thành superseded và link sang bản mới.",
          why: "File ADR đánh số tăng dần, tên mô tả quyết định, đặt trong repo của code liên quan, thường ở `doc/adr` (https://martinfowler.com/bliki/ArchitectureDecisionRecord.html). Quyết định trải nhiều codebase thì không đặt được trong một repo sản phẩm.",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import re",
          "from pathlib import Path",
          "",
          "STATUS = re.compile(r\"^status:\\s*(.+)$\", re.M)",
          "SUPERSEDED = re.compile(r\"superseded by ADR-(\\d{4})\")",
          "",
          "def check(root=\"doc/adr\"):",
          ["    adrs = {p.name[:4]: p.read_text(encoding=\"utf-8\") for p in Path(root).glob(\"[0-9][0-9][0-9][0-9]-*.md\")}", "Tên file dạng 0007-use-grpc.md; key là số ADR."],
          "    errors = []",
          "    for num, text in sorted(adrs.items()):",
          "        m = STATUS.search(text)",
          ["        status = m.group(1).strip().strip(\"\\\"'\") if m else \"\"", "MADR có thể bọc status trong dấu nháy."],
          "        if not status:",
          "            errors.append(f\"ADR-{num}: thiếu status\")",
          "        link = SUPERSEDED.search(status)",
          ["        if link and link.group(1) not in adrs:", "Link thay thế phải trỏ tới ADR có thật."],
          "            errors.append(f\"ADR-{num}: trỏ tới ADR-{link.group(1)} không tồn tại\")",
          ["        if status == \"accepted\" and \"## Confirmation\" not in text:", "Mọi quyết định còn hiệu lực phải nói cách kiểm."],
          "            errors.append(f\"ADR-{num}: accepted nhưng thiếu mục Confirmation\")",
          "    return errors",
          "",
          ["def test_adr_records_are_consistent():", "pytest chạy hàm này trong CI."],
          "    errors = check()",
          "    assert not errors, errors",
        ],
      },
    },
    {
      title: "Tech radar: bốn vòng",
      intro: "Tech radar cho cả tổ chức thấy công nghệ nào nên dùng; ADR giải thích vì sao một công nghệ đổi vòng.",
      table: {
        head: ["Vòng", "Nghĩa", "ADR đi kèm"],
        rows: [
          {
            cells: ["Adopt", "Nên cân nhắc dùng nghiêm túc.", "ADR chọn công nghệ làm mặc định."],
            why: "Định nghĩa bốn vòng lấy từ FAQ của Thoughtworks Technology Radar (https://www.thoughtworks.com/radar/faq).",
          },
          {
            cells: ["Trial", "Sẵn sàng dùng nhưng chưa được chứng minh bằng Adopt.", "ADR thử ở một service, ghi tiêu chí để lên Adopt."],
            why: "Tiêu chí lên vòng nên là phép đo, ví dụ p99 hoặc số sự cố sau một quý; cột này là cách áp dụng, không phải quy định của Thoughtworks.",
          },
          {
            cells: ["Assess", "Đáng tìm hiểu kỹ, chưa cần thử thật.", "Thường chưa cần ADR; spike hoặc ghi chú là đủ."],
            why: "Quyết định chưa ràng buộc ai thì chưa phải quyết định kiến trúc; đây là suy luận, không phải luật của radar.",
          },
          {
            cells: ["Caution", "Ngành có thể đã chấp nhận nhưng trải nghiệm không tốt.", "ADR superseded bản cũ và ghi lộ trình bỏ dần."],
            why: "FAQ hiện tại gọi vòng thứ tư là Caution (https://www.thoughtworks.com/radar/faq). Đưa một công nghệ vào Caution thường kéo theo ADR mới thay ADR đã chọn nó.",
          },
        ],
      },
      points: [
        {
          t: "**Bốn góc phần tư**: Techniques, Platforms, Tools, Languages & Frameworks.",
          why: "Thoughtworks khuyến khích tổ chức tự dựng radar riêng; công cụ Build Your Own Radar nhận Google Sheet, CSV hoặc JSON với cột name, ring, quadrant, isNew, description (https://www.thoughtworks.com/radar/byor).",
        },
        {
          t: "**ADR ghi thay đổi radar** mà quyết định gây ra, để radar và ADR không lệch nhau.",
          why: "Trong mô hình advice process, tech radar của tổ chức là một trong bốn phần hỗ trợ cùng ADR, advisory forum và nguyên tắc do team tự viết (https://martinfowler.com/articles/scaling-architecture-conversationally.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Sửa thẳng ADR đã accepted** làm mất lịch sử vì sao từng chọn khác.",
          why: "Người đọc sau thấy quyết định mới mà không thấy bối cảnh cũ, nên dễ lặp lại tranh luận đã có lời đáp. Fowler: superseded thay vì sửa (https://martinfowler.com/bliki/ArchitectureDecisionRecord.html).",
        },
        {
          t: "**ADR nằm ở wiki xa code** nên không ai cập nhật khi code đổi.",
          why: "Thoughtworks Radar từng xếp Lightweight ADR vào Adopt và khuyên lưu trong source control thay vì wiki (https://www.thoughtworks.com/radar/techniques/lightweight-architecture-decision-records).",
        },
        {
          t: "**ADR không có Confirmation** thì code lệch dần mà không ai biết.",
          why: "MADR ghi mục Confirmation tuy tuỳ chọn nhưng có trong nhiều ADR (https://adr.github.io/madr/). Một test như ví dụ trên chặn ADR accepted thiếu mục này ngay trong CI.",
        },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn senior: kể một ADR bạn viết, option bị loại, và cách bạn biết code vẫn theo quyết định đó.", why: "Câu trả lời mạnh nhắc tới phép kiểm tự động hoặc review định kỳ, và lần quyết định bị superseded khi bối cảnh đổi." },
  ],
  cards: [
    ["Đưa một công nghệ từ Adopt sang Caution trên radar thì ADR nào thay đổi?", "Viết ADR mới thay ADR đã chọn công nghệ đó; bản cũ thành superseded, ADR mới ghi lộ trình bỏ dần."],
    ["Mục Confirmation của MADR dùng để làm gì?", "Nói cách kiểm code còn theo quyết định: review hoặc test tự động như test kiến trúc trong CI."],
    ["Luật duy nhất của advice process là gì?", "Ai cũng được ra quyết định kiến trúc, nhưng phải hỏi người bị ảnh hưởng và người có chuyên môn trước."],
  ],
});
