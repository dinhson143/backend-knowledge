// Khối Dockerfile chưa build (luật không cài gói, D391); dòng lệnh uv lấy theo docs uv "Using uv in Docker"
// (docs.astral.sh/uv/guides/integration/docker/, đối chiếu bản markdown trong repo astral-sh/uv).
// Ranh giới: thứ tự layer, cache/secret mount, pin digest, exec form, non-root chung nằm ở `dockerfile`;
// lock file và venv nằm ở `py-packaging-env`. Bài này chỉ có phần riêng của Python.
BK.topic({
  id: "py-docker-image",
  track: "py",
  section: "py-tooling",
  title: "Docker image cho service Python",
  goal: "Đóng gói service Python thành image nhỏ, cài đúng lock file và build lại nhanh",
  needs: ["py-packaging-env", "dockerfile"],
  tldr: {
    t: "Cài dependency **từ lock file** ở layer riêng trước khi copy code. Stage build tạo `.venv`; stage chạy chỉ copy `.venv` sang **cùng base image, cùng đường dẫn**.",
    why: "Dependency ít đổi hơn code nên layer cài được cache (https://docs.astral.sh/uv/guides/integration/docker/). Venv chứa đường dẫn tuyệt đối tới interpreter nên không di chuyển được (https://docs.python.org/3/library/venv.html).",
  },
  story: {
    problem: "`pip install -r requirements.txt` không ghim bản con: image hôm nay khác hôm qua, kèm gcc và cache pip không cần lúc chạy.",
    idea: "Lock file kèm hash, cài vào venv ở stage build, chỉ mang venv sang stage chạy.",
    tradeoff: "Package không có wheel cho nền tảng thì stage build cần compiler và header.",
  },
  diagrams: [
    {
      src: "content/svg/py-docker-image-multistage.svg",
      caption: "Stage build cài dependency từ uv.lock trước khi copy code; stage chạy cùng base image chỉ nhận /app/.venv.",
      source: "https://docs.astral.sh/uv/guides/integration/docker/",
    },
  ],
  sections: [
    {
      title: "Build image theo từng layer",
      intro: "Bốn bước theo các số trên sơ đồ; đảo bước 1 và 2 thì sửa một dòng code cũng cài lại mọi dependency.",
      flow: true,
      points: [
        {
          t: "**Cài dependency từ lock** — mount `uv.lock`, chạy `uv sync --frozen --no-install-project` khi chưa có code.",
          why: "Layer này chỉ phụ thuộc lock file, nên lock không đổi thì Docker lấy layer từ cache (https://docs.astral.sh/uv/guides/integration/docker/). `--frozen` vì `pyproject.toml` chưa có trong layer để kiểm.",
        },
        {
          t: "**Copy code rồi cài project** — `COPY . /app`, rồi `uv sync --locked --no-editable`.",
          why: "Sửa code chỉ làm miss từ `COPY` trở xuống. `--no-editable` cài code vào venv (khi có `[build-system]`) để stage chạy không cần source (https://docs.astral.sh/uv/guides/integration/docker/).",
        },
        {
          t: "**Stage chạy chỉ nhận venv** — cùng base image, `COPY --from=build /app/.venv /app/.venv`.",
          why: "Shebang của script và `pyvenv.cfg` chứa đường dẫn tuyệt đối, nên venv chỉ đúng ở cùng interpreter, cùng đường dẫn (https://docs.python.org/3/library/venv.html). uv, compiler và cache không sang image cuối.",
        },
        {
          t: "**Chạy user thường** — đặt `USER 10001:10001` và viết `CMD` dạng exec như `[\"uvicorn\", ...]`.",
          why: "Exec form không qua shell nên uvicorn là PID 1 và nhận `SIGTERM` khi container dừng. Thứ tự layer và exec form nói chung: xem Dockerfile & Build Cache.",
        },
      ],
    },
    {
      title: "Dockerfile cho service dùng uv",
      code: {
        lang: "dockerfile",
        lines: [
          "# syntax=docker/dockerfile:1",
          ["FROM python:3.13-slim@sha256:… AS build", "Stage chạy phải dùng đúng base này."],
          ["COPY --from=ghcr.io/astral-sh/uv@sha256:… /uv /bin/", "Pin uv theo digest để build tái lập được."],
          ["ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1 UV_PYTHON_DOWNLOADS=0", "Biên dịch `.pyc`, chép thay vì link từ cache, bỏ dependency dev, dùng Python của base."],
          "WORKDIR /app",
          "RUN --mount=type=cache,target=/root/.cache/uv \\",
          ["    --mount=type=bind,source=uv.lock,target=uv.lock \\", "Chỉ lock file vào layer này: sửa code không làm miss."],
          ["    uv sync --frozen --no-install-project --no-editable", "Cài dependency, chưa cài project; `--frozen` vì chưa có `pyproject.toml` để kiểm."],
          "COPY . /app",
          "RUN --mount=type=cache,target=/root/.cache/uv \\",
          ["    uv sync --locked --no-editable", "Cài project như package thường; lock lệch `pyproject.toml` thì build lỗi."],
          "",
          ["FROM python:3.13-slim@sha256:…", "Không có uv, không có source code."],
          ["COPY --from=build /app/.venv /app/.venv", "Cùng đường dẫn với stage build."],
          ["ENV PATH=\"/app/.venv/bin:$PATH\" PYTHONUNBUFFERED=1", "Log ra stdout ngay, không nằm trong buffer."],
          "USER 10001:10001",
          ["CMD [\"uvicorn\", \"orders_api.main:app\", \"--host\", \"0.0.0.0\", \"--port\", \"8080\"]", "Exec form: uvicorn là PID 1 và nhận `SIGTERM`."],
        ],
      },
    },
    {
      title: "Cài theo lock file",
      table: {
        head: ["Cách", "Tạo lock", "Cài trong Dockerfile"],
        rows: [
          {
            cells: ["uv", "`uv lock` ra `uv.lock`", "`uv sync --locked`"],
            why: "`--locked` báo lỗi khi lock file không khớp `pyproject.toml`, thay vì resolve lại (https://docs.astral.sh/uv/concepts/projects/sync/).",
          },
          {
            cells: ["pip-tools", "`pip-compile --generate-hashes`", "`pip install --require-hashes -r requirements.txt`"],
            why: "`--generate-hashes` thêm hash `sha256` cho từng package (https://pip-tools.pypa.io/en/stable/). Ở hash-checking mode mọi package và dependency con phải ghim `==` và có hash, thiếu là lỗi (https://pip.pypa.io/en/stable/topics/secure-installs/).",
          },
          {
            cells: ["`requirements.txt` viết tay", "Không có", "`pip install -r` resolve lại mỗi lần build"],
            why: "Dependency con không ghim nên bản mới phát hành là vào image mà không qua review.",
          },
        ],
      },
    },
    {
      title: "Chọn base image",
      table: {
        head: ["Tag", "Nền", "Hợp khi"],
        rows: [
          {
            cells: ["`python:3.13-slim`", "Debian tối giản, dùng `glibc`", "Mặc định cho service: chạy được wheel `manylinux`"],
            why: "Slim không có package Debian để compile extension; `pip install` từ sdist có thể lỗi (https://hub.docker.com/_/python). Cài compiler ở stage build, không mang sang stage chạy.",
          },
          {
            cells: ["`python:3.13`", "Debian đủ package build, dùng `glibc`", "Cần compile nhiều extension, chấp nhận image lớn"],
            why: "Tag mặc định dựa trên `buildpack-deps`, có sẵn nhiều package Debian thường cần khi build (https://hub.docker.com/_/python). Muốn image nhỏ thì cài package build vào stage build slim, giữ hai stage cùng base.",
          },
          {
            cells: ["`python:3.13-alpine`", "Alpine, dùng `musl` thay `glibc`", "Mọi dependency có wheel `musllinux`"],
            why: "Wheel `manylinux` gắn với glibc nên không dùng được trên musl (https://peps.python.org/pep-0656/). Thiếu wheel `musllinux` thì pip build từ source, build chậm và cần compiler.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Venv không di chuyển được**: stage chạy cần cùng interpreter ở cùng đường dẫn; dùng cùng base image là cách chắc nhất.",
      why: "Script trong venv có shebang tuyệt đối, `pyvenv.cfg` trỏ về Python gốc; docs venv gọi venv là không di chuyển, không copy được (https://docs.python.org/3/library/venv.html). Copy sang cùng base, cùng `/app/.venv` thì các đường dẫn đó vẫn đúng.",
    },
    {
      t: "`--no-editable` chỉ cài code vào venv khi `pyproject.toml` có `[build-system]`; không có thì phải copy source sang stage chạy.",
      why: "Không có build system thì uv chỉ cài dependency, không build project, trừ khi đặt `tool.uv.package = true` (https://docs.astral.sh/uv/concepts/projects/config/). Editable install trỏ về thư mục source, mà stage chạy không có nó.",
    },
    {
      t: "`UV_COMPILE_BYTECODE=1` đổi thời gian build và dung lượng image lấy **khởi động nhanh hơn**.",
      why: "Không có `.pyc` sẵn thì mỗi container mới phải compile module lúc import lần đầu. Docs uv: khởi động nhanh hơn, đổi lại cài lâu hơn và image lớn hơn (https://docs.astral.sh/uv/guides/integration/docker/).",
    },
    {
      t: "Thiếu `PYTHONUNBUFFERED=1` thì `print()` ra stdout có thể kẹt trong buffer, mất khi container bị kill.",
      why: "Biến này tương đương `python -u`: stdout và stderr không buffer (https://docs.python.org/3/using/cmdline.html). Stdout không phải terminal thì Python buffer theo khối; stderr luôn buffer theo dòng, nên handler `logging` mặc định (ghi stderr) ít bị ảnh hưởng (https://docs.python.org/3/library/sys.html#sys.stdout).",
    },
    {
      t: "Đưa `.venv` vào `.dockerignore`.",
      why: "Venv trên máy dev là của nền tảng khác, `COPY . /app` sẽ đè lên venv vừa cài (https://docs.astral.sh/uv/guides/integration/docker/).",
    },
  ],
  tips: [
    "Được hỏi image Python to và build chậm: kể lock file, layer dependency riêng, multi-stage chỉ mang venv, base slim thay vì alpine.",
  ],
  cards: [
    ["Vì sao không `COPY . /app` rồi mới cài dependency?", "Sửa một dòng code làm layer cài dependency miss và cài lại toàn bộ. Cài từ lock file trước, copy code sau."],
    ["Build trên `python:3.13-slim`, copy `.venv` sang `python:3.13-alpine` được không?", "Không. Extension trong wheel `manylinux` cần glibc, Alpine dùng musl; venv cũng gắn với interpreter của base build."],
    ["`pip install --require-hashes` chặn được gì?", "Package bị thay trên đường tải hoặc dependency con chưa ghim: hash lệch hoặc thiếu đều làm lệnh cài lỗi."],
  ],
  related: ["docker-build-cache"],
});
