BK.topic({
  id: "api-partial-update",
  track: "sd",
  section: "sd-core",
  title: "Partial Update: PATCH & Update Mask",
  goal: "Chọn Merge Patch, JSON Patch hay update mask để sửa một phần resource mà không ghi đè nhau",
  needs: ["api-design", "api-partial-response"],
  tldr: {
    t: "**Partial update** dùng `PATCH` gửi phần thay đổi. Ba định dạng: **JSON Merge Patch** (object con, `null` là xoá), **JSON Patch** (danh sách thao tác), update mask (resource kèm danh sách field cần ghi).",
    why: "RFC 5789 định nghĩa `PATCH` là áp một tập thay đổi lên resource, và nói nó không safe, không idempotent (https://www.rfc-editor.org/rfc/rfc5789). Định dạng patch do media type quyết định, nên server phải nói rõ nó nhận loại nào.",
  },
  story: {
    problem: "Client chỉ đổi tên nhưng `PUT` bắt gửi cả resource, và bản cũ trong tay client ghi đè field người khác vừa sửa.",
    idea: "Client gửi đúng phần muốn đổi; server chỉ ghi các field đó và kiểm phiên bản trước khi ghi.",
    tradeoff: "Phải chọn định dạng patch, xử lý `null` và mảng, và kiểm quyền ghi từng field.",
  },
  diagrams: [
    {
      src: "content/svg/api-partial-update-seq.svg",
      caption: "Hai client cùng sửa user 42 ở ETag v7: A qua đủ bốn bước kiểm và nhận v8; B gửi If-Match cũ nên nhận 412.",
      source: "https://www.rfc-editor.org/rfc/rfc5789",
    },
  ],
  table: {
    head: ["Định dạng", "Client gửi", "Giới hạn"],
    rows: [
      {
        cells: ["JSON Merge Patch (`application/merge-patch+json`)", "Object chỉ chứa field đổi; `null` nghĩa là xoá field.", "Không gán được giá trị `null`; mảng bị thay cả mảng."],
        why: "RFC 7396 dành `null` để xoá member khỏi target, và không patch được từng phần tử mảng (https://www.rfc-editor.org/rfc/rfc7396). RFC ghi định dạng này hợp với tài liệu không dùng giá trị `null` tường minh.",
      },
      {
        cells: ["JSON Patch (`application/json-patch+json`)", "Mảng thao tác `add`, `remove`, `replace`, `move`, `copy`, `test`.", "Client phải biết đường dẫn JSON Pointer và vị trí trong mảng."],
        why: "`path` là JSON Pointer; index `-` nghĩa là thêm vào cuối mảng. Một thao tác lỗi, kể cả `test` không khớp, thì cả patch không được tính là thành công (https://www.rfc-editor.org/rfc/rfc6902).",
      },
      {
        cells: ["Update mask (Google AIP-134)", "Resource kèm `update_mask` liệt kê field cần ghi.", "Thư viện protobuf chuẩn không hiểu `*`; service tự xử lý."],
        why: "Mask vắng thì coi như mọi field client đã điền; mask rỗng thì không đổi gì; `*` là thay toàn bộ như `PUT` (https://google.aip.dev/134). Cú pháp đường dẫn: xem Partial Response & Field Mask.",
      },
    ],
  },
  sections: [
    {
      title: "Server xử lý một PATCH",
      intro: "Năm bước theo thứ tự; bước nào hỏng thì dừng và resource giữ nguyên.",
      flow: true,
      points: [
        {
          t: "**Kiểm định dạng** — media type không hỗ trợ thì trả `415` kèm `Accept-Patch`.",
          why: "`Accept-Patch` liệt kê các định dạng patch server nhận cho resource đó (https://www.rfc-editor.org/rfc/rfc5789).",
        },
        {
          t: "**Kiểm phiên bản** — `If-Match` với ETag cũ thì không ghi, thường trả `412`.",
          why: "Điều kiện sai thì server không được thực hiện method và có thể báo bằng `412` (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). RFC 5789 khuyên dùng strong ETag trong `If-Match` để patch chỉ áp lên đúng bản client đã đọc (https://www.rfc-editor.org/rfc/rfc5789). Google API dùng field `etag` và trả `ABORTED` khi không khớp (https://google.aip.dev/134).",
        },
        {
          t: "**Kiểm quyền từng field** — chỉ cho ghi field trong allowlist, bỏ field chỉ đọc.",
          why: "Bind nguyên patch vào model là lỗi mass assignment. Xem OWASP API Security Top 10. AIP-134 cũng cấm ghi thẳng field trạng thái qua Update (https://google.aip.dev/134).",
        },
        {
          t: "**Áp patch nguyên khối** — một thao tác lỗi thì huỷ cả patch.",
          why: "Patch không khớp trạng thái hiện tại thì trả `409`; patch làm resource không hợp lệ thì trả `422` (https://www.rfc-editor.org/rfc/rfc5789). RFC 6902 cũng bắt cả patch thất bại khi một thao tác lỗi (https://www.rfc-editor.org/rfc/rfc6902).",
        },
        {
          t: "**Trả resource mới** — kèm ETag mới để client sửa tiếp.",
          why: "AIP-134 nói response nên chứa các field đã gửi và nằm trong mask (https://google.aip.dev/134). Client không phải `GET` lại mới biết trạng thái sau khi ghi.",
        },
      ],
    },
    {
      title: "Ví dụ: JSON Merge Patch (JavaScript)",
      code: {
        lang: "js",
        lines: [
          ["function mergePatch(target, patch) {", "Theo giải thuật ở RFC 7396 §2"],
          ["  if (patch === null || typeof patch !== \"object\" || Array.isArray(patch)) return patch;", "Không phải object: thay nguyên giá trị, kể cả mảng"],
          "  const isObj = target !== null && typeof target === \"object\" && !Array.isArray(target);",
          "  const out = isObj ? { ...target } : {};",
          "  for (const [k, v] of Object.entries(patch)) {",
          ["    if (v === null) delete out[k];", "null là xoá field"],
          "    else out[k] = mergePatch(out[k], v);",
          "  }",
          "  return out;",
          "}",
          "const doc = { title: \"Goodbye!\", author: { givenName: \"John\", familyName: \"Doe\" }, tags: [\"example\", \"sample\"], content: \"This will be unchanged\" };",
          "const patch = { title: \"Hello!\", phoneNumber: \"+01-123-456-7890\", author: { familyName: null }, tags: [\"example\"] };",
          ["console.log(JSON.stringify(mergePatch(doc, patch)));", "Khớp kết quả ví dụ ở RFC 7396 §3"],
          ["// {\"title\":\"Hello!\",\"author\":{\"givenName\":\"John\"},\"tags\":[\"example\"],\"content\":\"This will be unchanged\",\"phoneNumber\":\"+01-123-456-7890\"}", "Kết quả in ra"],
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**PATCH không tự idempotent** — retry an toàn cần `If-Match` hoặc idempotency key.",
          why: "RFC 5789 nói PATCH vẫn có thể gửi theo cách idempotent bằng conditional request (https://www.rfc-editor.org/rfc/rfc5789). Vì sao PATCH không idempotent: xem HTTP Semantics. Xem Idempotency.",
        },
        {
          t: "**Field cho phép `null`** thì Merge Patch không diễn tả được; dùng JSON Patch hoặc update mask.",
          why: "Merge Patch đọc `null` là xoá field. Update mask phân biệt được \"ghi giá trị rỗng\" với \"không đụng tới\" vì danh sách field nằm riêng (https://google.aip.dev/134).",
        },
        {
          t: "**Ghi mask rõ ràng thay vì `*`** — field mới thêm vào schema sẽ không bị ghi đè ngoài ý muốn.",
          why: "AIP-134 nói an toàn nhất là liệt kê field cần cập nhật thay vì dùng `*` (https://google.aip.dev/134). Suy luận: client cũ không biết field mới, nên `*` gửi giá trị rỗng sẽ xoá dữ liệu của field đó.",
        },
        {
          t: "**Google API thường chỉ dùng PATCH cho Update**, không hỗ trợ `PUT`.",
          why: "AIP-134 chỉ cho dùng `PUT` khi method chỉ thay toàn bộ, và rất không khuyến khích vì khi đó thêm field vào resource thành thay đổi không tương thích ngược (https://google.aip.dev/134).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"hai người sửa cùng lúc\" thì trả lời: PATCH chỉ gửi field đổi, kèm `If-Match` để bản cũ nhận `412`.",
  ],
  cards: [
    ["Merge Patch `{\"tags\": [\"a\"]}` làm gì với mảng `tags` đang có ba phần tử?", "Thay cả mảng bằng `[\"a\"]`; Merge Patch không sửa được từng phần tử."],
    ["JSON Patch có thao tác `test` để làm gì?", "Kiểm giá trị tại một đường dẫn trước khi ghi; không khớp thì cả patch không áp."],
    ["AIP-134: request không có `update_mask` thì server ghi field nào?", "Mọi field client đã điền trong resource gửi lên."],
  ],
});
