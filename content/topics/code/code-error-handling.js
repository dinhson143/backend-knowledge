BK.topic({
  id: "code-error-handling",
  track: "code",
  section: "code-clean",
  title: "Error Handling",
  goal: "Chọn exception hay error value, không nuốt lỗi và thêm ngữ cảnh",
  tldr: {
    t: "Ba luật: không nuốt lỗi, bắt hẹp ở đúng tầng biết xử lý, và thêm ngữ cảnh khi đẩy lỗi lên mà vẫn giữ lỗi gốc.",
    why: "Lỗi bị nuốt thành dữ liệu sai âm thầm (https://docs.python.org/3/tutorial/errors.html). Effective Go gọi bỏ qua error là \"terrible practice\" (https://go.dev/doc/effective_go#blank_assign).",
  },
  story: {
    problem: "`except Exception: pass` nuốt lỗi API đối tác; ba tuần sau kế toán mới thấy thiếu đơn.",
    idea: "Lỗi đầu vào trả 400, lỗi tạm thời thì retry, lỗi lập trình để nổ; biên bắt rộng một chỗ.",
    tradeoff: "Exception gọn nhưng giấu luồng; error value rõ nhưng dài dòng, nên chọn theo ngôn ngữ và nhất quán.",
  },
  diagrams: [
    {
      src: "content/svg/code-error-handling-layers.svg",
      caption: "Đăng ký với email đã có: psycopg ném UniqueViolation, repository dịch thành EmailAlreadyUsedError, service để lỗi đi qua, handler trả 409 kèm request id.",
      source: "https://www.psycopg.org/psycopg3/docs/api/errors.html",
    },
  ],
  table: {
    head: ["Cách báo lỗi", "Ngôn ngữ", "Ưu", "Nhược"],
    rows: [
      {
        cells: ["Exception", "Python, Java, C#, JavaScript", "Đường chính gọn; có stack trace", "Chữ ký không nói ném gì"],
        why: "Python theo phong cách EAFP: thử làm rồi bắt exception (https://docs.python.org/3/glossary.html#term-EAFP).",
      },
      {
        cells: ["Error value", "Go (`error`), Rust (`Result<T, E>`)", "Lỗi nằm trong chữ ký hàm", "Lặp `if err != nil` nhiều"],
        why: "Rust dùng `Result` cho lỗi khôi phục được, `panic!` cho lỗi không khôi phục được (https://doc.rust-lang.org/book/ch09-00-error-handling.html).",
      },
      {
        cells: ["Crash / panic", "Mọi ngôn ngữ (`panic`, `assert`)", "Dừng trước khi ghi dữ liệu hỏng", "Mất request đang chạy; cần restart"],
        why: "Effective Go khuyên thư viện tránh `panic`, trừ khi không thể khởi tạo.",
      },
      {
        cells: ["Mã lỗi / giá trị đặc biệt", "C (`-1`, `errno`), trả `None`", "Đơn giản, không tốn chi phí", "Dễ quên kiểm; `None` nổ ở xa"],
        why: "`None` lan đi rồi nổ thành `AttributeError` ở hàm khác, xa nguyên nhân. Xem Null, Option & Result.",
      },
    ],
  },
  points: [
    {
      t: "**Không nuốt lỗi, không `except:` trần**: xử lý, hoặc log rồi `raise`. Cần bắt rộng thì `except Exception:`.",
      why: "`except:` trần bắt cả `KeyboardInterrupt`, `SystemExit` (kế thừa `BaseException`), nên Ctrl-C không dừng được (https://docs.python.org/3/library/exceptions.html). Google style cấm `except:` trừ khi ném lại (https://google.github.io/styleguide/pyguide.html).",
    },
    {
      t: "**Bắt hẹp, `try` ngắn**: bắt `KeyError`, `TimeoutError`; trong `try` chỉ để dòng có thể ném; code còn lại vào `else`.",
      why: "PEP 8: `try` tối thiểu để không che bug ở code khác (https://peps.python.org/pep-0008/#programming-recommendations).",
    },
    {
      t: "**Thêm ngữ cảnh, giữ lỗi gốc**: `raise OrderNotFoundError(...) from e`; Go: `fmt.Errorf(\"load order %d: %w\", id, err)`.",
      why: "`from e` gán `__cause__`, không có `from` thì lỗi cũ vào `__context__`, `from None` ẩn nó. Go `%w` giữ lỗi gốc cho `errors.Is`/`errors.As` (https://go.dev/blog/go1.13-errors).",
    },
    {
      t: "**Dịch lỗi ở ranh giới tầng**: repository đổi `UniqueViolation` (SQLSTATE 23505) thành `EmailAlreadyUsedError`; handler đổi nó thành 409.",
      why: "psycopg ném `UniqueViolation` cho SQLSTATE 23505 (https://www.psycopg.org/psycopg3/docs/api/errors.html). Go: wrap bằng `%w` biến lỗi gốc thành một phần API, nên đừng wrap chi tiết như `sql.ErrNoRows` nếu không muốn giữ nó mãi (https://go.dev/blog/go1.13-errors).",
    },
    "**Cây exception riêng**: gốc `AppError(Exception)`, dưới là `NotFoundError`, `ValidationError`; nghĩa trùng thì dùng `ValueError` có sẵn.",
    {
      t: "**`assert` không phải validate**: input người dùng dùng `if ...: raise ValueError(...)`. Dọn tài nguyên bằng `with`/`finally`, không `return` trong `finally`.",
      why: "`python -O` bỏ hẳn `assert` (https://docs.python.org/3/reference/simple_stmts.html#the-assert-statement). `return` trong `finally` nuốt exception; Python 3.14 cảnh báo `SyntaxWarning` (PEP 765).",
    },
    {
      t: "**Log một lần, retry chọn lọc**: tầng cuối gọi `logger.exception(...)`; retry timeout, 503, không retry 404 hay lỗi validate.",
      why: "`logger.exception()` ghi mức ERROR kèm stack (https://docs.python.org/3/library/logging.html). Retry lỗi vĩnh viễn chỉ nhân tải; xem Timeout, Retry & Circuit Breaker.",
    },
  ],
  sections: [
    {
      title: "Một lỗi đi qua các tầng",
      intro: "Đăng ký user với email đã có: lỗi sinh ở PostgreSQL rồi đi ngược lên tới client.",
      flow: true,
      points: [
        {
          t: "**DB ném lỗi gốc** — INSERT vi phạm `UNIQUE(email)`, psycopg ném `UniqueViolation` cho SQLSTATE 23505.",
          why: "psycopg có class exception riêng cho từng SQLSTATE, nên repository bắt hẹp đúng lỗi trùng (https://www.psycopg.org/psycopg3/docs/api/errors.html). Bắt `Exception` ở đây thì timeout hay mất kết nối cũng bị báo nhầm thành email trùng.",
        },
        {
          t: "**Repository dịch lỗi** — `raise EmailAlreadyUsedError(...) from e` đổi lỗi DB thành lỗi miền, giữ lỗi gốc.",
          why: "Tầng trên chỉ thấy lỗi miền nên không phụ thuộc driver DB; không dịch thì đổi DB phải sửa cả service lẫn handler. `from e` gán `__cause__`, nên log vẫn còn SQLSTATE gốc.",
        },
        {
          t: "**Service để lỗi đi qua** — service không xử lý được email trùng nên không bắt và không log.",
          why: "Bắt ở tầng không xử lý được chỉ để log rồi ném lại sinh nhiều dòng log cho cùng một lỗi. Luật log một lần để việc ghi log cho tầng cuối.",
        },
        {
          t: "**Handler map sang HTTP** — `EmailAlreadyUsedError` thành 409 kèm mã lỗi và request id; lỗi lạ bắt rộng tại đây.",
          why: "Handler là biên nên biết giao thức; client nhận mã lỗi ổn định, còn stack trace và SQL nằm trong log, tìm lại bằng request id. Lỗi không lường trước được `logger.exception()` ghi mức ERROR kèm stack đúng một lần (https://docs.python.org/3/library/logging.html).",
        },
      ],
    },
    {
      title: "Ví dụ Python: từ nuốt lỗi tới xử lý đúng",
      table: {
        head: ["Code", "Vấn đề / cải thiện"],
        rows: [
          ["`except: return None`", "Bắt cả Ctrl-C; lỗi thành `None`"],
          ["`except KeyError: return None`", "Hẹp hơn, nhưng caller dễ quên kiểm"],
          ["`except KeyError as e: raise OrderNotFoundError(...) from e`", "Lỗi có tên, giữ gốc; map sang 404"],
          ["`except Exception: logger.exception(\"sync failed\"); raise`", "Bắt rộng ở biên, log stack một lần"],
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: nói cách xử lý input xấu (rỗng, âm, `None`) trước khi viết, rồi hỏi interviewer muốn ném lỗi hay trả giá trị.",
    "Lỗi trả client không chứa stack trace hay SQL; chi tiết vào log, client nhận mã lỗi kèm request id.",
  ],
  cards: [
    ["Vì sao `except:` trần nguy hiểm hơn `except Exception:`?", "Nó bắt cả `KeyboardInterrupt` và `SystemExit`, nên Ctrl-C và `sys.exit()` bị chặn."],
    ["`raise X from e` khác `raise X` trong `except` thế nào?", "`from e` đặt `__cause__`. Không có `from`, lỗi cũ vào `__context__`. `from None` ẩn lỗi cũ."],
    ["Vì sao không validate bằng `assert`?", "`python -O` bỏ hẳn `assert`, kiểm tra biến mất ở production. Dùng `if` + `raise ValueError`."],
  ],
});
