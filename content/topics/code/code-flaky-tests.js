BK.topic({
  id: "code-flaky-tests",
  track: "code",
  section: "code-testing",
  title: "Test flaky: tìm gốc và xử lý",
  goal: "Tìm nguyên nhân test flaky, cách ly có hạn và sửa tận gốc thay vì bấm chạy lại",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "**Test flaky** đỏ xanh thất thường trên cùng một commit. Coi mỗi lần flaky là một bug: tìm state chưa được kiểm soát, **cách ly có hạn**, sửa gốc rồi đưa test về cổng merge.",
    why: "Google đo tỉ lệ flake khoảng 0,15% mà vẫn ra hàng nghìn lần flake mỗi ngày; gần 1% thì test bắt đầu mất giá trị (https://abseil.io/resources/swe-book/html/ch11.html). Khi nhóm quen bỏ qua test đỏ, họ bỏ qua luôn lần đỏ vì bug thật (https://martinfowler.com/articles/nonDeterminism.html).",
  },
  story: {
    problem: "CI đỏ ngẫu nhiên, cả nhóm quen bấm chạy lại, rồi một lần đỏ vì bug thật cũng được chạy lại cho xanh và merge.",
    idea: "Đo tỉ lệ flake từng test, cách ly test flaky có hạn, tái hiện bằng chạy lặp và xáo thứ tự, sửa gốc.",
    tradeoff: "Trong lúc cách ly, cổng merge mất phần kiểm tra của test đó nên bug ở vùng ấy có thể lọt.",
  },
  diagrams: [
    {
      src: "content/svg/code-flaky-tests-lifecycle.svg",
      caption: "Vòng đời một test flaky từ phát hiện, cách ly có hạn, tái hiện, sửa gốc tới khi về lại cổng merge, và đường tắt sai là bấm chạy lại cho xanh.",
      source: "https://martinfowler.com/articles/nonDeterminism.html",
    },
  ],
  table: {
    head: ["Nguyên nhân", "Dấu hiệu", "Cách sửa"],
    rows: [
      {
        cells: ["State dùng chung: DB, biến global, cache", "Chạy riêng xanh, chạy cả suite hoặc song song thì đỏ", "Mỗi test tự dựng state ban đầu"],
        why: "Theo pytest, test flaky nói chung là test dựa vào state hệ thống không được kiểm soát (https://docs.pytest.org/en/stable/explanation/flaky.html). Fowler chuộng dựng lại state trước mỗi test hơn là để test tự dọn sau, vì dễ tìm test gây lỗi hơn; bọc test trong transaction rồi rollback cũng được (https://martinfowler.com/articles/nonDeterminism.html).",
      },
      {
        cells: ["Chờ việc bất đồng bộ bằng `sleep`", "Đỏ khi máy CI chậm hoặc bận", "Poll điều kiện với timeout tổng lớn"],
        why: "Sleep ngắn thì đỏ giả, sleep dài thì suite chậm. Fowler khuyên không dùng sleep trơn: dùng callback nếu có, không thì poll khoảng ngắn với timeout tổng cao, đặt timeout trong hằng dùng chung (https://martinfowler.com/articles/nonDeterminism.html).",
      },
      {
        cells: ["Giờ hệ thống và số ngẫu nhiên", "Đỏ quanh nửa đêm, cuối tháng hoặc khi đổi múi giờ", "Tiêm đồng hồ giả, cố định seed"],
        why: "Bọc đồng hồ hệ thống để test thay bằng giá trị cố định; có thể thêm kiểm tra tĩnh bắt chỗ gọi đồng hồ trực tiếp (https://martinfowler.com/articles/nonDeterminism.html). Xem Kiểm thử căn bản.",
      },
      {
        cells: ["Gọi service ngoài thật", "Đỏ khi mạng hoặc sandbox bên thứ ba chập chờn", "Dùng test double, thêm contract test"],
        why: "Test double làm kết quả tất định nhưng có thể lệch khỏi service thật. Fowler đề xuất chạy contract test định kỳ, ngoài deployment pipeline, để kiểm double còn khớp (https://martinfowler.com/articles/nonDeterminism.html).",
      },
      {
        cells: ["Rò rỉ tài nguyên: connection, file, thread", "Test đỏ là test nào tình cờ chạm giới hạn", "Pool cỡ 1 ném lỗi khi cạn"],
        why: "Rò rỉ làm hỏng test chạy sau, không phải test gây rò. Pool cỡ 1 khiến test đầu tiên sau chỗ rò đỏ ngay, nên chỉ thẳng thủ phạm (https://martinfowler.com/articles/nonDeterminism.html).",
      },
      {
        cells: ["Assert quá chặt với số thực hoặc thời gian", "Lệch ở chữ số cuối hoặc vài mili giây", "So gần đúng, assert theo khoảng"],
        why: "Phép tính số thực và đo thời gian cho kết quả hơi khác giữa các máy và các lần chạy. Pytest gợi ý `pytest.approx()` cho số thực (https://docs.pytest.org/en/stable/explanation/flaky.html).",
      },
      {
        cells: ["Race trong chính code đang test", "Hiếm, khó tái hiện, có khi biến mất khi thêm log", "Sửa code, kiểm bằng stress test"],
        why: "Lúc này test đúng, code sai. Tăng sleep hay rerun chỉ giấu bug sẽ gặp lại ở production. Xem Test & debug concurrency.",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một test flaky",
      flow: true,
      points: [
        {
          t: "**Phát hiện**: chạy lại trên cùng commit, kết quả khác nhau là flaky.",
          why: "Ghi tỉ lệ flake của từng test để sửa test flaky nhiều nhất trước. Lưu bằng chứng khi đỏ: log, thứ tự chạy, seed. Pytest gợi ý chụp màn hình lúc UI test lỗi, và pytest-replay để chạy lại ở máy local chuỗi test đã đỏ trên CI (https://docs.pytest.org/en/stable/explanation/flaky.html).",
        },
        {
          t: "**Cách ly có hạn**: chuyển test khỏi cổng merge, mở ticket có người chịu trách nhiệm.",
          why: "Test trong suite cách ly hay bị quên. Fowler đề xuất giới hạn số test được cách ly hoặc thời hạn cách ly (https://martinfowler.com/articles/nonDeterminism.html). Pytest gọi `xfail(strict=False)` là cách ly tay, nguy hiểm nếu để lâu dài (https://docs.pytest.org/en/stable/explanation/flaky.html).",
        },
        {
          t: "**Tái hiện**: chạy lặp nhiều lần, xáo thứ tự test, chạy song song.",
          why: "pytest-randomly xáo thứ tự test và in seed đầu lượt chạy; `--randomly-seed=<seed>` chạy lại đúng thứ tự đó (https://github.com/pytest-dev/pytest-randomly). pytest-flakefinder chạy lặp test; pytest-xdist chạy song song làm lộ phụ thuộc thứ tự (https://docs.pytest.org/en/stable/explanation/flaky.html).",
        },
        {
          t: "**Sửa gốc**, hoặc xoá test nếu chỗ khác đã kiểm cùng hành vi.",
          why: "Pytest cũng gợi ý viết lại ở tầng thấp hơn: logic kiểm bằng unit test thì không cần trình duyệt hay mạng (https://docs.pytest.org/en/stable/explanation/flaky.html).",
        },
        {
          t: "**Đưa về cổng merge** sau khi chạy lặp nhiều lần đều xanh.",
          why: "Một lần xanh không chứng minh gì với test hỏng thất thường. Đóng ticket cách ly cùng lúc để suite cách ly không phình.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Rerun tự động thay cho sửa** — nó chỉ hoãn việc sửa nguyên nhân.",
          why: "Rerun đổi tài nguyên máy lấy thời gian kỹ sư, chấp nhận được khi tỉ lệ flake thấp (https://abseil.io/resources/swe-book/html/ch11.html). Phải ghi lại test nào vừa cần rerun, nếu không flake tích tụ mà không ai thấy.",
        },
        {
          t: "**Sửa bằng `sleep` dài hơn** làm suite chậm mà vẫn đỏ trên máy chậm hơn.",
          why: "Thời gian chờ đúng phụ thuộc tải của máy CI, không cố định được. Chờ theo điều kiện (poll, callback) thì nhanh khi việc xong sớm và vẫn đúng khi máy chậm (https://martinfowler.com/articles/nonDeterminism.html).",
        },
        {
          t: "**Dồn kiểm tra logic vào E2E** làm suite vừa chậm vừa dễ flaky.",
          why: "Test càng ở tầng cao càng dễ flaky vì phụ thuộc nhiều state hơn (https://docs.pytest.org/en/stable/explanation/flaky.html). Giữ E2E cho vài luồng chính, đẩy nhánh logic xuống unit test.",
        },
        {
          t: "**Tách suite integration khỏi cổng merge** mà không cho nó chặn release.",
          why: "Đưa integration ra khỏi cổng merge thì code phá build có thể lọt vào main, pytest nêu thẳng đánh đổi này (https://docs.pytest.org/en/stable/explanation/flaky.html). Chạy suite đó ngay sau merge và chặn release khi nó đỏ.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi về test flaky: kể quy trình phát hiện, cách ly có hạn, tái hiện, sửa gốc, kèm tỉ lệ flake theo test.",
      why: "Câu trả lời \"thêm retry\" cho thấy chưa từng giữ một suite lớn. Nhắc ngưỡng khoảng 1% của Google cho thấy bạn biết vì sao phải sửa.",
    },
  ],
  cards: [
    [
      "Vì sao không nên bật rerun tự động rồi thôi?",
      "Rerun chỉ hoãn việc sửa gốc. Nhóm quen bỏ qua lần đỏ sẽ bỏ qua cả lần đỏ vì bug thật.",
    ],
    [
      "Test chạy riêng thì xanh, chạy cả suite thì đỏ. Nghi gì trước?",
      "State dùng chung giữa các test: DB, biến global, cache. Xáo thứ tự test để tái hiện, rồi cho mỗi test tự dựng state ban đầu.",
    ],
    [
      "Cách ly test flaky có rủi ro gì?",
      "Test cách ly không chặn merge nên bug vùng đó lọt, và test hay bị quên. Giới hạn số lượng hoặc thời hạn, gắn ticket có chủ.",
    ],
  ],
});
