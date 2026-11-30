BK.topic({
  id: "code-testing-fundamentals",
  track: "code",
  section: "code-testing",
  title: "Kiểm thử căn bản",
  goal: "Chọn unit, integration, e2e và mock, stub, fake đúng chỗ",
  tldr: {
    t: "**Test pyramid**: nhiều unit test, ít integration, rất ít e2e. Test **hành vi quan sát được**. Thay phụ thuộc chậm theo thứ tự: đồ thật, **fake**, stub, mock.",
    why: "Test càng rộng càng chậm và dễ flaky (https://martinfowler.com/articles/practical-test-pyramid.html). Google ước 80% unit, 15% integration, 5% e2e (https://abseil.io/resources/swe-book/html/ch11.html).",
  },
  story: {
    problem: "Team chỉ có e2e 40 phút, hay đỏ vì timeout; dev bấm chạy lại nên bug thật lọt qua.",
    idea: "Đẩy logic xuống unit test chạy trong vài giây; integration kiểm chỗ nối thật; e2e chỉ giữ luồng sống còn.",
    tradeoff: "Nhiều mock thì test xanh mà hệ thống thật vẫn hỏng, nên cần integration test ở chỗ nối.",
  },
  table: {
    head: ["Loại test", "Kiểm tra gì", "Tốc độ / độ ổn định", "Ví dụ"],
    rows: [
      {
        cells: ["Unit", "Một hàm/class, phụ thuộc thay bằng double", "Mili giây; ổn định nếu không I/O", "`calculate_tax(order)`"],
        why: "Small test của Google: một process, không sleep, không I/O, nên gần như không flaky.",
      },
      {
        cells: ["Integration", "Code + một thành phần thật: DB, queue", "Giây; phụ thuộc môi trường", "Repository chạy SQL thật trong container"],
        why: "Bắt lỗi mà double không thấy: SQL sai, mapping cột sai, thiếu migration.",
      },
      {
        cells: ["End-to-end", "Cả hệ thống từ góc người dùng", "Phút; dễ flaky nhất", "Đăng nhập → giỏ → thanh toán"],
        why: "Duy nhất loại này chứng minh các phần ghép lại chạy được. Google: flake khoảng 0,15%, gần 1% thì test mất giá trị.",
      },
    ],
  },
  table2Title: "Test double: năm loại",
  table2: {
    head: ["Loại", "Là gì", "Dùng khi"],
    rows: [
      { cells: ["Dummy", "Truyền vào nhưng không bao giờ dùng", "Lấp tham số bắt buộc"], why: "Định nghĩa của Gerard Meszaros (https://martinfowler.com/bliki/TestDouble.html)." },
      { cells: ["Fake", "Chạy được nhưng đi đường tắt", "`InMemoryUserRepository` dùng `dict`"], why: "Fake giống đồ thật nên không vỡ khi đổi cách gọi. Google ưu tiên fake nhất (https://abseil.io/resources/swe-book/html/ch13.html)." },
      { cells: ["Stub", "Trả câu trả lời đóng sẵn", "Đẩy vào nhánh: API trả 503"], why: "Lạm dụng stub làm test khó đọc và giòn." },
      ["Spy", "Stub có ghi lại lời gọi", "Đếm số email đã gửi"],
      { cells: ["Mock", "Mang sẵn kỳ vọng về lời gọi", "Khi lời gọi chính là hành vi"], why: "Interaction testing buộc test vào cài đặt; Google xếp nó cuối." },
    ],
  },
  points: [
    {
      t: "**Test hành vi, không test cài đặt**: assert trên giá trị trả về và state; không test private method.",
      why: "Test như vậy sống qua refactor, nên chỉ đỏ khi hành vi thật sự đổi.",
    },
    "**Arrange–Act–Assert**, một hành vi mỗi test. Tên nói kịch bản: `test_expired_coupon_is_rejected`.",
    {
      t: "**Test phải tất định**: không phụ thuộc giờ hệ thống, thứ tự chạy, random, mạng. Truyền đồng hồ vào thay vì gọi `datetime.now()`.",
      why: "Test lúc xanh lúc đỏ dạy mọi người bỏ qua màu đỏ.",
    },
    {
      t: "**Mock có `spec`**: dùng `create_autospec(...)` hoặc `patch(..., autospec=True)`, vì `Mock()` trơn chấp nhận mọi tên hàm.",
      why: "Với autospec, gọi sai chữ ký ném `TypeError` như đồ thật (https://docs.python.org/3/library/unittest.mock.html). Chi tiết `patch` xem `py-pytest`.",
    },
    "**Coverage là sàn, không phải đích**: nó chỉ đo dòng đã chạy; test không có `assert` vẫn tăng coverage.",
    "**Viết test cho bug trước khi sửa**: test đỏ chứng minh hiểu đúng nguyên nhân, giữ lại để chặn bug quay lại.",
  ],
  sections: [
    {
      title: "Ví dụ Python: fake thay vì mock",
      table: {
        head: ["Code", "Ý nghĩa"],
        rows: [
          ["`class InMemoryUsers:` dùng `dict`", "Fake cùng interface repository thật"],
          ["`users = InMemoryUsers()`", "Arrange: giữ tham chiếu để kiểm state"],
          ["`SignupService(users=users, now=lambda: FIXED_TIME)`", "Truyền phụ thuộc vào, kể cả đồng hồ"],
          ["`service.signup(\"a@x.io\")`", "Act: gọi hành vi cần kiểm"],
          ["`assert users.get(\"a@x.io\").created_at == FIXED_TIME`", "Assert state, không assert lời gọi"],
          { cells: ["`with pytest.raises(EmailAlreadyUsedError): ...`", "Đường lỗi cũng là hành vi"], why: "`pytest.raises` kiểm loại exception (https://docs.pytest.org/en/stable/how-to/assert.html)." },
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: viết xong thì liệt kê test case thường, biên, lỗi, rồi trace tay một hai cái.",
    "Vòng LLD: class nhận phụ thuộc qua constructor để thay bằng fake, chừa 10 phút viết test cho logic lõi.",
  ],
  cards: [
    ["Stub khác mock ở đâu?", "Stub trả câu đóng sẵn để vào một nhánh; mock mang kỳ vọng về lời gọi, không khớp thì fail."],
    ["Vì sao ưu tiên fake hơn mock?", "Fake hành xử như đồ thật nên test kiểm state; mock buộc test vào cài đặt."],
    ["Làm sao test hàm dùng `datetime.now()`?", "Truyền đồng hồ vào như phụ thuộc; trong test truyền hàm trả giờ cố định."],
  ],
});
