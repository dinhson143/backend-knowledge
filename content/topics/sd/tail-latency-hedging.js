BK.topic({
  id: "tail-latency-hedging",
  track: "sd",
  section: "sd-core",
  title: "Tail Latency & Hedged Requests",
  goal: "Giảm p99 của request fan-out bằng hedged, tied request mà không nhân đôi tải",
  needs: ["resilience"],
  tldr: {
    t: "Request **fan-out** chờ server chậm nhất, nên đuôi latency của từng máy thành chuyện thường của cả request. **Hedged request**: quá p95 thì gửi bản thứ hai, lấy kết quả đầu, huỷ phần còn lại.",
    why: "Dean và Barroso: mỗi server p99 là 1 giây, gom 100 server thì 63% request của user chậm hơn 1 giây. Không thể làm mọi máy hết chậm, nên phải chịu được đuôi (https://research.google/pubs/the-tail-at-scale/).",
  },
  story: {
    problem: "Mỗi shard search nhanh 99% thời gian, nhưng trang gọi 100 shard nên đa số lượt tìm kiếm vẫn chậm.",
    idea: "Chấp nhận từng máy thỉnh thoảng chậm; cắt đuôi bằng bản sao request, huỷ sớm và bỏ phần quá chậm.",
    tradeoff: "Tốn thêm tải, chỉ an toàn cho đọc hoặc thao tác idempotent, và server phải huỷ được việc thừa.",
  },
  table: {
    head: ["Kỹ thuật", "Cắt đuôi thế nào", "Cái giá"],
    rows: [
      {
        cells: ["Hedged request", "Quá p95 chưa có trả lời thì gửi replica khác", "Thêm khoảng 5% request"],
        why: "Benchmark Google đọc 1.000 key trên 100 server Bigtable: hedge sau 10ms làm p99.9 giảm từ 1.800ms xuống 74ms, chỉ gửi thêm 2% request (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Tied request", "Gửi hai server; bên bắt đầu chạy thì huỷ bản ở bên kia", "Server phải báo huỷ cho nhau"],
        why: "Hedge chờ p95 nên chỉ cứu phần nhỏ request; tied request cho gửi sớm mà không chạy trùng. Ở hệ file của Google, tied request sau 1ms giảm median 16%, p99.9 gần 40%, tải đĩa thêm dưới 1%.",
      },
      {
        cells: ["Micro-partition", "Chia nhiều partition hơn số máy, dời từng phần nhỏ", "Thêm metadata và việc điều phối"],
        why: "Trung bình 20 partition mỗi máy thì giảm tải được theo bước khoảng 5%. Máy hỏng thì nhiều máy cùng nhận phần việc, nên hồi phục nhanh hơn.",
      },
      {
        cells: ["Latency-induced probation", "Tạm loại máy đang chậm khỏi vòng phục vụ", "Phải đo latency từng máy liên tục"],
        why: "Chậm thường do nhiễu tạm thời như job khác chiếm CPU. Hệ thống vẫn gửi shadow request tới máy bị loại để biết khi nào đưa nó trở lại.",
      },
      {
        cells: ["Good-enough result", "Trả kết quả khi đủ phần lớn leaf đã trả lời", "Kết quả đôi khi thiếu một phần"],
        why: "Một leaf cụ thể giữ kết quả tốt nhất ở dưới 1 trên 1.000 query. Hệ phụ như quảng cáo, sửa chính tả được bỏ qua nếu trả lời muộn.",
      },
      {
        cells: ["Canary request", "Gửi một hai leaf trước, ổn mới gửi tất cả", "Thêm latency của một lượt gọi"],
        why: "Query chạm đường code lỗi có thể làm crash hàng nghìn server cùng lúc. Canary chặn nó ở một hai máy; Google dùng cho mọi request ở hệ search fan-out lớn.",
      },
    ],
  },
  points: [
    {
      t: "**Đo p99 ở tầng gọi fan-out**, không lấy trung bình hay p99 của từng leaf.",
      why: "Một dịch vụ Google: p99 của một leaf đo ở root là 10ms, p99 chờ mọi leaf là 140ms. Chờ 95% leaf chỉ tốn 70ms, nên 5% leaf chậm nhất chiếm nửa latency (https://research.google/pubs/the-tail-at-scale/).",
    },
    {
      t: "**Hedge sau một khoảng trễ**, không gửi hai bản ngay từ đầu.",
      why: "Gửi ngay thì gấp đôi tải. Chờ tới p95 của loại request đó giới hạn tải thêm khoảng 5%, vì chỉ 5% request còn chưa xong ở mốc đó. Có thể gắn bản hedge mức ưu tiên thấp hơn bản chính.",
    },
    {
      t: "**Hedge chỉ giúp khi chậm do nhiễu**, không giúp khi chính request nặng.",
      why: "Nguồn chậm thường là GC, compaction, hàng đợi, tài nguyên dùng chung, không nằm ở request (https://research.google/pubs/the-tail-at-scale/). Query quét nhiều dữ liệu thì replica nào cũng chậm; hedge chỉ nhân đôi việc nặng.",
    },
    {
      t: "**Chỉ hedge đọc hoặc idempotent** — hedge là gửi trùng, như retry trước khi có lỗi.",
      why: "Hai bản `POST` không có idempotency key có thể cùng chạy. Bài báo nói các kỹ thuật này hợp nhất với thao tác không đổi state quan trọng; ghi cần nhất quán thì dùng quorum, vốn chỉ chờ đa số replica.",
    },
    {
      t: "**Hedge phải có throttle**, nếu không nó nhân tải đúng lúc server quá tải.",
      why: "gRPC: `maxAttempts` tối đa 5, `retryThrottling` mỗi lỗi trừ 1 token, mỗi thành công cộng `tokenRatio`. Token còn dưới nửa `maxTokens` thì ngừng gửi hedge (https://grpc.io/docs/guides/request-hedging/).",
    },
    {
      t: "**Có kết quả đầu thì huỷ các bản còn lại**; deadline tính cho cả chuỗi hedge.",
      why: "gRPC huỷ mọi hedge còn treo khi một bản thành công, và lỗi không nằm trong `nonFatalStatusCodes` cũng huỷ hết. Không huỷ thì server vẫn làm việc đã không ai chờ.",
    },
  ],
  tips: [
    "Bài search, feed, gom nhiều shard: nêu \"fan-out khuếch đại tail latency\" rồi đề xuất hedge sau p95, good-enough và canary.",
    {
      t: "Phân biệt rõ: retry xử lý lỗi, hedge xử lý chậm; cả hai đều cần budget.",
      why: "Hai cơ chế cùng sinh request thừa. Thiếu giới hạn thì lúc hệ thống yếu chúng biến chậm thành quá tải.",
    },
  ],
  cards: [
    [
      "Mỗi server p99 là 1 giây, request gọi 100 server: bao nhiêu request chậm hơn 1 giây?",
      "1 − 0,99^100 ≈ 63%. Fan-out biến đuôi hiếm của từng máy thành chuyện thường.",
    ],
    [
      "Vì sao hedge sau p95 chứ không gửi đôi ngay?",
      "Gửi ngay gấp đôi tải. Chờ p95 chỉ thêm khoảng 5% request mà vẫn cắt phần lớn đuôi.",
    ],
    [
      "Tied request giải gì mà hedged request không giải?",
      "Hai server biết nhau, bên bắt đầu chạy thì huỷ bên kia, nên gửi sớm được mà không chạy trùng.",
    ],
  ],
  related: ["retry-storm"],
});
