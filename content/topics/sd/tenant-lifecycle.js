BK.topic({
  id: "tenant-lifecycle",
  track: "sd",
  section: "sd-core",
  title: "Tenant Onboarding, Move & Offboarding",
  goal: "Đưa tenant qua các trạng thái từ provisioning tới offboarded mà không mất hay rò dữ liệu",
  needs: ["multi-tenant-isolation", "partition-rebalancing"],
  tldr: {
    t: "**Tenant lifecycle** (vòng đời tenant) là chuỗi trạng thái: provisioning, active, migrating, deactivated, offboarded. **Tenant registry** ở control plane giữ trạng thái; mọi bước chuyển phải **idempotent**.",
    why: "Azure khuyên tách trạng thái thương mại (subscription) khỏi trạng thái kỹ thuật của tenant, vì hai hệ thống cập nhật lệch thời điểm. Workflow chuyển trạng thái có thể hỏng ở bất kỳ bước nào, nên phải chịu được event trùng, trễ và sai thứ tự (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle).",
  },
  story: {
    problem: "Khách huỷ gói, job xoá ngay mọi dữ liệu; tuần sau họ thanh toán lại và đòi dữ liệu thì không còn gì.",
    idea: "Coi tenant là state machine trong registry; onboard, move, xoá đều là job idempotent ghi lại tiến độ từng bước.",
    tradeoff: "Phải vận hành control plane, job đối soát, và giữ dữ liệu tenant đã huỷ suốt thời gian retention.",
  },
  diagrams: [
    {
      src: "content/svg/tenant-lifecycle-states.svg",
      caption: "Máy trạng thái của tenant trong registry: provisioning, active, migrating, deactivated, offboarded và điều kiện của từng bước chuyển.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle",
    },
    {
      src: "content/svg/tenant-lifecycle-move.svg",
      caption: "Sáu bước chuyển một tenant sang shard khác; lệnh ghi đi theo cache registry cũ bị shard nguồn từ chối vì mang version cũ.",
      source: "https://docs.citusdata.com/en/stable/develop/api_udf.html",
    },
  ],
  table: {
    head: ["Trạng thái", "Tenant làm được gì", "Hệ thống làm gì"],
    rows: [
      {
        cells: ["Provisioning", "Chưa được phục vụ đầy đủ.", "Tạo bản ghi registry, cấp tài nguyên, nạp cấu hình mặc định."],
        why: "Azure: chưa phục vụ đầy đủ cho tới khi giao dịch mua và cấu hình bắt buộc đã được kiểm (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle).",
      },
      ["Active", "Dùng đủ quyền lợi của gói đã mua.", "Áp entitlement, quota và mức SLA theo gói."],
      {
        cells: ["Migrating", "Vẫn dùng được; ghi có thể dừng ngắn lúc cutover.", "Chép dữ liệu tenant sang shard, stamp hoặc region mới."],
        why: "Azure ghi trạng thái \"Plan change pending\" ứng với tenant active hoặc migrating, tuỳ đổi gói chỉ đổi entitlement hay phải đổi hạ tầng. Lúc dừng ghi ngắn khi cutover là suy luận từ cách chuyển ở mục dưới.",
      },
      {
        cells: ["Deactivated", "Bị chặn hoạt động mới; dữ liệu còn nguyên.", "Giữ dữ liệu để kích hoạt lại, export hoặc giải quyết tranh chấp."],
        why: "Azure khuyên không xoá dữ liệu ngay khi subscription bị tạm ngưng hoặc huỷ, trừ khi hợp đồng hay luật buộc xoá. Dùng một trạng thái deactivated riêng khi cần giữ dữ liệu cho reactivation, export, tranh chấp hoặc retention.",
      },
      {
        cells: ["Offboarded", "Không còn truy cập.", "Xoá dữ liệu, identity, quyền, tài nguyên; giữ hồ sơ billing và audit."],
        why: "Azure: hết retention thì xoá dữ liệu, tài nguyên, identity, quyền truy cập và artifact khác của tenant. Hồ sơ billing, metering, entitlement, audit vẫn giữ theo nghĩa vụ tài chính, hợp đồng hoặc pháp lý.",
      },
    ],
  },
  sections: [
    {
      title: "Onboard một tenant",
      intro: "Năm bước từ lúc khách mua tới lúc gateway nhận request của tenant. Bước sau cần kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Ghi tenant vào registry** — tạo bản ghi ở trạng thái provisioning trước khi cấp tài nguyên nào.",
          why: "Đây là suy luận: registry là nguồn sự thật nên job chết giữa chừng vẫn để lại dấu vết. Job đối soát thấy tenant kẹt ở provisioning thì chạy tiếp, không có tài nguyên mồ côi không ai biết.",
        },
        {
          t: "**Chọn nơi đặt** — chọn pool hay silo, shard và region theo gói, data residency và yêu cầu tuân thủ.",
          why: "Azure liệt kê các câu hỏi khi onboard: data residency, chuẩn tuân thủ như PCI DSS hay HIPAA, RTO và RPO riêng (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle). Chọn shard theo tải hiện tại: xem Partition Rebalancing & Request Routing.",
        },
        {
          t: "**Cấp tài nguyên idempotent** — mỗi bước đặt tên theo tenant id, chạy lại không tạo bản thứ hai.",
          why: "Job provisioning sẽ bị retry sau crash hoặc timeout. Tên xác định như `db_<tenant_id>` cho phép bước đó kiểm \"đã có chưa\" thay vì tạo trùng; đây là suy luận từ yêu cầu chịu event trùng của Azure.",
        },
        {
          t: "**Nạp dữ liệu mặc định** — tạo admin đầu tiên, cấu hình mặc định, rồi chạy kiểm tra sức khoẻ trên tenant mới.",
        },
        {
          t: "**Chuyển sang active** — chỉ đổi trạng thái khi mọi bước đã xong; từ đây gateway mới định tuyến request.",
          why: "Azure nhắc phải tính trường hợp kích hoạt thương mại thành công nhưng provisioning kỹ thuật thất bại. Trạng thái chỉ đổi ở bước cuối nên khách không thấy một tenant dở dang.",
        },
      ],
    },
    {
      title: "Chuyển tenant sang shard khác",
      intro: "Lý do hay gặp: cân lại tải, tenant nâng lên gói silo, đổi region. Cơ chế backfill và CDC chung: xem Migrate dữ liệu sang kho mới.",
      flow: true,
      points: [
        {
          t: "**Đánh dấu migrating** — registry ghi shard nguồn, shard đích và trạng thái migrating của tenant.",
          why: "Azure liệt kê bốn lý do chuyển: rebalancing, nâng gói lên deployment riêng, chuyển sang data store riêng, đổi region (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle).",
        },
        {
          t: "**Chép và bám thay đổi** — copy dữ liệu của tenant sang đích, áp thay đổi mới tới khi lag gần 0.",
          why: "Citus `citus_move_shard_placement` có `shard_transfer_mode`: `block_writes` dừng ghi vào shard trong lúc chép, `auto` hay `force_logical` dùng logical replication. `isolate_tenant_to_new_shard` tạo shard riêng cho một giá trị distribution column, tức một tenant (https://docs.citusdata.com/en/stable/develop/api_udf.html).",
        },
        {
          t: "**Dừng ghi ngắn** — chặn ghi của riêng tenant này, chờ đích áp xong thay đổi cuối.",
          why: "Đây là suy luận: không dừng ghi thì một lần ghi có thể vào nguồn sau đợt chép cuối và mất khi đổi shard. Chỉ tenant đang chuyển bị ảnh hưởng, các tenant khác trên shard vẫn ghi bình thường.",
        },
        {
          t: "**Đổi shard trong registry** — một lần ghi đổi ánh xạ tenant sang shard đích và tăng version bản ghi.",
        },
        {
          t: "**Bỏ cache định tuyến cũ** — gateway và app phải nạp lại bản ghi registry trước khi mở ghi.",
          why: "Gateway và app cache registry trong RAM (xem Cô lập multi-tenant). Bản cache cũ gửi ghi về shard nguồn; shard nguồn nên từ chối ghi cho tenant đã chuyển, đối chiếu theo version. Đây là cách làm suy ra từ cơ chế cache.",
        },
        {
          t: "**Mở ghi, dọn nguồn sau** — giữ bản ở nguồn một thời gian để rollback, rồi mới xoá.",
        },
      ],
    },
    {
      title: "Offboard và xoá dữ liệu tenant",
      intro: "Sáu bước sau khi khách huỷ. Deactivate đứng trước vì huỷ thường chưa phải quyết định cuối.",
      flow: true,
      points: [
        {
          t: "**Deactivate trước** — chặn hoạt động mới, giữ dữ liệu; quy định rõ admin, export, job nền còn chạy không.",
          why: "Azure coi deactivation là trạng thái tạm, khác offboarding. Phải quyết định chặn mọi truy cập hay chỉ thao tác tính phí, và tính cả quyền support, tích hợp, xử lý nền vẫn tốn chi phí (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle).",
        },
        {
          t: "**Cho export trong thời gian giữ** — tenant tải dữ liệu của mình trước khi hết retention.",
          why: "Azure: quyết định giữ dữ liệu bao lâu, có cho onboard lại không, và dữ liệu có dùng được trong thời gian retention không.",
        },
        {
          t: "**Hết hạn thì xoá** — xoá theo danh mục, đi qua mọi kho giữ dữ liệu tenant: database, blob, search, cache, analytics.",
          why: "Silo xoá gọn bằng cách bỏ cả database hay account. Pool phải xoá theo `tenant_id` ở từng bảng; partition theo tenant cho phép drop nhanh. Xem Retention & Deletion quy mô lớn.",
        },
        {
          t: "**Thu hồi identity và tích hợp** — xoá user, API key, webhook, quyền support và subscription bên ngoài.",
          why: "Azure nhắc gỡ hoặc đóng subscription, quyền support và tích hợp gắn với tenant khi offboard.",
        },
        {
          t: "**Giữ hồ sơ thương mại** — billing, metering, entitlement và audit giữ lại dù dữ liệu nghiệp vụ đã xoá.",
        },
        {
          t: "**Cân lại shard** — shard chung vừa trống bớt thì gom hoặc dời tenant khác vào.",
          why: "Azure nêu rebalancing là một câu hỏi khi offboard trên hạ tầng dùng chung.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Đối soát định kỳ** — so registry, entitlement và subscription để tìm tenant kẹt giữa hai trạng thái.",
          why: "Azure khuyên giữ audit trail và định kỳ đối soát trạng thái tenant, entitlement, subscription (https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenant-life-cycle). Event mất hoặc đến sai thứ tự sẽ để lại tenant active mà đã huỷ gói, hoặc ngược lại.",
        },
        {
          t: "**Merge và split tenant** — công ty sáp nhập hoặc tách ra cần gộp, tách dữ liệu và identity.",
          why: "Azure nêu ví dụ app ảnh gia đình: user rời gia đình thì ảnh thuộc user hay thuộc gia đình. Quyền sở hữu dữ liệu phải định nghĩa trước khi cần gộp hay tách.",
        },
        {
          t: "**Trial tenant** cần giới hạn thời gian, tính năng và đường nâng lên tenant trả phí.",
          why: "Azure: quyết định trial dùng chung hạ tầng hay riêng, giới hạn gì, và chuyển dữ liệu trial sang tenant trả phí thế nào.",
        },
        {
          t: "**Backup vẫn chứa tenant đã xoá** tới khi backup hết hạn; restore bản cũ phải lọc lại tenant đã offboard.",
          why: "Danh sách tenant đã offboard phải sống lâu hơn backup cũ nhất, như luồng xoá một người. Xem Privacy Engineering & GDPR.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bị hỏi \"tenant lớn cần tách riêng\": nói registry ánh xạ tenant sang shard, chép và bám thay đổi, dừng ghi ngắn, đổi registry.",
      why: "Câu trả lời cho thấy việc chuyển chỉ chạm một tenant, không phải migrate cả shard, và chỉ ra điểm dễ sai là cache định tuyến cũ.",
    },
  ],
  cards: [
    ["Vì sao khách huỷ gói chưa được xoá dữ liệu ngay?", "Huỷ thường chưa phải quyết định cuối. Chuyển sang deactivated, giữ dữ liệu suốt retention để kích hoạt lại hoặc export, hết hạn mới offboard và xoá."],
    ["Sau khi đổi shard trong registry, ghi vẫn rơi vào shard cũ. Vì sao?", "Gateway hoặc app còn cache bản ghi registry cũ. Phải bỏ cache trước khi mở ghi, và shard cũ từ chối ghi theo version."],
    ["Vì sao provisioning phải idempotent?", "Job sẽ bị retry sau crash hay timeout. Tên tài nguyên theo tenant id cho phép kiểm đã có chưa thay vì tạo bản thứ hai."],
  ],
});
