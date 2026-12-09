BK.topic({
  id: "api-schema-governance",
  track: "sd",
  section: "sd-core",
  title: "API Schema Governance",
  goal: "Giữ OpenAPI, protobuf làm nguồn sự thật và chặn breaking change ngay ở pull request",
  needs: ["api-errors-evolution", "schema-evolution-compat"],
  tldr: {
    t: "**Schema governance** (quản trị schema API): file OpenAPI hoặc `.proto` là **nguồn sự thật** duy nhất; CI lint nó, so với bản trên main để chặn **breaking change**, rồi mới sinh SDK.",
    why: "OpenAPI Initiative khuyên luôn giữ một nguồn sự thật duy nhất, bất kể design-first hay code-first (https://learn.openapis.org/best-practices.html). Khi schema là file trong repo, mỗi thay đổi API hiện thành một diff để công cụ và người review cùng chặn.",
  },
  story: {
    problem: "Dev đổi tên một field JSON trong code, review chỉ thấy diff Java, và app mobile bản cũ vỡ sau khi deploy.",
    idea: "Đặt hợp đồng API vào file schema, để máy so bản mới với bản đã phát hành trên mỗi pull request.",
    tradeoff: "Thêm một bước trong CI, phải duy trì bộ luật lint, và đôi khi phải bỏ qua có chủ đích một cảnh báo.",
  },
  diagrams: [
    {
      src: "content/svg/api-schema-governance-ci-gate.svg",
      caption: "Cổng schema trên mỗi pull request: lint, so với bản trên main, duyệt thay đổi phá có chủ đích, rồi mới sinh SDK; trượt bước nào thì chặn merge.",
      source: "https://buf.build/docs/breaking/",
    },
  ],
  table: {
    head: ["Cách làm", "Nguồn sự thật", "Hợp khi"],
    rows: [
      {
        cells: ["**Spec-first** (design-first)", "File OpenAPI hoặc `.proto` viết trước code", "API công khai, nhiều team hoặc client dùng chung"],
        why: "OpenAPI Initiative nhấn mạnh nên chọn design-first: code sinh ra đã có sẵn khung để xây tiếp (https://learn.openapis.org/best-practices.html). gRPC mặc định là spec-first vì stub client và server đều sinh từ `.proto`.",
      },
      {
        cells: ["**Code-first**", "Annotation trong code, spec sinh ra lúc build", "API nội bộ nhỏ, một team giữ cả client lẫn server"],
        why: "Suy luận của người viết: spec sinh từ code chỉ đáng tin khi CI commit hoặc xuất nó ra rồi diff với bản trên main. Không làm bước đó thì thay đổi hợp đồng nằm lẫn trong diff code và dễ lọt review.",
      },
    ],
  },
  sections: [
    {
      title: "Cổng schema trong CI",
      intro: "Bốn bước chạy theo thứ tự trên mỗi pull request đổi schema.",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Công cụ", "Chặn được gì"],
        rows: [
          {
            cells: ["Lint theo style guide", "`buf lint`, `spectral lint`", "Tên sai quy ước, package thiếu version, enum thiếu `_UNSPECIFIED`"],
            why: "Buf dùng nhóm luật `STANDARD` khi `buf.yaml` không có mục `lint`; nhóm này gồm `PACKAGE_VERSION_SUFFIX` và `ENUM_ZERO_VALUE_SUFFIX` (https://buf.build/docs/lint/rules/). Spectral là linter JSON/YAML, có sẵn ruleset `spectral:oas` cho OpenAPI (https://github.com/stoplightio/spectral).",
          },
          {
            cells: ["So với bản trên main", "`buf breaking --against '.git#branch=main'`, `oasdiff breaking`", "Xoá field, đổi kiểu, thêm tham số bắt buộc"],
            why: "Buf báo lỗi thành comment ngay cạnh dòng gây lỗi trong PR (https://buf.build/docs/breaking/). Với OpenAPI: `oasdiff breaking origin/main:openapi.yaml openapi.yaml` (https://github.com/oasdiff/oasdiff/blob/main/docs/GIT-REVISION.md).",
          },
          {
            cells: ["Duyệt thay đổi phá có chủ đích", "Người review, version mới", "Phá hợp đồng mà không tăng major version"],
            why: "`oasdiff breaking --fail-on MISSING-VERSION-BUMP` làm build đỏ khi có breaking change mà `info.version` không tăng major (https://github.com/oasdiff/oasdiff/blob/main/docs/VERSIONING.md). Với protobuf, phá thật thì mở package mới như `foo.v2` thay vì sửa `foo.v1`; luật `PACKAGE_VERSION_SUFFIX` của buf đòi package kết thúc bằng version.",
          },
          {
            cells: ["Sinh SDK và stub", "`buf generate`, `openapi-generator-cli generate`", "Client viết tay lệch spec"],
            why: "`buf generate` chạy plugin trên `.proto` theo `buf.gen.yaml`; plugin remote được ghim version để mọi người sinh cùng một mã (https://buf.build/docs/generate/). OpenAPI Generator sinh client, server stub và tài liệu từ OpenAPI 2.0/3.x (https://openapi-generator.tech/).",
          },
        ],
      },
    },
    {
      title: "Bốn mức kiểm của buf breaking",
      intro: "Chọn mức theo thứ mình cần bảo vệ: mã sinh ra hay chỉ dữ liệu trên dây.",
      table: {
        head: ["Mức", "Bảo vệ", "Đổi tên field bị chặn?"],
        rows: [
          {
            cells: ["`FILE` (mặc định)", "Mã sinh ra, tính theo từng file", "Có"],
            why: "Bắt cả việc chuyển type sang file khác, vốn làm vỡ mã sinh ra ở một số ngôn ngữ. Buf khuyên bắt đầu từ `FILE` rồi nới sau (https://buf.build/docs/breaking/rules/).",
          },
          ["`PACKAGE`", "Mã sinh ra, tính theo package", "Có"],
          {
            cells: ["`WIRE_JSON`", "Encoding nhị phân và JSON", "Có"],
            why: "Buf gọi đây là mức tối thiểu nên dùng, vì JSON phổ biến qua nhiều transport. Luật `FIELD_SAME_NAME` nằm ở mức này: JSON dùng tên field (https://buf.build/docs/breaking/rules/).",
          },
          {
            cells: ["`WIRE`", "Chỉ encoding nhị phân", "Không"],
            why: "Encoding nhị phân chỉ dùng số field, nên đổi tên không đổi byte nào trên dây. Client đọc message qua JSON vẫn vỡ.",
          },
        ],
      },
    },
    {
      title: "Luật field number protobuf mà CI bắt",
      points: [
        {
          t: "**Reserved cả số lẫn tên** — xoá field mà chỉ giữ số thì JSON và TextFormat vẫn có thể vỡ.",
          why: "Protobuf khuyên reserve tên để JSON và TextFormat của message vẫn parse được; một câu `reserved` không được trộn số với tên (https://protobuf.dev/programming-guides/proto3/). Buf có `FIELD_NO_DELETE_UNLESS_NUMBER_RESERVED` và `FIELD_NO_DELETE_UNLESS_NAME_RESERVED`. Vì sao dùng lại số làm hỏng dữ liệu: Xem Tương thích schema & dataflow.",
        },
        {
          t: "**Mức `FILE` cấm xoá field hẳn**, kể cả đã `reserved`; đánh dấu `deprecated` thay vì xoá.",
          why: "Luật `FIELD_NO_DELETE` thuộc `FILE` và `PACKAGE` vì xoá field làm mất accessor trong mã sinh ra, code đang gọi nó không compile (https://buf.build/docs/breaking/rules/).",
        },
        {
          t: "**Đổi tên là thêm field mới** — an toàn trên dây nhưng phá JSON và mã sinh ra.",
          why: "Google AIP-180 xếp đổi tên là xoá cộng thêm: được thêm tên mới, không được bỏ tên cũ (https://google.aip.dev/180). Protobuf cũng cảnh báo người dùng JSON có thể không đổi tên field hay enum an toàn (https://protobuf.dev/best-practices/dos-donts/).",
        },
        {
          t: "**Không đổi kiểu field**, kể cả `int32` sang `int64` vốn tương thích trên dây.",
          why: "AIP-180 cấm đổi kiểu field ngay cả khi wire tương thích, vì mã sinh ra đổi chữ ký và code client vỡ khi build (https://google.aip.dev/180).",
        },
        {
          t: "**Giá trị 0 của enum là `<TÊN>_UNSPECIFIED`**, không mang nghĩa nghiệp vụ.",
          why: "Proto3 bắt giá trị đầu của enum bằng 0 để làm mặc định (https://protobuf.dev/programming-guides/proto3/). Nếu 0 là `ACTIVE`, server không phân biệt được client quên gửi với client chọn `ACTIVE`.",
        },
        {
          t: "**Số 1–15 tốn 1 byte** — dành cho field hay có mặt; không dùng 19000–19999.",
          why: "Số field hợp lệ từ 1 tới 536,870,911 và duy nhất trong message; dải 19000–19999 dành cho chính Protobuf, compiler sẽ báo lỗi (https://protobuf.dev/programming-guides/proto3/).",
        },
        {
          t: "**Dùng enum thay `bool`** khi trạng thái có thể có thêm giá trị sau này.",
          why: "Protobuf khuyên dùng enum ngay cả khi lúc đầu chỉ có hai giá trị, vì đổi kiểu field về sau khó rollout an toàn (https://protobuf.dev/best-practices/dos-donts/). AIP-180 cấm hẳn việc đổi kiểu field.",
        },
      ],
    },
    {
      title: "Bẫy khi gác OpenAPI",
      points: [
        {
          t: "**`default` không cứu field mới** — thêm thuộc tính `required` vào request vẫn là breaking.",
          why: "oasdiff định nghĩa breaking là consumer làm đúng hợp đồng cũ có thể hỏng với hợp đồng mới; `default` chỉ là giá trị dự phòng phía server (https://github.com/oasdiff/oasdiff/blob/main/docs/WHAT-IS-BREAKING.md).",
        },
        {
          t: "**Enum trong response chỉ thêm được giá trị** khi client đã có nhánh xử lý giá trị lạ.",
          why: "Zalando đặt `x-extensible-enum` cho trường hợp này, kèm yêu cầu client có logic mặc định khi gặp giá trị chưa biết; oasdiff kiểm cả loại enum này (https://github.com/oasdiff/oasdiff/blob/main/docs/EXTENSIBLE-ENUM.md).",
        },
        {
          t: "**Đặt `--fail-on ERR` cho `oasdiff breaking`** để breaking change làm CI đỏ.",
          why: "Với `--fail-on ERR`, lệnh trả mã 1 khi có lỗi; `--fail-on WARN` đỏ cả khi chỉ có cảnh báo (https://github.com/oasdiff/oasdiff/blob/main/docs/BREAKING-CHANGES.md).",
        },
        {
          t: "**Spectral chỉ đỏ ở mức `error`** theo mặc định; muốn chặn cả `warn` thì đặt `--fail-severity=warn`.",
          why: "Từ v5.0 chỉ kết quả `error` làm exit code 1; kết quả mức thấp hơn vẫn in ra nhưng không làm build đỏ (https://github.com/stoplightio/spectral/blob/develop/docs/guides/2-cli.md).",
        },
        {
          t: "**Diff tool khác contract test**: diff so với spec khai báo, contract test chỉ kiểm field consumer thật sự dùng.",
          why: "Diff tool chặn cả thay đổi chưa ai dùng tới, nên chặt hơn nhưng có thể báo động với API nội bộ. Dùng cả hai: diff cho API công khai, contract test cho cặp service đã biết nhau. Xem Contract Testing.",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi \"đổi API thế nào cho an toàn\", nói thêm cổng CI: lint, so với main, rồi mới sinh SDK.",
  ],
  cards: [
    [
      "Đổi tên field protobuf có phá client không?",
      "Không phá client dùng binary, vì wire chỉ dùng số field. Phá client dùng JSON và code gọi accessor cũ.",
    ],
    [
      "Vì sao giá trị 0 của enum nên là `_UNSPECIFIED`?",
      "0 là mặc định khi field không được gửi, nên nếu 0 mang nghĩa thật thì không phân biệt được quên gửi với chọn giá trị đó.",
    ],
    [
      "Thêm request property `required` có `default` có phải breaking không?",
      "Có. Client cũ không gửi property đó nên request thành không hợp lệ theo hợp đồng mới; `default` chỉ là dự phòng phía server.",
    ],
  ],
});
