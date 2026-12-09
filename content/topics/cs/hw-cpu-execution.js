BK.topic({
  id: "hw-cpu-execution",
  track: "cs",
  section: "cs-arch",
  title: "CPU Pipeline, Branch & SIMD",
  goal: "Giải thích pipeline, branch prediction, SIMD và vì sao mảng đã sort chạy nhanh hơn",
  needs: ["os-memory-layout"],
  tldr: {
    t: "**Pipeline** cho CPU chạy chồng nhiều lệnh. **Branch prediction** đoán hướng `if` để pipeline đầy; đoán sai thì xả pipeline, tốn nhiều chu kỳ. SIMD xử lý nhiều phần tử một lệnh.",
    why: "CPU phải biết lệnh kế tiếp mới nạp được; nhánh chưa rõ hướng buộc nó chờ hoặc đoán (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
  },
  story: {
    problem: "Vòng lặp đếm phần tử `>= 128` chạy trên mảng đã sort nhanh hơn mảng xáo trộn, dù số phép tính như nhau.",
    idea: "CPU đoán hướng nhánh để giữ pipeline đầy; dữ liệu có quy luật thì đoán gần như luôn đúng.",
    tradeoff: "Code không nhánh hoặc dùng SIMD tay khó đọc hơn, nên chỉ làm ở vòng nóng đã đo.",
  },
  diagrams: [
    {
      src: "content/svg/hw-cpu-execution-pipeline-flush.svg",
      caption: "CPU nạp lệnh theo hướng đoán của nhánh, đoán sai thì xả các lệnh đó và nạp lại từ hướng đúng.",
      source: "https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf",
    },
  ],
  table: {
    head: ["Cơ chế", "Làm gì", "Chậm khi"],
    rows: [
      ["Pipeline", "Chia lệnh thành giai đoạn, chạy chồng nhau", "Nhánh chưa biết hướng"],
      ["Branch prediction", "Đoán hướng nhánh rồi chạy trước", "Nhánh phụ thuộc dữ liệu, không quy luật"],
      ["SIMD", "Một lệnh xử lý nhiều phần tử", "Nhánh trong thân vòng, dữ liệu rời rạc"],
    ],
  },
  points: [
    {
      t: "**Pipeline** chia lệnh thành nhiều giai đoạn để nhiều lệnh chạy chồng nhau; **hazard** buộc lệnh sau chờ lệnh trước.",
      why: "CS61C dạy pipeline 5 giai đoạn của RISC-V và các loại hazard (https://cs61c.org/). Nhánh là hazard điều khiển: chưa biết hướng thì chưa biết nạp lệnh nào, và chờ kết quả so sánh có thể phí hàng chục chu kỳ (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    },
    {
      t: "**Branch misprediction**: CPU chạy trước theo hướng đoán; đoán sai thì bỏ phần đã làm và nạp lại pipeline từ hướng đúng.",
      why: "Lệnh chạy trước chưa được ghi vào register hay bộ nhớ nên bỏ được, nhưng mỗi lần sai tốn nhiều chu kỳ và có thể là giới hạn hiệu năng chính (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    },
    {
      t: "**Cách đoán**: heuristic đơn giản đoán nhánh lùi (vòng lặp) là nhảy, nhánh tiến (`if`) là không.",
      why: "Bộ đoán hiện đại theo dõi lịch sử từng nhánh. Còn lại số ít nhánh gần như không đoán được: nhánh phụ thuộc mạnh vào dữ liệu, không tương quan với lịch sử (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    },
    {
      t: "**Dữ liệu đã sort**: `x >= 128` đổi hướng một lần nên gần như luôn đoán đúng; dữ liệu ngẫu nhiên sai khoảng một nửa.",
      why: "Bộ đoán dựa vào lịch sử. Chuỗi cùng hướng đoán được; chuỗi ngẫu nhiên thì không (mô phỏng bên dưới).",
    },
    {
      t: "**Tối ưu cho nhánh**: giảm số nhánh, làm nhánh dễ đoán (sort dữ liệu), tránh nhánh gián tiếp, hoặc dùng conditional move (`cmov`).",
      why: "`cmov` tính cả hai vế rồi chọn, không nhảy nên không có gì để đoán sai; CMU ghi rõ cách này không phải lúc nào cũng lợi. Nhánh gián tiếp là function pointer, virtual method (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    },
    {
      t: "**SIMD** (Single Instruction, Multiple Data): một lệnh xử lý cả vector; NumPy dò CPU lúc import để chọn kernel SIMD hợp.",
      why: "NumPy viết kernel bằng universal intrinsics (https://numpy.org/doc/stable/reference/simd/index.html). Một lời gọi NumPy trên cả mảng chạy trong kernel đã biên dịch; vòng `for` Python từng phần tử không dùng được SIMD.",
    },
  ],
  sections: [
    {
      title: "Một lần đoán sai nhánh",
      flow: true,
      points: [
        {
          t: "**Pipeline chạy chồng lệnh**: mỗi chu kỳ một lệnh mới vào giai đoạn đầu.",
          why: "Lệnh chia thành giai đoạn như IF, ID, EX, MEM, WB trong pipeline 5 giai đoạn của RISC-V (https://cs61c.org/). Muốn pipeline đầy thì CPU phải biết lệnh kế tiếp.",
        },
        {
          t: "**Gặp nhánh**, CPU đoán hướng và nạp tiếp lệnh theo hướng đó.",
          why: "Chờ kết quả so sánh có thể phí hàng chục chu kỳ, nên CPU chạy trước theo hướng đoán (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
        },
        {
          t: "**Nhánh tính xong mà đoán sai**: lệnh nạp theo hướng sai bị bỏ.",
          why: "Lệnh chạy trước chưa ghi vào register hay bộ nhớ nên bỏ được. Không có cơ chế này thì không thể chạy trước theo dự đoán.",
        },
        {
          t: "**Nạp lại từ hướng đúng**; các chu kỳ đã dùng là phần mất.",
          why: "Dữ liệu đã sort làm `x >= 128` đổi hướng một lần nên gần như luôn đoán đúng; dữ liệu ngẫu nhiên sai khoảng một nửa và mất chu kỳ mỗi lần sai.",
        },
      ],
    },
    {
      title: "Ví dụ: mô phỏng bộ đoán nhánh (Python)",
      code: {
        lang: "python",
        lines: [
            "import random",
            "",
            "def mispredicts(data):",
            ["    state = 2", "Bộ đếm bão hoà 2 bit: 0-1 đoán \"không\", 2-3 đoán \"có\"."],
            "    miss = 0",
            "    for x in data:",
            ["        taken = x >= 128", "Nhánh `if x >= 128` trong vòng lặp."],
            "        if (state >= 2) != taken:",
            "            miss += 1",
            "        state = min(3, state + 1) if taken else max(0, state - 1)",
            "    return miss",
            "",
            "rng = random.Random(0)",
            "data = [rng.randrange(256) for _ in range(10_000)]",
            "shuffled = mispredicts(data)",
            "ordered = mispredicts(sorted(data))",
            ["print(shuffled, ordered)", "Dữ liệu ngẫu nhiên đoán sai khoảng 1 phần 2; dữ liệu đã sort chỉ sai vài lần."],
            "assert shuffled > 3_000",
            "assert ordered <= 3",
        ],
      },
    },
  ],
  tips: [
    "Kể đúng chuỗi: nhánh khó đoán, CPU đoán sai, pipeline bị xả, nên dữ liệu có thứ tự chạy nhanh hơn.",
    "Đo bằng profiler trước khi viết lại thành code không nhánh; ví dụ trên chỉ đếm số lần đoán sai, không đo thời gian.",
  ],
  cards: [
    ["Vì sao vòng lặp qua mảng đã sort có thể nhanh hơn?", "Nhánh trong thân vòng đổi hướng rất ít nên bộ đoán nhánh đoán đúng, pipeline không bị xả."],
    ["Đoán sai nhánh tốn gì?", "Phần đã chạy trước bị bỏ, CPU nạp lại lệnh từ nhánh đúng; mất nhiều chu kỳ."],
    ["NumPy nhanh nhờ SIMD thế nào?", "Kernel đã biên dịch dùng lệnh vector của CPU; lúc import NumPy chọn kernel khớp CPU đang chạy."],
  ],
});
