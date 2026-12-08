BK.topic({
  id: "search-relevance-eval",
  track: "sd",
  section: "sd-tech",
  title: "Search Relevance & Ranking Metrics",
  goal: "Đo chất lượng xếp hạng bằng precision@k, MRR, NDCG rồi kiểm lại bằng A/B test",
  needs: ["search"],
  tldr: {
    t: "**Search relevance** đo bằng **judgment list**: mỗi query có tài liệu được chấm điểm liên quan. Metric offline như precision@k, MRR, NDCG chọn bản đáng thử; **A/B test** trên user thật quyết định có launch.",
    why: "Elasticsearch `_rank_eval` nhận một bộ query tiêu biểu kèm điểm chấm của từng tài liệu, rồi trả precision, MRR hay DCG (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval). Điểm chấm dựa trên nhu cầu thông tin của người gõ query, không chỉ trên chữ trong query.",
  },
  story: {
    problem: "Chỉnh boost hay analyzer rồi thử vài query bằng mắt thì không biết bản mới tốt hơn hay tệ đi.",
    idea: "Chấm sẵn một bộ query có đáp án, đo bằng metric xếp hạng, rồi xác nhận bằng thử nghiệm trên user thật.",
    tradeoff: "Judgment list tốn công chấm và cũ dần; metric offline tốt chưa chắc user hài lòng hơn.",
  },
  diagrams: [
    {
      src: "content/svg/search-relevance-eval-loop.svg",
      caption: "Vòng cải thiện relevance năm bước, kèm ví dụ judgment list cho thấy precision@3 của bản cũ và bản mới trên cùng một query.",
      source: "https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval",
    },
  ],
  sections: [
    {
      title: "Vòng cải thiện relevance",
      intro: "Năm bước từ query thật tới quyết định launch. Bước sau dùng kết quả của bước trước.",
      flow: true,
      points: [
        {
          t: "**Lấy mẫu query thật** — chọn query từ log, đủ các loại: tìm theo tên, theo thuộc tính, query hiếm.",
          why: "Elastic khuyên giữ số ví dụ cân bằng giữa các loại query, như tìm phim theo tên, diễn viên, đạo diễn; lệch loại thì model học lệch (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr).",
        },
        {
          t: "**Dựng judgment list** — người chấm cho mỗi cặp query, tài liệu một điểm, như 0 là không liên quan, 3 là rất liên quan.",
          why: "Điểm là số nguyên theo thang tự chọn; metric nhị phân chỉ cần 0 và 1, metric như DCG dùng được thang nhiều mức (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval). Judgment list cũng dựng được từ click hay conversion, nhưng phải cân bằng ví dụ dương và âm (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr).",
        },
        {
          t: "**Đo offline** — chạy bộ query trên bản cũ và bản mới, so metric trên cùng judgment list.",
          why: "Với metric `precision`, tài liệu chưa chấm lọt top k bị tính là không liên quan khi `ignore_unlabeled` là `false`, giá trị mặc định (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-rank-eval). Đổi ranking nhiều thì phải chấm thêm tài liệu mới lên top.",
        },
        {
          t: "**Đo độ lệch so với production** — kết quả gần như trùng thì khỏi thử nghiệm; lệch nhiều thì xem kỹ query lệch nhất.",
          why: "Rules of ML #24 gợi ý chạy cả hai model trên mẫu query và đo symmetric difference của kết quả, có trọng số theo vị trí, trước khi có user nào thấy bản mới (https://developers.google.com/machine-learning/guides/rules-of-ml).",
        },
        {
          t: "**A/B test rồi quyết định** — chia user thành bucket, so metric hành vi thật, cân thêm metric dài hạn.",
          why: "Rules of ML nhấn mạnh cần experiment framework chia user theo bucket và gom số liệu theo thử nghiệm. Rule #39 kể ví dụ model tăng tỉ lệ cài nhưng làm daily active user giảm 5% nên không được launch (https://developers.google.com/machine-learning/guides/rules-of-ml).",
        },
      ],
    },
    {
      title: "Chọn metric offline",
      table: {
        head: ["Metric", "Đo gì", "Bỏ qua gì", "Hợp với"],
        rows: [
          {
            cells: ["Precision@k", "Tỉ lệ tài liệu liên quan trong top k.", "Vị trí trong top k và mức liên quan.", "Trang kết quả đầu tiên."],
            why: "P@10 bằng 0,6 nghĩa là 6 trong 10 kết quả đầu liên quan. Một kết quả đúng ở vị trí 10 được tính ngang ở vị trí 1 (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval).",
          },
          {
            cells: ["Recall@k", "Tỉ lệ tài liệu liên quan đã biết lọt vào top k.", "Vị trí, và tài liệu liên quan chưa chấm.", "Tầng lấy ứng viên trước khi xếp lại."],
            why: "R@10 bằng 0,5 nghĩa là lấy được 4 trong 8 tài liệu liên quan ở 10 kết quả đầu (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval). Recall chỉ đúng tới mức judgment list đủ.",
          },
          {
            cells: ["MRR", "Trung bình 1 / vị trí của kết quả liên quan đầu tiên.", "Mọi kết quả sau kết quả đúng đầu tiên.", "Query tìm đúng một thứ: tên, trang đích."],
            why: "Kết quả liên quan đầu tiên ở vị trí 3 cho reciprocal rank 1/3; MRR là trung bình trên mọi query của bộ thử (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval).",
          },
          {
            cells: ["NDCG@k", "Tổng điểm liên quan giảm dần theo vị trí, chia cho bản xếp lý tưởng.", "Quan hệ giữa các tài liệu cùng danh sách.", "Thang điểm nhiều mức, cần thứ tự tốt."],
            why: "`k` mặc định 10, `normalize` mặc định `false` (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-rank-eval). Mã nguồn Elasticsearch tính gain `2^rating - 1` chia `log2(rank + 1)`; bật `normalize` thì chia cho DCG của top k lý tưởng lấy từ judgment list (https://github.com/elastic/elasticsearch/blob/main/modules/rank-eval/src/main/java/org/elasticsearch/index/rankeval/DiscountedCumulativeGain.java).",
          },
          {
            cells: ["ERR", "Kỳ vọng 1 / vị trí user dừng đọc.", "Nhu cầu cần nhiều kết quả cùng lúc.", "Câu hỏi có một đáp án, query điều hướng."],
            why: "ERR giả định user đọc từ trên xuống và dừng ở kết quả đầu tiên thoả mãn. Tài liệu đứng sau một tài liệu rất liên quan được tính ít đi, điều precision và DCG không làm (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval).",
          },
        ],
      },
    },
    {
      title: "Tính P@k, recall, MRR, NDCG cho một query (Python 3)",
      code: {
        lang: "python",
        lines: [
          "from math import log2",
          "",
          ["ratings = {\"d1\": 3, \"d2\": 0, \"d3\": 2, \"d4\": 1, \"d5\": 3}", "Judgment list của một query; d6 chưa chấm."],
          "results = [\"d2\", \"d1\", \"d4\", \"d6\", \"d3\"]",
          "k = 5",
          "",
          "def rel(doc):",
          ["    return ratings.get(doc, 0) >= 1", "Chưa chấm tính là không liên quan."],
          "",
          "def dcg(grades):",
          ["    return sum((2**g - 1) / log2(i + 2) for i, g in enumerate(grades))", "Vị trí i + 1, chia log2(vị trí + 1)."],
          "",
          "def ndcg(ranked):",
          ["    ideal = sorted(ratings.values(), reverse=True)[:k]", "Bản lý tưởng cắt ở k."],
          "    return dcg([ratings.get(d, 0) for d in ranked[:k]]) / dcg(ideal)",
          "",
          "top = results[:k]",
          "p_at_k = sum(map(rel, top)) / k",
          "r_at_k = sum(map(rel, top)) / sum(g >= 1 for g in ratings.values())",
          "rr = next((1 / (i + 1) for i, d in enumerate(top) if rel(d)), 0)",
          ["print(p_at_k, r_at_k, rr, round(ndcg(results), 3))", "0.6 0.75 0.5 0.455"],
          ["assert ndcg([\"d1\", \"d5\", \"d3\", \"d4\", \"d2\"]) == 1.0", "Xếp đúng thứ tự lý tưởng thì NDCG bằng 1."],
        ],
      },
    },
    {
      title: "Learning to rank ở mức khái niệm",
      intro: "Bốn bước đưa model học máy vào xếp hạng. Model chỉ xếp lại top N kết quả đầu, không thay index.",
      flow: true,
      points: [
        {
          t: "**Lấy ứng viên rẻ** — BM25 hay vector search lấy top N tài liệu cho query.",
          why: "Elastic mô tả LTR thường là re-ranker tầng hai, cải thiện kết quả của một thuật toán lấy ứng viên đơn giản hơn ở tầng một (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr). Xem Full-text Search.",
        },
        {
          t: "**Trích feature** — tính feature của tài liệu, của query và của cặp query, tài liệu.",
          why: "Ví dụ của Elastic: giá sản phẩm là feature tài liệu, số từ trong query là feature query, điểm BM25 của field title là feature cặp. Feature được trích bằng templated query cả lúc train lẫn lúc chạy (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr).",
        },
        {
          t: "**Train ngoài search engine** — model học thứ tự tối ưu theo NDCG hay MAP trên judgment list có feature.",
          why: "Elasticsearch chỉ chạy inference; train phải làm bên ngoài bằng model gradient boosted decision tree. LambdaMART, có trong XGBoost, được nêu là lựa chọn phổ biến với latency inference thấp (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr).",
        },
        {
          t: "**Rescore lúc query** — model chấm lại top N rồi trả kết quả theo điểm mới.",
          why: "Elasticsearch dùng model LTR như một rescorer chạy trên kết quả của query đầu (https://www.elastic.co/docs/solutions/search/ranking/learning-to-rank-ltr). Chỉ chấm top N nên chi phí model không tăng theo cỡ index.",
        },
      ],
    },
    {
      title: "Bẫy khi đánh giá ranking",
      points: [
        {
          t: "**Click không bằng liên quan**: kết quả đứng đầu được bấm nhiều hơn chỉ vì đứng đầu.",
          why: "Rules of ML #36 cảnh báo vòng lặp phản hồi: model học từ click sẽ tin vị trí đầu là tín hiệu tốt (https://developers.google.com/machine-learning/guides/rules-of-ml). Xem Recommendation: Retrieval & Ranking.",
        },
        {
          t: "**Offline tăng, hệ thống tệ đi**: chọn theo chất lượng xếp hạng cuối, không theo độ chính xác dự đoán.",
          why: "Rules of ML #25: model dự đoán click-through rate để xếp hạng thì chất lượng thứ tự cuối quan trọng hơn bản thân dự đoán. Log loss tốt hơn mà hệ thống tệ đi thì tìm feature khác (https://developers.google.com/machine-learning/guides/rules-of-ml).",
        },
        {
          t: "**Đội mình không phải user**: người trong đội thử bằng mắt dễ lệch theo điều mình đang tìm.",
          why: "Rules of ML #23 khuyên đưa bản gần production cho người chấm bên ngoài hoặc chạy thử nghiệm trên user thật, vì người viết code đứng quá gần sản phẩm (https://developers.google.com/machine-learning/guides/rules-of-ml).",
        },
        {
          t: "**Judgment list cũ dần**: ranking mới đưa tài liệu chưa chấm lên top, metric bị kéo xuống oan.",
          why: "Tham số `ignore_unlabeled` của metric `precision` mặc định `false`, nên tài liệu chưa chấm bị tính là không liên quan; đặt `true` thì bỏ qua chúng (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-rank-eval). Xem số tài liệu chưa chấm trong top k trước khi tin kết quả.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi đo search tốt hay chưa: nói judgment list, một metric offline như NDCG@10, rồi A/B test với metric hành vi.",
    "Chọn metric theo loại query: MRR cho query tìm đúng một thứ, NDCG cho danh sách nhiều kết quả có mức liên quan.",
  ],
  cards: [
    ["Vì sao precision@10 không đủ để so hai bản ranking?", "Precision@k bỏ qua vị trí: kết quả đúng ở vị trí 10 tính ngang vị trí 1. NDCG hay MRR phạt kết quả tốt bị đẩy xuống."],
    ["NDCG chuẩn hoá theo cái gì?", "Chia DCG của kết quả thật cho DCG của top k xếp lý tưởng từ judgment list, nên nằm từ 0 tới 1 và so được giữa query."],
    ["Learning to rank thay thế BM25 hay đứng sau nó?", "Đứng sau: BM25 hay vector search lấy top N rẻ, model LTR chỉ chấm lại top N đó."],
  ],
});
