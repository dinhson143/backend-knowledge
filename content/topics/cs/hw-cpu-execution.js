BK.topic({
  id: "hw-cpu-execution",
  track: "cs",
  section: "cs-arch",
  title: "CPU Pipeline, Branch & SIMD",
  goal: "Giải thích pipeline, branch prediction, SIMD và vì sao mảng đã sort chạy nhanh hơn",
  needs: ["os-memory-layout"],
  tldr: {
    t: "**Pipeline** cho CPU chạy nhiều lệnh chồng nhau ở các giai đoạn khác nhau. **Branch prediction** đoán hướng `if` để pipeline luôn đầy; đoán sai thì mất hàng chục chu kỳ. **SIMD** xử lý nhiều phần tử bằng một lệnh.",
    why: "CPU phải biết lệnh kế tiếp mới nạp được; nhánh chưa rõ hướng buộc nó chờ hoặc đoán (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
  },
  story: {
    problem: "Cùng một vòng lặp đếm phần tử `>= 128` chạy trên mảng đã sort nhanh hơn mảng xáo trộn, dù số phép tính như nhau.",
    idea: "CPU đoán hướng nhánh để giữ pipeline đầy; dữ liệu có quy luật thì đoán gần như luôn đúng.",
    tradeoff: "Code không nhánh hoặc dùng SIMD tay khó đọc hơn, nên chỉ làm ở vòng nóng đã đo.",
  },
  table: {
    head: ["Cơ chế", "Làm gì", "Chậm khi"],
    rows: [
      ["Pipeline", "Chia lệnh thành giai đoạn, nhiều lệnh chồng nhau", "Nhánh chưa biết hướng"],
      ["Branch prediction", "Đoán hướng nhánh rồi chạy trước", "Nhánh phụ thuộc dữ liệu, không quy luật"],
      ["SIMD", "Một lệnh xử lý nhiều phần tử", "Nhánh trong thân vòng, dữ liệu rời rạc"],
    ],
  },
  points: [
    {
      t: "**Pipeline**: CS61C dạy pipeline 5 giai đoạn của RISC-V và hazard, tình huống lệnh sau phải chờ lệnh trước (https://cs61c.org/).",
      why: "Mỗi giai đoạn làm một việc nhỏ nên nhiều lệnh chạy chồng nhau; hazard buộc dừng chuỗi chồng đó.",
    },
    {
      t: "**Branch misprediction**: CPU chạy trước theo hướng đã đoán; đoán sai thì bỏ phần đã làm và nạp lại, mất hàng chục chu kỳ (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
      why: "Phần chạy trước là việc thừa nên phải xoá, và CPU nạp lại từ đầu nhánh đúng.",
    },
    "**Cách đoán**: heuristic đơn giản là nhánh lùi (vòng lặp) đoán có nhảy, nhánh tiến (`if`) đoán không nhảy. Bộ đoán hiện đại còn theo dõi lịch sử từng nhánh; chỉ còn vài nhánh phụ thuộc dữ liệu là không thể đoán (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    {
      t: "**Dữ liệu đã sort**: nhánh `x >= 128` đổi hướng đúng một lần nên gần như luôn đoán đúng; dữ liệu ngẫu nhiên đoán sai khoảng một nửa số lần (mô phỏng bên dưới).",
      why: "Bộ đoán dựa vào lịch sử. Chuỗi cùng hướng đoán được; chuỗi ngẫu nhiên thì không.",
    },
    "**Tối ưu cho nhánh**: giảm số nhánh, làm nhánh dễ đoán, tránh nhánh gián tiếp, trải chi phí nhánh bằng unroll vòng lặp (https://www.cs.cmu.edu/~213/lectures/15-optimization.pdf).",
    {
      t: "**SIMD** (Single Instruction, Multiple Data): một lệnh xử lý cả vector phần tử. NumPy viết kernel bằng universal intrinsics, biên dịch nhiều kernel, rồi lúc import dò CPU để chọn kernel hợp (https://numpy.org/doc/stable/reference/simd/index.html).",
      why: "Một lời gọi NumPy trên cả mảng chạy trong kernel đã biên dịch; vòng `for` Python từng phần tử không dùng được SIMD.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: mô phỏng bộ đoán nhánh (Python 3.14)",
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
    ["Đoán sai nhánh tốn gì?", "Phần đã chạy trước bị bỏ, CPU nạp lại lệnh từ nhánh đúng; mất hàng chục chu kỳ."],
    ["NumPy nhanh nhờ SIMD thế nào?", "Kernel đã biên dịch dùng lệnh vector của CPU; lúc import NumPy chọn kernel khớp CPU đang chạy."],
  ],
});
