BK.topic({
  id: "sec-saml-sso",
  track: "cs",
  section: "cs-security",
  title: "SAML và SSO doanh nghiệp",
  goal: "Đi đúng luồng SAML Web SSO, kiểm assertion ở ACS và chọn SAML hay OIDC",
  needs: ["auth", "sec-session-lifecycle"],
  tldr: {
    t: "SAML 2.0 là chuẩn SSO doanh nghiệp: **IdP** xác thực user rồi ký **assertion** XML, trình duyệt POST nó tới **ACS** của SP; SP kiểm kỹ rồi tạo session riêng.",
    why: "IdP (identity provider) phát assertion, SP (service provider) là ứng dụng tin assertion đó (https://docs.oasis-open.org/security/saml/Post2.0/sstc-saml-tech-overview-2.0.html). ACS (Assertion Consumer Service) là URL của SP nhận Response. Assertion đi qua trình duyệt nên mọi bảo đảm nằm ở chữ ký XML và các điều kiện SP tự kiểm.",
  },
  story: {
    problem: "Khách hàng doanh nghiệp muốn nhân viên đăng nhập app của bạn bằng tài khoản công ty, khoá một chỗ là mất quyền khắp nơi.",
    idea: "App thành SP, tin assertion có chữ ký từ IdP của khách; hai bên trao đổi metadata gồm URL và chứng chỉ.",
    tradeoff: "Kiểm chữ ký XML rất dễ sai, và mỗi tenant cần cấu hình IdP riêng.",
  },
  diagrams: [
    {
      src: "content/svg/sec-saml-sso-sp-initiated.svg",
      caption: "SP chuyển user sang IdP, IdP gửi Response có chữ ký qua trình duyệt tới ACS, và SP chỉ tạo session riêng sau khi kiểm đủ các điều kiện.",
      source: "https://docs.oasis-open.org/security/saml/Post2.0/sstc-saml-tech-overview-2.0.html",
    },
  ],
  sections: [
    {
      title: "Luồng SP-initiated Web Browser SSO",
      intro: "User mở app trước, chưa có session; app chuyển sang IdP rồi nhận assertion qua trình duyệt.",
      flow: true,
      points: [
        {
          t: "**SP gửi AuthnRequest** — redirect trình duyệt tới IdP, kèm `RelayState` trỏ trang user đang mở.",
          why: "HTTP Redirect binding mang message trong redirect 302. `RelayState` là tham chiếu mờ tới trạng thái SP tự lưu (https://docs.oasis-open.org/security/saml/Post2.0/sstc-saml-tech-overview-2.0.html). SP lưu `ID` của request để đối chiếu `InResponseTo` sau.",
        },
        {
          t: "**IdP xác thực user** — dùng session sẵn có ở IdP, hoặc hỏi mật khẩu và MFA.",
          why: "Đây là chỗ SSO có lợi: user đã đăng nhập IdP sáng nay thì app thứ hai không hỏi lại. Chính sách MFA nằm ở IdP của khách hàng, không ở app.",
        },
        {
          t: "**IdP trả Response có ký** — form HTML tự submit, POST Response base64 tới ACS của SP.",
          why: "HTTP POST binding mang message trong form control. Response đi qua trình duyệt nên spec bắt buộc ký bằng XML Signature. Assertion chứa `NameID` của user, thuộc tính và `AudienceRestriction` ghi SP được phép dùng.",
        },
        {
          t: "**ACS kiểm Response** — chữ ký, đích, audience, thời hạn, `InResponseTo`, chống replay.",
          why: "Chữ ký chỉ chứng minh IdP đã phát assertion; các điều kiện còn lại chứng minh nó dành cho SP này, cho đúng request này và còn hạn. Thiếu một điều kiện là mở đường cho assertion của SP khác hoặc assertion cũ.",
        },
        {
          t: "**SP tạo session riêng** — từ đây request dùng cookie của SP, không gửi lại assertion.",
          why: "Spec mô tả SP tạo \"local logon security context\" sau khi kiểm xong. Session SP có vòng đời riêng, nên khoá user ở IdP không tự cắt session đang mở trừ khi có Single Logout hoặc TTL ngắn. Xem SCIM và User Provisioning.",
        },
      ],
    },
    {
      title: "ACS phải kiểm những gì",
      table: {
        head: ["Kiểm", "Đúng khi"],
        rows: [
          {
            cells: ["Chữ ký", "Assertion hoặc cả Response được ký bằng chứng chỉ IdP lấy từ metadata."],
            why: "OWASP: bỏ qua `KeyInfo` trong tài liệu, chọn key cố định; từ chối thuật toán dựa trên SHA-1, tối thiểu RSA-SHA-256 (https://cheatsheetseries.owasp.org/cheatsheets/SAML_Security_Cheat_Sheet.html). Tin `KeyInfo` thì kẻ tấn công tự ký bằng key của chính họ.",
          },
          {
            cells: ["`Destination`, `Recipient`", "Khớp chính xác URL ACS của SP."],
            why: "Thiếu hoặc lệch thì từ chối. Kiểm này chặn assertion phát cho SP khác bị đem sang SP của bạn.",
          },
          {
            cells: ["`Audience`", "Khớp entity ID của SP."],
            why: "Chữ ký đúng chỉ nói IdP đã phát assertion, không nói nó dành cho bạn. Cùng ý với kiểm `aud` ở OIDC.",
          },
          {
            cells: ["`InResponseTo`", "Bằng `ID` của AuthnRequest SP vừa gửi."],
            why: "Response không khớp request nào là response không được mời, có thể do kẻ tấn công đưa tới.",
          },
          {
            cells: ["`NotBefore`, `NotOnOrAfter`", "Thời điểm hiện tại nằm trong khoảng, kể cả trong `SubjectConfirmationData`."],
            why: "OWASP khuyên đặt thời hạn Response ngắn để thu hẹp cửa sổ dùng lại.",
          },
          {
            cells: ["Replay", "Response hoặc assertion chưa từng được dùng."],
            why: "Assertion dạng bearer: ai cầm cũng dùng được (https://docs.oasis-open.org/security/saml/Post2.0/sstc-saml-tech-overview-2.0.html). Cần phát hiện replay ở mức response hoặc assertion trong thời hạn còn hiệu lực.",
          },
        ],
      },
    },
    {
      title: "Chọn SAML hay OIDC",
      table: {
        head: ["", "SAML 2.0", "OIDC"],
        rows: [
          {
            cells: ["Danh tính đi dưới dạng", "Assertion XML ký bằng XML Signature.", "ID Token là JWT ký bằng JWS."],
            why: "OIDC là lớp danh tính trên OAuth 2.0; ID Token là JWT bắt buộc ký bằng JWS (https://openid.net/specs/openid-connect-core-1_0.html). Xem Authentication & Authorization.",
          },
          {
            cells: ["Cấu hình đối tác", "Trao đổi file metadata XML có URL và chứng chỉ.", "Discovery JSON ở `/.well-known/openid-configuration`, key ở `jwks_uri`."],
            why: "Tài liệu discovery là JSON; `jwks_uri` trỏ tới bộ key mà ứng dụng dùng để kiểm chữ ký của IdP (https://openid.net/specs/openid-connect-discovery-1_0.html). Metadata SAML là XML chứa endpoint, binding hỗ trợ và key ký.",
          },
          {
            cells: ["Gọi API sau đăng nhập", "Không có sẵn, assertion chỉ để đăng nhập.", "Có access token của OAuth 2.0 trong cùng luồng."],
            why: "Đây là suy luận từ phạm vi hai chuẩn: SAML Web SSO kết thúc ở session của SP, còn OIDC dùng nguyên token endpoint của OAuth 2.0.",
          },
          {
            cells: ["Chọn khi", "Khách doanh nghiệp đã chạy IdP SAML và yêu cầu nó.", "Hệ mới, mobile, SPA, hoặc cần gọi API."],
            why: "Hỗ trợ cả hai thì cho mỗi tenant chọn một IdP, và cả hai luồng cùng kết thúc bằng session của app nên phần sau đăng nhập không đổi.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**XML Signature Wrapping**: chữ ký được kiểm trên một phần tử, còn code đọc assertion giả chèn ở chỗ khác.",
          why: "Không dùng `getElementsByTagName` để chọn phần tử bảo mật; dùng XPath tuyệt đối và chắc `Reference URI` trỏ đúng assertion đã ký (https://cheatsheetseries.owasp.org/cheatsheets/SAML_Security_Cheat_Sheet.html). Validate schema bằng bản schema cục bộ.",
        },
        {
          t: "**Tự viết parser SAML**: dùng thư viện được bảo trì và cập nhật bản vá nhanh.",
          why: "Ngay thư viện phổ biến cũng dính: CVE-2024-45409 của `ruby-saml` chọn sai phần tử qua XPath, ai có một tài liệu ký bởi IdP là giả được user bất kỳ (https://github.com/advisories/GHSA-jw9c-mfg7-9rx2). Bản vá: 1.12.3 và 1.17.0.",
        },
        {
          t: "**IdP-initiated SSO** dễ bị login CSRF; chỉ bật khi khách bắt buộc.",
          why: "Response không được mời không có `InResponseTo` để đối chiếu, nên OWASP gọi nó kém an toàn theo thiết kế. Nếu bật: kiểm theo SAML Profiles 4.1.5, chống replay, và allowlist URL trong `RelayState` để tránh open redirect.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi SSO doanh nghiệp: vẽ SP, IdP, trình duyệt, rồi kể các điều kiện ACS phải kiểm.",
    "Nói SAML thì nhắc chữ ký XML là chỗ hay vỡ nhất và bạn dùng thư viện, không tự parse.",
  ],
  cards: [
    ["Assertion SAML đi từ IdP tới SP bằng đường nào?", "Qua trình duyệt: IdP trả form HTML tự submit, POST Response có ký tới URL ACS của SP."],
    ["Chữ ký hợp lệ rồi, ACS còn phải kiểm gì?", "`Destination`, `Audience`, `InResponseTo`, `NotBefore`/`NotOnOrAfter` và chống replay."],
    ["XML Signature Wrapping lừa SP thế nào?", "Phần tử đã ký vẫn hợp lệ, nhưng code đọc assertion giả chèn chỗ khác. Chặn bằng XPath tuyệt đối và kiểm `Reference URI`."],
  ],
});
