// Ranh giới: phát hiện bằng rule trên syscall ở runtime-threat-detection; thu hồi credential và quy trình
// sự cố ở security-incident-response; lưu và xoay secret thật ở secrets-management.
// Topic này nói về credential mồi: đặt ở đâu, alert nghĩa là gì, và vì sao nó gần như không báo nhầm.
BK.topic({
  id: "honeytoken-detection",
  track: "sd",
  section: "sd-core",
  title: "Honeytoken & Canary Token",
  goal: "Đặt credential mồi để biết khi secret bị lộ đang bị dùng, với alert gần như không báo nhầm",
  needs: ["secrets-management", "runtime-threat-detection"],
  tldr: {
    t: "**Honeytoken** (credential mồi): key, account, file hay URL **không ai hợp lệ dùng**, nên mọi lần dùng là tín hiệu xâm nhập. Đặt nơi kẻ tấn công lục tìm: repo, máy dev, CI, file dump.",
    why: "MITRE D3FEND định nghĩa decoy user credential là credential tạo ra để đánh lừa đối thủ, kèm analytic phát hiện khi nó được dùng (https://d3fend.mitre.org/technique/d3f:DecoyUserCredential/). Thinkst ví canarytoken như cảm biến chuyển động cho mạng, máy và cloud (https://docs.canarytokens.org/guide/).",
  },
  story: {
    problem: "Kẻ tấn công lấy được AWS key trong repo nội bộ; alert dựa trên hành vi bất thường chỉ kêu sau nhiều ngày.",
    idea: "Đặt key mồi cạnh key thật; ai dùng key mồi thì chắc chắn đang có người lục đồ không được phép.",
    tradeoff: "Chỉ bắt kẻ chạm vào mồi, không chặn gì, và mồi phải được bảo trì để trông như thật.",
  },
  diagrams: [
    {
      src: "content/svg/honeytoken-detection-lifecycle.svg",
      caption: "Vòng đời một honeytoken: tạo key mồi kèm memo, đặt cạnh key thật, kẻ dùng key thì log của provider kích hoạt alert chỉ đúng nơi bị lộ.",
      source: "https://docs.canarytokens.org/guide/aws-keys-token.html",
    },
  ],
  sections: [
    {
      title: "Vòng đời một honeytoken",
      intro: "Từ lúc tạo tới lúc có người phản ứng. Mỗi bước dựa vào thông tin bước trước để lại.",
      flow: true,
      points: [
        {
          t: "**Tạo token kèm memo** ghi rõ token là gì và đặt ở đâu.",
          why: "Canarytokens dặn memo phải mô tả và tự giải thích: người dùng lâu sẽ có hàng nghìn token, alert ghi \"test\" thì không biết token nằm đâu (https://docs.canarytokens.org/guide/getting-started.html). Memo đi kèm trong nội dung alert.",
        },
        {
          t: "**Đặt nơi trông thật** — đúng tên file, đúng định dạng mà công cụ của kẻ tấn công tìm.",
          why: "Tài liệu AWS key token gợi ý đặt trong repo riêng, máy developer, file tên `credentials` hoặc `keys` theo quy ước của AWS (https://docs.canarytokens.org/guide/aws-keys-token.html).",
        },
        {
          t: "**Token bị dùng**: provider ghi log lần gọi, hệ thống phát hiện so với danh sách token.",
          why: "Với AWS key token, alert có thể trễ 2 tới 30 phút vì đi qua hệ thống log của Amazon. Riêng CloudTrail ghi log trung bình khoảng 5 phút sau lời gọi, không cam kết (https://docs.aws.amazon.com/awscloudtrail/latest/userguide/how-cloudtrail-works.html).",
        },
        {
          t: "**Alert tới người trực** với memo cho biết nơi bị lộ.",
          why: "Microsoft Defender for Identity cho gắn tag honeytoken vào account thường bỏ không; mọi lần đăng nhập bằng account đó sinh alert (https://learn.microsoft.com/en-us/defender-for-identity/entity-tags).",
        },
        {
          t: "**Coi như sự cố thật**: chỗ đặt token đã bị lộ, kể cả secret thật ở đó.",
          why: "Token bị dùng nghĩa là có người đã đọc được kho chứa nó, nên mọi secret thật cùng chỗ coi như đã lộ. Thu hồi, giữ bằng chứng và cô lập: xem Security Incident Response.",
        },
      ],
    },
    {
      title: "Loại token và nơi đặt",
      intro: "Bốn dòng đầu lấy từ danh sách loại token của Thinkst Canarytokens; account mồi là tính năng của directory.",
      table: {
        head: ["Loại", "Kích hoạt khi", "Đặt ở"],
        rows: [
          {
            cells: ["AWS API key", "Key được dùng gọi AWS API.", "File `credentials`, biến CI, repo riêng."],
            why: "Hai phần của key phải để cạnh nhau thì kẻ tấn công mới dùng được (https://docs.canarytokens.org/guide/aws-keys-token.html).",
          },
          {
            cells: ["URL (web bug)", "Có người mở URL.", "Tài liệu nội bộ, email, wiki."],
            why: "Một canarytoken điển hình là URL hoặc hostname duy nhất; truy cập bất kỳ đường dẫn nào trên domain đó cũng kích hoạt (https://docs.canarytokens.org/guide/getting-started.html).",
          },
          {
            cells: ["DNS hostname", "Hostname được phân giải.", "Config, script nội bộ."],
          },
          {
            cells: ["File dump và tài liệu", "File được mở hoặc nạp lại.", "Thư mục backup, share chung."],
            why: "Danh sách loại token gồm MySQL dump, tài liệu Word, Excel, PDF, thư mục Windows (https://docs.canarytokens.org/guide/).",
          },
          {
            cells: ["Account mồi", "Có lần đăng nhập.", "Directory như Active Directory."],
          },
        ],
      },
    },
    {
      title: "So với cách phát hiện khác",
      table: {
        head: ["Cách", "Bắt được", "Báo nhầm"],
        rows: [
          ["Honeytoken", "Kẻ đã vào và dùng thứ lấy được.", "Rất ít, vì không ai hợp lệ chạm vào."],
          {
            cells: ["Secret scanning", "Secret bị commit trước khi bị dùng.", "Có, vì pattern khớp chuỗi trông giống key."],
            why: "GitHub báo secret của đối tác thẳng cho provider để họ có thể thu hồi, và không hiện trong alert của repo (https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning).",
          },
          {
            cells: ["Rule trên syscall, audit log", "Hành vi lạ trên host, container.", "Nhiều nếu rule không tinh chỉnh."],
            why: "Cách viết và tinh chỉnh rule: xem Runtime Security & Threat Detection.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Tool hợp lệ chạm vào mồi**: scanner, backup, indexer đọc file làm alert kêu nhầm.",
          why: "Đây là suy luận từ cơ chế: token kích hoạt khi bị đọc hoặc dùng, không phân biệt ai. Loại trừ tool nội bộ trước khi bật alert, nếu không người trực sẽ bỏ qua alert thật.",
        },
        {
          t: "**Token có quyền thật**: kẻ tấn công dùng được mồi để làm hại.",
          why: "Token chỉ cần để lại dấu khi dùng, không cần quyền. Lưu ý key không quyền vẫn gọi được `sts:GetCallerIdentity`, vì thao tác này không cần quyền (https://docs.aws.amazon.com/STS/latest/APIReference/API_GetCallerIdentity.html).",
        },
        {
          t: "**Tên lộ mục đích**, như `honey-key` hay `fake_admin`, nên kẻ tấn công né.",
          why: "Mồi phải giống tài sản thật về tên, định dạng và chỗ đặt. D3FEND nhắc mồi cần bảo trì liên tục để giữ vẻ hợp lệ của môi trường mồi.",
        },
        {
          t: "**Coi honeytoken là lớp chặn**: nó chỉ báo, không ngăn kẻ tấn công dùng secret thật.",
          why: "Least privilege, xoay vòng secret, secret scanning vẫn là lớp chính. Honeytoken rút ngắn thời gian từ lúc bị vào tới lúc biết.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi phát hiện credential bị lộ: kể secret scanning trước khi lộ, honeytoken khi đang bị dùng, audit log để biết đã làm gì.",
      why: "Ba lớp bắt ba thời điểm khác nhau. Honeytoken là lớp duy nhất có tín hiệu gần như không báo nhầm.",
    },
  ],
  cards: [
    [
      "Vì sao alert của honeytoken gần như không báo nhầm?",
      "Không ai hợp lệ có lý do dùng nó. Mọi lần dùng là có người đọc được chỗ đặt, trừ tool nội bộ chưa loại trừ.",
    ],
    [
      "Honeytoken AWS bị dùng, việc đầu tiên là gì?",
      "Coi chỗ đặt token đã lộ: tìm secret thật cùng chỗ, thu hồi, giữ log và chạy quy trình sự cố bảo mật.",
    ],
    [
      "Memo khi tạo token để làm gì?",
      "Ghi token là gì và đặt ở đâu; khi có hàng nghìn token, memo trong alert cho biết ngay chỗ nào bị lộ.",
    ],
  ],
});
