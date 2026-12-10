BK.topic({
  id: "ai-cc-workflows",
  track: "ai",
  section: "ai-claude-code",
  title: "Làm việc hiệu quả với Claude Code",
  goal: "Dẫn một việc từ prompt tới PR có kiểm chứng, và khám phá được codebase lạ",
  needs: ["ai-cc-sessions"],
  tldr: {
    t: "Một việc tốt đi theo vòng: **prompt cụ thể**, khám phá và duyệt kế hoạch trước khi sửa, cho Claude **một check chạy được**, đòi bằng chứng rồi mới commit. Lệch hướng thì sửa sớm.",
    why: "Theo docs, session hỏng thường vì bốn lý do: thiếu thông tin không có trong repo, không có cách tự kiểm, luật bắt buộc chỉ dặn bằng lời, hoặc tốn quá nhiều (https://code.claude.com/docs/en/best-practices). Topic này lo hai loại đầu bằng thói quen làm việc; luật bắt buộc thuộc hook và permission.",
  },
  story: {
    problem: "Prompt mơ hồ, Claude sửa ngay rồi báo xong; lỗi chỉ lộ khi bạn tự chạy thử, sau ba lượt sửa đi sửa lại.",
    idea: "Bạn nói rõ đích và cách kiểm, duyệt kế hoạch trước khi sửa, để Claude tự chạy check và sửa tới khi qua.",
    tradeoff: "Tốn vài phút viết prompt và đọc plan, đổi lại ít vòng sửa sai và ít lần bạn phải tự làm người test.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-workflows.svg",
      caption: "Sáu bước đánh số như mục Một vòng việc: prompt cụ thể, khám phá trong plan mode, duyệt kế hoạch, code kèm check, review độc lập, commit và mở PR; dải vàng là các thao tác sửa hướng dùng được ở mọi bước.",
      source: "https://code.claude.com/docs/en/best-practices",
    },
  ],
  sections: [
    {
      title: "Một vòng việc: từ prompt tới PR",
      intro: "Sáu bước cho một việc có sửa code. Bạn làm bước 1, 3, 5, 6; Claude làm bước 2, 4. Bước 2, 3 dành cho thay đổi muốn xem trước.",
      flow: true,
      points: [
        {
          t: "**Viết prompt cụ thể** — nêu file hay thư mục, triệu chứng, và thế nào thì tính là xong.",
          why: "Prompt cụ thể đưa cho Claude thông tin nó không tự có, nên thường tiết kiệm một lượt sửa về sau (https://code.claude.com/docs/en/best-practices#write-a-specific-prompt). Không cần chỉ từng file phải đọc hay lệnh phải chạy: Claude tự tìm phần đó (https://code.claude.com/docs/en/how-claude-code-works#delegate-dont-dictate).",
        },
        {
          t: "**Khám phá trong plan mode** — Claude tìm, đọc file và chạy lệnh khám phá rồi viết kế hoạch, chưa sửa file.",
          why: "Vào plan mode bằng `Shift+Tab`, thêm `/plan` trước một prompt, hoặc chạy `claude --permission-mode plan` (https://code.claude.com/docs/en/permission-modes#analyze-before-you-edit-with-plan-mode). Tool sửa file bị chặn cho tới khi bạn duyệt, nhưng lệnh shell chạy lúc lập kế hoạch vẫn có thể đổi file. Cơ chế chặn nằm ở topic Quyền & permission mode.",
        },
        {
          t: "**Duyệt kế hoạch** — đọc plan, sửa trực tiếp bằng `Ctrl+G` nếu cần, rồi chọn duyệt hoặc \"No, keep planning\".",
          why: "`Ctrl+G` mở plan trong trình soạn thảo mặc định; hai lựa chọn duyệt khác nhau ở chỗ Claude sửa tiếp ở auto mode hay hỏi bạn từng lần sửa (https://code.claude.com/docs/en/permission-modes#review-and-approve-a-plan). Duyệt xong thì session rời plan mode. Plan được ghi ra file và nạp lại sau mỗi lần compact, nên sống qua session dài hơn lịch sử hội thoại (https://code.claude.com/docs/en/large-codebases#scope-and-plan-changes-that-span-packages).",
        },
        {
          t: "**Code kèm một check** — Claude sửa, chạy test, build, lint hay chụp ảnh, đọc lỗi và sửa tới khi check qua.",
          why: "Claude dừng khi việc trông như xong. Nếu không có gì báo đạt hay trượt, cảm giác \"trông như xong\" là căn cứ duy nhất của nó, và bạn thành người phải chạy thử (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run). Check có thể là file test, exit code của build, linter, script so output với fixture, hay ảnh chụp trình duyệt cạnh mockup.",
        },
        {
          t: "**Bằng chứng và review độc lập** — xem lệnh đã chạy kèm output; cho một reviewer chưa thấy hội thoại so diff với spec.",
          why: "Câu \"all tests pass\" một mình nói rất ít, còn đọc output nhanh hơn tự chạy lại. Lệnh `/code-review` review diff trong một subagent mới chưa thấy cuộc hội thoại (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run). Khi tự viết prompt review, dặn reviewer bỏ qua chuyện style. Được bảo tìm lỗi thì kiểu gì nó cũng tìm ra vài thứ, và sửa hết mọi ý sẽ đẻ thêm lớp trừu tượng và test thừa (https://code.claude.com/docs/en/best-practices#review-against-your-spec).",
        },
        {
          t: "**Commit và mở PR** — bảo Claude tạo PR, đọc lại mô tả trước khi gửi, rồi `/clear` trước việc không liên quan.",
          why: "Claude tạo PR khi bạn yêu cầu, và `claude --from-pr <số PR>` mở danh sách session gắn với PR đó để quay lại sau (https://code.claude.com/docs/en/common-workflows#create-pull-requests). `/clear` giữa hai việc khác nhau để việc sau không gửi kèm lịch sử của việc trước (https://code.claude.com/docs/en/best-practices#keep-cost-and-context-down).",
        },
      ],
    },
    {
      title: "Viết prompt cụ thể",
      intro: "Prompt tốt mang thứ Claude không đọc được từ repo: triệu chứng, mẫu muốn theo, phạm vi, định nghĩa xong.",
      table: {
        head: ["Thay vì", "Viết", "Thêm được gì"],
        rows: [
          {
            cells: ["\"sửa lỗi login\"", "Login lỗi khi session hết hạn; xem token refresh ở `src/auth/`, viết test rồi sửa.", "Triệu chứng, chỗ cần xem và cách biết đã sửa xong."],
            why: "Đây là ví dụ \"instead of / try\" của docs, viết lại bằng tiếng Việt (https://code.claude.com/docs/en/best-practices#write-a-specific-prompt). Test tái hiện lỗi vừa là đích, vừa là check Claude tự chạy khi code.",
          },
          ["\"thêm widget lịch\"", "Theo mẫu `HotDogWidget.php`, làm widget chọn tháng và lật năm; không thêm thư viện.", "Mẫu có sẵn để theo và một ràng buộc."],
          {
            cells: ["\"làm trang settings\"", "Làm trang settings theo mockup. be ambitious: trạng thái rỗng, lỗi, luồng lưu.", "Phạm vi bạn mong muốn, thứ chỉ bạn biết."],
            why: "Claude thường hiểu yêu cầu theo hướng hẹp và làm bản nhỏ nhất thoả yêu cầu, vì không thấy bạn kỳ vọng tới đâu. Cụm `be ambitious` nói về phạm vi, không phải về độ khó suy nghĩ (https://code.claude.com/docs/en/best-practices#write-a-specific-prompt).",
          },
          {
            cells: ["\"thêm rate limit\" khi chưa nghĩ kỹ", "Phỏng vấn tôi tới khi đủ để viết spec, rồi ghi spec ra `SPEC.md`.", "Claude hỏi những phần bạn chưa chốt."],
            why: "Claude hỏi dạng trắc nghiệm về phần còn mở, như giới hạn theo user hay theo key và request vượt ngưỡng thì sao. Có `SPEC.md` rồi thì mở session mới để làm, bắt đầu với context sạch và một định nghĩa xong bằng văn bản (https://code.claude.com/docs/en/best-practices#brainstorm-with-claude-first).",
          },
        ],
      },
      points: [
        {
          t: "**Đưa thứ đã có** — đừng tả lại: gõ `@` kèm đường dẫn để đính nội dung file, dán ảnh chụp lỗi, hoặc pipe output vào `claude -p`.",
          why: "Ảnh dán bằng `Ctrl+V` (trên Windows và WSL là `Alt+V`) hoặc kéo thả (https://code.claude.com/docs/en/common-workflows#work-with-images). `@` file còn kéo theo CLAUDE.md ở thư mục của file và các thư mục cha (https://code.claude.com/docs/en/common-workflows#reference-files-and-directories). Ví dụ pipe: `cat error.log | claude -p \"chuyện gì đang xảy ra\"` (https://code.claude.com/docs/en/best-practices#write-a-specific-prompt).",
        },
        {
          t: "**Effort mới là công tắc** — cụm như `think step by step` chỉ là một lời nhắc bình thường trong prompt; mức suy nghĩ do effort quyết định.",
          why: "Cụm như vậy chỉ đẩy nhẹ Claude trong mức effort đang đặt, không nâng mức đó lên (https://code.claude.com/docs/en/best-practices#write-a-specific-prompt). Cách đổi effort nằm ở topic Context, model & chi phí phiên.",
        },
      ],
    },
    {
      title: "Chọn mức chặt của check",
      intro: "Cùng một check có thể giao theo bốn mức, từ Claude tự quyết tới harness ép.",
      table: {
        head: ["Cách giao check", "Ai quyết khi nào là xong", "Hợp khi"],
        rows: [
          {
            cells: ["Ghi trong prompt: \"chạy test auth, sửa tới khi qua\".", "Claude tự quyết lúc nó thấy đủ.", "Mọi việc thường ngày; không cần cài gì."],
            why: "Đây là mức mặc định và đủ cho phần lớn việc (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run). Lệnh chạy check là dòng có ích nhất trong CLAUDE.md, như ví dụ code dưới bảng.",
          },
          {
            cells: ["Đặt `/goal` với điều kiện cụ thể.", "Một model riêng kiểm điều kiện sau mỗi lượt.", "Chạy nền lâu, Claude hay dừng lại tóm tắt giữa chừng."],
            why: "Goal đẩy Claude làm tiếp khi nó kết thúc lượt bằng bản tóm tắt tiến độ trong khi việc còn dở (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run). Cách dùng chi tiết nằm ở topic Lịch chạy, goal & channel.",
          },
          {
            cells: ["`Stop` hook chạy script kiểm.", "Harness: script thoát mã 2 thì Claude phải làm tiếp.", "Check không được phép bỏ qua, ví dụ typecheck."],
            why: "Hook do Claude Code thực thi, không phụ thuộc model có nhớ lời dặn hay không (https://code.claude.com/docs/en/best-practices#enforce-the-check-with-a-stop-hook). Cấu hình và giới hạn số lần chặn liên tiếp nằm ở topic Hook: ép luật bằng code.",
          },
          {
            cells: ["Reviewer khác: `/code-review` hoặc subagent chỉ đọc.", "Một context chưa thấy cách code được viết.", "Muốn bắt lỗi người viết không tự thấy."],
            why: "Reviewer mới có ích vì nó không thấy lập luận của bạn; giao cùng việc cho subagent thì không ra câu trả lời giỏi hơn (https://code.claude.com/docs/en/best-practices#what-you-can-stop-doing). Cách định nghĩa subagent chỉ đọc nằm ở topic Subagent trong Claude Code.",
          },
        ],
      },
      code: {
        lang: "markdown",
        lines: [
          ["# Kiểm tra", "đoạn CLAUDE.md ví dụ"],
          ["- Test một file: `npm test -- src/__tests__/routes/users.test.ts`", "lệnh cụ thể, chạy được ngay"],
          "- Typecheck: `pnpm tsc --noEmit`",
          ["- Xong = test liên quan và typecheck đều qua; báo lại lệnh đã chạy kèm output.", "định nghĩa xong + đòi bằng chứng"],
        ],
      },
    },
    {
      title: "Sửa hướng sớm",
      intro: "Xem kỹ phút đầu; thấy Claude đi lệch thì can thiệp ngay, đừng đợi nó làm xong.",
      table: {
        head: ["Thao tác", "Tác dụng", "Dùng khi"],
        rows: [
          {
            cells: ["`Esc`", "Dừng Claude ngay, giữ mọi thứ đã làm tới lúc đó.", "Claude đang đi sai hướng."],
            why: "Tool call đang chạy bị huỷ và Claude chờ chỉ dẫn tiếp; tin nhắn đã xếp hàng được gửi tiếp theo (https://code.claude.com/docs/en/how-claude-code-works#interrupt-and-steer).",
          },
          {
            cells: ["Gõ lời sửa rồi `Enter` khi Claude đang chạy", "Tin nhắn xếp hàng; Claude đọc ngay sau tool call hiện tại.", "Hướng gần đúng, chỉ cần chỉnh nhẹ."],
            why: "Claude đọc tin nhắn xếp hàng ngay trong lượt đó và điều chỉnh trước bước kế, không phải dừng hẳn (https://code.claude.com/docs/en/how-claude-code-works#interrupt-and-steer).",
          },
          {
            cells: ["`/rewind` hoặc `Esc` hai lần khi ô nhập trống", "Quay code, hội thoại hoặc cả hai về một prompt trước.", "Muốn thử hướng táo bạo rồi quay lại nếu hỏng."],
            why: "Checkpoint chỉ phủ file Claude sửa bằng tool sửa file; file chỉ bị lệnh Bash đụng tới thì không được khôi phục (https://code.claude.com/docs/en/best-practices#steer-the-session). Cơ chế chi tiết nằm ở topic Session, checkpoint & rewind.",
          },
          {
            cells: ["`/clear` rồi viết prompt mới", "Bắt đầu lại với context sạch.", "Đã sửa cùng một chỗ hai lần mà vẫn sai."],
            why: "Lần sửa thứ ba chỉ thêm vào một hội thoại đã chứa hai lần thử hỏng mà Claude vẫn đọc lại mỗi lượt. Một prompt mới gộp điều vừa học gần như luôn tốt hơn (https://code.claude.com/docs/en/best-practices#steer-the-session).",
          },
          {
            cells: ["`/btw` kèm câu hỏi", "Trả lời câu hỏi nhanh mà không ghi vào lịch sử.", "Hỏi ngoài lề giữa lúc đang làm việc chính."],
            why: "Câu trả lời của `/btw` không thêm gì vào lịch sử, nên lượt sau của việc chính không phải gửi kèm câu hỏi phụ đó (https://code.claude.com/docs/en/best-practices#steer-the-session).",
          },
        ],
      },
    },
    {
      title: "Khám phá codebase lạ hoặc monorepo",
      intro: "Đi từ rộng tới hẹp, và để kết quả khám phá nằm trong file chứ không chỉ trong hội thoại. Năm bước dưới đây theo thứ tự.",
      flow: true,
      points: [
        {
          t: "**Chọn chỗ khởi động** — chạy `claude` ở gốc repo khi việc xuyên nhiều package; ở thư mục package khi việc gói trong một package.",
          why: "Thư mục khởi động quyết định file nào Claude đọc và sửa được mà không cần cấp thêm quyền và CLAUDE.md nào nạp lúc mở (https://code.claude.com/docs/en/large-codebases#choose-where-to-start-claude). Thay đổi xuyên package nên giao trọn trong một session và lập plan trước, để các quyết định ở từng package nhất quán (https://code.claude.com/docs/en/large-codebases#scope-and-plan-changes-that-span-packages).",
        },
        {
          t: "**Hỏi rộng trước** — xin tổng quan codebase, các pattern kiến trúc chính, data model, rồi một bảng thuật ngữ riêng của dự án.",
          why: "Docs khuyên bắt đầu bằng câu hỏi rộng rồi thu hẹp dần, hỏi cả quy ước code và pattern dự án đang dùng (https://code.claude.com/docs/en/common-workflows#get-a-quick-codebase-overview).",
        },
        {
          t: "**Tìm rồi mới đọc** — bảo Claude tìm file của một tính năng bằng từ ngữ domain, rồi hỏi chúng phối hợp ra sao.",
          why: "Claude tìm file liên quan trước, sau đó mới đọc chúng để hiểu code (https://code.claude.com/docs/en/how-claude-code-works#tools). Sau đó lần theo một luồng xử lý, ví dụ đăng nhập từ front-end tới database; dùng đúng từ ngữ domain giúp tìm trúng (https://code.claude.com/docs/en/common-workflows#find-relevant-code). Plugin code intelligence nối Claude với language server để nhảy tới định nghĩa và tìm chỗ gọi thay vì quét file.",
        },
        {
          t: "**Tìm kiếm rộng ở subagent** — để việc đọc nhiều file chạy trong context riêng, chỉ bản tóm tắt quay về hội thoại chính.",
          why: "Claude tự giao tìm kiếm rộng cho subagent Explore có sẵn; bạn cũng có thể nói \"dùng subagent điều tra cách auth xử lý token refresh\" (https://code.claude.com/docs/en/best-practices#know-what-subagents-cost, https://code.claude.com/docs/en/common-workflows#delegate-research-to-subagents). Subagent tốn thêm token và phải tự gom lại context, nên chỉ đáng khi output dài hay ồn (https://code.claude.com/docs/en/best-practices#know-what-subagents-cost).",
        },
        {
          t: "**Ghi phát hiện ra file** — bảo Claude ghi điều đã hiểu vào một file ghi chú hay spec trên đĩa, để session sau đọc lại.",
          why: "Mỗi session mới bắt đầu với context trống, và compact có thể làm mất chỉ dẫn chi tiết đầu hội thoại (https://code.claude.com/docs/en/how-claude-code-works#work-with-sessions). File trên đĩa thì vẫn còn, nhưng session mới chỉ thấy khi bạn `@` nó hoặc bảo Claude đọc. Docs dùng cách này với `SPEC.md`: viết spec ở một session, làm ở session mới (https://code.claude.com/docs/en/best-practices#brainstorm-with-claude-first). Riêng plan của plan mode được nạp lại tự động sau mỗi lần compact (https://code.claude.com/docs/en/large-codebases#scope-and-plan-changes-that-span-packages).",
        },
      ],
      code: {
        lang: "text",
        lines: [
          ["cho tôi tổng quan codebase này", "bước 2: rộng"],
          "dữ liệu chính được mô hình hoá thế nào? viết bảng thuật ngữ riêng của dự án",
          ["tìm các file xử lý xác thực người dùng", "bước 3: tìm"],
          "các file đó phối hợp với nhau ra sao?",
          ["lần theo luồng đăng nhập từ front-end tới database", "bước 3: lần luồng"],
          ["dùng subagent điều tra cách auth xử lý token refresh, trả tóm tắt ngắn", "bước 4"],
          ["ghi những gì vừa hiểu về auth vào docs/auth-notes.md", "bước 5"],
        ],
      },
    },
    {
      title: "Cấu hình giúp codebase lớn",
      intro: "Các cấu hình này thu hẹp thứ Claude nạp và đọc; mỗi cái thuộc một topic khác, ở đây chỉ để biết chọn gì.",
      table: {
        head: ["Muốn", "Dùng", "Học ở topic"],
        rows: [
          ["Chỉ nạp quy ước của phần đang làm.", "CLAUDE.md theo thư mục, bỏ file không cần bằng `claudeMdExcludes`.", "CLAUDE.md, rules & auto memory."],
          ["Chặn đọc code sinh ra hay vendor.", "Rule `Read` trong `permissions.deny`.", "Quyền & permission mode."],
          ["Sửa cả package bên cạnh từ một session.", "Cờ `--add-dir` hoặc setting `additionalDirectories`.", "Quyền & permission mode."],
          ["Worktree chỉ chứa thư mục cần.", "Setting `worktree.sparsePaths`.", "Song song: team, workflow, worktree."],
          {
            cells: ["Tìm định nghĩa, chỗ gọi mà không quét file.", "Plugin code intelligence cho ngôn ngữ của repo.", "Plugin & marketplace."],
            why: "Plugin này cần binary language server của ngôn ngữ trên máy từng người (https://code.claude.com/docs/en/large-codebases#reduce-file-reads-with-code-intelligence).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Session thập cẩm** — dồn nhiều việc không liên quan vào một session làm mỗi lượt sau gửi kèm lịch sử của mọi việc trước.",
          why: "Mỗi request gửi lại cả hội thoại, nên việc thứ tư vẫn trả cho lịch sử của ba việc trước; `/clear` giữa các việc không tốn gì (https://code.claude.com/docs/en/best-practices#keep-cost-and-context-down).",
        },
        {
          t: "**Tin \"xong\" không có bằng chứng** — chấp nhận bản tóm tắt của Claude mà không xem lệnh và output.",
          why: "Với session bạn không ngồi xem, lệnh đã chạy kèm output hay ảnh chụp là bằng chứng duy nhất bạn có (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run).",
        },
        {
          t: "**Nhấn mạnh bằng chữ in hoa** — thêm IMPORTANT hay viết hoa cả dòng mỗi khi Claude bỏ sót một lời dặn.",
          why: "Model hiện tại làm theo dòng viết bình thường, còn nhấn mạnh quá dễ khiến Claude áp luật cả chỗ không cần. Luật không được có ngoại lệ thì chuyển thành hook hay deny rule (https://code.claude.com/docs/en/best-practices#what-you-can-stop-doing).",
        },
        {
          t: "**Giục \"làm tới khi xong\"** — lời giục kiểu này dễ gây làm quá tay hơn là chữa được lúc Claude dừng sớm.",
          why: "Model hiện tại thường tự đi hết việc đã thống nhất. Dừng sớm thì nói `continue`; việc chạy không người xem thì dùng `/goal` hay `Stop` hook (https://code.claude.com/docs/en/best-practices#what-you-can-stop-doing).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Claude dùng được ngay các CLI như `gh`; với CLI lạ, chỉ cần bảo nó đọc `--help`.",
      why: "Có `gh` đã đăng nhập, Claude tự mở PR và đọc comment review mà không cần giải thích thêm (https://code.claude.com/docs/en/best-practices#connect-the-tools-claude-needs).",
    },
  ],
  cards: [
    ["Vì sao nên có một check pass/fail trước khi để Claude code?", "Thiếu check, Claude dừng khi việc trông như xong. Có check, nó tự chạy, đọc lỗi và sửa tới khi qua."],
    ["Phải đọc một codebase lạ lớn: bắt đầu thế nào?", "Chọn đúng thư mục khởi động, hỏi tổng quan rộng, tìm rồi mới đọc, giao tìm kiếm rộng cho subagent, ghi phát hiện ra file."],
    ["Giao việc cho subagent có cho câu trả lời giỏi hơn không?", "Không. Subagent cho chạy song song, giữ output ồn ngoài hội thoại chính, hoặc review với mắt mới; đổi lại tốn thêm token."],
  ],
});
