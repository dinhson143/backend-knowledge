BK.topic({
  id: "code-dev-environment",
  track: "code",
  section: "code-collab",
  title: "Reproducible Dev Environment",
  goal: "Dựng môi trường dev chạy bằng một lệnh với dev container, Docker Compose và seed data",
  needs: ["dockerfile"],
  tldr: {
    t: "**Reproducible dev environment** (môi trường dev tái lập được): clone repo xong, một lệnh như `make dev` dựng đủ toolchain, dependency và dữ liệu mẫu. Mọi thứ khai báo bằng file trong repo.",
    why: "Twelve-Factor gọi đây là dev/prod parity: dev, staging và production dùng cùng loại và cùng phiên bản backing service. Khác biệt nhỏ giữa các service làm code qua test ở dev lại lỗi ở production (https://12factor.net/dev-prod-parity).",
  },
  story: {
    problem: "Người mới mất ba ngày cài Postgres, sửa phiên bản Python, xin file dữ liệu mẫu qua chat; \"máy tôi chạy được\" thành câu quen.",
    idea: "Khai báo môi trường thành file trong repo, review như code, dựng bằng một lệnh và xoá đi làm lại được.",
    tradeoff: "Container tốn RAM và thời gian build lần đầu; file môi trường không ai chạy thường xuyên cũng hỏng dần như doc.",
  },
  diagrams: [
    {
      src: "content/svg/code-dev-environment-one-command.svg",
      caption: "Năm bước từ clone tới chạy được: dev container, compose up --wait chờ Postgres healthy, seed khi volume rỗng, app đọc địa chỉ db từ biến môi trường, down -v để dựng lại.",
      source: "https://docs.docker.com/compose/how-tos/startup-order/",
    },
  ],
  table: {
    head: ["Lớp", "Khai báo bằng", "Chặn lỗi gì"],
    rows: [
      {
        cells: ["Toolchain: ngôn ngữ, CLI, extension editor", "`.devcontainer/devcontainer.json`", "Mỗi máy một phiên bản ngôn ngữ và công cụ."],
        why: "File chọn một trong ba cách: `image`, `build.dockerfile` hoặc `dockerComposeFile` kèm `service` là container editor gắn vào. `features` thêm công cụ vào container chính (https://containers.dev/implementors/json_reference/).",
      },
      {
        cells: ["Dependency: database, cache, queue", "`compose.yaml`", "Cài tay từng service, lệch phiên bản so với production."],
        why: "Twelve-Factor khuyên mọi môi trường dùng backing service cùng loại và cùng phiên bản, kể cả khi adapter trên lý thuyết che được khác biệt (https://12factor.net/dev-prod-parity). Từ đó suy ra khuyến nghị: ghim tag image theo major version đang chạy production.",
      },
      {
        cells: ["Dữ liệu mẫu", "Seed script commit trong repo", "Database rỗng, hoặc dữ liệu chép từ production."],
        why: "Seed nhỏ, giả và tất định thì ai chạy cũng được cùng một trạng thái để tái hiện bug. Dữ liệu production chứa dữ liệu cá nhân nên không đưa về máy dev (suy luận). Xem Privacy Engineering & GDPR.",
      },
      {
        cells: ["Lệnh vào", "`Makefile` hoặc script `bin/dev`", "Chuỗi lệnh dài trong README mà mỗi người gõ một kiểu."],
        why: "Lệnh vào là tài liệu chạy được: README chỉ cần ghi `make dev`. CI chạy cùng lệnh đó nên lệnh hỏng thì CI đỏ ngay (suy luận, không phải chuẩn chính thức). Xem Docs-as-Code & tài liệu sống.",
      },
    ],
  },
  sections: [
    {
      title: "Từ clone tới chạy được",
      intro: "Năm bước theo thứ tự; bước sau cần thứ bước trước dựng xong.",
      flow: true,
      points: [
        {
          t: "**Mở trong dev container** — editor build container theo `devcontainer.json`.",
          why: "Với Compose, `runServices` chọn service nào được start, mặc định là tất cả. `postCreateCommand` chạy một lần sau khi container được tạo và giao cho người dùng; `postStartCommand` chạy mỗi lần container start (https://containers.dev/implementors/json_reference/).",
        },
        {
          t: "**Dựng dependency** — `docker compose up --wait` chờ service healthy rồi mới trả về.",
          why: "Compose mặc định chỉ chờ container running, không chờ ready. Service cần healthcheck; service phụ thuộc dùng `depends_on` với `condition: service_healthy` (https://docs.docker.com/compose/how-tos/startup-order/). `--wait` chờ service running hoặc healthy (https://docs.docker.com/reference/cli/docker/compose/up/).",
        },
        {
          t: "**Nạp schema và seed** — chạy migration rồi seed, cùng con đường schema đi lên production.",
          why: "Script trong `/docker-entrypoint-initdb.d` của image Postgres chỉ chạy khi thư mục dữ liệu rỗng; script lỗi giữa chừng thì lần restart sau không chạy tiếp (https://hub.docker.com/_/postgres). Dự án có migration thì để seed là lệnh riêng chạy lại được.",
        },
        {
          t: "**Chạy app và test** — app đọc địa chỉ service từ biến môi trường, không hard-code.",
          why: "Cùng code chạy ở máy dev, CI và production chỉ khác cấu hình bên ngoài. Xem Twelve-Factor & Externalized Config.",
        },
        {
          t: "**Reset khi hỏng** — `docker compose down -v` xoá volume để dựng lại từ đầu.",
          why: "`-v` xoá named volume khai báo trong mục `volumes` và anonymous volume gắn vào container (https://docs.docker.com/reference/cli/docker/compose/down/). Reset rẻ thì không ai ngại thử lại từ trạng thái sạch.",
        },
      ],
    },
    {
      title: "Ví dụ: compose.yaml cho Postgres có seed",
      intro: "Chạy `docker compose up --wait`: db báo Healthy và bảng `users` có 2 dòng từ file seed.",
      code: {
        lang: "yaml",
        lines: [
          "services:",
          "  db:",
          ["    image: postgres:17", "Khuyến nghị: ghim cùng major version với production."],
          "    environment:",
          "      POSTGRES_USER: app",
          ["      POSTGRES_PASSWORD: dev-only", "Mật khẩu chỉ dùng ở dev, không phải secret thật."],
          "      POSTGRES_DB: app",
          "    ports:",
          ["      - \"55432:5432\"", "Cổng host lệch 5432 để không đụng Postgres cài sẵn trên máy."],
          "    volumes:",
          ["      - ./seed:/docker-entrypoint-initdb.d:ro", "`seed/001-seed.sql` tạo bảng `users` và chèn 2 dòng; chỉ chạy khi volume rỗng."],
          "      - db-data:/var/lib/postgresql/data",
          "    healthcheck:",
          ["      test: [\"CMD-SHELL\", \"pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}\"]", "`$$` để Compose không tự thay biến; shell trong container thay."],
          "      interval: 10s",
          "      retries: 5",
          "      start_period: 30s",
          "volumes:",
          "  db-data:",
        ],
      },
    },
    {
      title: "Ví dụ: Makefile làm lệnh vào",
      code: {
        lang: "makefile",
        lines: [
          [".PHONY: dev db-reset", "Phony target là tên lệnh, không phải tên file (https://www.gnu.org/software/make/manual/html_node/Phony-Targets.html)."],
          ["dev: ; docker compose up --wait", "Lệnh đặt sau `;` cùng dòng; viết dòng riêng thì phải thụt bằng tab (https://www.gnu.org/software/make/manual/html_node/Rule-Syntax.html)."],
          ["db-reset: ; docker compose down -v && docker compose up --wait", "Xoá volume rồi dựng lại, seed chạy lại từ đầu."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**SQLite hay cache trong process ở dev** thay cho Postgres, Redis của production.",
          why: "Twelve-Factor nêu đúng ví dụ SQLite ở dev, PostgreSQL ở production: khác biệt nhỏ đó làm code qua test ở dev nhưng lỗi ở production. Chạy service thật trong container giờ rẻ nên lợi thế của bản nhẹ không còn bao nhiêu (https://12factor.net/dev-prod-parity).",
        },
        {
          t: "**Sửa seed mà không thấy đổi** vì volume cũ còn dữ liệu nên init script không chạy lại.",
          why: "Image Postgres chỉ chạy script trong `/docker-entrypoint-initdb.d` khi thư mục dữ liệu còn rỗng; volume cũ đã có database nên script bị bỏ qua (https://hub.docker.com/_/postgres). Chạy `make db-reset` hoặc `docker compose down -v` trước để seed chạy lại.",
        },
        {
          t: "**Secret thật trong `compose.yaml`** bị commit cùng repo.",
          why: "File môi trường dev nằm trong git nên ai đọc được repo cũng đọc được nó. Chỉ để mật khẩu dev giả; khoá thật lấy từ secret manager. Xem Secrets & Key Management.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi onboard người mới nhanh: clone, `make dev`, chạy test xanh trong ngày đầu; mọi bước khai báo bằng file trong repo.",
  ],
  cards: [
    ["Vì sao `depends_on` thôi chưa đủ để app chờ database?", "Mặc định Compose chỉ chờ container running. Cần healthcheck và `condition: service_healthy` để chờ database nhận kết nối."],
    ["Vì sao không dùng SQLite ở dev khi production chạy Postgres?", "Khác biệt nhỏ về SQL và hành vi làm test xanh ở dev nhưng lỗi ở production; dev/prod parity đòi cùng loại và phiên bản."],
    ["Sửa file seed rồi chạy lại mà database không đổi, vì sao?", "Init script của image Postgres chỉ chạy khi thư mục dữ liệu rỗng; phải xoá volume rồi dựng lại."],
  ],
});
