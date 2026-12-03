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
  sections: [
    {
      title: "Bảy bước nắm một codebase",
      intro: "Mỗi bước dùng thứ bước trước dựng lên: chạy được rồi mới lần theo, có bản đồ rồi mới biết chỗ nào đáng đọc kỹ.",
      flow: true,
      points: [
        {
          t: "**Chạy được local** — build, chạy test, gọi thử một endpoint; chỗ nào vấp thì ghi vào README.",
          why: "Chưa chạy được thì không kiểm được giả thuyết nào về code, chỉ đoán. Người mới thấy rõ bước thiếu trong tài liệu mà người cũ đã quen bỏ qua, nên ghi lại là đóng góp đầu tiên.",
        },
        {
          t: "**Vẽ bản đồ thô** — liệt kê các app, kho dữ liệu và hệ thống ngoài mà codebase gọi tới.",
          why: "C4 model nói không cần cả bốn mức sơ đồ; system context và container đủ cho phần lớn team (https://c4model.com/diagrams). Một trang vẽ tay đủ để biết request có thể đi đâu.",
        },
        {
          t: "**Tìm hotspot** — file sửa nhiều nhất trong năm qua là chỗ cần hiểu kỹ trước.",
          why: "CodeScene tìm hotspot bằng tần suất sửa và chất lượng code; ví dụ của họ có hotspot chiếm 1,2% codebase nhưng nhận 12,5% công sức phát triển (https://codescene.io/docs/guides/technical/hotspots.html). Việc sắp tới của bạn gần như chắc chạm vào đó.",
        },
        {
          t: "**Lần theo một request** — chọn một luồng nghiệp vụ chính, đi từ route tới query bằng debugger hoặc trace.",
          why: "Một luồng xuyên suốt cho thấy layer, convention, cách xử lý lỗi và transaction cùng lúc. Trace production cho biết hop thật, kể cả hop qua queue mà đọc code dễ bỏ sót.",
        },
        {
          t: "**Đọc test của vùng đó** — test cho biết hành vi được cam kết và các input biên.",
          why: "Tên test thường là câu mô tả hành vi; test cho edge case lộ ra những luật nghiệp vụ không ghi ở đâu khác. Vùng không có test là vùng phải cẩn thận nhất khi sửa.",
        },
        {
          t: "**Hỏi git vì sao** — với dòng khó hiểu, tìm commit đưa nó vào và đọc PR, ticket đi kèm.",
          why: "Code cho biết làm gì, commit message và PR cho biết vì sao. Dòng trông thừa thường là bản vá cho một sự cố cũ; xoá nó trước khi biết lý do là gọi lại sự cố đó.",
        },
        {
          t: "**Thử bằng thay đổi nhỏ** — sửa một bug nhỏ hoặc thêm log, chạy test, gửi PR để người cũ review.",
          why: "Review của người cũ chỉ ra ngay chỗ bạn hiểu sai convention. Muốn sửa code chưa có test thì chốt hành vi bằng characterization test trước (topic Refactoring & Code Smell).",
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
            why: "`-C` dò dòng chuyển hoặc chép từ file khác; lặp ba lần thì dò trong mọi commit, không chỉ commit hiện tại (https://git-scm.com/docs/git-blame).",
          },
          {
            cells: ["Commit nào thêm hoặc xoá chuỗi này?", "`git log -S\"tên_hàm\"`"],
            why: "`-S` tìm commit làm đổi số lần xuất hiện của chuỗi trong file; `-G` thì tìm commit có dòng thêm hoặc xoá khớp regex, kể cả khi số lần không đổi (https://git-scm.com/docs/git-log).",
          },
          {
            cells: ["Hàm này thay đổi qua những commit nào?", "`git log -L :tên_hàm:<file>`"],
            why: "`-L` lần theo một khoảng dòng hoặc một hàm (tìm theo regex tên hàm) qua lịch sử và in patch (https://git-scm.com/docs/git-log).",
          },
          {
            cells: ["File này trước khi đổi tên có lịch sử gì?", "`git log --follow -- <file>`"],
            why: "`--follow` tiếp tục lịch sử qua lần đổi tên, chỉ dùng được cho một file (https://git-scm.com/docs/git-log).",
          },
          {
            cells: ["File nào bị sửa nhiều nhất năm qua?", "`git log --since=1.year --format= --name-only | sort | uniq -c | sort -rn`"],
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
          why: "Code xấu có thể đang che một ràng buộc thật: thứ tự gọi, retry, xử lý dữ liệu cũ. Tìm commit gốc trước; nợ kỹ thuật thật thì xếp vào kế hoạch trả nợ (topic Nợ kỹ thuật).",
        },
        {
          t: "**Tin tài liệu hơn code** — docs và comment có thể lỗi thời; code đang chạy và test mới là sự thật.",
          why: "Tài liệu không có test nào đánh đỏ khi nó sai. Thấy docs lệch code thì sửa docs trong cùng PR.",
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
