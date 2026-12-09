BK.topic({
  id: "code-fast-ci",
  track: "code",
  section: "code-collab",
  title: "CI nhanh: test sharding & remote cache",
  goal: "Rút ngắn CI bằng chạy test song song, chia shard, cache dependency và remote build cache",
  needs: ["code-branch-protection", "code-flaky-tests"],
  tldr: {
    t: "PR chờ CI bằng thời gian của job dài nhất. Rút ngắn bằng ba cách: **sharding** chia test ra nhiều máy, **cache** dependency giữa các lượt, **remote cache** dùng lại output đã build.",
    why: "Sharding giảm thời gian chờ chứ không giảm tổng compute: mỗi shard vẫn checkout, cài dependency và khởi động riêng. Cache và remote cache thì bỏ hẳn phần việc có input chưa đổi, nên giảm cả hai. Chọn test theo path đã có ở CI/CD an toàn (DevSecOps); build theo phần bị ảnh hưởng đã có ở Monorepo hay Polyrepo?.",
  },
  story: {
    problem: "Suite 40 phút chạy trên một runner, mỗi PR chờ gần một tiếng nên dev dồn nhiều thay đổi vào một PR lớn.",
    idea: "Chia test ra nhiều máy theo thời gian chạy, và không làm lại bước nào có input chưa đổi.",
    tradeoff: "Nhiều runner tốn compute hơn; cache sai key trả kết quả cũ, làm CI xanh đỏ khó giải thích.",
  },
  diagrams: [
    {
      src: "content/svg/code-fast-ci-sharding.svg",
      caption: "Sharding theo thời gian: JUnit XML lượt trước cho bộ chia gom test để ba shard xong gần cùng lúc, báo cáo được gộp, một job tổng if: always() làm required check; chia theo file thì một file to giữ cả suite.",
      source: "https://circleci.com/docs/guides/optimize/parallelism-faster-jobs/",
    },
  ],
  table: {
    head: ["Kỹ thuật", "Rút ngắn phần nào", "Điều kiện để đúng"],
    rows: [
      {
        cells: ["Song song trong một máy", "Chạy test, dùng hết số core của runner.", "Các test không dùng chung state."],
        why: "`pytest -n auto` của pytest-xdist mở số process bằng số core vật lý (https://pytest-xdist.readthedocs.io/en/stable/distribution.html). Jest mặc định mở số worker bằng số core trừ một (https://jestjs.io/docs/cli). Test dùng chung DB hay biến global sẽ đỏ ngẫu nhiên khi chạy song song; xem Test flaky: tìm gốc và xử lý.",
      },
      {
        cells: ["Test sharding", "Thời gian chờ suite, chia ra N máy.", "Các shard có thời gian chạy gần bằng nhau."],
        why: "Jest và Playwright cùng nhận `--shard=i/N`, chỉ số bắt đầu từ 1 (https://jestjs.io/docs/cli, https://playwright.dev/docs/test-sharding). Suite xong khi shard chậm nhất xong, nên shard lệch thì thêm máy cũng không nhanh hơn.",
      },
      {
        cells: ["Cache dependency", "Thời gian tải và cài package.", "Key chứa hash của lockfile."],
        why: "`actions/cache` tìm key khớp đúng, rồi khớp tiền tố của key, rồi thử từng `restore-keys` theo thứ tự và lấy bản mới nhất. Mặc định mỗi repo có 10 GB cache; entry không ai đọc quá 7 ngày bị xoá (https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching).",
      },
      {
        cells: ["Layer cache của Docker", "Build image trên runner mới mỗi lần.", "Đẩy cache ra ngoài runner bằng `--cache-to`."],
        why: "`mode=min` (mặc định) chỉ cache layer nằm trong image cuối; `mode=max` cache cả layer của stage trung gian, dễ hit hơn nhưng lớn hơn (https://docs.docker.com/build/cache/backends/). Cách viết Dockerfile để cache hit: xem Dockerfile & Build Cache.",
      },
      {
        cells: ["Remote build cache", "Build và test có input chưa đổi, dùng chung giữa máy và lượt chạy.", "Build hermetic: output chỉ phụ thuộc input khai báo."],
        why: "Remote cache của Bazel gồm action cache (hash action ánh xạ sang kết quả) và CAS chứa file output, kèm stdout và stderr (https://bazel.build/remote/caching). Turborepo có remote cache tương tự cho task của monorepo (https://turborepo.dev/docs/core-concepts/remote-caching).",
      },
    ],
  },
  sections: [
    {
      title: "Sharding theo thời gian chạy",
      intro: "Năm bước từ dữ liệu thời gian tới một check xanh; bước sau dùng kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Ghi thời gian từng test** — xuất báo cáo JUnit XML có thời gian mỗi testcase ở mọi lượt chạy.",
          why: "CircleCI đọc thuộc tính `time` của thẻ `<testcase>`, và cần thuộc tính `file` để biết test nằm ở file nào (https://circleci.com/docs/guides/optimize/parallelism-faster-jobs/).",
        },
        {
          t: "**Chia theo thời gian** — gom test theo thời gian chạy, không theo số file, để các shard xong gần cùng lúc.",
          why: "`circleci tests split --split-by=timings` dùng dữ liệu thời gian mới nhất để chia đều. Lượt đầu chưa có dữ liệu nên chia chưa đều, các lượt sau mới tốt dần (https://circleci.com/docs/guides/optimize/parallelism-faster-jobs/).",
        },
        {
          t: "**Chạy N shard song song** — mỗi máy chạy đúng danh sách test mà bộ chia giao cho nó.",
          why: "Ví dụ CircleCI: `go test -v $(go list ./... | circleci tests split --split-by=timings)`; `parallelism` đặt số máy, mỗi máy chỉ giữ phần của mình (https://circleci.com/docs/guides/optimize/parallelism-faster-jobs/). Không có dữ liệu thời gian thì dùng `--shard=i/N` có sẵn của Jest hoặc Playwright; Playwright chia theo file, bật `fullyParallel` mới chia theo từng test (https://playwright.dev/docs/test-sharding).",
        },
        {
          t: "**Gộp báo cáo** — mỗi shard lưu báo cáo riêng, một job sau gộp thành một báo cáo đọc được.",
          why: "Playwright: bật reporter `blob` trên CI, gom các blob vào một thư mục rồi chạy `npx playwright merge-reports --reporter html ./all-blob-reports` (https://playwright.dev/docs/test-sharding).",
        },
        {
          t: "**Một job tổng làm required check** — job này `needs` mọi shard, chạy với `if: always()` và đỏ khi có shard không `success`.",
          why: "Job cần một job đã đỏ hoặc bị bỏ qua thì cũng bị bỏ qua, trừ khi dùng `always()` (https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax). Job bị bỏ qua do điều kiện `if` báo Success cho required check (https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks), nên job tổng phải tự đọc `needs.<job>.result` (https://docs.github.com/en/actions/reference/workflows-and-actions/contexts). Xem Branch Protection & Merge Queue.",
        },
      ],
    },
    {
      title: "Remote cache: dùng lại mà không sai",
      points: [
        {
          t: "**Key phải chứa mọi input**: source, dependency, lệnh, biến môi trường và tool dùng để build.",
          why: "Mỗi action của Bazel có input, tên output, command line và biến môi trường. Bazel không theo dõi tool nằm ngoài workspace, nên hai máy dùng compiler khác nhau có thể dùng nhầm kết quả của nhau (https://bazel.build/remote/caching).",
        },
        {
          t: "**Chỉ CI được ghi cache**; máy dev chỉ đọc bằng `--remote_upload_local_results=false`.",
          why: "Bazel khuyên cân nhắc ai được ghi và gợi ý chỉ cho hệ thống CI ghi. Input đổi giữa lúc build có thể làm Bazel đẩy kết quả sai lên cache (https://bazel.build/remote/caching).",
        },
        {
          t: "**Ký artifact** để cache bị sửa trở thành cache miss, không thành output độc.",
          why: "Turborepo ký artifact bằng HMAC-SHA256 khi đặt `remoteCache.signature: true` và khoá trong `TURBO_REMOTE_CACHE_SIGNATURE_KEY`; artifact sai chữ ký bị bỏ qua. Log cũng được cache, nên đừng in secret ra console (https://turborepo.dev/docs/core-concepts/remote-caching).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**`cache-hit` chỉ `true` khi khớp đúng key**; khớp qua `restore-keys` thì bước cài vẫn phải chạy.",
          why: "Bản khôi phục từ `restore-keys` là bản cũ gần nhất, thiếu package mới của lockfile. Bỏ bước cài khi `cache-hit` khác `true` sẽ chạy với dependency thiếu (https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching).",
        },
        {
          t: "**PR không đọc được cache của nhánh anh em**, chỉ đọc nhánh hiện tại, nhánh base và nhánh mặc định.",
          why: "Vì vậy cần một workflow trên `main` ghi cache để mọi PR mới có bản khởi đầu (https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching). Cache Docker `type=gha` theo cùng luật và dùng `scope` để nhiều image không ghi đè nhau (https://docs.docker.com/build/cache/backends/gha/).",
        },
        {
          t: "**Thêm shard khi shard chậm nhất là một file to** không làm suite nhanh hơn.",
          why: "Chia theo file thì một file 10 phút giữ cả suite ở 10 phút dù có bao nhiêu máy. Tách file đó, hoặc bật chia theo từng test (https://playwright.dev/docs/test-sharding).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi CI chậm: đo job nào nằm trên đường dài nhất trước, rồi mới cache, chạy song song, shard theo thời gian, remote cache.",
  ],
  cards: [
    ["Vì sao thêm shard mà suite không nhanh hơn?", "Suite xong khi shard chậm nhất xong; chia theo file thì một file to giữ nguyên thời gian đó."],
    ["Vì sao job tổng của các shard cần `if: always()`?", "Không có nó, shard đỏ làm job tổng bị bỏ qua, mà check bị bỏ qua tính là qua nên PR vẫn merge được."],
    ["Vì sao chỉ CI được ghi remote cache?", "Bazel không theo dõi tool ngoài workspace và input đổi giữa lúc build, nên máy dev có thể đẩy kết quả sai cho mọi người."],
  ],
});
