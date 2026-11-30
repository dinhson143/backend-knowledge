BK.topic({
  id: "pattern-proximity",
  track: "sd",
  section: "sd-patterns",
  title: "Proximity-Based Services",
  goal: "Chọn index không gian và cách quét ô để tìm điểm gần một vị trí",
  needs: ["indexing", "redis", "search"],
  tldr: {
    t: "Tìm gần: chia bản đồ thành **ô**, tra ô chứa tâm cùng **8 ô kề**, rồi lọc bằng khoảng cách thật. Điểm di chuyển liên tục thì để trong RAM.",
    why: "Index B-Tree sắp theo một chiều, nên lọc hai khoảng vĩ độ và kinh độ vẫn đọc dải rộng. Mã ô gộp hai chiều thành một key.",
  },
  story: {
    problem: "Lọc theo khoảng `lat` và `lng`: mỗi index chỉ thu hẹp một chiều, giao hai dải rộng vẫn đọc rất nhiều dòng.",
    idea: "Đổi vị trí thành mã ô sao cho điểm gần nhau có mã gần nhau, rồi tra theo khoảng mã.",
    tradeoff: "Ô vuông không khớp hình tròn: phải quét thừa ô kề rồi lọc lại bằng khoảng cách thật.",
  },
  diagrams: [
    {
      src: "content/svg/uber-geohash.svg",
      caption: "Geohash xen kẽ bit kinh độ và vĩ độ thành mã ô; truy vấn quét ô chứa tâm cùng 8 ô kề rồi lọc theo bán kính.",
      source: "https://redis.io/docs/latest/commands/geoadd/",
    },
  ],
  table: {
    head: ["Cách", "Cơ chế", "Hợp khi", "Lưu ý"],
    rows: [
      {
        cells: ["Geohash", "Xen kẽ bit kinh, vĩ thành chuỗi", "Index thường, tra theo prefix", "Điểm sát biên khác prefix"],
        why: "Geohash dài 5 ký tự là ô khoảng 4,9 km x 4,9 km, dài 6 là 1,2 km x 609 m, đo ở xích đạo (https://www.elastic.co/docs/reference/aggregations/search-aggregations-bucket-geohashgrid-aggregation).",
      },
      {
        cells: ["Quadtree", "Ô chia làm 4, ô dày chia tiếp", "Mật độ điểm rất chênh lệch", "Thêm, xoá điểm làm ô tách hoặc gộp"],
        why: "Ô co theo mật độ: phố đông chia sâu, vùng thưa giữ ô lớn, nên mỗi ô chứa số điểm gần bằng nhau.",
      },
      {
        cells: ["S2", "Mặt cầu chia 6 mặt, ô cấp 0–30", "Phủ vùng bất kỳ bằng ô", "Vùng được xấp xỉ bằng tập ô"],
        why: "Id ô nối theo đường Hilbert nên hai id gần nhau thì hai ô gần nhau; ô cấp 30 rộng khoảng 1 cm (https://s2geometry.io/devguide/s2cell_hierarchy.html).",
      },
      {
        cells: ["H3", "Lưới lục giác, 16 độ phân giải", "Gom điểm theo vùng", "Ô con không nằm gọn trong cha"],
        why: "Cạnh lục giác trung bình khoảng 1,4 km ở cấp 7 và 200 m ở cấp 9 (https://h3geo.org/docs/core-library/restable). Lục giác không chia gọn thành 7 lục giác con (https://h3geo.org/docs/highlights/indexing).",
      },
      {
        cells: ["Redis GEO", "Geohash 52 bit làm score sorted set", "Vị trí đổi liên tục", "Sai số tới 0,5%"],
        why: "Truy vấn kiểm 1+8 vùng phủ hình cần tìm rồi loại điểm nằm ngoài; khoảng cách tính bằng Haversine nên sai số tối đa 0,5% (https://redis.io/docs/latest/commands/geoadd/).",
      },
      {
        cells: ["PostGIS", "Index GiST trên bounding box", "Cần JOIN, polygon, transaction", "Geography tính mét, geometry theo SRID"],
        why: "`ST_DWithin` so bounding box qua index trước, chỉ tính khoảng cách thật cho ứng viên còn lại (https://postgis.net/docs/ST_DWithin.html). Index GiST lưu bounding box, không lưu hình thật (https://postgis.net/workshops/postgis-intro/indexing.html).",
      },
      {
        cells: ["Elasticsearch", "`geo_distance` trên `geo_point`", "Lọc vị trí cùng full-text", "Đồng bộ từ DB qua CDC"],
        why: "`geo_distance` khớp điểm trong bán kính quanh một tâm và đặt được trong `filter` cạnh query text (https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-geo-distance-query).",
      },
    ],
  },
  table2Title: "Điểm tĩnh hay điểm di chuyển",
  table2: {
    head: ["", "Điểm tĩnh (quán, cửa hàng)", "Điểm di chuyển (tài xế)"],
    rows: [
      ["Tần suất ghi", "Hiếm, theo thay đổi nghiệp vụ", "Vài giây một lần mỗi điểm"],
      ["Kho hợp", "PostGIS hoặc Elasticsearch", "Redis GEO trong RAM"],
      ["Truy vấn kèm", "Text, filter, rating", "Trạng thái rảnh, khoảng cách"],
      {
        cells: ["Điểm cũ", "Xoá khi đóng cửa", "Xoá khi mất tín hiệu"],
        why: "Index geo của Redis chỉ là sorted set nên xoá bằng `ZREM` (https://redis.io/docs/latest/commands/geoadd/). Job dọn dựa trên heartbeat quá hạn để biết điểm nào đã mất.",
      },
    ],
  },
  points: [
    {
      t: "**Chọn độ phân giải ô** theo bán kính tìm: ô cỡ bán kính, rồi quét ô chứa tâm cùng 8 ô kề.",
      why: "Ô nhỏ hơn nhiều thì phải quét rất nhiều ô. Ô lớn hơn nhiều thì mỗi ô kéo về quá nhiều điểm phải lọc.",
    },
    {
      t: "Luôn **lọc lại bằng khoảng cách thật** sau khi lấy ứng viên từ ô.",
      why: "9 ô phủ một hình vuông lớn hơn hình tròn; điểm ở góc nằm trong ô nhưng ngoài bán kính.",
    },
    "Mật độ chênh lệch: ô cố định ở phố đông bị quá tải; dùng Quadtree, hoặc **nới bán kính dần** tới khi đủ kết quả.",
    {
      t: "Ghi dày: bỏ bớt lần gửi khi điểm đứng yên, và **shard theo vùng** để mỗi node giữ một phần bản đồ.",
      why: "Gửi lại vị trí không đổi là ghi thừa. Tìm gần chỉ chạm vài ô kề nên truy vấn thường nằm gọn trong một shard.",
    },
    {
      t: "`GEOSEARCH … COUNT n ANY` trả ngay khi đủ n điểm, không chắc là gần nhất (https://redis.io/docs/latest/commands/geosearch/).",
      why: "Thiếu `ANY` thì Redis sắp xếp mọi điểm khớp trong vùng, nên vùng rộng với `COUNT` nhỏ vẫn chậm.",
    },
    "Cần polygon (quận, vùng giao hàng) hoặc JOIN với dữ liệu nghiệp vụ thì dùng PostGIS hay Elasticsearch, không dùng Redis GEO.",
  ],
  tips: [
    "Gặp đề tìm gần: hỏi ngay điểm tĩnh hay di chuyển, vì câu trả lời quyết định kho.",
    "Nói geohash thì nói luôn chuyện điểm sát biên ô và cách giải bằng 8 ô kề.",
  ],
  cards: [
    ["Vì sao index B-Tree ghép trên (lat, lng) không đủ?", "B-Tree ghép sắp theo cột đầu: khoảng `lat` thu hẹp được, còn `lng` trong dải đó vẫn phải quét."],
    ["Vì sao quét thêm 8 ô kề?", "Điểm sát biên ô có mã khác dù rất gần tâm. Quét ô kề rồi lọc khoảng cách thì không sót."],
    ["Điểm di chuyển liên tục nên lưu ở đâu?", "Kho trong RAM như Redis GEO: mỗi lần ghi O(log N), truy vấn theo khoảng score của sorted set."],
  ],
});
