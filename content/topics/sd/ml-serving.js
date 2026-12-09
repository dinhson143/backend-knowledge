BK.topic({
  id: "ml-serving",
  track: "sd",
  section: "sd-deep",
  title: "Model Serving & Feature Store",
  goal: "Chọn batch hay online inference, gom request bằng dynamic batching và tránh lệch feature",
  needs: ["ml-basics-for-swe", "caching"],
  tldr: {
    t: "**Model serving** có hai kiểu: batch (dự đoán trước, cache) và online (dự đoán khi có request). **Dynamic batching** gom request; feature store giữ feature nhất quán.",
    why: "Batch rẻ nhưng cũ; online tươi nhưng phải đạt latency mọi request (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference).",
  },
  story: {
    problem: "Model chạy tốt trong notebook, lên production thì chậm, tốn GPU và cho kết quả khác lúc train.",
    idea: "Chọn kiểu inference theo độ tươi cần có, gom request thành batch, và dùng chung định nghĩa feature cho train và serve.",
    tradeoff: "Batch lớn tăng throughput nhưng request đầu phải chờ lâu hơn; online tươi hơn nhưng khó giữ latency.",
  },
  diagrams: [
    {
      src: "content/svg/ml-serving-online-path.svg",
      caption: "Đường online của model serving: đọc feature từ online store, dynamic batcher gom request, model chạy một lần cho cả batch; offline store và online store dùng chung một định nghĩa feature.",
      source: "https://docs.ray.io/en/latest/serve/advanced-guides/dyn-req-batch.html",
    },
  ],
  table: {
    head: ["Kiểu", "Ưu điểm", "Nhược điểm"],
    rows: [
      {
        cells: ["Batch (static)", "Kiểm kết quả trước, chi phí dễ đoán", "Chỉ phát kết quả cache, cập nhật chậm"],
        why: "Hợp với model rất chậm, như model mất một giờ cho một dự đoán (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference).",
      },
      {
        cells: ["Online (dynamic)", "Dự đoán cả mẫu mới và mẫu hiếm", "Tốn compute, nhạy latency, cần giám sát"],
        why: "Phải đạt yêu cầu latency ở mọi request; thêm server không phải lúc nào cũng sửa được độ trễ (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference).",
      },
    ],
  },
  points: [
    {
      t: "**Dynamic batching**: gom nhiều request đang chờ vào một batch, gọi model một lần cho cả batch.",
      why: "`@serve.batch` của Ray Serve xếp request vào hàng đợi rồi gọi hàm với một danh sách, và hàm phải trả danh sách cùng độ dài. Một lần gọi cho cả batch tận dụng phần cứng tốt hơn nhiều lần gọi lẻ (https://docs.ray.io/en/latest/serve/advanced-guides/dyn-req-batch.html). Với LLM, xem LLM Inference: KV Cache & Batching.",
    },
    {
      t: "**Hai nút chỉnh**: `max_batch_size` và `batch_wait_timeout_s`. Hết thời gian chờ thì gửi batch dở.",
      why: "Mặc định `max_batch_size` là 10 và `batch_wait_timeout_s` là 0,01 giây. Chờ lâu hơn làm batch đầy hơn nhưng cộng thêm độ trễ, nên docs bảo đặt timeout dựa trên latency SLO và chừa thời gian cho model chạy (https://docs.ray.io/en/latest/serve/advanced-guides/dyn-req-batch.html).",
    },
    {
      t: "**Feature store**: một nơi định nghĩa feature, tách kho offline (train) khỏi kho online (serving).",
      why: "Feast giữ offline store cho lịch sử, dùng cho train và batch scoring, và online store có latency thấp cho serving, cùng một định nghĩa feature. Nhờ vậy train và serve nhất quán, giảm training-serving skew (https://docs.feast.dev/).",
    },
    {
      t: "**Point-in-time correctness**: tập feature lúc train chỉ chứa dữ liệu đã có tại thời điểm của từng mẫu.",
      why: "Feast sinh tập feature đúng theo thời điểm để dữ liệu tương lai không rò vào lúc train, vì rò rỉ làm metric offline đẹp hơn thực tế (https://docs.feast.dev/).",
    },
    {
      t: "**Chống skew**: dùng chung code cho train và serve, và ghi lại feature lúc serve để train lại.",
      why: "Feature tính bằng hai đoạn code khác nhau sẽ lệch dần, và model nhận đầu vào khác lúc đã học (Rules of ML #32 và #29, https://developers.google.com/machine-learning/guides/rules-of-ml). Phát hiện skew khi model đã chạy: xem Model Monitoring & Drift.",
    },
    {
      t: "**Rollout model mới**: so điểm với model cũ trước khi người dùng thấy, chốt khi metric không tệ đi.",
      why: "Metric offline chỉ là proxy; thí nghiệm trên traffic thật là thước đo cuối (Rules of ML #24 và #39, https://developers.google.com/machine-learning/guides/rules-of-ml).",
    },
    {
      t: "**Độ tươi**: hỏi hiệu năng giảm bao nhiêu nếu model cũ một ngày.",
      why: "Rule #8 dùng câu hỏi này để đặt mức ưu tiên giám sát: nếu mất một ngày làm chất lượng giảm rõ thì phải theo dõi và cập nhật model liên tục (https://developers.google.com/machine-learning/guides/rules-of-ml). Độ tươi dự đoán cần có cũng là lý do chọn batch hay online (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference).",
    },
  ],
  sections: [
    {
      title: "Một request online đi qua những bước nào",
      flow: true,
      points: [
        {
          t: "**Request tới service serving** kèm id của entity, ví dụ `user_id`.",
          why: "Online inference dự đoán ngay khi có request nên dùng được cho mẫu mới và mẫu hiếm, đổi lại phải đạt latency ở mọi request (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference).",
        },
        {
          t: "**Đọc feature từ online store** theo entity.",
          why: "Online store có latency thấp và dùng chung định nghĩa feature với offline store, nên feature lúc serve tính giống lúc train (https://docs.feast.dev/).",
        },
        {
          t: "**Batcher gom request** tới khi đủ `max_batch_size` hoặc hết `batch_wait_timeout_s`.",
          why: "Ray Serve mặc định 10 request và 0,01 giây. Chờ lâu hơn thì batch đầy hơn nhưng cộng thêm độ trễ, nên đặt timeout theo latency SLO (https://docs.ray.io/en/latest/serve/advanced-guides/dyn-req-batch.html).",
        },
        {
          t: "**Model chạy một lần** cho cả batch và trả danh sách cùng độ dài.",
          why: "Một lần gọi cho cả batch tận dụng phần cứng tốt hơn nhiều lần gọi lẻ; phần tử thứ i của kết quả thuộc request thứ i (https://docs.ray.io/en/latest/serve/advanced-guides/dyn-req-batch.html).",
        },
        {
          t: "**Trả từng kết quả** và ghi lại feature đã dùng lúc serve.",
          why: "Feature ghi lúc serve dùng để train lại, nên train và serve thấy cùng đầu vào (Rules of ML #29, https://developers.google.com/machine-learning/guides/rules-of-ml).",
        },
      ],
    },
    {
      title: "Ví dụ: micro-batcher bằng asyncio (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "import asyncio",
            "",
            "batches = []",
            "",
            "class Batcher:",
            "    def __init__(self, max_batch_size, wait_s):",
            "        self.max, self.wait = max_batch_size, wait_s",
            "        self.queue = asyncio.Queue()",
            "",
            "    async def submit(self, x):",
            "        fut = asyncio.get_running_loop().create_future()",
            "        await self.queue.put((x, fut))",
            "        return await fut",
            "",
            "    async def run(self):",
            "        while True:",
            ["            items = [await self.queue.get()]", "Request đầu tiên mở cửa sổ chờ."],
            "            deadline = asyncio.get_running_loop().time() + self.wait",
            "            while len(items) < self.max:",
            "                left = deadline - asyncio.get_running_loop().time()",
            "                if left <= 0:",
            "                    break",
            "                try:",
            "                    items.append(await asyncio.wait_for(self.queue.get(), left))",
            "                except TimeoutError:",
            "                    break",
            "            batches.append(len(items))",
            ["            for (x, fut), y in zip(items, [x * 2 for x, _ in items]):", "Một lần gọi model cho cả batch."],
            "                fut.set_result(y)",
            "",
            "async def main():",
            "    b = Batcher(max_batch_size=4, wait_s=0.05)",
            "    worker = asyncio.create_task(b.run())",
            "    results = await asyncio.gather(*(b.submit(i) for i in range(10)))",
            "    worker.cancel()",
            "    return results",
            "",
            "assert asyncio.run(main()) == [i * 2 for i in range(10)]",
            ["print(batches)", "[4, 4, 2]"],
            ["assert batches == [4, 4, 2]", "Đầy batch thì chạy ngay; batch cuối chờ hết cửa sổ rồi chạy dở."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi trước: dự đoán cần tươi cỡ nào và latency tối đa bao nhiêu; hai con số đó chọn batch hay online.",
  ],
  cards: [
    ["Feature lúc train và lúc serve lệch nhau thì sao?", "Đó là training-serving skew; chữa bằng chung code, chung định nghĩa feature và ghi feature lúc serve."],
    ["Batching request lên GPU đánh đổi gì?", "Throughput tăng nhờ dùng phần cứng tốt hơn, nhưng request đầu phải chờ batch đầy hoặc hết timeout."],
    ["Online inference chậm, thêm server có chữa được không?", "Không chắc: thêm server tăng throughput, nhưng mỗi request vẫn tốn nguyên thời gian chạy model. Phải giảm độ phức tạp model hoặc chuyển sang batch."],
  ],
});
