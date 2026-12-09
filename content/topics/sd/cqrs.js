BK.topic({
  id: "cqrs",
  track: "sd",
  section: "sd-core",
  title: "CQRS & Read Model",
  goal: "Tách mô hình ghi và đọc, dựng read model từ event và xử lý độ trễ trên UI",
  needs: ["event-driven-architecture"],
  tldr: {
    t: "**CQRS** (tách mô hình ghi và đọc): command vào **write model** có business rule; query đọc **read model** dựng sẵn cho màn hình, cập nhật từ event nên trễ.",
    why: "Ghi và đọc có hình dạng, tải và cách scale khác nhau; một model chung phải thoả hiệp cả hai (https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs).",
  },
  story: {
    problem: "Trang \"đơn của tôi\" cần dữ liệu của Order, Payment, Shipping; mỗi service giữ DB riêng nên không JOIN được.",
    idea: "Một service nghe event của cả ba, ghi sẵn một bảng đúng hình dạng trang cần.",
    tradeoff: "Thêm một kho dữ liệu, code dựng view, và user có thể thấy dữ liệu cũ vài giây.",
  },
  diagrams: [
    {
      src: "content/svg/cqrs-write-read-sync.svg",
      caption: "Command đi qua write model và lưu cùng outbox trong một transaction; event tới projector dựng view trong read DB, còn query chỉ đọc view đó nên có thể trễ.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs",
    },
  ],
  table: {
    head: ["Mức", "Cách làm", "Khi nào"],
    rows: [
      {
        cells: ["Tách model, chung DB", "Code ghi và đọc riêng, cùng bảng", "Domain phức tạp, tải vừa"],
        why: "Mức nền tảng: write model lo validation và business rule, read model trả DTO không chứa logic.",
      },
      {
        cells: ["Tách DB đọc", "Write DB phát event, read DB dựng view", "Đọc nhiều hơn ghi rất nhiều"],
        why: "Read store dùng công nghệ khác được, ví dụ document DB cho đọc, relational cho ghi.",
      },
      {
        cells: ["Read model xuyên service", "Nghe event nhiều service, gộp view", "Truy vấn cần dữ liệu nhiều service"],
        why: "Richardson: read-only replica cập nhật bằng domain event của service sở hữu dữ liệu (https://microservices.io/patterns/data/cqrs.html).",
      },
    ],
  },
  points: [
    {
      t: "**Command và query** — command diễn tả một hành động nghiệp vụ; query không bao giờ đổi dữ liệu.",
      why: "Command là \"Đặt phòng\", không phải cập nhật cột \"Set status = Reserved\". Command theo ý định của user nên business rule nằm đúng một chỗ.",
    },
    {
      t: "**Đồng bộ read model**: write side lưu thay đổi và event nguyên tử bằng outbox; consumer dựng view phải idempotent.",
      why: "DB và broker không chung một transaction, và broker có thể giao trùng. Xem Outbox & CDC và Idempotency.",
    },
    {
      t: "**UI xử lý read model trễ** — hiện kết quả từ response của command, trạng thái \"đang xử lý\", hoặc đọc write model cho người vừa ghi.",
      why: "Cách cuối là read-your-writes: chỉ người vừa ghi cần thấy ngay thay đổi của mình, người khác đọc read model trễ vài giây vẫn được.",
    },
    {
      t: "**CQRS không bắt buộc event sourcing.** Hai pattern hay đi cùng: event store là write model, view dựng bằng replay.",
      why: "Ghép hai pattern thì dựng được view mới bằng cách replay event, nhưng độ phức tạp tăng mạnh: phải lo version của event, snapshot và checkpoint. Xem Event Sourcing chuyên sâu.",
    },
    {
      t: "**Dùng cục bộ** — chỉ cho một bounded context, không phủ cả hệ thống.",
      why: "CRUD đơn giản thì đừng dùng vì CQRS thêm kho dữ liệu, code dựng view và độ trễ. Fowler: \"for most systems CQRS adds risky complexity\" (https://martinfowler.com/bliki/CQRS.html).",
    },
    {
      t: "**View dựng lại được từ đầu** — giữ event đủ lâu hoặc có snapshot để rebuild khi đổi schema view.",
      why: "View là cache bền, chỉ đọc; sửa bug dựng view thì phải chạy lại từ event. Bốn bước dựng lại view an toàn nằm ở Event Sourcing chuyên sâu.",
    },
  ],
  tips: [
    "Truy vấn cần JOIN nhiều service thì nói: read model riêng, nghe event, trễ vài giây; rồi nêu cách UI xử lý độ trễ.",
  ],
  cards: [
    [
      "Truy vấn join dữ liệu của 3 service thế nào?",
      "Dựng read model riêng nghe event của cả ba, lưu sẵn hình dạng cần đọc. Hoặc API composition nếu dữ liệu nhỏ.",
    ],
    [
      "Read model trễ thì UI xử lý ra sao?",
      "Hiện kết quả từ response của command, hiện trạng thái \"đang xử lý\", hoặc đọc write model cho người vừa ghi.",
    ],
    [
      "Vì sao consumer dựng read model phải idempotent?",
      "Broker có thể giao trùng và outbox có thể phát lại; áp một event hai lần mà không dedup thì view sai, ví dụ cộng tiền hai lần.",
    ],
  ],
  related: ["outbox", "replica-lag"],
});
