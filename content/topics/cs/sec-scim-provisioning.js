BK.topic({
  id: "sec-scim-provisioning",
  track: "cs",
  section: "cs-security",
  title: "SCIM và User Provisioning",
  goal: "Dựng SCIM endpoint để IdP tạo, khoá, xoá user và đồng bộ nhóm vào app",
  needs: ["sec-saml-sso"],
  tldr: {
    t: "**SCIM 2.0** là REST API chuẩn để IdP của khách **đẩy** user và nhóm vào app: tạo, sửa, khoá (`active: false`), xoá. SSO chỉ lo đăng nhập; SCIM lo vòng đời tài khoản.",
    why: "RFC 7643 định nghĩa schema User, Group; RFC 7644 định nghĩa giao thức trên `/Users`, `/Groups` với GET, POST, PUT, PATCH, DELETE (https://www.rfc-editor.org/rfc/rfc7644.html). Không có SCIM thì nhân viên nghỉ việc bị khoá ở IdP nhưng tài khoản trong app vẫn sống tới khi admin xoá tay.",
  },
  story: {
    problem: "SAML tạo user lúc đăng nhập lần đầu, nhưng không báo app khi nhân viên nghỉ hay đổi phòng ban.",
    idea: "App mở SCIM endpoint; IdP gọi nó mỗi khi user hay nhóm đổi, nên app luôn khớp danh bạ của khách.",
    tradeoff: "Phải chịu PATCH, filter, phân trang theo cách từng IdP gọi, và xử lý khoá user thành thu hồi session thật.",
  },
  diagrams: [
    {
      src: "content/svg/sec-scim-provisioning-lifecycle.svg",
      caption: "IdP tìm, tạo, gán nhóm rồi khoá user qua SCIM, và khi nhận `active: false` app phải tự thu hồi session, token của user đó.",
      source: "https://www.rfc-editor.org/rfc/rfc7644.html",
    },
  ],
  sections: [
    {
      title: "Resource và thuộc tính cốt lõi",
      table: {
        head: ["Thuộc tính", "Ai đặt", "Dùng để"],
        rows: [
          {
            cells: ["`id`", "App (service provider).", "Khoá ổn định trong URL `/Users/{id}`."],
            why: "RFC 7643 §3.1: `id` luôn do service provider phát, client không được đặt. IdP lưu `id` này lại và dùng cho mọi lần sửa sau.",
          },
          {
            cells: ["`externalId`", "IdP (provisioning client).", "Liên kết bản ghi trong app với bản ghi gốc ở IdP."],
            why: "RFC 7643 §3.1: `externalId` do client phát, service provider không được đặt. Đổi email không đổi `externalId`, nên nó an toàn hơn email để nối hai bên.",
          },
          {
            cells: ["`userName`", "IdP.", "Tên đăng nhập, duy nhất trong mọi user của app."],
            why: "RFC 7643 §4.1.1: bắt buộc, không phân biệt hoa thường, duy nhất trên toàn bộ user. Tạo trùng thì trả 409 với `scimType: uniqueness` (RFC 7644 §3.3).",
          },
          {
            cells: ["`active`", "IdP.", "Trạng thái quản trị: `false` là khoá, không đăng nhập được."],
            why: "RFC 7643 §4.1.1 để service provider tự định nghĩa nghĩa chính xác. Entra ID gửi `active: false` khi khoá user (https://learn.microsoft.com/en-us/entra/identity/app-provisioning/how-provisioning-works).",
          },
          {
            cells: ["`members` của Group", "IdP.", "Danh sách user hoặc nhóm con thuộc nhóm."],
            why: "RFC 7643 §4.2: `value` là `id` của thành viên, `$ref` trỏ tới User hoặc Group nên cho phép nhóm lồng. Thành viên được thêm, bớt; thuộc tính con không sửa được.",
          },
        ],
      },
    },
    {
      title: "Vòng đời một nhân viên qua SCIM",
      intro: "IdP gọi app theo bốn bước khi một người vào công ty, đổi nhóm rồi nghỉ việc.",
      flow: true,
      points: [
        {
          t: "**Tìm trước khi tạo** — IdP gọi `GET /Users?filter=userName eq \"an@corp.com\"`.",
          why: "Okta gửi đúng filter này để kiểm user đã có chưa (https://developer.okta.com/docs/api/openapi/okta-scim/guides/scim-20). Entra ID cũng tra theo matching attribute rồi lưu `id` của app cho các lần sau.",
        },
        {
          t: "**Tạo user** — `POST /Users`; app trả 201 kèm `id` và `meta`.",
          why: "`meta` gồm `resourceType`, `created`, `lastModified`, `location`, `version` và do app gán (RFC 7643 §3.1). Content type là `application/scim+json` (RFC 7644 §3.1).",
        },
        {
          t: "**Đổi nhóm** — `PATCH /Groups/{id}` với `add` hoặc `remove` trên `members`.",
          why: "PATCH dùng schema `urn:ietf:params:scim:api:messages:2.0:PatchOp`, mảng `Operations`, mỗi phần tử có `op` là `add`, `remove` hoặc `replace` (RFC 7644 §3.5.2). Okta dùng `replace` khi đẩy lại toàn bộ thành viên.",
        },
        {
          t: "**Khoá rồi mới xoá** — trước tiên `active: false`; `DELETE` đến sau hoặc không bao giờ đến.",
          why: "Okta không gửi DELETE cho user, chỉ đặt `active: false`. Entra ID khoá khi user bị gỡ khỏi app, và gửi DELETE khi user bị xoá hẳn, mặc định 30 ngày sau soft-delete.",
        },
      ],
    },
    {
      title: "App phải làm gì khi nhận lệnh",
      table: {
        head: ["Lệnh", "App làm", "Bẫy"],
        rows: [
          {
            cells: ["`active: false`", "Chặn đăng nhập và thu hồi session, refresh token, API key của user.", "Chỉ đổi cờ thì session đang mở vẫn dùng được."],
            why: "SCIM chỉ báo trạng thái; cắt quyền đang có là việc của app. Xem Vòng đời session: timeout và thu hồi.",
          },
          {
            cells: ["`DELETE /Users/{id}`", "Trả 204; GET sau đó trả 404.", "Xoá cứng làm mất dữ liệu user đã tạo."],
            why: "RFC 7644 §3.6 cho phép service provider giữ bản ghi bên trong miễn GET trả 404. Microsoft khuyên app hỗ trợ cả khoá và xoá để khách khôi phục được khi khoá nhầm.",
          },
          {
            cells: ["`GET /Users` có phân trang", "Hỗ trợ `startIndex` bắt đầu từ 1 và `count`, thứ tự ổn định.", "Đánh số từ 0 làm IdP bỏ sót user."],
            why: "RFC 7644 §3.4.2.4: `startIndex` mặc định 1, giá trị nhỏ hơn 1 coi như 1. Okta xin `count=100` mỗi trang, cần `totalResults` là số nguyên và thứ tự không đổi giữa các trang.",
          },
          {
            cells: ["Xác thực IdP gọi vào", "Bearer token riêng cho từng tenant, qua TLS.", "Một token chung cho mọi tenant."],
            why: "RFC 7644 §2 cho dùng bearer token qua TLS, ví dụ OAuth 2.0, và khuyên tránh Basic auth. Token theo tenant giới hạn IdP của khách A chỉ sửa được user của khách A.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Chung khoá cho SCIM, SSO**: hai luồng phải nhận ra cùng một user.",
          why: "Nếu SAML khớp user theo email còn SCIM theo `externalId`, đổi email ở IdP sinh hai tài khoản. Chọn một khoá bất biến và dùng cho cả `NameID` lẫn SCIM.",
        },
        {
          t: "**IdP có thể bỏ nhóm lồng**: map quyền theo nhóm trực tiếp.",
          why: "Entra ID chỉ đọc thành viên trực tiếp của nhóm được gán, không đọc nhóm lồng. App tự suy ra quyền từ cây nhóm thì có thể lệch với điều khách thấy ở IdP.",
        },
        {
          t: "**Job provisioning vào quarantine**: endpoint chậm hay trả 5xx làm khoá user trễ.",
          why: "Entra ID thử lại lỗi ở chu kỳ sau; lỗi gần như mọi lệnh thì job vào quarantine, giảm dần còn mỗi ngày một lần, quá bốn tuần thì bị tắt. Khi đó khoá user ở IdP không tới app.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi SSO doanh nghiệp: nói thêm SCIM cho vòng đời tài khoản, và khoá user phải kéo theo thu hồi session.",
  ],
  cards: [
    ["Vì sao đã có SAML vẫn cần SCIM?", "SAML chỉ chạy lúc user đăng nhập; SCIM cho IdP chủ động báo app khi user được tạo, đổi nhóm, bị khoá hay xoá."],
    ["`id` và `externalId` khác nhau thế nào?", "`id` do app phát, dùng trong URL; `externalId` do IdP phát, nối bản ghi về nguồn gốc."],
    ["Nhận `active: false` thì app phải làm gì ngoài lưu cờ?", "Chặn đăng nhập và thu hồi session, refresh token, API key đang có của user đó."],
  ],
});
