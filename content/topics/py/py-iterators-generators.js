// Ví dụ code: một dòng chạy được, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
BK.topic({
  id: "py-iterators-generators",
  track: "py",
  section: "py-core",
  title: "Iterators & Generators",
  goal: "Xử lý dữ liệu lớn từng phần bằng generator và tránh bẫy iterator chỉ duyệt được một lần",
  needs: ["py-data-model"],
  tldr: {
    t: "`iter()` cho ra **iterator**, chỉ duyệt **một lần**. Generator: hàm có `yield`, dừng tại chỗ, giữ biến local. Sinh dần nên xử lý được dữ liệu lớn hơn RAM.",
    why: "Iterator \"is good for one pass\"; duyệt lại thì như container rỗng (https://docs.python.org/3/glossary.html). Generator khỏi tự quản lý trạng thái bằng class (https://peps.python.org/pep-0255/).",
  },
  story: {
    problem: "Job đọc file log 50 GB bằng `f.readlines()`, lên server thì bị OOM killer giết.",
    idea: "Duyệt file từng dòng và nối các bước thành pipeline generator, RAM chỉ chứa vài dòng.",
    tradeoff: "Generator chỉ duyệt một lần, không `len()`, không index, lỗi chỉ lộ khi tiêu thụ.",
  },
  diagrams: [
    {
      src: "content/svg/py-iterators-generators-lifecycle.svg",
      caption: "Vòng đời generator `gen()`: gọi hàm chỉ tạo object (GEN_CREATED), mỗi `next()` chạy tới `yield` kế tiếp rồi dừng (GEN_SUSPENDED), hết thân thì ném `StopIteration` (GEN_CLOSED).",
      source: "https://docs.python.org/3/library/inspect.html#inspect.getgeneratorstate",
    },
  ],
  table: {
    head: ["Khái niệm", "Ví dụ chạy được", "Kết quả"],
    rows: [
      {
        cells: ["Iterator dùng một lần", "`it = iter([1, 2, 3]); print(next(it), list(it), list(it))`", "`1 [2, 3] []`"],
        why: "List tạo iterator mới mỗi lần `for`; iterator thì `__iter__` trả chính nó (https://docs.python.org/3/glossary.html). Hàm duyệt hai lần sẽ sai im lặng với generator.",
      },
      {
        cells: ["Generator expression cạn sau một lần", "`g = (x * x for x in range(3)); print(sum(g), sum(g))`", "`5 0`, không ném lỗi"],
      },
      {
        cells: ["Lazy: thân hàm chưa chạy khi gọi", "`gen()` có `print(\"start\"); yield 1; print(\"mid\"); yield 2`: `g = gen()` không in gì, `next(g)` in `start`, trả 1", "`next` thứ ba ném `StopIteration`"],
        why: "Gọi hàm chỉ tạo generator object (https://peps.python.org/pep-0255/). Kiểm tham số trong generator chỉ báo lỗi lúc bắt đầu duyệt.",
      },
      {
        cells: ["Bộ nhớ: list vs generator", "`sys.getsizeof([x for x in range(1_000_000)])` → khoảng 8,4 MB; `sys.getsizeof((x for x in range(1_000_000)))` → 200 byte", "Generator chỉ giữ trạng thái vòng lặp"],
        why: "Đo trên CPython 3.14 64-bit; `getsizeof` của list chưa tính các int bên trong.",
      },
      {
        cells: ["`yield from` ủy quyền cho generator con", "`inner()` yield 1, 2 rồi `return \"done\"`; `outer()`: `r = yield from inner(); yield r`; `list(outer())` → `[1, 2, 'done']`", "`return` của con thành giá trị `yield from`"],
        why: "`yield from` chuyển cả `next`, `send`, `throw` xuống generator con, và `return` của con thành giá trị của biểu thức `yield from`. Nhờ vậy generator cha ghép nhiều generator con mà không cần vòng `for` tự viết (https://peps.python.org/pep-0380/).",
      },
      {
        cells: ["Generator expression đọc biến ngoài lúc chạy", "`x = 5; ge = (x + i for i in range(2)); x = 100; print(list(ge))`", "`[100, 101]`"],
        why: "Chỉ iterable của `for` đầu tiên tính ngay, còn lại tính lazy (https://docs.python.org/3/reference/expressions.html).",
      },
    ],
  },
  points: [
    {
      t: "**`__iter__` viết bằng generator** thì object duyệt lại được nhiều lần.",
      why: "`def __iter__(self): yield from range(self.n, 0, -1)` cho `list(c), list(c)` → `[3, 2, 1] [3, 2, 1]`. Mỗi lần `for` gọi `__iter__` tạo generator mới. Class tự làm iterator (`__iter__` trả `self`) thì lần hai rỗng.",
    },
    {
      t: "**`in` trên generator tiêu thụ nó**: phần đã duyệt mất, nên sau `2 in ge` thì `list(ge)` → `[]`.",
      why: "`in` duyệt từng phần tử cho tới khi gặp giá trị, nên phần đã duyệt không quay lại được (https://docs.python.org/3/reference/datamodel.html).",
    },
    {
      t: "**`raise StopIteration` trong generator thành `RuntimeError`** — kết thúc generator bằng `return`.",
      why: "Trước đây nó âm thầm dừng vòng lặp ngoài, che bug. PEP 479 bật cho mọi code từ 3.7 (https://peps.python.org/pep-0479/).",
    },
    {
      t: "**Dọn dẹp trong generator** — `finally` quanh `yield` chạy khi chạy hết, khi `close()`, hoặc khi bị GC.",
      why: "`close()` ném `GeneratorExit` vào điểm dừng (https://peps.python.org/pep-0342/). Không ai gọi `close()` thì giờ dọn không chắc; file, connection nên dùng `with`. Bản async dùng `aclosing()`: xem Async Iterators & Async Generators.",
    },
    "**`send()` đẩy giá trị vào** — `x = yield total`, phải `next()` một lần trước; `a.send(5), a.send(3)` → `5 8`. Đây là nền lịch sử của `asyncio` (https://peps.python.org/pep-0342/).",
  ],
  sections: [
    {
      title: "Một generator chạy từng nhịp",
      intro: "Bốn bước theo đúng số trong hình, với `gen()` gồm `print(\"start\"); yield 1; print(\"mid\"); yield 2`.",
      flow: true,
      points: [
        {
          t: "**`g = gen()` chỉ tạo object** — thân hàm chưa chạy dòng nào.",
          why: "Gọi hàm có `yield` trả generator object (https://peps.python.org/pep-0255/). `inspect.getgeneratorstate(g)` lúc này là `GEN_CREATED`, nên lỗi kiểm tham số trong thân chỉ lộ khi bắt đầu duyệt.",
        },
        {
          t: "**`next(g)` chạy tới `yield 1`** — in `start`, trả 1 rồi dừng.",
          why: "Generator dừng ngay tại `yield`, giữ biến local và vị trí dòng; trạng thái thành `GEN_SUSPENDED` (https://docs.python.org/3/library/inspect.html#inspect.getgeneratorstate). Vì dừng sau mỗi phần tử nên RAM chỉ chứa trạng thái vòng lặp.",
        },
        {
          t: "**`next(g)` chạy tiếp từ sau `yield`** — in `mid`, trả 2.",
          why: "Không chạy lại từ đầu vì frame đã được giữ; đây là chỗ generator khác hàm thường (https://peps.python.org/pep-0255/).",
        },
        {
          t: "**Hết thân thì ném `StopIteration`** — trạng thái thành `GEN_CLOSED`.",
          why: "Vòng `for` bắt `StopIteration` để dừng. Generator đã đóng không chạy lại được, nên duyệt lần hai ra rỗng; muốn kết thúc sớm thì `return`, đừng `raise StopIteration` (https://peps.python.org/pep-0479/).",
        },
      ],
    },
    {
      title: "itertools và built-in lazy hay dùng",
      table: {
        head: ["Hàm", "Ví dụ chạy được", "Dùng khi"],
        rows: [
          ["`itertools.islice`", "`list(islice(count(10), 3))` → `[10, 11, 12]`", "Lấy N phần tử đầu, cấm index âm"],
          {
            cells: ["`itertools.batched` (3.12+)", "`list(batched(range(7), 3))` → `[(0, 1, 2), (3, 4, 5), (6,)]`", "Gom lô để insert DB, gọi API"],
            why: "`strict=True` (3.13) ném `ValueError` khi lô cuối thiếu (https://docs.python.org/3/library/itertools.html).",
          },
          ["`itertools.pairwise` (3.10+)", "`list(pairwise([1, 2, 4]))` → `[(1, 2), (2, 4)]`", "So phần tử kề nhau"],
          {
            cells: ["`itertools.groupby`", "`[(k, list(g)) for k, g in groupby(\"aabbba\")]` → `[('a', ['a', 'a']), ('b', ['b', 'b', 'b']), ('a', ['a'])]`", "Gom phần tử **liền nhau** cùng key"],
            why: "Giống `uniq` của Unix, không giống `GROUP BY`; sort theo key trước (https://docs.python.org/3/library/itertools.html).",
          },
          ["`itertools.chain.from_iterable`", "`list(chain.from_iterable([[1], [2, 3]]))` → `[1, 2, 3]`", "Làm phẳng một tầng"],
          {
            cells: ["`zip(..., strict=True)` (3.10+)", "`list(zip([1, 2, 3], \"ab\", strict=True))` → `ValueError: zip() argument 2 is shorter than argument 1`", "Hai dãy phải cùng độ dài"],
            why: "`zip` mặc định im lặng bỏ phần thừa (https://peps.python.org/pep-0618/).",
          },
          ["`map`, `filter`, `zip`, `enumerate`, `reversed`", "`m = map(str, [1]); print(list(m), list(m))` → `['1'] []`", "Iterator lazy, duyệt một lần"],
          ["`any`, `all` với generator", "`any(i > 1 for i in count())` → `True`", "Dừng sớm, chạy cả iterator vô hạn"],
        ],
      },
    },
  ],
  tips: [
    "Câu \"đọc file 50 GB\": `for line in f`, pipeline generator, ghi kết quả theo lô `batched`; bộ nhớ O(kích thước lô).",
    { t: "Hàm cần duyệt hai lần thì gọi `list()` ở đầu hoặc nhận `Sequence`.", why: "`itertools.tee` phải đệm dữ liệu đã duyệt nên không tiết kiệm RAM (https://docs.python.org/3/library/itertools.html)." },
  ],
  cards: [
    ["Duyệt một iterator hai lần thì sao?", "Lần hai rỗng, không lỗi: iterator đã cạn. List thì mỗi lần `for` tạo iterator mới."],
    ["Generator khác list comprehension về bộ nhớ thế nào?", "List tạo mọi phần tử ngay, O(n). Generator sinh từng phần tử khi được hỏi, O(1)."],
    ["`groupby(\"aabbba\")` cho mấy nhóm?", "Ba: `a`, `b`, `a`. Chỉ gom phần tử liền nhau; sort trước."],
  ],
});
