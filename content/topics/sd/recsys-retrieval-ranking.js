BK.topic({
  id: "recsys-retrieval-ranking",
  track: "sd",
  section: "sd-deep",
  title: "Recommendation: Retrieval & Ranking",
  goal: "Dựng recommendation system theo phễu retrieval, scoring, re-ranking và chọn đúng mục tiêu",
  needs: ["ml-serving", "vector-search"],
  tldr: {
    t: "**Recommendation system** (hệ gợi ý) là phễu ba tầng: candidate generation lọc kho khổng lồ còn hàng trăm tới hàng nghìn, scoring chọn khoảng 10, re-ranking áp luật cuối.",
    why: "Kho quá lớn nên tầng đầu phải chạy nhanh; tập ứng viên nhỏ cho phép tầng sau dùng model chính xác hơn (https://developers.google.com/machine-learning/recommendation/overview/types).",
  },
  story: {
    problem: "Chấm điểm từng item trong hàng tỷ item cho mỗi lượt mở trang thì không request nào kịp trả lời.",
    idea: "Tầng đầu lấy nhanh hàng trăm tới hàng nghìn ứng viên bằng embedding, tầng sau mới dùng model nặng trên tập nhỏ đó.",
    tradeoff: "Item bị tầng đầu bỏ sót thì tầng sau không cứu được; thêm nhiều model phải train, serve và đo riêng.",
  },
  diagrams: [
    {
      src: "content/svg/recsys-retrieval-ranking-funnel.svg",
      caption: "Phễu gợi ý ba tầng: nhiều generator lấy nhanh hàng trăm tới hàng nghìn ứng viên, một model chung chấm lại còn khoảng 10, rồi re-ranking áp luật cuối.",
      source: "https://developers.google.com/machine-learning/recommendation/overview/types",
    },
  ],
  sections: [
    {
      title: "Phễu ba tầng",
      intro: "Mỗi tầng nhận output của tầng trước và thu hẹp tập item, nên đảo thứ tự là sai.",
      flow: true,
      points: [
        {
          t: "**Candidate generation** — một hoặc nhiều generator, mỗi cái đề cử một tập ứng viên từ kho rất lớn.",
          why: "Google lấy ví dụ candidate generator của YouTube rút hàng tỷ video còn hàng trăm hoặc hàng nghìn. Tầng này phải trả lời nhanh vì kho quá lớn; mỗi generator có thể dựa trên nguồn khác nhau (https://developers.google.com/machine-learning/recommendation/overview/types).",
        },
        {
          t: "**Scoring** — một model chung chấm toàn bộ ứng viên đã gộp và chọn khoảng 10 item để hiện.",
          why: "Điểm của các generator khác nhau không so được với nhau, nên cần một model chấm lại. Tập nhỏ cho phép dùng nhiều feature hơn và model phức tạp hơn (https://developers.google.com/machine-learning/recommendation/dnn/scoring).",
        },
        {
          t: "**Re-ranking** — áp luật cuối: bỏ item user đã chê hoặc clickbait, tăng hạng nội dung mới, giữ đa dạng.",
          why: "Bỏ item user đã chê và tăng nội dung mới là hai ví dụ Google nêu (https://developers.google.com/machine-learning/recommendation/overview/types). Có thể lọc bằng một model riêng (ví dụ phát hiện clickbait) hoặc chỉnh điểm theo tuổi và độ dài video. Đa dạng có thể đạt bằng cách xếp lại theo thể loại hay metadata khác (https://developers.google.com/machine-learning/recommendation/dnn/re-ranking).",
        },
      ],
    },
    {
      title: "Lấy ứng viên bằng embedding",
      table: {
        head: ["Cách", "Làm thế nào", "Hợp khi"],
        rows: [
          {
            cells: ["Two-tower model", "Hai mạng riêng biến query và item thành embedding; điểm là tích vô hướng.", "Có feature của user và item, cần chấm cả item mới."],
            why: "Một mạng nhận feature của query, mạng kia nhận feature của item; output là dot product của hai embedding (https://developers.google.com/machine-learning/recommendation/dnn/softmax). Query embedding tính lúc request, nên chấm được user hoặc item chưa có lúc train.",
          },
          {
            cells: ["Nearest neighbor (ANN)", "Tìm item embedding gần query embedding nhất, đổi chút chính xác lấy tốc độ.", "Kho lớn, query embedding đổi theo từng request."],
            why: "Chấm hết mọi item quá đắt với kho lớn; Google trỏ tới ScaNN cho tìm vector gần đúng (https://developers.google.com/machine-learning/recommendation/dnn/retrieval). Xem Vector Search & ANN.",
          },
          {
            cells: ["Tính trước top-k", "Chấm offline, lưu sẵn danh sách ứng viên tốt nhất cho mỗi query.", "Query embedding tĩnh, ví dụ \"item liên quan\"."],
            why: "Khi query không đổi thì kết quả cũng không đổi, nên lưu sẵn rồi đọc lại (https://developers.google.com/machine-learning/recommendation/dnn/retrieval).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi chọn mục tiêu và dữ liệu",
      points: [
        {
          t: "**Tối ưu click** dễ đẩy clickbait lên đầu: user bấm vào nhưng không hài lòng.",
          why: "Google nêu đúng ví dụ này ở tầng scoring. Tối ưu thời gian xem thì lại thiên về video rất dài; nhiều lượt xem ngắn có thể tốt ngang một lượt dài (https://developers.google.com/machine-learning/recommendation/dnn/scoring).",
        },
        {
          t: "**Positional bias**: item xếp thấp trên màn hình ít được bấm hơn item xếp cao, nên log click lệch theo vị trí.",
          why: "Chấm điểm cho mọi vị trí thì quá đắt. Cách gợi ý là xếp hạng độc lập vị trí, hoặc chấm mỗi ứng viên như thể nó đứng đầu (https://developers.google.com/machine-learning/recommendation/dnn/scoring).",
        },
        {
          t: "**Freshness**: retrain thường xuyên, warm-start từ model cũ, đưa tuổi tài liệu vào feature.",
          why: "Với matrix factorization, user mới dùng embedding của một user \"trung bình\", có thể tạo theo cụm feature. Softmax hay two-tower chấm được query hoặc item chưa có lúc train vì nhận vector feature làm input (https://developers.google.com/machine-learning/recommendation/dnn/re-ranking).",
        },
        {
          t: "Model nặng ở tầng scoring chạy như online inference; feature phải giống lúc train. Xem Model Serving & Feature Store.",
          why: "Lệch giữa feature lúc train và lúc serve làm model tốt offline nhưng kém khi chạy thật.",
        },
      ],
    },
  ],
  tips: [
    "Đề feed hay \"gợi ý cho bạn\": vẽ phễu ba tầng trước, nói mỗi tầng xét bao nhiêu item, rồi mới bàn model.",
  ],
  cards: [
    ["Vì sao không dùng một model chính xác cho cả kho?", "Kho hàng tỷ item, model nặng chấm từng cái thì quá chậm; tầng đầu thu hẹp còn hàng trăm tới hàng nghìn."],
    ["Vì sao cần tầng scoring riêng sau nhiều generator?", "Điểm của các generator không so được với nhau; một model chung chấm lại trên tập nhỏ với nhiều feature hơn."],
    ["Tối ưu click có vấn đề gì?", "Dễ gợi ý clickbait; user bấm nhưng không hài lòng, nên cần mục tiêu phản ánh hài lòng thật."],
  ],
});
