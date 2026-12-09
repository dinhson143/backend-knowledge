// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows).
// Ranh giới: code-error-handling so cách báo lỗi giữa các ngôn ngữ; bài này đi vào cú pháp và hành vi exception của Python.
BK.topic({
  id: "py-exceptions",
  track: "py",
  section: "py-core",
  title: "Exceptions, EAFP & ExceptionGroup",
  goal: "Bắt đúng exception, giữ nguyên nhân bằng raise from, xử lý nhiều lỗi cùng lúc bằng except*",
  needs: ["py-context-managers", "code-error-handling"],
  tldr: {
    t: "Bắt exception **cụ thể nhất** ở tầng xử lý được. Dịch lỗi bằng `raise NewError(...) from e` để giữ nguyên nhân. Nhiều task cùng lỗi ra `ExceptionGroup`, bắt bằng `except*`.",
    why: "`from e` gán `__cause__` nên traceback còn lỗi gốc (https://docs.python.org/3/library/exceptions.html). `except*` có từ 3.11 (https://peps.python.org/pep-0654/).",
  },
  story: {
    problem: "`except Exception: pass` quanh lời gọi DB nuốt cả lỗi mất kết nối, API trả 200 với dữ liệu rỗng.",
    idea: "Chỉ bắt loại lỗi xử lý được tại chỗ, còn lại để nổi lên tầng có log và trả 500.",
    tradeoff: "Cây exception riêng phải thiết kế và duy trì; bắt quá hẹp thì lỗi lạ làm crash worker.",
  },
  diagrams: [
    {
      src: "content/svg/py-exceptions-except-star.svg",
      caption: "`except Exception` chỉ bắt nhánh `Exception` của cây, còn `ExceptionGroup` từ `TaskGroup` được `except*` tách theo loại và mọi nhánh khớp đều chạy.",
      source: "https://peps.python.org/pep-0654/",
    },
  ],
  table: {
    head: ["Cú pháp", "Làm gì", "Dùng khi"],
    rows: [
      ["`except E as e:`", "Bắt `E` và lớp con", "Xử lý được lỗi đó tại chỗ"],
      { cells: ["`else:`", "Chạy khi `try` không lỗi", "Giữ khối `try` thật ngắn"], why: "Code trong `else` không bị `except` phía trên bắt nhầm (https://docs.python.org/3/tutorial/errors.html)." },
      ["`finally:`", "Luôn chạy, kể cả khi `return`", "Dọn resource không có `with`"],
      ["`raise X from e`", "Gán `X.__cause__ = e`", "Dịch lỗi tầng dưới sang lỗi domain"],
      ["`raise X from None`", "Ẩn lỗi gốc khỏi traceback", "Lỗi gốc chỉ là chi tiết cài đặt"],
      { cells: ["`except* E:`", "Tách phần `E` khỏi group", "`TaskGroup`, nhiều lỗi cùng lúc"], why: "Mỗi `except*` nhận một `ExceptionGroup` con chỉ chứa lỗi khớp; lỗi không khớp được ném tiếp (https://peps.python.org/pep-0654/)." },
    ],
  },
  points: [
    {
      t: "**EAFP hay LBYL** — Python ưu tiên EAFP: cứ làm rồi bắt lỗi. LBYL (`if os.path.exists(p)`) có race giữa lúc kiểm và lúc dùng.",
      why: "Glossary định nghĩa cả hai và nêu race của LBYL khi nhiều thread (https://docs.python.org/3/glossary.html). Từ 3.11 `try` không lỗi gần như không tốn chi phí (https://docs.python.org/3/whatsnew/3.11.html).",
    },
    {
      t: "**`except Exception` khác bare `except:`** — bare bắt cả `KeyboardInterrupt`, `SystemExit` và `asyncio.CancelledError` vì chúng kế thừa `BaseException`.",
      why: "`TaskGroup` và `asyncio.timeout()` dựa vào huỷ task; nuốt `CancelledError` làm chúng chạy sai (https://docs.python.org/3/library/asyncio-task.html).",
    },
    "**Context ngầm** — lỗi mới ném trong `except` tự gắn `__context__`. `from e` gán `__cause__`; traceback luôn in `__cause__` nếu có (https://docs.python.org/3/library/exceptions.html).",
    {
      t: "**Cây exception riêng** — `class AppError(Exception)` làm gốc, lớp con theo loại lỗi (`NotFound`, `Conflict`). Caller bắt `AppError` để map sang HTTP status.",
      why: "Tutorial khuyên đặt tên kết thúc bằng `Error` và kế thừa `Exception` (https://docs.python.org/3/tutorial/errors.html).",
    },
    {
      t: "**`return` trong `finally` nuốt exception** — từ 3.14 interpreter phát `SyntaxWarning: 'return' in a 'finally' block`.",
      why: "PEP 765 cảnh báo `return`, `break`, `continue` thoát khỏi `finally` (https://peps.python.org/pep-0765/).",
    },
    "**`e.add_note(\"...\")`** (3.11) thêm ngữ cảnh vào traceback mà không đổi loại lỗi (https://peps.python.org/pep-0678/).",
  ],
  sections: [
    {
      title: "except* tách ExceptionGroup",
      flow: true,
      points: [
        {
          t: "**Nhiều task cùng lỗi** — hai task trong một `TaskGroup` ném `ValueError` và `TimeoutError`.",
          why: "Code chạy đồng thời có thể hỏng ở nhiều chỗ cùng lúc, còn `except` thường chỉ nhận một exception. PEP 654 thêm `ExceptionGroup` và `except*` cho trường hợp này (https://peps.python.org/pep-0654/).",
        },
        {
          t: "**TaskGroup gom thành một group** — mọi lỗi nằm trong một `ExceptionGroup`, không lỗi nào bị bỏ.",
          why: "`TaskGroup` gom lỗi của các task vào `ExceptionGroup` (https://docs.python.org/3/library/asyncio-task.html). `except*` có từ 3.11.",
        },
        {
          t: "**Mỗi `except*` nhận group con** — `except* ValueError` chỉ thấy `(ValueError('a'),)` qua `eg.exceptions`.",
          why: "Mỗi `except*` nhận một `ExceptionGroup` con chỉ chứa lỗi khớp (https://peps.python.org/pep-0654/). Loại lỗi vẫn giữ nguyên, chỉ được gói lại.",
        },
        {
          t: "**Nhiều nhánh cùng chạy** — sau `except* ValueError`, nhánh `except* TimeoutError` cũng chạy, khác `except` thường.",
          why: "`except` thường dừng ở nhánh khớp đầu tiên; `except*` thử mọi nhánh với phần còn lại của group (https://peps.python.org/pep-0654/).",
        },
        {
          t: "**Phần không khớp ném tiếp** — lỗi không có nhánh `except*` nào nhận được ném ra ngoài.",
          why: "Lỗi không khớp được ném tiếp (https://peps.python.org/pep-0654/), nên `except*` không vô tình nuốt lỗi lạ như `except Exception: pass`.",
        },
      ],
    },
    {
      title: "raise from, from None, except*",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          ["class AppError(Exception): ...", "Gốc cây exception của app."],
          "class UserNotFound(AppError): ...",
          "",
          "def load_user(db, uid):",
          "    try:",
          "        return db[uid]",
          "    except KeyError as e:",
          ["        raise UserNotFound(uid) from e", "Lỗi domain, vẫn giữ `KeyError` gốc trong `__cause__`."],
          "",
          "try:",
          "    load_user({}, 42)",
          ["except AppError as e:", "Bắt theo lớp gốc, nhận được mọi lớp con."],
          ["    print(type(e).__name__, repr(e.__cause__))", "→ `UserNotFound KeyError(42)`."],
          "",
          "try:",
          "    try:",
          "        {}[\"x\"]",
          "    except KeyError:",
          ["        raise ValueError(\"bad input\") from None", "Ẩn `KeyError` khỏi traceback."],
          "except ValueError as e:",
          ["    print(e.__cause__, e.__suppress_context__)", "→ `None True`."],
          "",
          "async def fail(exc):",
          "    raise exc",
          "",
          "async def main():",
          ["    async with asyncio.TaskGroup() as tg:", "Hai task lỗi: `TaskGroup` gom cả hai vào một `ExceptionGroup`."],
          "        tg.create_task(fail(ValueError(\"a\")))",
          "        tg.create_task(fail(TimeoutError(\"b\")))",
          "",
          "try:",
          "    asyncio.run(main())",
          ["except* ValueError as eg:", "Nhận group con chỉ chứa `ValueError`."],
          ["    print(\"value:\", eg.exceptions)", "→ `value: (ValueError('a'),)`."],
          ["except* TimeoutError as eg:", "Cả hai nhánh `except*` đều chạy, khác `except` thường."],
          ["    print(\"timeout:\", eg.exceptions)", "→ `timeout: (TimeoutError('b'),)`."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"`raise from None` dùng khi nào\": khi lỗi gốc là chi tiết cài đặt, như `KeyError` của cache bên trong.",
  ],
  cards: [
    ["Bare `except:` khác `except Exception:` ở đâu?", "Bare bắt cả `BaseException`: `KeyboardInterrupt`, `SystemExit`, `CancelledError`. Gần như luôn sai."],
    ["`raise X from e` để làm gì?", "Ném lỗi mới nhưng giữ lỗi gốc trong `__cause__`, traceback in cả hai."],
    ["`except*` khác `except` thế nào?", "Bắt từng phần của `ExceptionGroup`; nhiều nhánh có thể cùng chạy, lỗi không khớp được ném tiếp."],
  ],
});
