BK.topic({
  id: "zero-trust-architecture",
  track: "sd",
  section: "sd-core",
  title: "Zero Trust Architecture",
  goal: "Thay mạng nội bộ tin cậy bằng kiểm từng request theo danh tính, thiết bị và policy động",
  needs: ["auth", "svc-to-svc-auth"],
  tldr: {
    t: "**Zero trust**: không tin request chỉ vì nó đến từ mạng nội bộ. Mỗi phiên được kiểm theo **danh tính, trạng thái thiết bị và policy động**, ngay trước tài nguyên.",
    why: "NIST SP 800-207: zero trust không trao niềm tin ngầm chỉ dựa vào vị trí mạng hay quyền sở hữu thiết bị (https://doi.org/10.6028/NIST.SP.800-207). Xác thực và phân quyền diễn ra trước khi mở phiên tới tài nguyên. Trọng tâm là bảo vệ tài nguyên, không phải đoạn mạng.",
  },
  story: {
    problem: "Kẻ tấn công chiếm một laptop đã nối VPN và đi ngang tới mọi hệ thống nội bộ không cần đăng nhập lại.",
    idea: "Bỏ mạng đặc quyền; mọi app đứng sau một proxy kiểm user, thiết bị và policy ở từng request.",
    tradeoff: "Cần inventory thiết bị, SSO có MFA và đưa từng app qua proxy; ứng dụng cũ phải sửa mới chạy được.",
  },
  diagrams: [
    {
      src: "content/svg/zero-trust-architecture-beyondcorp.svg",
      caption: "Một request đi qua BeyondCorp: laptop trình chứng chỉ thiết bị cho access proxy, đăng nhập SSO, engine xét từng request rồi mới forward tới back-end.",
      source: "https://research.google.com/pubs/archive/43231.pdf",
    },
  ],
  table: {
    head: ["", "Perimeter (VPN, firewall)", "Zero trust"],
    rows: [
      {
        cells: ["Tin vào", "Vị trí mạng: đã ở trong là được tin.", "Danh tính user, thiết bị và ngữ cảnh của request."],
        why: "BeyondCorp chỉ cho truy cập dựa trên credential của thiết bị và user, bất kể người dùng ở văn phòng, ở nhà hay quán cà phê (https://research.google.com/pubs/archive/43231.pdf).",
      },
      {
        cells: ["Kiểm khi nào", "Một lần ở cổng vào mạng.", "Mỗi phiên hoặc mỗi request, ngay trước tài nguyên."],
        why: "NIST gọi vùng sau điểm kiểm là implicit trust zone: mọi thứ trong đó được tin ít nhất bằng mức của cổng kiểm cuối. Zero trust đẩy điểm kiểm sát tài nguyên để vùng này nhỏ nhất có thể (https://doi.org/10.6028/NIST.SP.800-207).",
      },
      {
        cells: ["Lọt vào thì được gì", "Đi ngang tới mọi máy trong mạng.", "Chỉ tài nguyên mà danh tính đó được cấp."],
        why: "Tường lửa chu vi bị vượt thì kẻ tấn công vào intranet đặc quyền khá dễ (https://research.google.com/pubs/archive/43231.pdf). NIST: xác thực và phân quyền với một tài nguyên không tự động cho quyền vào tài nguyên khác.",
      },
    ],
  },
  sections: [
    {
      title: "Tenet của NIST SP 800-207",
      intro: "NIST nêu bảy tenet; bảng là tenet 2 đến 6. Tenet 7: thu thập dữ liệu trạng thái tài sản và mạng để cải thiện policy.",
      table: {
        head: ["Nguyên tắc", "Nghĩa là"],
        rows: [
          {
            cells: ["Vị trí mạng không tạo niềm tin", "Request từ mạng công ty phải đạt cùng yêu cầu như từ Internet."],
            why: "Tenet 2: mọi kết nối được bảo vệ bất kể vị trí mạng, giữ bí mật, toàn vẹn và xác thực nguồn (https://doi.org/10.6028/NIST.SP.800-207). NIST còn giả định mạng nội bộ luôn có thể có kẻ tấn công.",
          },
          {
            cells: ["Cấp quyền theo phiên", "Mỗi phiên tới một tài nguyên được đánh giá riêng, với quyền tối thiểu."],
            why: "Tenet 3: niềm tin được đánh giá trước khi cấp, và quyền vào một tài nguyên không kéo theo quyền vào tài nguyên khác (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Policy động", "Quyết định dựa trên danh tính, trạng thái thiết bị, hành vi và môi trường."],
            why: "Tenet 4: trạng thái thiết bị gồm phiên bản phần mềm, vị trí mạng, thời điểm request, hành vi đã quan sát và credential đã cài (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Giám sát mọi thiết bị", "Không thiết bị nào được tin sẵn; thiết bị có lỗ hổng bị chặn được."],
            why: "Tenet 5: tổ chức nên có hệ thống continuous diagnostics and mitigation (CDM) theo dõi trạng thái thiết bị và vá kịp (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Xác thực liên tục", "Phân quyền được đánh giá lại trong phiên, có thể đòi đăng nhập lại."],
            why: "Tenet 6: cần hệ thống ICAM và MFA; đánh giá lại theo policy, ví dụ theo thời gian, khi đòi tài nguyên mới hoặc khi thấy hành vi bất thường (https://doi.org/10.6028/NIST.SP.800-207).",
          },
        ],
      },
      points: [
        {
          t: "**Phạm vi**: các nguyên tắc áp cho người và thiết bị của tổ chức, không áp cho khách hàng ẩn danh trên Internet.",
          why: "NIST ghi rõ tổ chức không thể áp policy nội bộ lên người ngoài như khách hàng (https://doi.org/10.6028/NIST.SP.800-207). Với người dùng có quan hệ đặc biệt, ví dụ khách đã đăng ký, vẫn áp được một phần.",
        },
      ],
    },
    {
      title: "Thành phần logic",
      intro: "NIST tách policy decision point (PDP) thành policy engine và policy administrator, nói chuyện qua control plane riêng với data plane.",
      table: {
        head: ["Thành phần", "Làm gì"],
        rows: [
          {
            cells: ["Policy engine (PE)", "Quyết định cấp, từ chối hay thu hồi quyền của một subject với tài nguyên."],
            why: "PE đưa policy của tổ chức và dữ liệu ngoài như CDM, threat intelligence vào trust algorithm, rồi ghi log quyết định (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Policy administrator (PA)", "Thi hành quyết định của PE: mở hoặc đóng đường kết nối qua PEP."],
            why: "PA sinh token hoặc credential theo phiên cho client; phiên bị từ chối hoặc bị thu hồi thì PA báo PEP đóng kết nối (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Policy enforcement point (PEP)", "Cổng đứng trước tài nguyên, cho phép, theo dõi và cắt kết nối."],
            why: "PEP có thể tách thành agent trên laptop và gateway trước tài nguyên, hoặc là một portal duy nhất. Phía sau PEP là vùng tin cậy chứa tài nguyên (https://doi.org/10.6028/NIST.SP.800-207).",
          },
        ],
      },
    },
    {
      title: "Một request đi qua BeyondCorp",
      intro: "Google đưa mọi app nội bộ ra Internet sau một access proxy. Bốn bước khi kỹ sư mở một app nội bộ:",
      flow: true,
      points: [
        {
          t: "**Trình chứng chỉ thiết bị** — DNS public trỏ app về access proxy; laptop gửi chứng chỉ thiết bị cho proxy.",
          why: "Chỉ thiết bị có mặt và đúng trong device inventory database mới nhận chứng chỉ, lưu trong TPM hoặc kho chứng chỉ đạt chuẩn. Chứng chỉ định danh thiết bị nhưng tự nó không cấp quyền (https://research.google.com/pubs/archive/43231.pdf).",
        },
        {
          t: "**Đăng nhập SSO có MFA** — proxy chưa biết user thì chuyển sang SSO, nhận token rồi quay lại.",
          why: "Sau bước này proxy có cả chứng chỉ định danh thiết bị và token định danh user (https://research.google.com/pubs/archive/43231.pdf).",
        },
        {
          t: "**Access control engine kiểm từng request** — xét user, nhóm, chứng chỉ thiết bị và trust level của cả hai.",
          why: "Trust level suy ra động từ nhiều nguồn: thiết bị thiếu bản vá OS có thể bị hạ mức. Rule có thể khác nhau trong cùng app, ví dụ xem bug dễ hơn sửa bug (https://research.google.com/pubs/archive/43231.pdf).",
        },
        {
          t: "**Chuyển tới back-end** — qua kiểm tra thì proxy mới forward request tới ứng dụng.",
          why: "Proxy còn lo mã hoá tới client, load balancing, health check và chống DoS cho mọi app (https://research.google.com/pubs/archive/43231.pdf).",
        },
      ],
    },
    {
      title: "Ba cách triển khai theo NIST",
      table: {
        head: ["Cách", "Cơ chế", "NIST lưu ý"],
        rows: [
          {
            cells: ["Enhanced identity governance", "Policy theo danh tính và thuộc tính; thiết bị chỉ điều chỉnh mức tin.", "Hợp với SaaS không cho đặt thành phần zero trust riêng."],
            why: "Mạng mở cho mọi thiết bị nên kẻ xấu vẫn dò mạng hoặc tấn công DoS được; tổ chức vẫn phải giám sát (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Micro-segmentation", "Gateway, NGFW hoặc agent trên host làm PEP trước từng nhóm tài nguyên.", "Gateway phải được quản lý và cấu hình lại nhanh khi có mối đe doạ."],
            why: "Dùng gateway kém linh hoạt hay firewall stateless cho việc này thì chi phí quản trị cao, khó thích ứng; NIST gọi đó là lựa chọn rất kém (https://doi.org/10.6028/NIST.SP.800-207).",
          },
          {
            cells: ["Software defined perimeter", "PA làm network controller, dựng overlay network theo quyết định của PE.", "Ở tầng 7 thường là agent trên client cùng gateway trước tài nguyên."],
            why: "Agent và gateway cùng làm một PEP do PA cấu hình, lập kênh an toàn giữa client và tài nguyên (https://doi.org/10.6028/NIST.SP.800-207).",
          },
        ],
      },
    },
    {
      title: "Cần biết khi chuyển đổi",
      points: [
        {
          t: "**Đo trước khi chặn**: phân tích traffic và chạy chế độ chỉ ghi log để tìm workflow còn phụ thuộc mạng cũ.",
          why: "Google dựng traffic analysis pipeline từ netflow so với ACL của mạng không đặc quyền, và cài traffic monitor có chế độ log rồi enforcement trên máy người dùng. Thiết bị chạy enforcement ổn 30 ngày mới được chuyển mạng (https://research.google.com/pubs/archive/43231.pdf).",
        },
        {
          t: "**Thu hẹp VPN dần**: chỉ giữ VPN cho người có nhu cầu đã chứng minh, gỡ quyền của người không dùng.",
          why: "Khi app chuyển dần sang access proxy, Google theo dõi ai dùng VPN và khuyến khích người có đủ workflow qua proxy bỏ VPN (https://research.google.com/pubs/archive/43231.pdf).",
        },
        {
          t: "**Workload cũng cần danh tính**: service gọi service phải chứng minh mình là ai, không dựa vào IP nội bộ.",
          why: "Tenet 1 của NIST coi mọi dịch vụ là tài nguyên và client identity có thể là service identity (https://doi.org/10.6028/NIST.SP.800-207). Xem Service-to-Service Authentication cho mTLS và SPIFFE.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi zero trust: nói bỏ niềm tin theo vị trí mạng, kể PE, PA, PEP, rồi lấy BeyondCorp làm ví dụ access proxy.",
  ],
  cards: [
    ["Zero trust có nghĩa là bỏ firewall không?", "Không nhất thiết. Firewall, gateway vẫn có thể làm PEP, nhưng ở trong mạng không còn đủ để được cấp quyền."],
    ["Implicit trust zone là gì và zero trust làm gì với nó?", "Vùng sau điểm kiểm cuối, nơi mọi thứ được tin ngầm. Zero trust đẩy điểm kiểm sát tài nguyên để vùng này nhỏ nhất."],
    ["Trong BeyondCorp, chứng chỉ thiết bị có đủ để vào app không?", "Không. Nó chỉ định danh thiết bị; access control engine còn xét user, nhóm và trust level."],
  ],
});
