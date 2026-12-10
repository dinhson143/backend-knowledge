BK.problem({
  id: "feature-flag-service",
  level: 2,
  title: "Feature Flag Service",
  summary: "Dịch vụ quản lý feature flag cho hàng nghìn service và hàng triệu thiết bị: đánh giá không thêm độ trễ, đổi flag lan trong vài giây, rollout phần trăm ổn định, có audit, và app vẫn chạy khi dịch vụ flag sập.",
  topics: ["feature-flags", "dynamic-config", "canary-analysis", "pattern-realtime", "sec-audit-logging", "resilience"],
  fr: [
    "Tạo flag theo môi trường, có biến thể, quy tắc targeting theo thuộc tính user và rollout theo phần trăm",
    "Server, web và mobile hỏi giá trị flag cho một user mà không thêm round-trip mạng vào mỗi request",
    "Đổi flag (bật, tắt, đổi phần trăm) có hiệu lực trên mọi instance trong vài giây",
    "Kill switch tắt một tính năng ngay lập tức khi sự cố",
    "Xem lịch sử ai đổi gì lúc nào, và bắt buộc duyệt thay đổi ở production",
  ],
  nfr: [
    {
      t: "Đánh giá flag **không gọi mạng** và không phụ thuộc dịch vụ flag còn sống.",
      why: "Một request đánh giá vài flag, nên gọi mạng mỗi lần là nhân độ trễ và biến dịch vụ flag thành điểm chết chung. Backend SDK của Unleash giữ cấu hình trong bộ nhớ, đánh giá tại chỗ và chạy tiếp khi server Unleash sập (https://docs.getunleash.io/sdks).",
    },
    {
      t: "Thay đổi lan tới mọi SDK trong vài giây; kill switch cần nhanh nhất.",
      why: "Mục tiêu vài giây là giả định của đề, không lấy từ tài liệu. Unleash backend SDK mặc định poll 15 giây (https://docs.getunleash.io/sdks), còn LaunchDarkly server SDK mặc định giữ kết nối streaming (https://launchdarkly.com/docs/sdk/concepts/client-side-server-side).",
    },
    {
      t: "Cùng user và cùng flag luôn ra **cùng biến thể**; tăng phần trăm không đổi nhóm của user cũ.",
      why: "User thấy tính năng lúc có lúc không thì vừa khó chịu vừa làm hỏng số liệu A/B. Hash id user thay vì bốc ngẫu nhiên là cách giữ ổn định. Xem Feature flag trong vận hành.",
    },
    {
      t: "Quy tắc targeting **không lộ ra thiết bị** người dùng.",
      why: "Quy tắc chứa danh sách user, thuộc tính nội bộ và tên tính năng chưa ra mắt. LaunchDarkly không cho client-side SDK tải ruleset vì lý do bảo mật, chỉ gửi kết quả đã đánh giá (https://launchdarkly.com/docs/sdk/concepts/client-side-server-side).",
    },
  ],
  capacity: "Giả định 5.000 instance server, 2.000 flag, mỗi flag kèm rule khoảng 2 KB: ruleset ≈ 4 MB, nằm gọn trong RAM mỗi instance. Đánh giá chạy tại chỗ nên 10 triệu request/s × 5 flag = 50 triệu lần đánh giá/s không chạm dịch vụ flag. Nếu SDK poll full 4 MB mỗi 15 giây thì 5.000 / 15 ≈ 333 lần tải/s ≈ 1,3 GB/s cho cấu hình gần như không đổi: lý do dùng version với `304`, hoặc stream patch. Client: giả định 20 triệu thiết bị, đỉnh 50.000 lần đánh giá/s khi mở app, phục vụ ở tầng edge. Metric sử dụng gửi theo lô 60 giây: 5.000 / 60 ≈ 83 request/s.",
  entities: [
    "Flag (key, project, type, owner, expiresAt)",
    "FlagConfig (flagKey, env, enabled, rules, rollout, variants, salt, version)",
    "Segment (id, rules hoặc danh sách user)",
    "AuditEvent (actor, type, flagKey, env, preData, data, createdAt)",
    "ChangeRequest (id, env, changes, approvals, status)",
  ],
  api: [
    "PUT /projects/{p}/flags/{key}/envs/{env} { enabled, rules, rollout } → 202 { changeRequestId } hoặc 200 { version }",
    "GET /sdk/flags?env=prod với `If-None-Match: v41` → 200 snapshot v42 hoặc 304",
    "GET /sdk/stream (SSE) → event `patch { flagKey, version, config }`",
    "POST /client/evaluate { context } → { flagKey: { variant, reason } }",
    "POST /sdk/metrics { window, counts: { flagKey: { yes, no } } }",
    "GET /flags/{key}/events → lịch sử thay đổi có preData và data",
  ],
  hldWhy: [
    "**Flag API** validate thay đổi, ép duyệt ở production và ghi config cùng audit event trong một transaction.",
    "**Publisher** dựng snapshot có version tăng dần, nên SDK biết mình đang ở bản nào và phát hiện được bản thiếu.",
    "**Relay** giữ snapshot cuối và đẩy patch qua SSE, để hàng nghìn SDK không cùng nối thẳng vào control plane.",
    "**SDK server** đánh giá trong RAM bằng hash ổn định, nên request không chờ mạng và dịch vụ flag sập không kéo app sập.",
    "**Web và mobile** chỉ nhận giá trị đã đánh giá từ relay, nên quy tắc targeting không rời khỏi hạ tầng của bạn.",
  ],
  hld: {
    id: "hld-feature-flag-service",
    title: "HLD — Feature Flag Service",
    h: 420,
    scenario: "Admin đổi rollout, config đi Flag API → Config DB → Publisher → Relay, SDK đánh giá tại chỗ và client nhận giá trị đã đánh giá.",
    context: "Control plane (API, DB, Publisher) chỉ lo ghi và phát; data plane (Relay, SDK) lo đánh giá. Để ý request của user không bao giờ đi qua control plane.",
    nodes: [
      { id: "admin", x: 70, y: 60, label: "Admin UI" },
      { id: "api", x: 260, y: 60, label: "Flag API", s: "validate · duyệt", w: 150 },
      { id: "db", x: 460, y: 60, label: "Config DB", s: "config · audit", w: 150 },
      { id: "pub", x: 660, y: 60, label: "Publisher", s: "snapshot v41", w: 150 },
      { id: "user", x: 180, y: 210, label: "Request user" },
      { id: "app", x: 420, y: 210, label: "App + SDK", s: "ruleset v41 trong RAM", w: 170 },
      { id: "relay", x: 660, y: 210, label: "Relay / Edge", s: "SSE · cache v41", w: 150 },
      { id: "metr", x: 420, y: 350, label: "Metrics", s: "đếm evaluation", w: 150 },
      { id: "mobile", x: 660, y: 350, label: "Web / Mobile", w: 150 },
    ],
    links: [
      ["admin", "api"],
      ["api", "db"],
      ["db", "pub"],
      ["pub", "relay"],
      ["relay", "app"],
      ["user", "app"],
      ["app", "metr"],
      ["mobile", "relay"],
    ],
    variants: [
      {
        name: "Đổi rollout, lan tới SDK",
        steps: [
          {
            note: "Admin đặt `new-checkout` lên **10% ở prod**; API ghi config v42 và audit event cùng transaction.",
            msgs: [
              ["admin", "api", "rollout 10% prod"],
              ["api", "db", "config v42 + audit(preData, data)", "ok"],
            ],
            set: { db: "v42 · audit #881" },
            detail: "Production bật change request thì thay đổi chờ đủ người duyệt mới ghi. Audit lưu cả bản trước và bản sau, nên lúc sự cố biết chính xác đã đổi gì.",
          },
          {
            note: "Publisher dựng **snapshot v42** và gửi patch tới relay.",
            msgs: [
              ["db", "pub", "thay đổi v42"],
              ["pub", "relay", "patch new-checkout v42", "ok"],
            ],
            set: { pub: "snapshot v42", relay: "SSE · cache v42" },
            detail: "Version tăng dần một đơn vị mỗi lần đổi. Relay giữ snapshot đầy đủ để instance mới khởi động không phải hỏi control plane.",
          },
          {
            note: "Relay đẩy patch qua **SSE**; SDK áp nguyên khối và lên v42.",
            msgs: [["relay", "app", "event: patch v42", "ok"]],
            set: { app: "ruleset v42 trong RAM" },
            detail: "SDK kiểm patch nối tiếp đúng bản đang có (v41 lên v42). Hở version thì SDK tải lại snapshot đầy đủ thay vì áp patch thiếu.",
          },
          {
            note: "Request tới: SDK **hash flagKey, salt và userId** ra bucket, không gọi mạng.",
            msgs: [
              ["user", "app", "GET /checkout (u_17)"],
              ["app", "user", "bucket 0,07 < 0,10 → giao diện mới", "ok"],
            ],
            detail: "Bucket chỉ phụ thuộc flag và user, nên u_17 luôn rơi cùng nhóm. Tăng lên 20% chỉ thêm user có bucket từ 0,10 tới 0,20.",
          },
          {
            note: "Mobile gửi context lên relay và chỉ nhận **giá trị đã đánh giá**.",
            msgs: [
              ["mobile", "relay", "evaluate { userId, appVersion }"],
              ["relay", "mobile", "new-checkout: on", "ok"],
            ],
            detail: "Thiết bị giữ kết quả trong bộ nhớ hoặc local storage cho tới khi context đổi, ví dụ lúc đăng nhập. Rule và danh sách user không bao giờ xuống thiết bị.",
          },
          {
            note: "SDK gửi **đếm evaluation theo lô** mỗi 60 giây.",
            msgs: [["app", "metr", "new-checkout: on 1.204, off 10.880"]],
            lesson: "Đổi flag là ghi một lần ở control plane; đánh giá là việc của data plane, chạy tại chỗ.",
            detail: "Đếm gộp cho biết flag nào còn được gọi, và tỉ lệ bật có khớp phần trăm cấu hình không. Flag luôn trả một giá trị hoặc không còn ai gọi là ứng viên gỡ khỏi code.",
          },
        ],
      },
      {
        name: "Control plane sập, kill switch",
        steps: [
          {
            note: "Config DB sập; SDK vẫn **đánh giá bằng snapshot v42 trong RAM**.",
            msgs: [
              ["user", "app", "GET /checkout"],
              ["app", "user", "200 (v42)", "ok"],
            ],
            set: { db: "down", api: "lỗi 503" },
            bad: ["db", "api"],
            detail: "Request không đi qua control plane nên user không thấy gì. Chỉ việc đổi flag tạm thời không làm được.",
          },
          {
            note: "Instance mới khởi động lấy **snapshot cuối từ relay**; không có thì dùng file bootstrap.",
            msgs: [
              ["app", "relay", "GET /sdk/flags"],
              ["relay", "app", "snapshot v42 (cache)", "ok"],
            ],
            detail: "Không có relay lẫn file bootstrap thì SDK trả giá trị mặc định trong code. Mặc định nên là hành vi cũ đã chạy ổn, nên tính năng mới tắt chứ app không hỏng.",
          },
          {
            note: "DB hồi phục; tính năng mới gây lỗi nên người trực **bật kill switch**.",
            msgs: [
              ["admin", "api", "kill new-checkout (khẩn cấp)"],
              ["api", "db", "config v43 + audit", "ok"],
            ],
            set: { db: "v43 · audit #882", api: "khoẻ" },
            good: ["db", "api"],
            detail: "Kill switch đi đường khẩn cấp bỏ bước duyệt nhưng vẫn ghi audit và báo người duyệt. Đây là đề xuất thiết kế, không lấy từ tài liệu của một sản phẩm cụ thể.",
          },
          {
            note: "Patch v43 lan qua relay tới **mọi SDK trong vài giây**.",
            msgs: [
              ["db", "pub", "thay đổi v43"],
              ["pub", "relay", "patch v43"],
              ["relay", "app", "event: patch v43", "ok"],
            ],
            set: { pub: "snapshot v43", relay: "SSE · cache v43", app: "ruleset v43 trong RAM" },
            detail: "Stream đẩy ngay khi có thay đổi; với polling 15 giây, instance cuối cùng nhận thay đổi sau tới một chu kỳ.",
          },
          {
            note: "SDK lỡ v43 vì mất kết nối thì **kết nối lại và tải lại snapshot**.",
            msgs: [
              ["app", "relay", "reconnect, đang ở v42"],
              ["relay", "app", "snapshot v43", "ok"],
            ],
            lesson: "Version tăng dần cho SDK tự phát hiện bản thiếu, nên mất kết nối không để lại instance chạy cấu hình cũ mãi.",
            detail: "Kết nối lại có backoff và jitter để hàng nghìn SDK không dội relay cùng giây sau sự cố. Polling chạy song song làm lưới an toàn khi stream im lặng quá lâu.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Đánh giá flag ở SDK hay gọi server mỗi lần?",
      bad: "Mỗi request gọi API của dịch vụ flag.",
      good: "SDK tải ruleset và đánh giá trong RAM, kể cả trên web và mobile.",
      great: "SDK server đánh giá tại chỗ; web và mobile gửi context lên edge, nhận giá trị đã đánh giá, bootstrap từ server khi render.",
      why: {
        bad: "Mỗi request đánh giá vài flag nên độ trễ mạng nhân lên, và tải của dịch vụ flag bằng tải của cả hệ thống. Dịch vụ flag chậm hay sập là mọi app chậm hay sập theo.",
        good: "Đúng cho server: backend SDK của Unleash đánh giá tại chỗ và giữ dữ liệu user trong SDK (https://docs.getunleash.io/sdks). Nhưng gửi ruleset xuống trình duyệt làm lộ quy tắc targeting, danh sách user và tên tính năng chưa ra mắt.",
        great: "Server không chờ mạng vì đánh giá trong RAM, còn thiết bị chỉ thấy kết quả nên quy tắc targeting không lộ. LaunchDarkly không cho client-side SDK tải ruleset vì lý do bảo mật và khuyên bootstrap SDK JavaScript bằng giá trị đánh giá ở server (https://launchdarkly.com/docs/sdk/concepts/client-side-server-side). OpenFeature gọi hai kiểu này là dynamic context (server, nhiều user) và static context (client, một user, đánh giá lại khi context đổi) (https://openfeature.dev/specification/glossary).",
      },
    },
    {
      q: "Đổi flag lan tới hàng nghìn instance nhanh thế nào?",
      bad: "SDK poll toàn bộ cấu hình mỗi vài giây.",
      good: "Poll có version, trả `304` khi không đổi, chu kỳ khoảng 15 giây.",
      great: "Stream patch có version qua tầng relay, polling làm dự phòng, SDK thấy hở version thì tải lại snapshot.",
      why: {
        bad: "Với số giả định, 5.000 instance tải 4 MB mỗi 5 giây là khoảng 4 GB/s cho cấu hình gần như không đổi. Muốn nhanh hơn thì rút chu kỳ, và tải tăng tỉ lệ nghịch theo chu kỳ.",
        good: "Backend SDK của Unleash mặc định refresh 15 giây (https://docs.getunleash.io/sdks). Độ trễ lan trung bình nửa chu kỳ, tệ nhất cả chu kỳ: đủ cho rollout nhưng chậm cho kill switch giữa sự cố.",
        great: "Server SDK của LaunchDarkly mặc định giữ kết nối streaming và tự kết nối lại khi đứt (https://launchdarkly.com/docs/sdk/concepts/client-side-server-side). Relay Proxy cho nhiều server nối vào stream cục bộ thay vì mở nhiều kết nối ra ngoài (https://launchdarkly.com/docs/sdk/relay-proxy). Stream đẩy ngay khi đổi nên kill switch tới mọi SDK trong vài giây; tải lại snapshot khi hở version là suy luận thiết kế, không trích từ tài liệu.",
      },
    },
    {
      q: "Rollout 10% sao cho ổn định và không dồn vào cùng một nhóm user?",
      bad: "`random() < 0.1` ở mỗi request.",
      good: "`hash(userId) % 100 < 10`.",
      great: "Hash flagKey hoặc salt cùng userId ra bucket mịn trong [0, 1); thuộc tính đem hash chọn được; tăng phần trăm chỉ thêm user.",
      why: {
        bad: "User thấy tính năng lúc có lúc không giữa hai lần tải trang. Số liệu hai nhóm A/B lẫn vào nhau, và bug chỉ tái hiện ngẫu nhiên.",
        good: "Ổn định cho một flag, nhưng mọi flag cùng chọn đúng nhóm 10% đầu: nhóm này gánh mọi tính năng mới và các thí nghiệm song song chồng lên nhau. 100 bucket cũng quá thô khi cần bật 0,1%.",
        great: "Salt là chuỗi riêng của từng flag, nên mỗi flag chọn một nhóm user khác nhau; bucket mịn trong [0, 1) bật được cả 0,1%. LaunchDarkly lấy 15 ký tự hex đầu của SHA1 trên `flagKey.salt.giá trị thuộc tính` rồi chia cho `0xFFFFFFFFFFFFFFF` (https://launchdarkly.com/docs/sdk/concepts/flag-evaluation-rules), còn Unleash hash userId cùng `groupId`, mặc định là tên flag, bằng MurmurHash (https://docs.getunleash.io/concepts/stickiness). GrowthBook ghi rằng hash v1 gây lệch khi chạy thí nghiệm song song và cung cấp thêm hash v2 (https://docs.growthbook.io/lib/build-your-own).",
      },
    },
    {
      q: "Dịch vụ flag sập, ai đã đổi gì, và tắt khẩn cấp thế nào?",
      bad: "Không cache; mỗi thay đổi chỉ ghi đè trạng thái mới.",
      good: "SDK giữ snapshot cuối, trả mặc định khi chưa có gì, có log ai đổi.",
      great: "Nhiều lớp dự phòng (RAM, relay, file bootstrap, mặc định trong code); audit có trước và sau; duyệt ở production; kill switch có đường khẩn cấp.",
      why: {
        bad: "Dịch vụ sập thì mọi app cùng lỗi hoặc cùng rơi về mặc định, tính năng đã bật 100% đột ngột tắt. Không có lịch sử thì lúc sự cố không trả lời được câu \"vừa có ai đổi gì\".",
        good: "OpenFeature yêu cầu đánh giá không ném lỗi, luôn trả mặc định kèm mã lỗi (https://openfeature.dev/specification/sections/flag-evaluation). Nhưng Unleash nói SDK không hỗ trợ bootstrap phải kết nối được lúc khởi động, nên instance mới trong lúc sập không có snapshot (https://docs.getunleash.io/sdks).",
        great: "Mỗi lớp che một kiểu hỏng, nên instance mới khởi động giữa lúc sập vẫn có cấu hình: Unleash cho SDK nạp cấu hình từ file hoặc môi trường (https://docs.getunleash.io/sdks). Event của Unleash ghi người đổi, thời điểm, `preData` và `data` (https://docs.getunleash.io/concepts/events); change request đòi tới 10 người duyệt, bật theo môi trường (https://docs.getunleash.io/concepts/change-requests). Kill switch bỏ duyệt để tắt được trong vài giây nhưng vẫn ghi audit; đây là đề xuất thiết kế, không lấy từ tài liệu.",
      },
    },
  ],
  sims: ["realtime", "retry-storm"],
  tiers: [
    {
      title: "Flag trong DB, SDK giữ bản sao",
      angle: "Thiết kế tối thiểu chạy đúng cho vài service, chưa lo tải hay lỗi.",
      points: [
        {
          t: "Flag lưu theo môi trường, mỗi flag có biến thể, rule targeting và phần trăm rollout.",
          why: "Tách môi trường để bật thử ở staging mà không chạm production. Loại flag (release, experiment, ops) quyết định flag sống bao lâu. Xem Feature flag trong vận hành.",
        },
        {
          t: "SDK server tải toàn bộ ruleset lúc khởi động và đánh giá trong RAM.",
          why: "Đánh giá là hàm thuần trên rule và context, nên không cần gọi mạng. Backend SDK của Unleash làm đúng như vậy (https://docs.getunleash.io/sdks).",
        },
        {
          t: "Rollout theo bucket hash từ flagKey và userId; lỗi thì trả mặc định trong code.",
          why: "Hash kèm flagKey để mỗi flag chọn một nhóm user khác nhau. OpenFeature yêu cầu đánh giá không ném lỗi và trả mặc định khi lỗi (https://openfeature.dev/specification/sections/flag-evaluation); mặc định nên là hành vi cũ đã chạy ổn.",
        },
      ],
    },
    {
      title: "Hàng nghìn instance, triệu thiết bị",
      angle: "Số instance và thiết bị tăng nghìn lần, nên câu hỏi chuyển sang lan thay đổi và phục vụ client.",
      points: [
        {
          t: "Snapshot có version; SDK poll gửi version đang có và nhận `304` khi không đổi.",
          why: "Phần lớn lần poll không có gì mới, nên `304` cắt gần hết băng thông. Với số giả định, poll full 4 MB mỗi 15 giây tốn khoảng 1,3 GB/s.",
        },
        {
          t: "Tầng relay giữ một stream lên control plane và phát SSE cho SDK trong vùng.",
          why: "Control plane chỉ thấy vài chục relay thay vì hàng nghìn SDK. LaunchDarkly Relay Proxy giảm số kết nối ra ngoài theo cách này (https://launchdarkly.com/docs/sdk/relay-proxy). Xem Realtime Updates.",
        },
        {
          t: "Web và mobile đánh giá ở edge theo context, cache kết quả tới khi context đổi.",
          why: "Edge đặt gần người dùng nên lần đánh giá lúc mở app nhanh, và rule không xuống thiết bị. Frontend SDK của Unleash cũng để Unleash Edge hoặc server đánh giá (https://docs.getunleash.io/sdks).",
        },
        {
          t: "SDK gửi metric sử dụng theo lô, không gửi từng lần đánh giá.",
          why: "Backend SDK của Unleash mặc định gửi metric mỗi 60 giây (https://docs.getunleash.io/sdks). Gộp lại thì 50 triệu lần đánh giá/s chỉ thành khoảng 83 request/s từ 5.000 instance.",
        },
      ],
    },
    {
      title: "Dịch vụ flag sập, app vẫn chạy",
      angle: "Giờ hỏi điều gì xảy ra khi control plane, relay hay chính cấu hình hỏng.",
      points: [
        {
          t: "Bốn lớp dự phòng: snapshot trong RAM, cache ở relay, file bootstrap, mặc định trong code.",
          why: "Instance đang chạy dùng RAM; instance mới khởi động cần relay hoặc file bootstrap. Unleash cho backend SDK nạp cấu hình từ file hoặc môi trường và chạy tiếp khi server sập (https://docs.getunleash.io/sdks).",
        },
        {
          t: "SDK thấy hở version thì tải lại snapshot đầy đủ; polling chạy song song làm lưới an toàn.",
          why: "Patch mất trên đường làm instance lệch cấu hình mà không ai biết. Đây là suy luận thiết kế từ cơ chế version, không trích từ tài liệu.",
        },
        {
          t: "Kết nối lại có backoff và jitter.",
          why: "Relay khởi động lại thì hàng nghìn SDK cùng kết nối lại một lúc. Jitter rải các lần thử để relay không sập lần nữa. Xem Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "Validate cấu hình trước khi publish; SDK từ chối snapshot hỏng và giữ bản cũ.",
          why: "Một rule sai lan tới mọi instance trong vài giây, nhanh hơn mọi lần deploy. Xem Dynamic Config: rollout như deploy.",
        },
      ],
    },
    {
      title: "Ai đổi gì, đổi có duyệt",
      angle: "Từ \"đổi được nhanh\" sang \"đổi có kiểm soát và truy được khi sự cố\".",
      points: [
        {
          t: "Mỗi thay đổi ghi audit event: người đổi, thời điểm, bản trước và bản sau.",
          why: "Event của Unleash lưu `createdBy`, `createdAt`, `preData` và `data` (https://docs.getunleash.io/concepts/events). Câu hỏi đầu tiên khi có sự cố là vừa có ai đổi flag nào. Xem Audit log và log bảo mật.",
        },
        {
          t: "Thay đổi ở production đi qua change request có người duyệt.",
          why: "Unleash bật change request theo môi trường, tối đa 10 người duyệt (https://docs.getunleash.io/concepts/change-requests). Staging không cần duyệt để nhóm thử nhanh.",
        },
        {
          t: "Kill switch có đường khẩn cấp bỏ duyệt nhưng vẫn ghi audit và báo người duyệt.",
          why: "Chờ duyệt giữa sự cố làm kill switch mất tác dụng. Đây là đề xuất thiết kế; phạm vi đường khẩn cấp nên giới hạn ở thao tác tắt.",
        },
        {
          t: "Phân quyền theo project và môi trường; SDK key chỉ đọc một môi trường.",
          why: "Lộ SDK key của staging không cho đọc hay sửa production. Key của client chỉ gọi được endpoint đánh giá, không tải được ruleset.",
        },
      ],
    },
    {
      title: "Dọn flag, giữ ruleset nhỏ",
      angle: "Hệ thống đã chạy lâu: số flag tăng nhanh hơn tốc độ gỡ, và ruleset phình theo số flag.",
      points: [
        {
          t: "Flag có chủ và hạn; flag không còn được đánh giá hoặc luôn một giá trị bị đánh dấu cần gỡ.",
          why: "Metric sử dụng từ SDK cho biết flag nào đã chết. Flag không gỡ là code chết còn gọi được, như sự cố Knight Capital. Xem Feature flag trong vận hành.",
        },
        {
          t: "Segment lớn (danh sách nhiều user) tách khỏi rule và tải riêng.",
          why: "Nhúng danh sách hàng trăm nghìn id vào rule làm mỗi snapshot nặng hàng MB. Đây là suy luận từ cách tính capacity, không trích tài liệu.",
        },
        {
          t: "Gửi patch theo flag thay vì cả snapshot khi một flag đổi.",
          why: "Một lần đổi chạm một flag nhưng snapshot chứa cả 2.000 flag. Patch nhỏ giữ băng thông stream thấp khi số instance tăng.",
        },
        {
          t: "Rollout gắn với canary metric để tự dừng hoặc lùi phần trăm khi metric xấu.",
          why: "Người vận hành không phải canh dashboard ở mỗi bậc rollout. Xem Canary analysis và progressive delivery.",
        },
      ],
    },
  ],
});
