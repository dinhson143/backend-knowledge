BK.topic({
  id: "code-reading-codebase",
  track: "code",
  section: "code-collab",
  title: "Đọc codebase lạ",
  goal: "Nắm codebase mới bằng cách chạy nó, lần theo một request, hỏi git history, tìm hotspot",
  needs: ["code-debugging"],
  tldr: {
    t: "Không đọc từ file đầu tới cuối. Chạy được local, lần theo **một request** từ entrypoint tới database, hỏi **git history** vì sao code như vậy, và tập trung vào file sửa nhiều nhất.",
    why: "Codebase vài trăm nghìn dòng không đọc hết được, và phần lớn không cần cho việc trước mắt. Hoạt động sửa code thường dồn vào vài module (https://codescene.io/docs/guides/technical/hotspots.html), nên hiểu kỹ vài chỗ đó đáng hơn lướt tất cả.",
  },
  story: {
    problem: "Người mới mở thư mục `src`, đọc từng file theo thứ tự chữ cái, một tuần sau vẫn không sửa được bug đầu tiên.",
    idea: "Đọc theo câu hỏi: request này đi đâu, dòng này vì sao tồn tại, file nào đổi liên tục.",
    tradeoff: "Hiểu sâu một lát cắt nhưng còn mù phần khác, nên phải ghi lại chỗ chưa biết và hỏi người cũ.",
  },
  diagrams: [
    {
      src: "content/svg/code-reading-codebase-trace.svg",
      caption: "Bảy bước nắm codebase lạ trên ví dụ POST /orders: chạy local, bản đồ thô, hotspot, lần theo request từ route tới Postgres và queue, đọc test, hỏi git vì sao, PR nhỏ đầu tiên.",
      source: "https://codescene.io/docs/guides/technical/hotspots.html",
    },
  ],
  sections: [
    {
      title: "Bảy bước nắm một codebase",
      intro: "Mỗi bước dùng thứ bước trước dựng lên: chạy được rồi mới lần theo, có bản đồ rồi mới biết chỗ nào đáng đọc kỹ.",
      flow: true,
      points: [
        {
          t: "**Chạy được local** — build, chạy test, gọi thử một endpoint; chỗ nào vấp thì ghi vào README.",
          why: "Chưa chạy được thì không kiểm được giả thuyết nào về code, chỉ đoán. Google coi tài liệu như code: đưa vào source control, có review, và sửa cùng change với code nó mô tả (https://abseil.io/resources/swe-book/html/ch10.html). Xem Reproducible Dev Environment.",
        },
        {
          t: "**Vẽ bản đồ thô** — liệt kê các app, kho dữ liệu và hệ thống ngoài mà codebase gọi tới.",
          why: "C4 model nói không cần cả bốn mức sơ đồ; system context và container đủ cho phần lớn team (https://c4model.com/diagrams). Một trang vẽ tay đủ để biết request có thể đi đâu. Xem C4 Model: vẽ sơ đồ kiến trúc.",
        },
        {
          t: "**Tìm hotspot** — file sửa nhiều nhất trong năm qua là chỗ cần hiểu kỹ trước.",
          why: "CodeScene tìm hotspot bằng tần suất sửa và chất lượng code; ví dụ của họ có hotspot chiếm 1,2% codebase nhưng nhận 12,5% công sức phát triển và chứa 45% số bug được sửa (https://codescene.io/docs/guides/technical/hotspots.html). Việc sắp tới của bạn nhiều khả năng chạm vào đó.",
        },
        {
          t: "**Lần theo một request** — chọn một use case chính, đi từ route tới query bằng debugger hoặc trace.",
          why: "Một đường đi xuyên suốt cho thấy layer, convention, cách xử lý lỗi và transaction cùng lúc. Trace production cho biết hop thật, kể cả hop qua queue mà đọc code dễ bỏ sót. Xem Observability: log, metric, trace.",
        },
        {
          t: "**Đọc test của vùng đó** — test cho biết hành vi được cam kết và các input biên.",
          why: "Software Engineering at Google viết rằng đọc tên các test method là đủ nắm hệ thống làm những hành vi gì; test rõ ràng là tài liệu và ví dụ dùng (https://abseil.io/resources/swe-book/html/ch12.html). Vùng không có test là vùng phải cẩn thận nhất khi sửa.",
        },
        {
          t: "**Hỏi git vì sao** — với dòng khó hiểu, tìm commit đưa nó vào và đọc PR, ticket đi kèm.",
          why: "Hướng dẫn gửi patch của Git yêu cầu commit message giải thích vấn đề, vì sao cách sửa tốt hơn và phương án đã bỏ (https://git-scm.com/docs/SubmittingPatches). Dòng trông thừa thường là bản vá cho một sự cố cũ; xoá nó trước khi biết lý do là gọi lại sự cố đó.",
        },
        {
          t: "**Thử bằng thay đổi nhỏ** — sửa một bug nhỏ hoặc thêm log, chạy test, gửi PR để người cũ review.",
          why: "Review của người cũ chỉ ra ngay chỗ bạn hiểu sai convention. Muốn sửa code chưa có test thì chốt hành vi bằng characterization test trước. Xem Refactoring & Code Smell.",
        },
      ],
    },
    {
      title: "Câu hỏi git trả lời được",
      table: {
        head: ["Câu hỏi", "Lệnh"],
        rows: [
          {
            cells: ["Ai sửa dòng này, bỏ qua commit chỉ format?", "`git blame -w --ignore-revs-file .git-blame-ignore-revs <file>`"],
            why: "`-w` bỏ qua thay đổi khoảng trắng; `--ignore-revs-file` coi các commit liệt kê như chưa từng xảy ra, nên dòng được gán cho commit trước đó (https://git-scm.com/docs/git-blame).",
          },
          {
            cells: ["Dòng này được chuyển từ file khác sang?", "`git blame -C -C -C <file>`"],
            why: "Một `-C` dò dòng chép từ file sửa trong cùng commit; hai lần thêm file trong commit tạo ra file; ba lần dò file ở mọi commit (https://git-scm.com/docs/git-blame).",
          },
          {
            cells: ["Commit nào thêm hoặc xoá chuỗi này?", "`git log -S\"tên_hàm\"`"],
            why: "`-S` tìm commit làm đổi số lần xuất hiện của chuỗi trong file; `-G` thì tìm commit có dòng thêm hoặc xoá khớp regex, kể cả khi số lần không đổi (https://git-scm.com/docs/git-log).",
          },
          {
            cells: ["Hàm này thay đổi qua những commit nào?", "`git log -L :tên_hàm:<file>`"],
            why: "`-L` lần theo một khoảng dòng hoặc một hàm, tìm theo regex tên hàm, và in patch (https://git-scm.com/docs/git-log). Mặc định git chỉ nhận dòng bắt đầu bằng chữ cái, `_` hoặc `$` làm đầu hàm; method thụt lề cần `*.py diff=python` trong `.gitattributes` (https://git-scm.com/docs/gitattributes).",
          },
          {
            cells: ["File này trước khi đổi tên có lịch sử gì?", "`git log --follow -- <file>`"],
            why: "`--follow` tiếp tục lịch sử qua lần đổi tên, chỉ dùng được cho một file (https://git-scm.com/docs/git-log).",
          },
          {
            cells: ["File nào bị sửa nhiều nhất năm qua?", "`git log --since=1.year --format= --name-only | sort | uniq -c | sort -rn | head`"],
            why: "`--format=` bỏ phần thông tin commit, `--name-only` in tên file đổi trong mỗi commit; đếm số dòng trùng ra tần suất sửa (https://git-scm.com/docs/git-log).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Đọc theo thứ tự thư mục** — đọc theo câu hỏi cụ thể, dừng khi đã trả lời được.",
          why: "Đọc tuần tự không có câu hỏi thì không biết chi tiết nào quan trọng, và quên gần hết khi gặp lại.",
        },
        {
          t: "**Refactor trước khi hiểu** — chưa biết vì sao code như vậy thì chưa đổi cấu trúc.",
          why: "Code xấu có thể đang che một ràng buộc thật: thứ tự gọi, retry, xử lý dữ liệu cũ. Tìm commit gốc trước; nợ kỹ thuật thật thì xếp vào kế hoạch trả nợ. Xem Nợ kỹ thuật & refactor an toàn.",
        },
        {
          t: "**Tin tài liệu hơn code** — docs và comment có thể lỗi thời; code đang chạy và test mới là sự thật.",
          why: "Theo Software Engineering at Google, tài liệu không có chủ sở hữu sẽ cũ dần và bị bỏ rơi; cách chữa là sửa code và tài liệu trong cùng một change (https://abseil.io/resources/swe-book/html/ch10.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"bạn làm quen codebase mới thế nào\" thì kể bước cụ thể: chạy local, lần một request, git blame, PR nhỏ đầu tiên.",
    "Giữ một file ghi chú các câu hỏi chưa trả lời; mỗi tuần hỏi người cũ một lượt.",
  ],
  cards: [
    ["Tìm commit đã xoá một hàm bằng lệnh nào?", "`git log -S\"tên_hàm\"`: tìm commit làm đổi số lần xuất hiện của chuỗi đó."],
    ["Vì sao nên tìm hotspot khi mới vào codebase?", "Hoạt động sửa dồn vào vài file; hiểu kỹ chúng trước thì việc sắp tới đỡ rủi ro nhất."],
    ["Cần mấy sơ đồ C4 để nắm hệ thống?", "Thường chỉ system context và container; không cần đủ bốn mức."],
  ],
});
