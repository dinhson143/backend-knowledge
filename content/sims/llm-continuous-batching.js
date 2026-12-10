BK.sim({
  id: "llm-continuous-batching",
  title: "LLM serving: continuous batching so với static batching",
  topics: ["llm-inference-serving"],
  scenario: "Engine đang decode chuỗi A (dài) và B (ngắn), request C chờ trong queue; xem C vào batch lúc nào với hai cách batching.",
  context: "Prefill xử lý cả prompt một lượt và ghi key, value vào **KV cache**; decode mỗi bước sinh đúng một token cho mỗi chuỗi trong batch (https://huggingface.co/docs/transformers/main/en/llm_optims). Với continuous batching, chuỗi xong rời ngay và request mới vào ở bước sinh kế tiếp; static batching giữ cả nhóm tới khi chuỗi dài nhất xong (https://huggingface.co/docs/transformers/main/en/continuous_batching).",
  nodes: [
    { id: "q", x: 110, y: 160, label: "Queue", s: "C chờ" },
    { id: "eng", x: 390, y: 160, label: "Engine", w: 160, s: "batch: A, B" },
    { id: "kv", x: 670, y: 60, label: "KV cache", s: "khối A, B · hết chỗ" },
    { id: "user", x: 670, y: 260, label: "Client", s: "nhận token stream" },
  ],
  h: 310,
  variants: [
    {
      name: "Continuous batching",
      steps: [
        {
          note: "Bước sinh 1: engine đọc KV cache của A và B, ra mỗi chuỗi một token; C chờ vì chưa đủ khối KV.",
          msgs: [["eng", "kv", "đọc KV A, B"], ["eng", "user", "token A · token B", "ok"]],
          set: { q: "C chờ đủ khối KV" },
          detail: "Mỗi bước decode phải nạp trọng số và KV cache từ bộ nhớ GPU chỉ để ra một token mỗi chuỗi, nên gom nhiều chuỗi vào một bước là cách dùng GPU hiệu quả.",
        },
        {
          note: "B gặp token dừng nên rời batch ngay và trả khối KV của nó.",
          msgs: [["eng", "user", "B xong", "ok"], ["eng", "kv", "trả khối của B"]],
          set: { eng: "batch: A", kv: "khối A · có chỗ trống" },
          good: ["kv"],
          detail: "Chuỗi rời batch khi gặp token dừng hoặc chạm giới hạn độ dài; KV cache chia khối cố định nên khối trả lại dùng được ngay cho chuỗi khác.",
        },
        {
          note: "Ngay bước sinh kế tiếp, C vào batch và prefill cả prompt, ghi KV vào khối vừa trống.",
          msgs: [["q", "eng", "C vào batch"], ["eng", "kv", "ghi KV prompt C"], ["eng", "user", "token đầu của C", "ok"]],
          set: { q: "trống", eng: "batch: A, C (prefill)", kv: "khối A, C" },
          detail: "Token đầu của C ra sau prefill; TTFT (time to first token, thời gian tới token đầu) của C gồm thời gian chờ trong queue cộng thời gian prefill.",
        },
        {
          note: "A và C cùng decode, mỗi bước mỗi chuỗi một token; batch không có chỗ bỏ trống.",
          msgs: [["eng", "kv", "đọc KV A, C"], ["eng", "user", "token A · token C", "ok"]],
          set: { eng: "batch: A, C (decode)" },
          good: ["eng", "q"],
          detail: "Ở bước trước, prefill dài của C chen vào nên token kế tiếp của A ra chậm hơn; chunked prefill chia prompt dài thành nhiều khúc qua nhiều bước để giảm hiện tượng này (https://huggingface.co/docs/transformers/main/en/continuous_batching_architecture#chunked-prefill).",
          lesson: "Lập lại batch ở mỗi bước sinh giữ GPU luôn đầy và cắt thời gian chờ của request mới, đổi lại cần KV cache cấp theo khối.",
        },
      ],
    },
    {
      name: "Static batching",
      steps: [
        {
          note: "A và B bắt đầu cùng nhau như một batch cố định, prompt được pad cho cùng độ dài.",
          msgs: [["eng", "kv", "đọc KV A, B"], ["eng", "user", "token A · token B", "ok"]],
          set: { q: "C chờ cả batch xong" },
          detail: "Static batching phải pad các prompt cho cùng độ dài, nên phần pad cũng tốn tính toán.",
        },
        {
          note: "B gặp token dừng, nhưng chỗ của B vẫn bị giữ trong batch.",
          msgs: [["eng", "user", "B xong", "ok"]],
          set: { eng: "A, B (B xong, giữ chỗ)", kv: "khối A, B · vẫn hết chỗ" },
          bad: ["eng"],
        },
        {
          note: "A còn dài nên engine chạy tiếp nhiều bước chỉ cho A, còn C vẫn đứng trong queue.",
          msgs: [["eng", "user", "token A …"], ["eng", "user", "token A …"]],
          set: { q: "C chờ · TTFT tăng" },
          bad: ["q"],
          detail: "TTFT gồm thời gian xếp hàng, nên C chịu trọn độ dài của chuỗi dài nhất trong batch trước dù GPU còn sức (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html).",
        },
        {
          note: "A xong, cả batch giải phóng một lượt, lúc này C mới được vào batch mới.",
          msgs: [["eng", "user", "A xong", "ok"], ["eng", "kv", "trả khối A, B"], ["q", "eng", "C vào batch mới", "warn"]],
          set: { eng: "batch: C", kv: "khối C", q: "trống" },
          lesson: "Static batching buộc chuỗi ngắn giữ chỗ và request mới chờ chuỗi dài nhất, nên throughput thấp và TTFT cao hơn continuous batching.",
        },
      ],
    },
  ],
});
