BK.topic({
  id: "llm-inference-serving",
  track: "sd",
  section: "sd-deep",
  title: "LLM Inference: KV Cache & Batching",
  goal: "Ước lượng KV cache, chọn cách batching và đo TTFT, ITL khi tự chạy LLM",
  needs: ["ml-serving"],
  tldr: {
    t: "LLM sinh câu trả lời qua hai pha: **prefill** xử lý cả prompt một lượt, **decode** sinh từng token. **KV cache** quyết định số chuỗi chạy cùng lúc trên một GPU.",
    why: "Prefill nặng tính toán vì xử lý song song mọi token của prompt; decode nặng bộ nhớ vì mỗi bước chỉ xử lý một token mỗi chuỗi (Sarathi-Serve, https://arxiv.org/html/2403.02310). KV cache lưu key và value của token cũ thay vì tính lại ở mỗi bước, nên lớn dần theo độ dài chuỗi (https://huggingface.co/docs/transformers/main/en/llm_optims).",
  },
  story: {
    problem: "Gọi model từng request một thì GPU rảnh phần lớn thời gian; gom batch cố định thì chuỗi ngắn phải chờ chuỗi dài.",
    idea: "Cấp KV cache theo khối, cho chuỗi vào và rời batch ở từng bước sinh, chia prefill dài thành khúc.",
    tradeoff: "Batch càng đông thì tổng token mỗi giây càng cao, nhưng mỗi user nhận token chậm hơn.",
  },
  diagrams: [
    {
      src: "content/svg/llm-inference-serving-engine.svg",
      caption: "Continuous batching trong engine LLM: request chờ đủ khối KV, prefill rồi decode mỗi bước một token, chuỗi xong rời batch và trả khối KV cho chuỗi đang chờ.",
      source: "https://huggingface.co/docs/transformers/main/en/continuous_batching",
    },
  ],
  sections: [
    {
      title: "Một request đi qua engine",
      intro: "Bốn bước từ lúc request tới engine đến lúc trả chỗ cho request sau. Hai bước giữa là prefill và decode.",
      flow: true,
      points: [
        {
          t: "**Xếp hàng** — request chờ tới khi engine còn đủ chỗ KV cache để nhận nó vào batch.",
          why: "TTFT thường gồm thời gian xếp hàng, thời gian prefill và độ trễ mạng (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html). Hàng đợi dài nên TTFT tăng dù GPU chạy đúng tốc độ.",
        },
        {
          t: "**Prefill** — engine xử lý cả prompt trong một lượt, ghi key và value của mọi token vào KV cache, rồi ra token đầu.",
          why: "Mọi token của prompt được xử lý song song nên pha này nặng tính toán (https://arxiv.org/html/2403.02310). Prompt càng dài thì TTFT càng lớn (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html).",
        },
        {
          t: "**Decode** — mỗi bước sinh đúng một token cho mỗi chuỗi trong batch, đọc lại KV cache của chuỗi đó.",
          why: "Mỗi lượt forward phải nạp trọng số model từ bộ nhớ chỉ để ra một token (https://huggingface.co/docs/transformers/main/en/llm_optims). Vì vậy decode bị giới hạn bởi băng thông bộ nhớ, và gom nhiều chuỗi vào một bước là cách dùng GPU hiệu quả hơn.",
        },
        {
          t: "**Rời batch** — chuỗi gặp token dừng hoặc chạm giới hạn độ dài thì rời batch, trả khối KV cho request đang chờ.",
          why: "Với continuous batching, request xong rời ngay và request mới vào ngay ở bước sinh kế tiếp, không chờ cả batch (https://huggingface.co/docs/transformers/main/en/continuous_batching).",
        },
      ],
    },
    {
      title: "KV cache quyết định sức chứa",
      points: [
        {
          t: "**Byte mỗi token** = 2 (key và value) × số layer × số KV head × head_dim × byte mỗi số.",
          why: "Đây là phép tính từ cấu trúc attention: mỗi layer lưu một vector key và một vector value cho mỗi KV head. Config Qwen2.5-7B-Instruct có 28 layer, 4 KV head, hidden 3584 chia 28 head, kiểu bfloat16 (https://huggingface.co/Qwen/Qwen2.5-7B-Instruct/raw/main/config.json), ra 56 KiB mỗi token.",
        },
        {
          t: "**Ít KV head hơn query head** (grouped-query attention) làm KV cache nhỏ đi đúng theo tỉ lệ đó.",
          why: "Model ở trên có 28 query head nhưng chỉ 4 KV head. Nếu mỗi query head có KV riêng thì KV cache lớn gấp 7 lần và cùng bộ nhớ chỉ chứa khoảng 1/7 số chuỗi (phép tính ở khối code).",
        },
        {
          t: "**Cấp theo khối (paged)**: KV cache chia thành khối cố định số token; chuỗi dài ra thì xin thêm khối.",
          why: "Cấp sẵn theo độ dài tối đa thì phí phần chuỗi không dùng tới. Transformers đặt `page_size` mặc định 256 token: khối lớn ít sổ sách hơn nhưng phí chỗ khi chuỗi dừng giữa khối (https://huggingface.co/docs/transformers/main/en/continuous_batching).",
        },
        {
          t: "**Hết chỗ thì preempt**: engine tạm dừng một request, giải phóng khối KV, rồi tính lại khi có chỗ.",
          why: "vLLM V1 mặc định tính lại (recompute) thay vì chép KV ra bộ nhớ CPU, và preempt làm tăng độ trễ end-to-end. Cách giảm: tăng bộ nhớ cho KV cache, hoặc hạ `max_num_seqs`, `max_num_batched_tokens` (https://docs.vllm.ai/en/latest/configuration/optimization.html).",
        },
        {
          t: "**Prefix caching**: request có chung phần đầu prompt, như system prompt, dùng lại khối KV thay vì prefill lại.",
          why: "Transformers bật `allow_block_sharing` mặc định, nhưng chỉ có hiệu lực với model toàn full attention; model có sliding window thì tắt (https://huggingface.co/docs/transformers/main/en/continuous_batching). Phía gọi API có prompt caching. Xem LLM Apps: RAG & Serving.",
        },
      ],
    },
    {
      title: "Ước lượng số chuỗi chạy cùng lúc (Python 3)",
      code: {
        lang: "python",
        lines: [
          ["layers, kv_heads, q_heads, hidden = 28, 4, 28, 3584", "Lấy từ config.json của Qwen2.5-7B-Instruct."],
          "head_dim = hidden // q_heads",
          ["bytes_per_value = 2", "bfloat16 là 2 byte."],
          "per_token = 2 * layers * kv_heads * head_dim * bytes_per_value",
          ["print(per_token // 1024)", "56 (KiB mỗi token)"],
          "assert per_token == 56 * 1024",
          "context = 4096",
          "per_seq = per_token * context",
          ["print(per_seq / 2**20)", "224.0 (MiB cho một chuỗi 4.096 token)"],
          ["kv_budget = 40 * 2**30", "Giả định còn 40 GiB cho KV cache sau khi nạp trọng số."],
          ["print(kv_budget // per_seq)", "182 chuỗi dài tối đa chạy cùng lúc"],
          "assert kv_budget // per_seq == 182",
          ["mha = 2 * layers * q_heads * head_dim * bytes_per_value * context", "Nếu mỗi query head có KV riêng."],
          ["print(kv_budget // mha)", "26 chuỗi: ít hơn khoảng 7 lần"],
          "assert kv_budget // mha == 26",
        ],
      },
    },
    {
      title: "Static, dynamic hay continuous batching",
      table: {
        head: ["Kiểu", "Gom thế nào", "Hạn chế"],
        rows: [
          {
            cells: ["Static batching", "Một nhóm chuỗi chạy cùng nhau tới khi chuỗi dài nhất xong.", "Chuỗi ngắn xong sớm vẫn giữ chỗ; mọi chuỗi phải pad cho cùng độ dài."],
            why: "Transformers nêu rõ: với static batching phải pad các prompt cho cùng độ dài, còn continuous batching giải phóng ngay chuỗi đã xong (https://huggingface.co/docs/transformers/main/en/continuous_batching).",
          },
          {
            cells: ["Dynamic batching", "Gom request tới trong một cửa sổ chờ ngắn rồi gọi model một lần.", "Hợp model trả kết quả một lượt; batch vẫn khoá tới khi mọi request xong."],
            why: "Nút chỉnh là cỡ batch và thời gian chờ. Xem Model Serving & Feature Store.",
          },
          {
            cells: ["Continuous batching", "Lập lại batch ở mỗi bước sinh: chuỗi xong rời, chuỗi mới vào.", "Cần KV cache cấp linh hoạt và scheduler chia ngân sách token mỗi bước."],
            why: "GPU luôn đầy nên throughput cao (https://huggingface.co/docs/transformers/main/en/continuous_batching). vLLM dùng cách này cùng KV cache chia khối (https://docs.vllm.ai/en/latest/).",
          },
        ],
      },
    },
    {
      title: "Chỉ số cần đo",
      table: {
        head: ["Chỉ số", "Đo gì", "Tăng khi"],
        rows: [
          {
            cells: ["TTFT (time to first token)", "Thời gian từ lúc gửi tới lúc thấy token đầu.", "Hàng đợi dài hoặc prompt dài."],
            why: "TTFT gồm thời gian request xếp hàng và thời gian prefill, mà prompt càng dài thì prefill càng lâu (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html). Nếu TTFT tăng mà ITL vẫn ổn thì nút thắt nằm ở các bước trước decode.",
          },
          {
            cells: ["ITL, còn gọi TPOT", "Khoảng trung bình giữa hai token liên tiếp, không tính TTFT.", "Batch đông, hoặc prefill chen vào giữa decode."],
            why: "Công thức: (latency cả request − TTFT) / (số token output − 1), chỉ phủ pha decode (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html).",
          },
          {
            cells: ["Latency end-to-end", "Thời gian tới khi nhận đủ câu trả lời.", "Output dài; bằng TTFT cộng thời gian sinh."],
            why: "Độ dài output khác nhau giữa các request nên chỉ số này khó so; TTFT và ITL tách được nguyên nhân.",
          },
          {
            cells: ["TPS hệ thống", "Tổng token output mỗi giây trên mọi request đồng thời.", "Tăng theo concurrency tới khi GPU bão hoà."],
            why: "TPS mỗi user tiến về 1/ITL khi output dài. Khi GPU đã bão hoà, TPS hệ thống có thể giảm (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html).",
          },
        ],
      },
    },
    {
      title: "Chỉnh throughput và latency",
      points: [
        {
          t: "**Concurrency đổi latency lấy throughput**: thêm chuỗi chạy cùng lúc thì TPS hệ thống tăng, TPS mỗi user giảm.",
          why: "Mỗi bước decode phục vụ nhiều chuỗi hơn nhưng mỗi bước chậm hơn (https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html). Chọn điểm chạy theo SLO của TTFT và ITL, không theo TPS tối đa.",
        },
        {
          t: "**Chunked prefill**: engine xếp decode trước, prefill lấp ngân sách token còn lại và bị chia khúc nếu không vừa.",
          why: "Prefill dài chạy liền một mạch làm các chuỗi đang decode đứng chờ, Sarathi-Serve gọi là generation stall (https://arxiv.org/html/2403.02310). vLLM V1 bật chunked prefill mặc định khi có thể (https://docs.vllm.ai/en/latest/configuration/optimization.html).",
        },
        {
          t: "**`max_num_batched_tokens`** nhỏ giữ ITL thấp; lớn thì TTFT và throughput tốt hơn.",
          why: "Docs vLLM lấy 2048 làm ví dụ giá trị nhỏ cho ITL, và khuyên đặt trên 8192 khi cần throughput, nhất là model nhỏ trên GPU lớn (https://docs.vllm.ai/en/latest/configuration/optimization.html).",
        },
        {
          t: "**Disaggregated prefill**: prefill và decode chạy trên hai nhóm instance để chỉnh TTFT và ITL riêng; không tăng throughput.",
          why: "KV cache được chuyển từ instance prefill sang instance decode qua connector. Lợi ích chính là kiểm soát tail ITL vì prefill không còn chen vào decode (https://docs.vllm.ai/en/latest/features/disagg_prefill.html).",
        },
        {
          t: "**Model lớn hơn một GPU**: tensor parallelism chia trọng số trong từng layer; pipeline parallelism chia các layer.",
          why: "Tensor parallelism hay dùng nhất trong một node; pipeline parallelism dùng khi tensor parallelism đã tối đa hoặc phải trải qua nhiều node, và hai cách ghép được với nhau (https://docs.vllm.ai/en/latest/configuration/optimization.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"cần bao nhiêu GPU\" thì tính KV cache mỗi token trước, rồi chia bộ nhớ còn lại sau trọng số ra số chuỗi.",
    "Báo TTFT và ITL riêng, kèm p95; latency cả request trộn độ dài output nên không chỉ ra nút thắt.",
  ],
  cards: [
    ["Vì sao decode chậm dù mỗi bước chỉ sinh một token?", "Mỗi bước phải đọc trọng số và KV cache từ bộ nhớ GPU để ra một token mỗi chuỗi, nên bị giới hạn bởi băng thông bộ nhớ."],
    ["Continuous batching khác dynamic batching ở đâu?", "Dynamic batching gom request rồi chạy cả batch tới hết. Continuous batching lập lại batch ở mỗi bước sinh: chuỗi xong rời ngay, chuỗi mới vào ngay."],
    ["TTFT tăng nhưng ITL ổn thì nút thắt ở đâu?", "Ở hàng đợi hoặc prefill: request chờ lâu hoặc prompt dài, còn pha decode vẫn chạy bình thường."],
  ],
});
