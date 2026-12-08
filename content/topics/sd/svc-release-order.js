BK.topic({
  id: "svc-release-order",
  track: "sd",
  section: "sd-core",
  title: "Deploy Order & N-1 Compatibility",
  goal: "Chọn service deploy trước và giữ mỗi release chạy được với bản N-1 của service lân cận",
  needs: ["schema-evolution-compat", "deployment-safety", "contract-testing"],
  tldr: {
    t: "Mỗi release phải chạy được với **bản trước (N-1)** của mọi service lân cận. API thêm thì provider lên trước, bỏ thì client ngừng trước; event theo mode của registry; **feature flag** bật sau cùng.",
    why: "Các service deploy độc lập nên luôn có lúc bản cũ và bản mới gọi nhau, rollback lại mở ra lần nữa. Parallel change (expand/contract) cho cái cũ và cái mới cùng tồn tại, nên consumer không phải nâng cấp lockstep (https://martinfowler.com/bliki/ParallelChange.html).",
  },
  story: {
    problem: "Order gọi field mới của Payment, nhưng Payment còn nửa số pod bản cũ; rollback Payment làm Order lỗi tiếp.",
    idea: "Chia một thay đổi hợp đồng thành nhiều release, mỗi release tương thích với bản liền trước của bên kia.",
    tradeoff: "Một thay đổi thành ba, bốn lần deploy cách nhau, và phải giữ code cũ tới khi đo được không còn ai dùng.",
  },
  diagrams: [
    {
      src: "content/svg/svc-release-order-expand-contract.svg",
      caption: "Một thay đổi hợp đồng thành năm bước qua ba release: expand ở provider, consumer deploy sau flag, bật flag dần, đo về 0, rồi contract ở release riêng.",
      source: "https://martinfowler.com/bliki/ParallelChange.html",
    },
  ],
  table: {
    head: ["Thay đổi", "Deploy trước", "Điều kiện để bước sau đi tiếp"],
    rows: [
      {
        cells: ["Provider thêm endpoint hoặc field tuỳ chọn", "Provider", "Mọi instance provider đã chạy bản mới"],
        why: "Client gọi field mới khi còn instance provider cũ sẽ nhận lỗi hoặc thiếu dữ liệu tuỳ instance. Client nên đọc field mới sau flag để bật khi provider đã xong.",
      },
      {
        cells: ["Bỏ endpoint hoặc field", "Client, consumer", "Log hoặc metric cho thấy không còn ai gọi"],
        why: "Provider xoá trước thì client cũ hỏng ngay. Cách báo trước bằng `Deprecation` và `Sunset`: xem Lỗi API chuẩn & tiến hoá API.",
      },
      {
        cells: ["Event, registry mode `BACKWARD`", "Consumer", "Mọi consumer đã đọc được schema mới"],
        why: "Confluent: với `BACKWARD`, nâng cấp mọi consumer trước khi produce event mới; đây là mode mặc định của Schema Registry (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html).",
      },
      {
        cells: ["Event, registry mode `FORWARD`", "Producer", "Consumer không còn đọc dữ liệu cũ"],
        why: "`FORWARD` cho consumer schema cũ đọc dữ liệu mới, nhưng consumer schema mới chưa chắc đọc được dữ liệu cũ. Nên producer lên trước; consumer nâng sau khi dữ liệu ghi bằng schema cũ không còn tới tay họ (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html).",
      },
      {
        cells: ["Event, registry mode `FULL`", "Thứ tự nào cũng được", "Chỉ thêm hoặc bỏ field tuỳ chọn"],
        why: "`FULL` kiểm cả hai chiều nên producer và consumer nâng cấp độc lập. Các mode `_TRANSITIVE` so với mọi version trước, không chỉ bản gần nhất (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html).",
      },
    ],
  },
  points: [
    {
      t: "**Luật N-1**: bản N của một service chạy được với bản N-1 của mọi service nó gọi và mọi service gọi nó.",
      why: "Rolling deploy, canary và rollback đều tạo lúc hai bản cùng chạy. Rollback một service về N-1 trong khi hàng xóm đã lên N chính là ca luật này bảo vệ. Cần cả hai chiều vì không biết bên nào rollback.",
    },
    {
      t: "**Skew policy** ghi rõ hai bản được lệch nhau bao nhiêu và bên nào nâng cấp trước.",
      why: "Kubernetes là mẫu: nâng `kube-apiserver` trước, kubelet được cũ hơn nó tối đa 3 minor. Trong cụm HA, các `kube-apiserver` mới nhất và cũ nhất chỉ được lệch một minor (https://kubernetes.io/releases/version-skew-policy/). Một hệ nhiều service học cùng cách: viết ra độ lệch được phép thay vì để mỗi team tự đoán.",
    },
    {
      t: "**Feature flag tách deploy khỏi release**: code mới lên production ở trạng thái tắt, chỉ bật khi mọi bên liên quan đã deploy xong.",
      why: "Fowler: release toggle cho code chưa xong đi lên production dưới dạng latent code, và thường không nên sống quá một, hai tuần (https://martinfowler.com/articles/feature-toggles.html). Tắt flag là rollback hành vi mà không rollback binary. Xem Feature flag trong vận hành.",
    },
    {
      t: "**Hai service phải deploy cùng lúc** là dấu hiệu ranh giới sai, không phải bài toán điều phối deploy.",
      why: "Azure đặt tiêu chí: không có phụ thuộc buộc hai service deploy cùng nhau (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Xem Service Decomposition.",
    },
    {
      t: "**Rollback chỉ an toàn** khi bản mới chưa ghi dữ liệu mà bản cũ không đọc được.",
      why: "Đây là suy luận từ yêu cầu forward compatible: event hay dòng DB do bản mới ghi vẫn còn sau rollback. Ghi theo định dạng mới chỉ bật bằng flag sau khi bản mới đã ổn định. Xem Tương thích schema & dataflow.",
    },
    {
      t: "**Kiểm N-1 trước deploy** bằng contract test với version đang chạy ở môi trường đích, không chỉ với nhánh main.",
      why: "Bản main của provider có thể chưa deploy, nên test xanh với main không chứng minh tương thích với production. Pact `can-i-deploy` kiểm đúng điều này: bản sắp deploy đã verify thành công với các bản đang có ở môi trường đích chưa (https://docs.pact.io/pact_broker/can_i_deploy). Xem Contract Testing.",
    },
  ],
  sections: [
    {
      title: "Đổi hợp đồng giữa hai service qua nhiều release",
      intro: "Ví dụ đổi field `amount` (số nguyên) của Payment thành `money` (số và tiền tệ) mà Order đang đọc.",
      flow: true,
      points: [
        {
          t: "**Expand ở provider** — Payment trả cả `amount` và `money`, deploy hết mọi instance.",
          why: "Cái cũ vẫn nguyên nên Order bản cũ không nhận ra gì. Đây là pha expand của parallel change (https://martinfowler.com/bliki/ParallelChange.html).",
        },
        {
          t: "**Consumer deploy sau flag** — Order có code đọc `money`, flag mặc định tắt.",
          why: "Order lên bản mới mà hành vi chưa đổi, nên rollback Order hay Payment lúc này đều an toàn.",
        },
        {
          t: "**Bật flag dần** — Order đọc `money` cho một phần traffic, theo dõi lỗi rồi tăng tới 100%.",
          why: "Có sự cố thì tắt flag, không cần deploy lại. Cách so metric khi tăng dần: xem Canary analysis và progressive delivery.",
        },
        {
          t: "**Đo người dùng cái cũ** — log hoặc metric theo client cho thấy không còn ai đọc `amount`.",
          why: "Consumer khác ngoài Order có thể vẫn đọc field cũ. Không đo được thì chưa được xoá.",
        },
        {
          t: "**Contract ở release riêng** — Payment bỏ `amount`, Order gỡ flag và nhánh code cũ.",
          why: "Contract luôn đi cuối và tách lần deploy, để mọi bước trước vẫn rollback được (https://martinfowler.com/bliki/ParallelChange.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi được hỏi thêm một field xuyên hai service, nói thứ tự deploy, luật N-1 và lúc bật flag.",
      why: "Người phỏng vấn muốn thấy bạn biết hai bản luôn cùng chạy, không giả định deploy là tức thì.",
    },
  ],
  cards: [
    [
      "Thêm field tuỳ chọn vào response thì ai deploy trước?",
      "Provider deploy hết trước; client chỉ dùng field mới sau đó, thường sau một flag.",
    ],
    [
      "Schema Registry ở mode `BACKWARD` thì nâng cấp bên nào trước?",
      "Consumer trước, rồi mới produce event theo schema mới. `FORWARD` thì producer trước; `FULL` thì thứ tự nào cũng được.",
    ],
    [
      "Vì sao luật N-1 cần cả hai chiều?",
      "Bất kỳ service nào cũng có thể rollback, nên bản mới phải chạy với bản cũ của bên gọi lẫn bên được gọi.",
    ],
  ],
});
