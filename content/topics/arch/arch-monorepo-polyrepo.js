BK.topic({
  id: "arch-monorepo-polyrepo",
  track: "arch",
  section: "arch-main",
  title: "Monorepo hay Polyrepo?",
  goal: "Chọn monorepo hay polyrepo và quản lý dependency nội bộ giữa các package",
  needs: ["modular-monolith", "dependency-management"],
  tldr: {
    t: "**Monorepo**: nhiều project chung một repo, package nội bộ trỏ thẳng source. **Polyrepo**: thư viện nội bộ phát hành có version. Cốt lõi là **One-Version**: mỗi dependency một phiên bản.",
    why: "Sách Software Engineering at Google viết điều quan trọng không phải có dùng monorepo hay không, mà là theo One-Version sát nhất có thể. Tổ chức không có monorepo được khuyên tìm cách khác để có cùng chức năng (https://abseil.io/resources/swe-book/html/ch16.html).",
  },
  story: {
    problem: "Thư viện `auth` nội bộ có ba bản đang chạy ở mười repo; vá lỗ hổng phải mở mười PR và chờ từng team.",
    idea: "Hoặc để mọi project dùng thẳng source mới nhất trong một repo, hoặc phát hành version rõ ràng và có lịch nâng.",
    tradeoff: "Monorepo cần tooling build và quyền truy cập riêng; polyrepo đẩy chi phí sang quản lý version và diamond dependency.",
  },
  diagrams: [
    {
      src: "content/svg/arch-monorepo-polyrepo-compare.svg",
      caption: "Cùng một thay đổi thư viện auth: monorepo sửa mọi chỗ gọi trong một PR, polyrepo phát hành version và để nhiều bản cùng chạy.",
      source: "https://abseil.io/resources/swe-book/html/ch16.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "Monorepo", "Polyrepo"],
    rows: [
      {
        cells: ["Dependency nội bộ", "Trỏ thẳng source trong repo.", "Kéo bản đã phát hành từ registry."],
        why: "Monorepo không có bước publish nội bộ nên không phải chọn version. Polyrepo cần registry (npm, PyPI riêng) và semver cho mỗi thư viện.",
      },
      {
        cells: ["Đổi API dùng chung", "Một PR sửa API và mọi chỗ gọi.", "Phát hành bản mới, rồi từng repo tự nâng."],
        why: "Trong một repo, CI chạy test của mọi chỗ gọi trước khi merge. Polyrepo thì người phát hành không thấy chỗ gọi, lỗi chỉ lộ khi repo kia nâng version.",
      },
      {
        cells: ["Số phiên bản đang chạy", "Một, theo One-Version.", "Nhiều, mỗi repo một bản."],
        why: "Nhiều bản cùng tồn tại dẫn tới diamond dependency: hai thư viện cần hai bản không tương thích của cùng một package (https://abseil.io/resources/swe-book/html/ch21.html).",
      },
      {
        cells: ["CI", "Phải build và test theo phần bị ảnh hưởng.", "Mỗi repo tự build, nhỏ và nhanh."],
        why: "Build lại cả monorepo mỗi PR không chịu nổi khi repo lớn, nên cần công cụ biết đồ thị phụ thuộc như Bazel, Nx, Turborepo.",
      },
      {
        cells: ["Quyền truy cập", "Khó chặn đọc theo thư mục.", "Cấp quyền theo repo."],
        why: "Google ghi monorepo hợp nhất khi mọi project cùng yêu cầu; tổ chức càng lớn càng khó có chung yêu cầu pháp lý, bảo mật, riêng tư (https://abseil.io/resources/swe-book/html/ch16.html).",
      },
      {
        cells: ["Kích thước git", "Clone lớn, cần sparse checkout khi repo rất to.", "Mỗi repo nhỏ."],
        why: "Sách của Google cảnh báo nếu clone tốn hàng giờ thì developer sẽ né repo (https://abseil.io/resources/swe-book/html/ch16.html).",
      },
    ],
  },
  sections: [
    {
      title: "Dependency nội bộ trong monorepo",
      table: {
        head: ["Công cụ", "Khai báo", "Hành vi"],
        rows: [
          {
            cells: ["pnpm workspace", "`pnpm-workspace.yaml` ở gốc; dependency ghi `workspace:*`.", "Chỉ lấy package trong workspace, không có thì lỗi."],
            why: "pnpm từ chối resolve sang registry khi dùng `workspace:`. Lúc publish, `workspace:*` được thay bằng version thật, ví dụ `1.5.0`, và `workspace:^` thành `^1.5.0` (https://pnpm.io/workspaces).",
          },
          {
            cells: ["uv workspace (Python)", "Bảng `[tool.uv.workspace]` với `members`; dependency ghi `workspace = true`.", "Một lockfile chung cho mọi member."],
            why: "Member cài dạng editable. uv ép một `requires-python` chung là giao của mọi member. Member cần dependency xung đột hoặc venv riêng thì dùng path dependency thay cho workspace (https://docs.astral.sh/uv/concepts/projects/workspaces/).",
          },
          {
            cells: ["Bazel", "Mỗi target khai `deps` trong file `BUILD`.", "`rdeps(u, x)` tìm target phụ thuộc `x` trong phạm vi `u`."],
            why: "File `BUILD` phải khai đủ mọi dependency trực tiếp của từng rule (https://bazel.build/concepts/dependencies). CI dùng `rdeps` để chỉ build target bị ảnh hưởng (https://bazel.build/query/guide).",
          },
        ],
      },
    },
    {
      title: "Dependency nội bộ trong polyrepo",
      points: [
        {
          t: "**Phát hành theo semver**: thư viện nội bộ tăng MAJOR khi phá tương thích API.",
          why: "Số version là lời hứa để repo khác chọn range an toàn (https://semver.org/). Google gọi semver là ước lượng nén mất thông tin: người viết đoán sai thì range vẫn cho bản hỏng đi qua (https://abseil.io/resources/swe-book/html/ch21.html).",
        },
        {
          t: "**Đặt lịch nâng version** bằng bot và chốt bằng lockfile, không để repo kẹt ở bản cũ.",
          why: "Cách chốt và bot cập nhật giống như với thư viện ngoài. Xem Dependency Management.",
        },
        {
          t: "**Live at Head** là đích Google nhắm tới: mọi bên luôn dùng bản mới nhất.",
          why: "Người đổi thư viện phải test thay đổi với các bên phụ thuộc trước khi commit. Đây là bản dependency của trunk-based development (https://abseil.io/resources/swe-book/html/ch21.html).",
        },
      ],
    },
    {
      title: "Giữ monorepo chạy được",
      points: [
        {
          t: "**Chỉ build phần bị ảnh hưởng** bởi diff, không build cả repo mỗi PR.",
          why: "Nx so diff với nhánh base; từ Nx 24 nó chọn task theo input bị chạm, Nx 23 trở về trước chọn theo project và các project phụ thuộc (https://nx.dev/docs/features/ci-features/affected).",
        },
        {
          t: "**CODEOWNERS** gán team review cho từng thư mục, tự được mời khi PR chạm code của họ.",
          why: "Bật “Require review from Code Owners” trong branch protection để bắt buộc owner duyệt. Xem Code ownership & CODEOWNERS.",
        },
        {
          t: "**Sparse checkout** chỉ lấy thư mục cần làm khi repo quá lớn.",
          why: "`git sparse-checkout set <dir>` thu working tree về một phần các file; cone mode là mặc định và lệnh vẫn ghi là experimental (https://git-scm.com/docs/git-sparse-checkout).",
        },
        {
          t: "**Ranh giới vẫn cần cưỡng chế**: chung repo không có nghĩa được import lẫn nhau, nên cần luật ranh giới chạy trong CI.",
          why: "Monorepo làm import chéo dễ hơn, nên package này dễ dùng phần internal của package kia. Xem Modular monolith: giữ ranh giới module.",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn: monorepo khác monolith; một repo vẫn deploy nhiều service độc lập được.",
    {
      t: "Trả lời bằng cái giá phải trả: monorepo trả bằng tooling CI, polyrepo trả bằng quản lý version.",
      why: "Google khuyên ưu tiên vấn đề source control hơn vấn đề dependency management, vì cái trước dễ suy luận và rẻ hơn (https://abseil.io/resources/swe-book/html/ch21.html).",
    },
  ],
  cards: [
    [
      "One-Version Rule là gì?",
      "Mỗi dependency chỉ có một phiên bản trong tổ chức, nên developer không bao giờ phải chọn version nào để phụ thuộc.",
    ],
    [
      "Diamond dependency là gì?",
      "Hai thư viện cùng cần một package nhưng ở hai phiên bản không tương thích, nên không chọn được bản nào chạy đúng cho cả hai.",
    ],
    [
      "`workspace:*` của pnpm thành gì khi publish?",
      "Thành version thật của package trong workspace, ví dụ `1.5.0`; `workspace:^` thành `^1.5.0`.",
    ],
  ],
});
