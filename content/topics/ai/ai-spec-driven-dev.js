BK.topic({
  id: "ai-spec-driven-dev",
  track: "ai",
  section: "ai-sdlc",
  title: "Spec-driven development với agent",
  goal: "Viết spec đủ để agent làm theo và kiểm từng tiêu chí chấp nhận trước khi merge",
  needs: ["ai-cc-workflows", "ai-cc-permissions"],
  tldr: {
    t: "**Spec-driven development (SDD)**: viết spec trước, người duyệt, rồi agent mới lập plan, chia task và code. Spec là nguồn sự thật để làm và để kiểm.",
    why: "Spec nói cái gì, vì sao và thế nào là xong; nó thay cho chuỗi prompt rời rạc. GitHub mô tả SDD là cách đối lập với \"vibe coding\": prompt mơ hồ buộc model đoán hàng loạt yêu cầu không nói ra, và đoán sai thường lộ ra muộn. Spec, plan và danh sách task viết rõ giảm số chỗ phải đoán (https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/).",
  },
  story: {
    problem: "Giao việc bằng một câu prompt thì agent tự lấp chỗ trống; code chạy nhưng sai ý, lộ ra khi đã có cả nghìn dòng.",
    idea: "Chốt \"cái gì\" và \"thế nào là xong\" vào một file có người duyệt; mọi bước sau, kể cả kiểm, đọc lại file đó.",
    tradeoff: "Tốn công viết và duyệt spec; với việc nhỏ thì lỗ, và spec dễ cũ đi nếu không ai sửa.",
  },
  diagrams: [
    {
      src: "content/svg/ai-spec-driven-dev.svg",
      caption: "Sáu bước như mục Một vòng SDD: viết spec, người duyệt, plan kỹ thuật, chia task, agent làm, kiểm từng tiêu chí; nét đứt là đọc hoặc ghi file spec và vòng quay lại sửa spec khi kết quả lệch ý định.",
      source: "https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/",
    },
  ],
  sections: [
    {
      title: "Một vòng SDD",
      intro: "Bốn pha specify, plan, tasks, implement của GitHub Spec Kit, thêm cổng duyệt và bước kiểm. Mỗi bước sinh một file; bước sau đọc file của bước trước.",
      flow: true,
      points: [
        {
          t: "**Nêu ý định, viết spec** — người nói muốn gì và vì sao; agent hỏi lại chỗ chưa rõ rồi viết spec ra file.",
          why: "Spec mô tả người dùng, vấn đề và kết quả mong muốn, chưa nói stack (https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/). Tài liệu Claude Code gợi ý khi chưa nghĩ kỹ thì bảo Claude phỏng vấn bạn tới khi đủ để viết spec và ghi vào `SPEC.md`. Sau đó mở phiên mới để làm từ file đó cho context sạch (https://code.claude.com/docs/en/best-practices).",
        },
        {
          t: "**Người duyệt spec** — cổng trước khi có dòng code nào; còn câu hỏi mở thì chưa qua.",
          why: "Template của Spec Kit bắt đánh dấu `[NEEDS CLARIFICATION]` thay vì đoán, và checklist hoàn chỉnh của spec yêu cầu không còn dấu nào (https://github.com/github/spec-kit/blob/main/spec-driven.md). Sửa một dòng spec rẻ hơn nhiều so với sửa code đã viết theo một giả định sai; vì vậy đây là điểm người tham gia đáng giá nhất.",
        },
        {
          t: "**Plan kỹ thuật** — chọn stack, kiến trúc, ràng buộc; spec không đổi, chỉ thêm phần \"làm thế nào\".",
          why: "Ở pha plan, người đưa hướng kỹ thuật (stack, kiến trúc, tuân thủ, mục tiêu hiệu năng, hệ thống cũ cần nối), agent viết plan và có thể sinh vài phương án để so (https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/). Tách \"cái gì\" ổn định khỏi \"thế nào\" hay đổi giúp thử phương án khác mà không viết lại yêu cầu. Plan mode của Claude Code là chỗ làm bước này mà chưa sửa file, xem bài Quyền & permission mode.",
        },
        {
          t: "**Chia task** — plan thành task nhỏ, mỗi task kiểm riêng được và trỏ về tiêu chí nó phục vụ.",
          why: "Kiro dựng đồ thị phụ thuộc giữa các task, gom task độc lập thành từng đợt chạy song song, các đợt chạy nối tiếp (https://kiro.dev/docs/specs/). Task nhỏ cho diff nhỏ, nên người review được thật thay vì lướt một khối code lớn.",
        },
        {
          t: "**Agent làm từng task** — mỗi task một diff nhỏ; người xem diff, không xem lại cả spec.",
          why: "GitHub nhấn mạnh ở pha implement người review các thay đổi nhỏ, tập trung, thay vì một khối code dồn (https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/). Agent gặp điều spec không nói thì dừng hỏi hoặc ghi câu hỏi mở, không tự chế yêu cầu.",
        },
        {
          t: "**Kiểm theo spec** — mỗi tiêu chí chấp nhận có test hoặc bằng chứng; lệch ý định thì sửa spec trước rồi chạy lại.",
          why: "Claude Code gợi ý cho một subagent review diff đối chiếu với `SPEC.md`: kiểm mọi yêu cầu đã làm và mọi edge case đã liệt kê đều có test (https://code.claude.com/docs/en/best-practices). Spec Kit còn có `/speckit-converge` kiểm kết quả, lặp implement và converge tới khi báo hội tụ (https://github.com/github/spec-kit). Vá code mà không sửa spec thì lần sau agent lại làm theo bản spec cũ.",
        },
      ],
    },
    {
      title: "Spec tốt có gì",
      intro: "Spec viết \"cái gì\" và \"vì sao\", không viết \"thế nào\". Thiếu mục nào thì agent đoán đúng mục đó.",
      table: {
        head: ["Mục", "Ghi gì"],
        rows: [
          {
            cells: ["Mục tiêu", "Ai dùng, vấn đề gì, kết quả đo được."],
            why: "Spec Kit loại khỏi spec mọi lựa chọn triển khai: \"người dùng cần cập nhật thời gian thực\" thì được, \"dùng React với Redux\" thì để sang plan (https://github.com/github/spec-kit/blob/main/spec-driven.md).",
          },
          {
            cells: ["Phạm vi và ngoài phạm vi", "Làm gì; cố ý không làm gì trong lần này."],
            why: "Không ghi ngoài phạm vi thì agent hay làm thêm thứ \"có thể cần\". Spec Kit cấm tính năng phỏng đoán: mọi tính năng phải truy về một user story có tiêu chí chấp nhận (https://github.com/github/spec-kit/blob/main/spec-driven.md).",
          },
          {
            cells: ["Tiêu chí chấp nhận", "Câu kiểm được: khi điều kiện X, hệ thống phải làm Y."],
            why: "Kiro viết yêu cầu theo EARS, dạng \"WHEN [điều kiện] THE SYSTEM SHALL [hành vi]\", để yêu cầu rõ, kiểm được và truy vết được (https://kiro.dev/docs/specs/feature-specs/). Câu không kiểm được như \"nhanh\", \"thân thiện\" thì không viết được test, nên không biết lúc nào xong.",
          },
          {
            cells: ["Bất biến", "Điều không được phá: dữ liệu, bảo mật, API công khai, hành vi cũ."],
            why: "Bugfix spec của Kiro ghi riêng hành vi hiện tại, hành vi mong muốn và hành vi phải giữ nguyên (https://kiro.dev/docs/specs/). Phần \"giữ nguyên\" chính là bất biến; ghi ra thì mới có test chặn hồi quy.",
          },
          {
            cells: ["Câu hỏi mở", "Chỗ chưa quyết, đánh dấu rõ thay vì đoán."],
            why: "Ví dụ trong tài liệu Spec Kit: \"hệ thống đăng nhập\" chưa nói là email và mật khẩu, SSO hay OAuth thì phải đánh dấu cần làm rõ (https://github.com/github/spec-kit/blob/main/spec-driven.md). Câu hỏi mở còn lại là lý do để chưa qua cổng duyệt.",
          },
        ],
      },
    },
    {
      title: "Giữ spec sống, không trôi",
      intro: "Spec chỉ có ích khi còn khớp với code. Böckeler (Thoughtworks) chia ba mức, theo spec được giữ lâu tới đâu.",
      points: [
        {
          t: "**Spec-first** — viết spec trước cho một việc, xong việc thì thôi; phần lớn công cụ dừng ở mức này.",
          why: "Phân loại spec-first, spec-anchored, spec-as-source lấy từ bài của Birgitta Böckeler trên martinfowler.com (https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html). Bài nhận xét Spec Kit tạo một branch cho mỗi spec, nên spec gắn với một lần thay đổi hơn là với tính năng.",
        },
        {
          t: "**Spec-anchored** — giữ spec sau khi xong, sửa spec mỗi lần tính năng đổi, rồi mới sửa code.",
          why: "Đây là mức cần để spec không trôi: thay đổi đi qua spec trước, nên spec luôn là mô tả đúng của tính năng. Cách rẻ để giữ: spec và code đổi trong cùng PR, reviewer từ chối PR đổi hành vi mà không đổi spec.",
        },
        {
          t: "**Spec-as-source** — người chỉ sửa spec, code sinh lại từ spec; vẫn là hướng thử nghiệm.",
          why: "Tài liệu Spec Kit đặt mục tiêu spec khớp code vì chính spec sinh ra code, và đổi spec thì đánh dấu hoặc cập nhật plan bị ảnh hưởng (https://github.com/github/spec-kit/blob/main/spec-driven.md). Böckeler ghi nhận code sinh từ cùng một spec vẫn khác nhau giữa các lần, và lo SDD lặp lại sự cứng nhắc của model-driven development cộng thêm tính không tất định của LLM (https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html).",
        },
        {
          t: "**Luật dự án để riêng** — nguyên tắc chung (test trước, đơn giản) nằm trong một file tách khỏi spec tính năng, mọi spec cùng dùng.",
          why: "Spec Kit gọi file này là constitution, tạo một lần cho dự án bằng `/speckit-constitution` (https://github.com/github/spec-kit). Bản mẫu có điều khoản test-first và cổng kiểm trước khi code, vi phạm thì phải ghi lý do (https://github.com/github/spec-kit/blob/main/spec-driven.md). Trong Claude Code, vai trò tương tự là `CLAUDE.md` và `.claude/rules/`.",
        },
      ],
    },
    {
      title: "Khi nào SDD là thừa",
      points: [
        {
          t: "**Việc nhỏ, rõ** — sửa bug một chỗ, đổi tên, chỉnh text: prompt cụ thể kèm cách kiểm là đủ.",
          why: "Böckeler kể Kiro biến một bug nhỏ thành bốn user story với 16 tiêu chí chấp nhận. Bà thấy với một tính năng cỡ vừa, cách code có AI thông thường nhanh và dễ kiểm soát hơn (https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html). Kiro cũng có chế độ Quick Spec chạy các pha liền mạch không qua cổng duyệt (https://kiro.dev/docs/specs/feature-specs/).",
        },
        {
          t: "**Đang khám phá** — chưa biết muốn gì thì thử nhanh, học xong mới viết spec.",
          why: "Tài liệu Claude Code nói khi chỉ khám phá, prompt mơ hồ hoàn toàn ổn, đổi lại phải sửa nhiều hơn (https://code.claude.com/docs/en/best-practices). Viết spec cho thứ chưa hiểu chỉ cho ra spec sai, rồi phải duyệt lại.",
        },
        {
          t: "**Spec dài hơn người đọc nổi** — nhiều file markdown lặp ý thì người duyệt lướt qua, cổng mất tác dụng.",
          why: "Böckeler thấy Spec Kit sinh nhiều file markdown lặp lại, review mệt, và bà thà review code còn hơn (https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html). Spec chỉ có giá trị khi người duyệt đọc thật; giữ ngắn, bỏ phần agent tự suy được từ code.",
        },
        {
          t: "**SDD đáng nhất** — tính năng mới trong hệ thống có sẵn, việc agent chạy lâu không người trông, hoặc viết lại hệ thống cũ.",
          why: "GitHub cho rằng tính năng trong hệ thống có sẵn là nơi SDD mạnh nhất, vì spec buộc nói rõ tương tác với phần cũ và plan mang ràng buộc kiến trúc (https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/). Claude Code liệt kê câu hỏi đầu tiên trước khi để task tự chạy: agent có biết \"xong\" trông thế nào không, như một file spec hoặc một test đang đỏ (https://code.claude.com/docs/en/best-practices).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Viết tiêu chí chấp nhận sao cho mỗi câu đổi thẳng thành một test; câu nào không đổi được thì sửa câu đó.",
      why: "Bước kiểm ở cuối vòng chỉ mạnh bằng tiêu chí; tiêu chí mơ hồ thì agent hoặc reviewer tự diễn giải, và \"xong\" lại thành đoán. Cách dựng vòng kiểm và chặn agent gian lận test ở bài Vòng kiểm chứng và reward hacking.",
    },
    "Phỏng vấn: nói rõ cổng duyệt nằm trước code, và lệch ý định thì sửa spec trước khi sửa code.",
  ],
  cards: [
    [
      "Spec khác plan ở đâu?",
      "Spec nói cái gì, vì sao và tiêu chí chấp nhận, không nói stack. Plan nói làm thế nào: stack, kiến trúc, ràng buộc. Đổi plan không cần đổi spec.",
    ],
    [
      "Vì sao người duyệt ở bước spec chứ không chỉ ở PR?",
      "Sửa spec rẻ hơn sửa code. Ở PR, giả định sai đã thành cả nghìn dòng code; ở spec nó chỉ là một dòng và một câu hỏi mở.",
    ],
    [
      "Khi nào bỏ qua SDD?",
      "Việc nhỏ và rõ, hoặc đang khám phá chưa biết muốn gì. Khi đó prompt cụ thể kèm cách kiểm là đủ.",
    ],
  ],
});
