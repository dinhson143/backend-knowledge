// Khối code (D13) chỉ compile bằng `python -I -m py_compile` (máy viết bài không cài Alembic, D391).
// API và lệnh theo docs Alembic latest (alembic.sqlalchemy.org/en/latest). Ranh giới: Session, pool, Mapped nằm ở
// py-sqlalchemy; expand/contract và thứ tự deploy chung nằm ở deployment-safety. Bài này là công cụ Alembic.
BK.topic({
  id: "py-alembic-migrations",
  track: "py",
  section: "py-backend",
  title: "Alembic: Schema Migration",
  goal: "Viết migration Alembic, review bản autogenerate và chạy migration an toàn khi deploy",
  needs: ["py-sqlalchemy", "deployment-safety"],
  tldr: {
    t: "Alembic lưu mỗi thay đổi schema thành một **revision** trỏ về revision trước. `--autogenerate` chỉ sinh **bản nháp phải review**. Production chạy `alembic upgrade head` một lần, trước khi đổi image.",
    why: "Docs ghi rõ autogenerate không hoàn hảo và luôn phải đọc, sửa file nó sinh ra (https://alembic.sqlalchemy.org/en/latest/autogenerate.html). Database nhớ mình đang ở revision nào qua bảng `alembic_version`, nên chạy lại `upgrade head` không áp lại migration cũ (https://alembic.sqlalchemy.org/en/latest/tutorial.html).",
  },
  story: {
    problem: "Đổi tên cột trong model, autogenerate sinh `drop_column` rồi `add_column`; deploy xong cột mới rỗng, dữ liệu cũ mất.",
    idea: "Coi file autogenerate là nháp: đọc từng lệnh `op`, sửa chỗ đoán sai, chạy thử trên bản sao trước.",
    tradeoff: "Mỗi migration tốn thời gian review và một bước deploy riêng; DDL trên bảng lớn vẫn phải tính chuyện lock.",
  },
  diagrams: [
    {
      src: "content/svg/py-alembic-migrations-deploy.svg",
      caption: "Một migration đi từ model qua file nháp, review, CI, rồi job `alembic upgrade head` chạy trước khi rolling update sang image mới.",
      source: "https://alembic.sqlalchemy.org/en/latest/tutorial.html",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì", "Cần nhớ"],
    rows: [
      {
        cells: ["`revision`, `down_revision`", "ID của file migration và ID của file đứng trước nó.", "File đầu tiên có `down_revision = None`."],
        why: "Alembic dựng thứ tự chạy bằng cách nối các `down_revision` lại thành chuỗi, không dựa vào tên file hay thời gian tạo (https://alembic.sqlalchemy.org/en/latest/tutorial.html).",
      },
      {
        cells: ["Bảng `alembic_version`", "Bảng trong database ghi revision hiện tại.", "Alembic tự tạo bảng ở lần chạy đầu."],
        why: "Mỗi lần `upgrade`, Alembic đọc bảng này để biết bắt đầu từ đâu, chạy các revision còn thiếu rồi ghi revision mới vào (https://alembic.sqlalchemy.org/en/latest/tutorial.html).",
      },
      {
        cells: ["`env.py`", "Script tạo engine, nối metadata và chạy migration.", "Nơi đặt `target_metadata` và tuỳ chọn transaction."],
        why: "Autogenerate so `target_metadata` (model) với schema đọc từ database, nên `env.py` phải import đủ mọi model; quên một module là autogenerate tưởng bảng đó cần xoá (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
      },
      {
        cells: ["`head`", "Revision mới nhất, không có file nào trỏ về nó.", "Hai head cùng lúc thì `upgrade head` từ chối chạy."],
        why: "Hai nhánh code cùng tạo revision từ một cha sẽ sinh hai head; Alembic báo `Multiple head revisions are present` thay vì đoán thứ tự (https://alembic.sqlalchemy.org/en/latest/branches.html).",
      },
      {
        cells: ["`alembic merge heads`", "Tạo file gộp có `down_revision` là tuple hai head.", "Sau khi gộp chỉ còn một head."],
        why: "File merge không đổi schema; nó chỉ nối hai nhánh để `upgrade head` có một đích duy nhất (https://alembic.sqlalchemy.org/en/latest/branches.html).",
      },
      {
        cells: ["Chế độ offline `--sql`", "In SQL ra stdout thay vì chạy vào database.", "Dùng khi DBA phải tự chạy script."],
        why: "Không có kết nối nên Alembic không đọc được `alembic_version`; muốn bắt đầu từ revision khác base thì dùng cú pháp `start:end`, chỉ có ở offline (https://alembic.sqlalchemy.org/en/latest/offline.html).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một migration",
      intro: "Sáu bước từ lúc sửa model tới lúc image mới chạy. Bốn bước đầu ở máy dev và CI, hai bước cuối ở production.",
      flow: true,
      points: [
        {
          t: "**Sửa model và sinh nháp** — chạy `alembic revision --autogenerate -m \"add display_name\"` sau khi sửa model.",
          why: "Lệnh so metadata của model với schema thật trong database rồi viết các lệnh `op.*` vào `upgrade()` và `downgrade()` của file mới (https://alembic.sqlalchemy.org/en/latest/autogenerate.html). Database dùng để so phải ở đúng head, nếu không file nháp sẽ chứa cả thay đổi cũ.",
        },
        {
          t: "**Đọc từng lệnh `op`** — sửa chỗ autogenerate đoán sai, nhất là rename bị sinh thành xoá rồi thêm.",
          why: "Autogenerate không phân biệt được đổi tên với xoá cột cũ và thêm cột mới, nên giữ nguyên file là mất dữ liệu cột cũ (https://alembic.sqlalchemy.org/en/latest/autogenerate.html). Đổi tên đúng là `op.alter_column(..., new_column_name=...)` (https://alembic.sqlalchemy.org/en/latest/ops.html).",
        },
        {
          t: "**Thêm bước dữ liệu và lock** — backfill bằng `op.execute`, đặt `lock_timeout`, index lớn dùng `CONCURRENTLY`.",
          why: "Autogenerate chỉ thấy schema, không biết dữ liệu cũ cần đổi gì. DDL cần lock bảng; PostgreSQL mặc định chờ lock vô hạn (`lock_timeout = 0`), và trong lúc chờ các truy vấn khác xếp hàng sau nó (https://www.postgresql.org/docs/current/runtime-config-client.html). Alembic chuyển tham số dạng `postgresql_*` của `op.create_index` và `op.drop_index` cho SQLAlchemy (https://alembic.sqlalchemy.org/en/latest/ops.html), và SQLAlchemy hỗ trợ `postgresql_concurrently=True` cho cả tạo lẫn xoá index (https://docs.sqlalchemy.org/en/20/dialects/postgresql.html).",
        },
        {
          t: "**CI kiểm chuỗi revision** — chặn khi có hai head, chạy `upgrade head`, `downgrade -1`, rồi `upgrade head` trên database trống.",
          why: "Hai PR merge cùng lúc dễ sinh hai head và làm hỏng deploy (https://alembic.sqlalchemy.org/en/latest/branches.html). Chạy lên rồi xuống bắt được `downgrade()` viết sai trước khi cần nó lúc sự cố.",
        },
        {
          t: "**Job migration chạy một lần** — `alembic upgrade head` chạy trong job riêng trước rollout, không chạy ở mỗi pod.",
          why: "Alembic đọc `alembic_version`, chạy các revision còn thiếu theo chuỗi rồi ghi revision mới (https://alembic.sqlalchemy.org/en/latest/tutorial.html). Suy ra từ cơ chế đó: nếu mỗi pod tự chạy migration lúc khởi động, nhiều pod có thể cùng đọc revision cũ trước khi pod nào kịp ghi revision mới. Khi đó chúng tranh nhau áp cùng một migration. Vì sao cần tách bước này, xem bài Zero-downtime Deployment.",
        },
        {
          t: "**Job xong mới rollout** — pod cũ vẫn chạy trên schema mới, nên migration lần này chỉ được thêm.",
          why: "Trong lúc rolling update, code cũ và code mới cùng đọc một schema. Xoá hay đổi tên cột mà code cũ còn dùng phải tách thành bản phát hành sau, theo expand/contract trong bài Zero-downtime Deployment.",
        },
      ],
    },
    {
      title: "Autogenerate thấy gì, bỏ sót gì",
      table: {
        head: ["Thay đổi", "Autogenerate", "Phải làm gì"],
        rows: [
          {
            cells: ["Thêm, xoá bảng hoặc cột; đổi nullable", "Phát hiện ổn định.", "Vẫn đọc lại, nhất là lệnh xoá."],
            why: "Đây là nhóm docs liệt kê là phát hiện được, cùng index, unique constraint có tên và foreign key cơ bản (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
          {
            cells: ["Đổi tên bảng hoặc cột", "Sinh thành xoá cái cũ, thêm cái mới.", "Sửa tay thành lệnh đổi tên."],
            why: "Từ góc nhìn so sánh, cột cũ biến mất và cột mới xuất hiện; Alembic không có thông tin để biết đó là cùng một cột (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
          {
            cells: ["Đổi kiểu cột", "Phát hiện thay đổi lớn, mặc định bật từ 1.12.", "Kiểm cách chuyển dữ liệu cũ."],
            why: "`compare_type` so kiểu ngoài và tham số như độ dài; nếu một phía dùng tham số mặc định thì bỏ qua phần so tham số (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
          {
            cells: ["Server default", "Chỉ khi bật `compare_server_default`.", "Không tin hoàn toàn kết quả so."],
            why: "Docs nói tuỳ chọn này không phải lúc nào cũng cho kết quả chính xác, vì database lưu default dưới dạng đã chuẩn hoá (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
          {
            cells: ["Constraint không tên, CHECK", "Bỏ sót, hoặc sinh lệnh xoá giả.", "Đặt `naming_convention` cho `MetaData`."],
            why: "Migration xoá constraint bằng tên, mà tên do database tự sinh thì không đoán được. Thay đổi biểu thức CHECK không bao giờ được phát hiện (https://alembic.sqlalchemy.org/en/latest/naming.html, https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
          {
            cells: ["Sequence, PRIMARY KEY, EXCLUDE đứng riêng", "Chưa hỗ trợ.", "Viết tay bằng `op`."],
            why: "Docs liệt kê các loại này trong mục chưa phát hiện được (https://alembic.sqlalchemy.org/en/latest/autogenerate.html).",
          },
        ],
      },
    },
    {
      title: "Migration thêm cột và index không khoá ghi",
      code: {
        lang: "python",
        lines: [
          "\"\"\"add users.display_name\"\"\"",
          "import sqlalchemy as sa",
          "from alembic import op",
          "",
          "revision = \"c3a1f0d2b7e4\"",
          ["down_revision = \"b2e9c4a7d013\"", "Trỏ về revision trước; Alembic nối chuỗi bằng trường này."],
          "",
          "def upgrade():",
          ["    op.execute(\"SET LOCAL lock_timeout = '5s'\")", "Chờ lock quá 5 giây thì lỗi, không làm nghẽn bảng."],
          ["    op.add_column(\"users\", sa.Column(\"display_name\", sa.String(100), nullable=True))", "Nullable: code cũ không ghi cột này vẫn chạy."],
          ["    with op.get_context().autocommit_block():", "CONCURRENTLY không chạy được trong transaction."],
          "        op.create_index(\"ix_users_display_name\", \"users\", [\"display_name\"],",
          "                        postgresql_concurrently=True)",
          "",
          "def downgrade():",
          "    with op.get_context().autocommit_block():",
          "        op.drop_index(\"ix_users_display_name\", table_name=\"users\",",
          ["                      postgresql_concurrently=True)", "Tham số dialect chuyển thẳng cho SQLAlchemy, sinh DROP INDEX CONCURRENTLY."],
          "    op.drop_column(\"users\", \"display_name\")",
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "`autocommit_block()` **commit luôn phần trước nó**; bật `transaction_per_migration=True` trong `env.py`.",
          why: "Docs cảnh báo transaction trước block bị commit vô điều kiện, nên khuyên mỗi migration một transaction riêng để lỗi ở file sau không kéo theo file trước (https://alembic.sqlalchemy.org/en/latest/api/runtime.html).",
        },
        {
          t: "`CREATE INDEX CONCURRENTLY` lỗi giữa chừng để lại **index INVALID**; phải xoá rồi tạo lại.",
          why: "Index lỗi không dùng cho truy vấn nhưng vẫn tốn chi phí cập nhật mỗi lần ghi; index unique lỗi vẫn ép ràng buộc unique (https://www.postgresql.org/docs/current/sql-createindex.html). Chạy lại migration sẽ gặp lỗi trùng tên index.",
        },
        {
          t: "Migration đọc dữ liệu bằng query **không chạy được ở chế độ `--sql`**.",
          why: "Offline không có kết nối database, nên chỉ các lệnh `op` sinh ra SQL tĩnh mới dùng được (https://alembic.sqlalchemy.org/en/latest/offline.html).",
        },
        {
          t: "Không import model của ứng dụng vào file migration; khai báo bảng tạm bằng `sa.table()` khi cần backfill.",
          why: "Model thay đổi theo thời gian còn file migration thì cố định; import model hiện tại làm migration cũ chạy với cột không còn tồn tại ở thời điểm đó. Docs của `op.execute` khuyên định nghĩa bảng ngay trong file migration thay vì import từ module có thể làm hỏng migration cũ, và ví dụ dùng `table()`, `column()` (https://alembic.sqlalchemy.org/en/latest/ops.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Phỏng vấn hỏi deploy đổi schema: nói autogenerate là nháp, migration chạy một job trước rollout, chỉ thêm, xoá ở bản sau.",
      why: "Ba ý đó trả lời đủ câu hỏi an toàn dữ liệu, khoá bảng và tương thích code cũ với code mới.",
    },
    {
      t: "Với bảng lớn, ghi `lock_timeout` và cách tạo index vào checklist review migration.",
      why: "Lỗi lock không lộ ra ở database dev ít dữ liệu, chỉ hiện khi gặp traffic thật.",
    },
  ],
  cards: [
    ["Vì sao `alembic upgrade head` chạy lại không áp migration hai lần?", "Database lưu revision hiện tại trong bảng `alembic_version`; Alembic chỉ chạy các revision đứng sau nó."],
    ["Đổi tên cột, autogenerate sinh gì và sửa thế nào?", "Sinh xoá cột cũ, thêm cột mới, nên mất dữ liệu. Sửa thành `op.alter_column(..., new_column_name=...)`, hoặc theo expand/contract nếu đang rolling update."],
    ["Hai PR cùng thêm migration thì sao?", "Có hai head, `upgrade head` báo lỗi. Chạy `alembic merge heads` để tạo file gộp có hai `down_revision`."],
  ],
});
