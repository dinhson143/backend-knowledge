BK.topic({
  id: "ab-testing-platform",
  track: "sd",
  section: "sd-tech",
  title: "A/B Testing Platform",
  goal: "Chia user vào bucket ổn định, đọc kết quả đúng thống kê và bắt sample ratio mismatch",
  needs: ["feature-flags"],
  tldr: {
    t: "**A/B testing** chia user bằng hash của seed và user id, nên mỗi user luôn vào cùng nhóm. Trước khi đọc kết quả, kiểm **sample ratio mismatch** (SRM, tỉ lệ nhóm lệch thiết kế).",
    why: "GrowthBook hash bằng FNV-1a 32 bit ra một số trong [0, 1), mỗi variant giữ một khoảng số, nên không cần bảng lưu ai thuộc nhóm nào (https://docs.growthbook.io/lib/build-your-own). SRM cho thấy cách chọn user đã lệch, nên chênh lệch metric có thể đến từ chỗ lệch đó chứ không từ thay đổi (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check).",
  },
  story: {
    problem: "So số liệu trước và sau launch thì không tách được tác động của tính năng khỏi mùa vụ, marketing hay bug khác.",
    idea: "Chạy hai bản cùng lúc trên hai nhóm user ngẫu nhiên, hai nhóm chỉ khác nhau đúng một thay đổi.",
    tradeoff: "Cần đủ traffic và thời gian; làm sai quy trình vẫn ra kết quả trông có ý nghĩa thống kê.",
  },
  diagrams: [
    {
      src: "content/svg/ab-testing-platform-lifecycle.svg",
      caption: "Sáu bước của một thử nghiệm A/B: chốt metric, gán bucket bằng hash, ghi exposure, kiểm SRM trước, kiểm định metric, rồi quyết định và ghi lại.",
      source: "https://docs.growthbook.io/lib/build-your-own",
    },
  ],
  sections: [
    {
      title: "Vòng đời một thử nghiệm",
      intro: "Sáu bước từ giả thuyết tới quyết định. Bỏ một bước thì bước sau cho số sai mà không báo lỗi.",
      flow: true,
      points: [
        {
          t: "**Chốt metric trước khi chạy** — một primary metric, vài guardrail metric và mức ý nghĩa α.",
          why: "Guardrail metric là metric không được xấu đi, như bounce rate, độ dài session, thời gian tải trang; Harness nhắc xem chúng khi điều tra SRM (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check). GrowthBook mặc định α là 5% (https://docs.growthbook.io/statistics/sequential). Chọn metric sau khi xem số là chọn metric đẹp, nên phải chốt trước.",
        },
        {
          t: "**Gán bucket bằng hash** — hash(seed + user id) ra số trong [0, 1); số rơi vào khoảng của variant nào thì user vào variant đó.",
          why: "Hash version 2 của GrowthBook là `fnv32a(fnv32a(seed + value) + \"\")`, lấy dư 10000 rồi chia 10000. Seed mặc định là experiment key, khoảng tính đầu không tính cuối (https://docs.growthbook.io/lib/build-your-own). Version 1 bị lệch khi chạy nhiều thử nghiệm song song nên mới có version 2.",
        },
        {
          t: "**Ghi exposure** — log mỗi lần user thật sự được gán và thấy variant, kèm experiment key và tên variant.",
          why: "Phân tích chỉ tính user có exposure. Mất exposure nhiều hơn ở một nhóm, ví dụ trang chuyển đi trước khi SDK kịp gửi event, là một nguyên nhân gây SRM (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check).",
        },
        {
          t: "**Kiểm SRM trước** — so số user mỗi nhóm với tỉ lệ thiết kế bằng chi-square; p dưới ngưỡng đã chọn thì không đọc kết quả.",
          why: "Ngưỡng là lựa chọn của từng nền tảng: Harness dùng chi-square goodness of fit với 0,001 thay vì 0,05 để ít báo nhầm, vẫn còn 1 trên 1000 khả năng báo SRM giả. Khi có SRM thì không cần chờ hết thời gian chạy, vì kết quả đã không đáng tin (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check).",
        },
        {
          t: "**Kiểm định metric** — so hai nhóm bằng t-test hai mẫu, đọc khoảng tin cậy của mức chênh chứ không chỉ p-value.",
          why: "Engine frequentist của GrowthBook tính two-sample t-test cho phần trăm thay đổi tương đối (https://docs.growthbook.io/statistics/overview). Khoảng tin cậy cho biết mức chênh có thể nhỏ tới đâu, điều p-value không nói.",
        },
        {
          t: "**Quyết định và ghi lại** — launch, bỏ hoặc chạy lại; lưu giả thuyết, số liệu và lý do.",
          why: "Guardrail xấu đi thì không launch dù primary metric tăng. Search Relevance & Ranking Metrics có ví dụ model tăng tỉ lệ cài nhưng làm giảm daily active user.",
        },
      ],
    },
    {
      title: "Bẫy làm sai kết quả",
      table: {
        head: ["Bẫy", "Hậu quả", "Cách tránh"],
        rows: [
          {
            cells: ["**Peeking**: xem kết quả liên tục, thấy ý nghĩa thì dừng.", "Tỉ lệ false positive vượt xa α.", "Cố định cỡ mẫu trước, hoặc bật sequential testing."],
            why: "Mỗi lần xem là thêm một cơ hội nhiễu trông như hiệu ứng thật. Sequential testing của GrowthBook dùng confidence sequence nên xem lúc nào cũng được, đổi lại khoảng tin cậy rộng hơn; tham số N* mặc định 5000 quan sát (https://docs.growthbook.io/statistics/sequential).",
          },
          {
            cells: ["**Sample ratio mismatch**", "Chênh lệch có thể đến từ cách chọn user.", "Tìm chỗ mất exposure hay loại user; chạy A/A test."],
            why: "Nguyên nhân Harness liệt kê: một nhóm loại nhiều user hơn, mất event, flag phụ thuộc nhau, điều kiện exposure bị chính thay đổi ảnh hưởng (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check).",
          },
          {
            cells: ["**Nhiều metric, nhiều variant**", "Càng nhiều phép so, càng dễ có một kết quả ý nghĩa do may.", "Dùng multiple testing correction, chốt primary metric."],
            why: "GrowthBook chỉ có multiple testing correction ở engine frequentist, không có ở engine Bayesian (https://docs.growthbook.io/statistics/overview).",
          },
          {
            cells: ["**Chia sai đơn vị**: hash theo request thay vì user.", "Một user thấy cả hai bản, hai nhóm lẫn nhau.", "Hash theo đơn vị nhận trải nghiệm: user, account, company."],
            why: "Cùng giá trị thuộc tính thì luôn cùng trải nghiệm, nên thuộc tính hash quyết định ai đi chung nhóm (https://docs.growthbook.io/features/rules). Thuộc tính mặc định là `id`; thiếu thì user không được gán (https://docs.growthbook.io/lib/build-your-own).",
          },
        ],
      },
    },
    {
      title: "Gán bucket và kiểm SRM (Node.js)",
      code: {
        lang: "js",
        lines: [
          "// FNV-1a 32 bit; nhân với FNV prime 16777619",
          "function fnv32a(str) {",
          "  let h = 0x811c9dc5;",
          "  for (let i = 0; i < str.length; i++) {",
          "    h ^= str.charCodeAt(i);",
          "    h = Math.imul(h, 0x01000193) >>> 0;",
          "  }",
          "  return h;",
          "}",
          ["const bucket = (seed, userId) => (fnv32a(fnv32a(seed + userId) + \"\") % 10000) / 10000;", "hash version 2 của GrowthBook"],
          "const variant = (seed, userId) => (bucket(seed, userId) < 0.5 ? \"A\" : \"B\");",
          "",
          "const counts = { A: 0, B: 0 };",
          "for (let i = 0; i < 100000; i++) counts[variant(\"exp-checkout\", \"u\" + i)]++;",
          ["console.log(counts);", "{ A: 50022, B: 49978 }"],
          "",
          "// SRM: chi-square goodness of fit, 2 nhóm, kỳ vọng 50/50 (df = 1)",
          "function srm(a, b) {",
          "  const e = (a + b) / 2;",
          "  const chi2 = ((a - e) ** 2 + (b - e) ** 2) / e;",
          ["  return { chi2: +chi2.toFixed(2), srm: chi2 > 10.828 };", "10.828: ngưỡng p = 0,001 với df = 1"],
          "}",
          ["console.log(srm(counts.A, counts.B));", "{ chi2: 0.02, srm: false }"],
          ["console.log(srm(50000, 48800));", "{ chi2: 14.57, srm: true }"],
        ],
      },
      points: [
        {
          t: "Lệch 1.200 user trên gần 100.000 đã là SRM; mắt thường dễ bỏ qua mức lệch này.",
          why: "Giá trị tới hạn 10,828 của chi-square một bậc tự do ứng với xác suất 0,001 lấy từ bảng của NIST (https://www.itl.nist.gov/div898/handbook/eda/section3/eda3674.htm). Nhiều nhóm thì Harness so từng cặp với tỉ lệ thiết kế của cặp đó.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**A/A test** — hai nhóm cùng một bản, dùng để kiểm SDK, exposure và pipeline phân tích trước thử nghiệm thật.",
      why: "Harness khuyên chạy A/A test khi gặp SRM để kiểm SDK cài đúng (https://developer.harness.io/feature-management-experimentation/use-fme/experimentation/experiment-results/analyzing-experiment-results/sample-ratio-check). Hai nhóm giống hệt mà vẫn khác nhau có ý nghĩa thì lỗi nằm ở hạ tầng.",
    },
    {
      t: "**CUPED** — dùng metric của chính user trước khi thử nghiệm để giảm variance, ra kết luận với ít traffic hơn.",
      why: "Trung bình mỗi variant được trừ đi một hệ số nhân với trung bình trước exposure; hiệu quả nhất khi hành vi trước và trong thử nghiệm tương quan mạnh. GrowthBook mặc định nhìn lại 14 ngày (https://docs.growthbook.io/statistics/cuped).",
    },
  ],
  tips: [
    "Được hỏi thiết kế nền tảng A/B: nói hash để gán bucket, log exposure, kiểm SRM rồi mới t-test, và cách tránh peeking.",
  ],
  cards: [
    [
      "Vì sao gán bucket bằng hash thay vì random rồi lưu vào DB?",
      "Hash của seed và user id luôn ra cùng số, nên mọi server tính ra cùng nhóm mà không cần tra bảng gán.",
    ],
    [
      "Thử nghiệm 50/50 ra 50.000 và 48.800 user. Đọc kết quả được không?",
      "Không. Chi-square bằng 14,57, vượt 10,828 (p < 0,001, ngưỡng Harness dùng): có SRM, phải tìm nguyên nhân trước.",
    ],
    [
      "Peeking làm hỏng kết quả thế nào?",
      "Mỗi lần xem là thêm cơ hội nhiễu vượt ngưỡng, nên false positive vượt xa α. Cố định cỡ mẫu hoặc dùng sequential testing.",
    ],
  ],
});
