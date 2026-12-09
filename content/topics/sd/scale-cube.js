BK.topic({
  id: "scale-cube",
  track: "sd",
  section: "sd-core",
  title: "Scale Cube: trục X, Y, Z",
  goal: "Gọi tên đúng ba cách scale một hệ thống và chọn trục theo nút cổ chai đang gặp",
  needs: ["horizontal-scaling"],
  tldr: {
    t: "**Scale Cube** chia cách scale thành ba trục: X nhân bản cả app sau load balancer, Y tách theo chức năng thành service, Z chia theo dữ liệu hoặc khách hàng thành shard.",
    why: "Model do AKF Partners đưa ra năm 2007 và được trình bày trong sách The Art of Scalability (https://akfpartners.com/growth-blog/scale-cube, https://microservices.io/articles/scalecube.html). Mỗi trục gỡ một loại nút cổ chai khác nhau, nên gọi đúng trục giúp nói rõ đang giải bài gì.",
  },
  story: {
    problem: "Team chỉ biết thêm instance, nên cache phình theo cả tập dữ liệu và codebase vẫn quá to cho một team.",
    idea: "Hỏi nút cổ chai là lượng request, độ phức tạp code hay cỡ dữ liệu, rồi chọn trục X, Y hoặc Z tương ứng.",
    tradeoff: "Trục Y và Z tăng độ phức tạp vận hành: thêm service, thêm router, thêm bài toán chia lại dữ liệu.",
  },
  diagrams: [
    {
      src: "content/svg/scale-cube-axes.svg",
      caption: "Ba trục trên cùng một shop: X nhân bản app sau load balancer, Y tách service có DB riêng, Z chia user theo user_id ra shard qua router.",
      source: "https://akfpartners.com/growth-blog/scale-cube",
    },
  ],
  table: {
    head: ["Trục", "Cách làm", "Giải được", "Không giải được"],
    rows: [
      {
        cells: ["X: nhân bản", "Chạy N bản giống hệt sau load balancer.", "Lượng request và availability.", "Cỡ dữ liệu và độ phức tạp code."],
        why: "AKF nói trục X tăng capacity và availability, nhưng mỗi bản phải thấy toàn bộ dữ liệu nên cache kém dần khi dữ liệu lớn (https://akfpartners.com/growth-blog/scale-cube). Xem Horizontal Scaling & Stateless Service.",
      },
      {
        cells: ["Y: tách chức năng", "Tách theo động từ (checkout) hoặc danh từ (customer) thành service riêng.", "Độ phức tạp code, quy mô tổ chức, fault isolation.", "Chức năng nóng trong một service."],
        why: "Microservices là cách áp trục Y; mỗi service lo một nhóm chức năng gần nhau (https://microservices.io/articles/scalecube.html). AKF yêu cầu mỗi service có dữ liệu riêng không chia sẻ để giữ fault isolation (https://akfpartners.com/growth-blog/scale-cube). Suy luận: một service nóng vẫn phải nhân bản hoặc chia dữ liệu bên trong nó. Xem Service Decomposition.",
      },
      {
        cells: ["Z: chia dữ liệu", "Cùng code, mỗi bản chỉ lo một phần dữ liệu; router chọn bản theo key.", "Cỡ dữ liệu, lượng ghi, fault isolation theo nhóm khách.", "Quy mô tổ chức: mọi shard chạy cùng phần mềm."],
        why: "Router thường chọn shard theo khoá chính hoặc loại khách hàng; nhược điểm là app phức tạp hơn và chia lại dữ liệu khó (https://microservices.io/articles/scalecube.html). AKF gọi các phần này là shard hoặc pod (https://akfpartners.com/growth-blog/scale-cube). Xem Sharding & Partitioning.",
      },
    ],
  },
  sections: [
    {
      title: "Chọn trục theo nút cổ chai",
      table: {
        head: ["Triệu chứng", "Trục nên thêm"],
        rows: [
          {
            cells: ["CPU app server đầy, dữ liệu vẫn vừa một database.", "X: thêm instance stateless."],
            why: "Suy luận: app đã stateless thì thêm bản sao không phải sửa code. Xem Horizontal Scaling & Stateless Service.",
          },
          {
            cells: ["Nhiều team giẫm chân nhau trong một codebase, deploy phải chờ nhau.", "Y: tách service theo nghiệp vụ."],
            why: "AKF nói trục X không giúp quy mô tổ chức, còn trục Y cải thiện phân chia team và quyền sở hữu (https://akfpartners.com/growth-blog/scale-cube). Xem Service Decomposition.",
          },
          {
            cells: ["Database đầy dung lượng hoặc lượng ghi, cache hit ratio rơi.", "Z: shard theo key của khách hoặc dữ liệu."],
            why: "Mỗi server chỉ giữ một phần dữ liệu nên cache tận dụng tốt hơn, bớt bộ nhớ và I/O (https://microservices.io/articles/scalecube.html).",
          },
          {
            cells: ["Luật yêu cầu dữ liệu một vùng nằm tại vùng đó.", "Z theo địa lý."],
            why: "AKF nêu pod chia theo địa lý có thể khớp luật riêng tư địa phương như GDPR (https://akfpartners.com/growth-blog/scale-cube). Xem Geo-partitioning & Data Residency.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Ba trục kết hợp được**: mỗi service trục Y có thể shard theo Z, và mỗi shard lại chạy nhiều bản theo X.",
      why: "Suy luận: ba trục cắt theo ba chiều khác nhau (bản sao, chức năng, dữ liệu) nên không loại trừ nhau. AKF nêu pod trục Z được cô lập lỗi thì tăng availability (https://akfpartners.com/growth-blog/scale-cube). Xem Cell-based & Static Stability.",
    },
    {
      t: "**Trục X trước** vì rẻ nhất, rồi mới Y hoặc Z khi X hết tác dụng.",
      why: "Suy luận: trục X không đổi code nếu app stateless, còn Y và Z đổi kiến trúc và dữ liệu. microservices.io gọi trục X là cách scale đơn giản, phổ biến (https://microservices.io/articles/scalecube.html).",
    },
    {
      t: "**Trục X kém ở tầng state**: mỗi bản phải chứa toàn bộ dữ liệu.",
      why: "AKF nói ở trục X dữ liệu phải nhân bản nguyên vẹn, làm chi phí vận hành tăng (https://akfpartners.com/growth-blog/scale-cube). Suy luận: read replica là trục X cho đường đọc; lượng ghi lớn thì cần Z.",
    },
  ],
  tips: [
    "Trong HLD, gọi tên trục khi scale: \"app scale theo X, tách payment theo Y, shard order theo `user_id` theo Z\".",
  ],
  cards: [
    ["Ba trục của Scale Cube là gì?", "X: nhân bản cả app sau load balancer. Y: tách theo chức năng thành service. Z: cùng code nhưng mỗi bản lo một phần dữ liệu."],
    ["Vì sao trục Z không giúp nhiều team làm việc độc lập?", "Mọi shard chạy cùng một phần mềm, nên codebase và team vẫn chung. Chỉ trục Y chia code theo nghiệp vụ."],
    ["Vì sao chỉ thêm instance không cứu được cache khi dữ liệu lớn?", "Trục X để mỗi bản thấy toàn bộ dữ liệu, nên cache mỗi bản phải chứa tập lớn. Trục Z thu nhỏ tập dữ liệu mỗi bản."],
  ],
});
