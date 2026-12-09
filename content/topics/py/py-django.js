// Khối code (D13) chỉ compile bằng `python -I -m py_compile` trên CPython 3.14.6: máy viết bài không cài Django và
// luật đợt 3 cấm cài gói (D211, D391). Các đoạn bám ví dụ trong docs Django 6.1 (docs.djangoproject.com/en/stable).
BK.topic({
  id: "py-django",
  track: "py",
  section: "py-backend",
  title: "Django ORM & Request Lifecycle",
  goal: "Sửa N+1 bằng select_related, prefetch_related và dùng transaction.atomic đúng trong Django",
  needs: ["py-wsgi-asgi", "indexing", "db-isolation-anomalies"],
  tldr: {
    t: "Request đi qua middleware từ trên xuống, response đi ngược lại. **QuerySet lười**: chỉ chạy SQL khi được duyệt. Truy cập quan hệ trong vòng lặp sinh **N+1**.",
    why: "`select_related` gộp ForeignKey bằng JOIN; `prefetch_related` chạy query riêng rồi ghép trong Python (https://docs.djangoproject.com/en/stable/ref/models/querysets/).",
  },
  story: {
    problem: "Trang danh sách 100 bài chạy 101 query: một query lấy bài, mỗi bài thêm một query lấy tác giả.",
    idea: "Báo trước cho ORM quan hệ nào sẽ dùng: `select_related(\"author\")` gộp thành một query có JOIN.",
    tradeoff: "JOIN rộng hoặc prefetch lớn tốn bộ nhớ; chỉ lấy quan hệ mà trang thật sự dùng.",
  },
  table: {
    head: ["API", "SQL sinh ra", "Dùng cho"],
    rows: [
      {
        cells: ["`select_related(\"author\")`", "Một query có JOIN", "ForeignKey, OneToOne"],
        why: "Chỉ dùng được cho quan hệ một giá trị: foreign key và one-to-one (https://docs.djangoproject.com/en/stable/ref/models/querysets/).",
      },
      {
        cells: ["`prefetch_related(\"tags\")`", "Thêm một query mỗi quan hệ", "ManyToMany, FK ngược"],
        why: "Mỗi quan hệ một lookup riêng, ghép trong Python, nên làm được việc JOIN không làm được (https://docs.djangoproject.com/en/stable/ref/models/querysets/).",
      },
      {
        cells: ["`fetch_mode(models.FETCH_PEERS)` (6.1)", "Một query cho cả lô khi truy cập", "Lỡ quên khai báo quan hệ"],
        why: "Mặc định `FETCH_ONE` lấy từng instance nên sinh N+1; `FETCH_PEERS` lấy cho mọi instance cùng QuerySet (https://docs.djangoproject.com/en/stable/topics/db/fetch-modes/).",
      },
      {
        cells: ["`fetch_mode(models.FETCH_RAISE)` (6.1)", "Không query, ném `FieldFetchBlocked`", "Chặn query ngoài ý muốn"],
        why: "Hợp cho đoạn code nhạy hiệu năng: thiếu quan hệ thì lỗi ngay thay vì chậm âm thầm (https://docs.djangoproject.com/en/stable/topics/db/fetch-modes/).",
      },
      {
        cells: ["`values()`, `only()`", "Chỉ SELECT cột cần", "Bảng rộng, chỉ đọc"],
        why: "Dùng `only()` rồi đọc field bị bỏ thì ORM chạy thêm query, thành tệ hơn (https://docs.djangoproject.com/en/stable/topics/db/optimization/).",
      },
      {
        cells: ["`iterator()`", "Đọc theo lô, không cache", "Duyệt rất nhiều dòng"],
        why: "Cache của QuerySet giữ mọi object trong bộ nhớ; `iterator()` bỏ cache đó (https://docs.djangoproject.com/en/stable/topics/db/optimization/).",
      },
    ],
  },
  table2Title: "Transaction trong Django",
  table2: {
    head: ["Cách", "Hành vi", "Lưu ý"],
    rows: [
      {
        cells: ["Mặc định", "Autocommit: mỗi query commit ngay", "Hai lệnh ghi không nguyên tử"],
        why: "Mỗi query commit ngay trừ khi có transaction đang mở (https://docs.djangoproject.com/en/stable/topics/db/transactions/).",
      },
      {
        cells: ["`transaction.atomic()`", "Khối ngoài cùng commit hoặc rollback", "Khối lồng bên trong là savepoint"],
        why: "Khối trong xong vẫn bị rollback nếu khối ngoài lỗi sau đó (https://docs.djangoproject.com/en/stable/topics/db/transactions/).",
      },
      {
        cells: ["`ATOMIC_REQUESTS = True`", "Bọc mỗi view trong một transaction", "Kém hiệu quả khi tải tăng"],
        why: "Chỉ view nằm trong transaction; middleware và render template response ở ngoài. Mỗi view mở một transaction là thêm overhead (https://docs.djangoproject.com/en/stable/topics/db/transactions/).",
      },
      {
        cells: ["`select_for_update()`", "Khoá dòng tới hết transaction", "Phải nằm trong `atomic`"],
        why: "Chạy trong autocommit là `TransactionManagementError` vì dòng không được khoá (https://docs.djangoproject.com/en/stable/ref/models/querysets/).",
      },
      {
        cells: ["`transaction.on_commit(fn)`", "Chạy `fn` sau khi commit thành công", "Rollback thì `fn` bị bỏ"],
        why: "Dùng cho background task, email, xoá cache; lỗi trong `fn` không rollback transaction (https://docs.djangoproject.com/en/stable/topics/db/transactions/).",
      },
    ],
  },
  points: [
    {
      t: "**Middleware là củ hành**: request đi theo thứ tự `MIDDLEWARE`, response đi ngược lại.",
      why: "Lớp trả response sớm thì lớp trong và view không chạy, vì response chỉ quay ra qua những lớp request đã đi qua (https://docs.djangoproject.com/en/stable/topics/http/middleware/).",
    },
    {
      t: "**Không bắt exception bên trong `atomic`**: bắt quanh khối, hoặc bọc đoạn có thể lỗi bằng `atomic` lồng.",
      why: "Lỗi DB bị nuốt trong khối làm transaction hỏng; query tiếp theo ném `TransactionManagementError` (https://docs.djangoproject.com/en/stable/topics/db/transactions/).",
    },
    "Chỉ cần đếm hay kiểm tra tồn tại thì `count()`, `exists()`; cần cả dữ liệu thì duyệt một lần và dùng lại cache (https://docs.djangoproject.com/en/stable/topics/db/optimization/).",
    {
      t: "Đo số query bằng `django.db.connection.queries`, khoá lại bằng `assertNumQueries` trong test.",
      why: "Cách đo nằm trong docs tối ưu DB (https://docs.djangoproject.com/en/stable/topics/db/optimization/). `connection.queries` chỉ ghi lại query khi `DEBUG=True` (https://docs.djangoproject.com/en/stable/faq/models/). Test đếm query bắt được N+1 quay lại khi ai đó thêm một field vào template (https://docs.djangoproject.com/en/stable/topics/testing/tools/).",
    },
    {
      t: "Async: method chạy SQL có bản `a` (`afirst`, `acreate`) và `async for`. Gọi ORM đồng bộ trong coroutine ném `SynchronousOnlyOperation`.",
      why: "Bọc code đồng bộ bằng `sync_to_async`; view async dưới WSGI vẫn chạy nhưng mất lợi thế giữ kết nối dài (https://docs.djangoproject.com/en/stable/topics/async/).",
    },
    "**Transaction chưa chạy trong async mode**: viết phần cần transaction thành một hàm đồng bộ rồi gọi bằng `sync_to_async` (https://docs.djangoproject.com/en/stable/topics/async/).",
    "Migration là file Python trong git: `makemigrations` sinh, `migrate` áp, `sqlmigrate` xem SQL trước khi chạy trên production (https://docs.djangoproject.com/en/stable/topics/migrations/).",
  ],
  sections: [
    {
      title: "N+1 và cách sửa",
      code: {
        lang: "python",
        lines: [
          "from django.db import models",
          "from django.test import TestCase",
          "",
          "class Author(models.Model):",
          "    name = models.CharField(max_length=100)",
          "",
          "class Tag(models.Model):",
          "    name = models.CharField(max_length=50)",
          "",
          "class Post(models.Model):",
          "    title = models.CharField(max_length=200)",
          ["    author = models.ForeignKey(Author, on_delete=models.CASCADE)", "Có index sẵn trên `author_id`."],
          "    tags = models.ManyToManyField(Tag)",
          "",
          "def list_bad():",
          ["    return [(p.title, p.author.name) for p in Post.objects.all()]", "1 query lấy bài + N query lấy tác giả."],
          "",
          "def list_good():",
          ["    qs = Post.objects.select_related(\"author\").prefetch_related(\"tags\")", "Chưa chạy SQL: QuerySet lười."],
          ["    return [(p.title, p.author.name, [t.name for t in p.tags.all()]) for p in qs]", "2 query: bài JOIN tác giả, rồi toàn bộ tag."],
          "",
          "class PostListTest(TestCase):",
          "    @classmethod",
          ["    def setUpTestData(cls):", "Cần dữ liệu: QuerySet rỗng thì không chạy query prefetch."],
          "        post = Post.objects.create(title=\"a\", author=Author.objects.create(name=\"An\"))",
          "        post.tags.add(Tag.objects.create(name=\"python\"))",
          "",
          "    def test_no_n_plus_one(self):",
          ["        with self.assertNumQueries(2):", "Thêm quan hệ mà quên prefetch thì test đỏ."],
          "            list_good()",
        ],
      },
    },
    {
      title: "atomic lồng nhau, khoá dòng và on_commit",
      code: {
        lang: "python",
        lines: [
          "from django.db import IntegrityError, transaction",
          "",
          "def place_order(user, sku, code):",
          ["    with transaction.atomic():", "Khối ngoài: commit hoặc rollback cả đơn."],
          ["        stock = Stock.objects.select_for_update().get(sku=sku)", "Khoá dòng tới hết khối ngoài; request khác chờ."],
          "        stock.qty -= 1",
          "        stock.save()",
          "        order = Order.objects.create(user=user, sku=sku)",
          "        try:",
          ["            with transaction.atomic():", "Savepoint: lỗi ở đây chỉ rollback phần coupon."],
          "                Redemption.objects.create(order=order, code=code)",
          ["        except IntegrityError:", "Bắt quanh khối lồng, không bắt bên trong khối."],
          "            order.note = \"coupon đã dùng\"",
          "            order.save()",
          ["        transaction.on_commit(lambda: send_receipt.delay(order.pk))", "Task chỉ được gửi khi đơn đã commit; truyền id, không truyền object."],
          "    return order",
        ],
      },
    },
    {
      title: "Middleware đo thời gian request",
      code: {
        lang: "python",
        lines: [
          "import logging",
          "import time",
          "",
          "log = logging.getLogger(__name__)",
          "",
          ["def timing_middleware(get_response):", "Gọi một lần khi server khởi động."],
          "    def middleware(request):",
          "        start = time.perf_counter()",
          ["        response = get_response(request)", "Middleware kế tiếp, hoặc view nếu là lớp cuối."],
          "        ms = (time.perf_counter() - start) * 1000",
          "        log.info(\"%s %s %.1f ms\", request.method, request.path, ms)",
          "        return response",
          "    return middleware",
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-django.svg",
      caption: "Request đi xuống các middleware theo `MIDDLEWARE` rồi tới view, response đi ngược lại; lớp trả response sớm thì các lớp trong và view không chạy.",
      source: "https://docs.djangoproject.com/en/stable/topics/http/middleware/",
    },
  ],
  tips: [
    "Được hỏi trang chạy 101 query: nói N+1, đo bằng `assertNumQueries`, sửa bằng `select_related` cho FK và `prefetch_related` cho many-to-many.",
  ],
  cards: [
    ["`select_related` khác `prefetch_related`?", "`select_related` JOIN trong một query, chỉ cho FK và one-to-one. `prefetch_related` chạy query riêng, ghép trong Python, cho many-to-many và FK ngược."],
    ["`atomic` lồng nhau hoạt động ra sao?", "Khối trong là savepoint, lỗi chỉ rollback về đó. Khối ngoài cùng mới commit; ngoài lỗi thì mất cả phần khối trong."],
    ["Vì sao gửi Celery task trong `on_commit`?", "Gửi trước commit thì worker có thể đọc DB khi dòng chưa tồn tại, hoặc transaction rollback mà task vẫn chạy."],
  ],
});
