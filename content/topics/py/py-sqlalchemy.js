// Khối code (D13) chỉ compile bằng `python -I -m py_compile` trên CPython 3.14.6: máy viết bài không cài SQLAlchemy và
// luật đợt 3 cấm cài gói (D211, D391). API theo SQLAlchemy 2.0 (Mapped, select(), sessionmaker.begin()).
BK.topic({
  id: "py-sqlalchemy",
  track: "py",
  section: "py-backend",
  title: "SQLAlchemy: Session & Pooling",
  goal: "Gắn vòng đời Session vào request, cấu hình connection pool và tránh lazy load trong async",
  needs: ["core-db", "py-context-managers", "io-connection-pool"],
  tldr: {
    t: "**Session** là unit of work: gom thay đổi, flush thành SQL, commit trong một transaction. Mỗi request một Session. Engine giữ connection pool, mỗi process một cái.",
    why: "Session là một transaction đang mở và có trạng thái, nên không dùng chung giữa thread hay asyncio task (https://docs.sqlalchemy.org/en/20/orm/session_basics.html).",
  },
  story: {
    problem: "Nhánh lỗi quên đóng Session; vài giờ sau mọi request treo 30 giây rồi báo `QueuePool limit ... reached`.",
    idea: "Gắn vòng đời Session vào request bằng `with`, để mọi nhánh đều trả connection về pool.",
    tradeoff: "Session đóng thì object thành detached; đọc quan hệ chưa nạp sẽ lỗi.",
  },
  table: {
    head: ["Khái niệm", "Là gì", "Lưu ý"],
    rows: [
      {
        cells: ["`Engine`", "Giữ connection pool", "Tạo một lần lúc khởi động"],
        why: "`create_engine()` mặc định dùng `QueuePool` (https://docs.sqlalchemy.org/en/20/core/pooling.html). Tạo engine mỗi request là mỗi request một pool.",
      },
      {
        cells: ["`Session`", "Unit of work và identity map", "Một request, một thread hoặc task"],
        why: "Identity map: mỗi primary key một object trong Session, nên hai lần `get` cùng id trả cùng object (https://docs.sqlalchemy.org/en/20/orm/session_basics.html).",
      },
      {
        cells: ["Flush", "Gửi SQL, chưa commit", "Tự chạy trước query và commit"],
        why: "Thay đổi được flush trước khi query để query thấy dữ liệu vừa sửa (https://docs.sqlalchemy.org/en/20/orm/session_basics.html).",
      },
      {
        cells: ["Autobegin", "Transaction mở ở lần dùng đầu", "Giữ connection tới commit hoặc close"],
        why: "Session giữ connection suốt transaction; transaction dài là connection bị chiếm lâu (https://docs.sqlalchemy.org/en/20/orm/session_basics.html).",
      },
      {
        cells: ["`expire_on_commit`", "Commit xong đánh dấu object cũ", "Đọc lại thì query thêm"],
        why: "Đặt `False` khi cần đọc object sau commit, như ở tầng view (https://docs.sqlalchemy.org/en/20/orm/session_basics.html).",
      },
    ],
  },
  table2Title: "Connection pool (QueuePool)",
  table2: {
    head: ["Tham số", "Mặc định", "Ý nghĩa"],
    rows: [
      ["`pool_size`", "5", "Số connection giữ sẵn"],
      ["`max_overflow`", "10", "Mở thêm khi đông, đóng khi trả"],
      {
        cells: ["`pool_timeout`", "30 giây", "Chờ connection rồi ném lỗi"],
        why: "Số giây chờ trước khi bỏ cuộc (https://docs.sqlalchemy.org/en/20/core/pooling.html). Lỗi là `QueuePool limit of size 5 overflow 10 reached` (https://docs.sqlalchemy.org/en/20/errors.html).",
      },
      {
        cells: ["`pool_pre_ping`", "Tắt", "Kiểm connection còn sống khi lấy"],
        why: "Mặc định `False` (https://docs.sqlalchemy.org/en/20/core/engines.html). Bật thì connection chết sau khi DB restart bị thay trước khi tới tay code (https://docs.sqlalchemy.org/en/20/core/pooling.html).",
      },
      {
        cells: ["`pool_recycle`", "Tắt", "Thay connection quá số giây"],
        why: "Mặc định `-1`, không giới hạn tuổi (https://docs.sqlalchemy.org/en/20/core/engines.html). Hợp với DB tự đóng connection rảnh lâu như MySQL (https://docs.sqlalchemy.org/en/20/core/pooling.html).",
      },
    ],
  },
  points: [
    {
      t: "**Tổng connection = số process × (`pool_size` + `max_overflow`)**: 8 worker Gunicorn là tới 120 connection, so với `max_connections` của DB.",
      why: "Pool nằm trong từng process, không chia sẻ qua process. Nhiều worker thì cần pool nhỏ hơn hoặc pooler như PgBouncer.",
    },
    {
      t: "**Pool cạn** do: quá nhiều request đồng thời, Session không đóng, transaction dài, deadlock.",
      why: "Danh sách nguyên nhân trong trang lỗi của SQLAlchemy (https://docs.sqlalchemy.org/en/20/errors.html). Hay gặp nhất là Session mở ở nhánh lỗi mà không đóng.",
    },
    {
      t: "Sau `fork` (Gunicorn `--preload`, `multiprocessing`) gọi `engine.dispose(close=False)` trong process con.",
      why: "Process con có pool mới mà không đụng connection của process cha (https://docs.sqlalchemy.org/en/20/core/pooling.html).",
    },
    "Connection trả về pool bị `rollback()` để nhả lock và trạng thái transaction (https://docs.sqlalchemy.org/en/20/core/pooling.html).",
    {
      t: "**Lazy load trong async ném `MissingGreenlet`**: nạp trước bằng `selectinload`, chặn bằng `lazy=\"raise\"`, hoặc `await obj.awaitable_attrs.x`.",
      why: "Truy cập attribute chưa nạp kích hoạt một câu SQL ngầm, mà trong async I/O phải đi qua `await`. Truy cập thường không `await` được nên SQLAlchemy ném `MissingGreenlet`; nạp trước hoặc `lazy=\"raise\"` đưa lỗi lên sớm (https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html).",
    },
    "Một `AsyncSession` cho một task; không dùng chung một session trong `gather` hay `TaskGroup` (https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html).",
    {
      t: "Đọc quan hệ sau khi Session đóng: `Parent instance ... is not bound to a Session`. Nạp trước những gì cần dùng.",
      why: "Object detached không còn Session để lazy load (https://docs.sqlalchemy.org/en/20/errors.html).",
    },
  ],
  sections: [
    {
      title: "Session theo request, pool cấu hình rõ",
      code: {
        lang: "python",
        lines: [
          "from sqlalchemy import ForeignKey, create_engine, select",
          "from sqlalchemy.orm import (DeclarativeBase, Mapped, mapped_column,",
          "                            relationship, selectinload, sessionmaker)",
          "",
          "class Base(DeclarativeBase):",
          "    pass",
          "",
          "class User(Base):",
          "    __tablename__ = \"users\"",
          "    id: Mapped[int] = mapped_column(primary_key=True)",
          "    name: Mapped[str]",
          "    orders: Mapped[list[\"Order\"]] = relationship(back_populates=\"user\")",
          "",
          "class Order(Base):",
          "    __tablename__ = \"orders\"",
          "    id: Mapped[int] = mapped_column(primary_key=True)",
          "    user_id: Mapped[int] = mapped_column(ForeignKey(\"users.id\"))",
          "    user: Mapped[User] = relationship(back_populates=\"orders\")",
          "",
          ["engine = create_engine(", "Một lần mỗi process, lúc khởi động."],
          "    \"postgresql+psycopg://app@db/app\",",
          ["    pool_size=5, max_overflow=10, pool_timeout=30,", "Tối đa 15 connection mỗi process."],
          "    pool_pre_ping=True,",
          ")",
          ["SessionLocal = sessionmaker(engine)", "Factory ở module; Session tạo theo request."],
          "",
          "def create_order(user_id):",
          ["    with SessionLocal.begin() as session:", "Ra khối: commit; lỗi: rollback; luôn close."],
          "        session.add(Order(user_id=user_id))",
          "",
          "def list_users():",
          "    with SessionLocal() as session:",
          ["        stmt = select(User).options(selectinload(User.orders))", "2 query thay vì 1 + N."],
          "        users = session.scalars(stmt).all()",
          ["        return [(u.name, len(u.orders)) for u in users]", "Dùng quan hệ trước khi Session đóng."],
        ],
      },
    },
    {
      title: "AsyncSession: nạp trước, không lazy load",
      code: {
        lang: "python",
        lines: [
          "from sqlalchemy import select",
          "from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine",
          "from sqlalchemy.orm import selectinload",
          "",
          "engine = create_async_engine(\"postgresql+asyncpg://app@db/app\")",
          ["AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)", "Đọc được object sau commit mà không query ngầm."],
          "",
          "async def get_user(user_id):",
          ["    async with AsyncSessionLocal() as session:", "Mỗi task một session."],
          "        user = await session.get(User, user_id)",
          ["        # user.orders ở đây ném MissingGreenlet", "Lazy load là I/O ngầm."],
          "        stmt = (select(User).where(User.id == user_id)",
          "                .options(selectinload(User.orders)))",
          ["        return (await session.scalars(stmt)).one()", "`orders` đã nạp sẵn."],
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-sqlalchemy.svg",
      caption: "Mặc định `QueuePool` cho 5 connection trong pool và 10 connection tràn; request thứ 16 chờ `pool_timeout` 30 giây rồi bị lỗi.",
      source: "https://docs.sqlalchemy.org/en/20/core/pooling.html",
    },
  ],
  tips: [
    {
      t: "Session sống một request hoặc một đơn vị việc, tạo và đóng ở tầng ngoài.",
      why: "Hàm nghiệp vụ nhận Session làm tham số nên ranh giới transaction rõ ràng; Session sống lâu giữ connection và transaction không cần thiết.",
    },
    "Được hỏi pool hết connection biểu hiện thế nào: request chờ `pool_timeout` rồi lỗi `QueuePool limit`, trong khi DB vẫn rảnh.",
  ],
  cards: [
    ["Session nên sống bao lâu?", "Một request hoặc một đơn vị việc. Dài hơn thì giữ connection và transaction lâu, dùng chung giữa thread thì hỏng trạng thái."],
    ["Pool mặc định chịu tối đa bao nhiêu connection mỗi process?", "`pool_size` 5 + `max_overflow` 10 = 15; người thứ 16 chờ 30 giây rồi lỗi."],
    ["Lazy load trong async gây lỗi gì?", "`MissingGreenlet`: lazy load là I/O ngầm. Dùng `selectinload` hoặc `awaitable_attrs`."],
  ],
});
