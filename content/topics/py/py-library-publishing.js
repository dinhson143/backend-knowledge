// Khối code (D13): khối pyproject.toml đã parse bằng `tomllib` (`python -I`, CPython 3.14.6); thứ tự version và
// `~=` trong bảng PEP 440 kiểm bằng `packaging` 26.2 có sẵn trên máy. Workflow GitHub Actions chép từ guide của
// PyPA (thêm `fetch-depth: 0` theo docs setuptools-scm), CHƯA chạy (cần repo, PyPI project và OIDC thật).
// Ranh giới: changelog, deprecation, yank ở code-library-release; venv, lock file ở py-packaging-env.
BK.topic({
  id: "py-library-publishing",
  track: "py",
  section: "py-tooling",
  title: "Publish Python Package lên PyPI",
  goal: "Build wheel và sdist, đánh version theo PEP 440, publish lên PyPI bằng trusted publishing",
  needs: ["py-packaging-env", "code-library-release"],
  tldr: {
    t: "`python -m build` tạo **sdist** (`.tar.gz`, mã nguồn) và **wheel** (`.whl`, đã build). Version theo PEP 440. CI publish bằng **trusted publishing**: đổi token OIDC lấy API token sống 15 phút.",
    why: "Tutorial của PyPA: `.tar.gz` là source distribution, `.whl` là built distribution (https://packaging.python.org/en/latest/tutorials/packaging-projects/). Token PyPI cấp qua trusted publishing chỉ có hiệu lực 15 phút từ lúc tạo (https://docs.pypi.org/trusted-publishers/).",
  },
  story: {
    problem: "API token PyPI dài hạn nằm trong secret của CI; lộ một lần là người khác phát hành được bản độc.",
    idea: "CI chứng minh danh tính bằng OIDC; PyPI chỉ cấp token ngắn hạn cho workflow đã được project tin.",
    tradeoff: "Phải khai publisher trên PyPI theo repo, file workflow và environment; đổi các thứ đó thì sửa lại cấu hình.",
  },
  diagrams: [
    {
      src: "content/svg/py-library-publishing-trusted-publishing.svg",
      caption: "Tag `v1.2.3` qua job build ra sdist và wheel; job publish đổi token OIDC lấy API token 15 phút rồi upload kèm attestation.",
      source: "https://docs.pypi.org/trusted-publishers/",
    },
  ],
  table: {
    head: ["Artifact", "Chứa gì", "Lúc pip cài"],
    rows: [
      {
        cells: ["sdist `name-1.2.3.tar.gz`", "Mã nguồn kèm `pyproject.toml`", "Phải chạy build backend để ra wheel trước"],
        why: "pip ưu tiên built distribution và chỉ quay về sdist khi cần (https://packaging.python.org/en/latest/tutorials/packaging-projects/). Build từ sdist nghĩa là chạy code của build backend trên máy cài (suy luận).",
      },
      {
        cells: ["Wheel `name-1.2.3-py3-none-any.whl`", "Code đã build, không có `setup.py`", "Giải nén vào site-packages, không build"],
        why: "Tên wheel là `{distribution}-{version}(-{build tag})?-{python tag}-{abi tag}-{platform tag}.whl`; `none` và `any` nghĩa là pure Python, mọi CPU. Wheel cài được chỉ bằng unzip vào site-packages (https://packaging.python.org/en/latest/specifications/binary-distribution-format/).",
      },
    ],
  },
  sections: [
    {
      title: "Từ git tag tới PyPI",
      intro: "Năm bước của một lần phát hành; job publish chỉ nhận artifact mà job build đã tạo.",
      flow: true,
      points: [
        {
          t: "**Version lấy từ tag** — `hatch-vcs` đọc tag `v1.2.3` thành `1.2.3`, `pyproject.toml` khai `dynamic = [\"version\"]`.",
          why: "Trường `version` bắt buộc nhưng thường được đánh dấu dynamic để lấy từ `__version__` hoặc git tag (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/). hatch-vcs suy version từ Git qua setuptools-scm (https://github.com/ofek/hatch-vcs); docs setuptools-scm yêu cầu `fetch-depth: 0` trên GitHub Actions để có đủ lịch sử git (https://setuptools-scm.readthedocs.io/en/stable/integrations/).",
        },
        {
          t: "**Job build** — `python -m build` ra sdist và wheel trong `dist/`, rồi upload làm artifact.",
          why: "Guide của PyPA: giữ job build tách khỏi job publish; build trong job publish là không được hỗ trợ (https://packaging.python.org/en/latest/guides/publishing-package-distribution-releases-using-github-actions-ci-cd-workflows/).",
        },
        {
          t: "**Job publish** — chỉ job này có `id-token: write`, chạy trong GitHub environment `pypi`.",
          why: "Permission này bắt buộc cho trusted publishing; khai ở mức job thay vì toàn workflow để giảm lộ credential (https://docs.pypi.org/trusted-publishers/using-a-publisher/). Environment cho thêm luật như duyệt tay (https://docs.pypi.org/trusted-publishers/adding-a-publisher/).",
        },
        {
          t: "**Đổi OIDC lấy token** — PyPI so token với publisher đã khai (owner, repo, file workflow, environment) rồi cấp API token.",
          why: "Khớp một cấu hình mà project tin thì PyPI trả token ngắn hạn cho các project đó (https://docs.pypi.org/trusted-publishers/). Provider hỗ trợ: GitHub Actions, GitLab CI/CD, Google Cloud, ActiveState (https://docs.pypi.org/trusted-publishers/adding-a-publisher/).",
        },
        {
          t: "**Upload kèm attestation** — `pypa/gh-action-pypi-publish` ký attestation PEP 740 mặc định khi dùng trusted publishing.",
          why: "Attestation ký số gắn mỗi file với digest nội dung của nó (https://docs.pypi.org/attestations/). README của action ghi tính năng này bật mặc định cho mọi project dùng trusted publishing (https://github.com/pypa/gh-action-pypi-publish).",
        },
      ],
    },
    {
      title: "pyproject.toml của một library",
      code: {
        lang: "toml",
        lines: [
          "[build-system]",
          ["requires = [\"hatchling\", \"hatch-vcs\"]", "Dependency chỉ cần lúc build."],
          "build-backend = \"hatchling.build\"",
          "",
          "[project]",
          "name = \"acme-retry\"",
          ["dynamic = [\"version\"]", "Không ghi số; build backend điền."],
          "requires-python = \">=3.10\"",
          ["license = \"MIT\"", "Biểu thức SPDX."],
          "license-files = [\"LICENSE\"]",
          ["dependencies = [\"httpx>=0.27,<1\"]", "Library khai khoảng, không ghim cứng."],
          "",
          "[tool.hatch.version]",
          ["source = \"vcs\"", "Lấy version từ git tag."],
        ],
      },
    },
    {
      title: "Workflow publish trên GitHub Actions",
      code: {
        lang: "yaml",
        lines: [
          "jobs:",
          "  build:",
          "    runs-on: ubuntu-latest",
          "    steps:",
          "      - uses: actions/checkout@v6",
          "        with:",
          "          persist-credentials: false",
          ["          fetch-depth: 0", "Clone đủ lịch sử và tag cho hatch-vcs."],
          "      - uses: actions/setup-python@v6",
          "        with:",
          "          python-version: \"3.x\"",
          "      - run: python3 -m pip install build --user",
          "      - run: python3 -m build",
          "      - uses: actions/upload-artifact@v5",
          "        with:",
          "          name: python-package-distributions",
          "          path: dist/",
          "",
          "  publish-to-pypi:",
          ["    if: startsWith(github.ref, 'refs/tags/')", "Chỉ publish khi push tag."],
          "    needs: [build]",
          "    runs-on: ubuntu-latest",
          "    environment:",
          ["      name: pypi", "Trùng tên environment đã khai trên PyPI."],
          "    permissions:",
          ["      id-token: write", "Bắt buộc cho trusted publishing; chỉ cấp ở job này."],
          "    steps:",
          "      - uses: actions/download-artifact@v6",
          "        with:",
          "          name: python-package-distributions",
          "          path: dist/",
          ["      - uses: pypa/gh-action-pypi-publish@release/v1", "Không cần secret token nào."],
        ],
      },
    },
    {
      title: "Version theo PEP 440",
      table: {
        head: ["Viết", "Nghĩa"],
        rows: [
          {
            cells: ["`1.0.0.dev1 < 1.0.0b2 < 1.0.0rc1 < 1.0.0 < 1.0.0.post1`", "Thứ tự trong một release: dev, alpha, beta, rc, bản chính, post."],
            why: "Dạng chuẩn là `[N!]N(.N)*[{a|b|rc}N][.postN][.devN]`; dev đứng trước cả pre-release cùng số (https://packaging.python.org/en/latest/specifications/version-specifiers/).",
          },
          {
            cells: ["`1.0.0-RC1`", "Được chuẩn hoá thành `1.0.0rc1`."],
            why: "Dấu ngăn có thể là `.`, `-`, `_` và chữ không phân biệt hoa thường; spec cho ví dụ `1.1-a1` thành `1.1a1`, `1.1RC1` thành `1.1rc1` (https://packaging.python.org/en/latest/specifications/version-specifiers/).",
          },
          {
            cells: ["`~=1.4.2`", "Từ 1.4.2 trở lên nhưng dưới 1.5.0."],
            why: "`~=V.N` tương đương `>= V.N, == V.*`; spec ghi `~=3.1.2` nhận 3.1.2 trở lên, không nhận 3.2.0 (https://packaging.python.org/en/latest/specifications/version-specifiers/).",
          },
          {
            cells: ["`2.0.0rc1` với `>=1.0`", "Bị bỏ qua mặc định, trừ khi người dùng yêu cầu rõ."],
            why: "Pre-release, kể cả dev release, bị loại ngầm khỏi mọi specifier; ngoại lệ là bản đã cài sẵn, được yêu cầu rõ, hoặc là bản duy nhất khớp (https://packaging.python.org/en/latest/specifications/version-specifiers/).",
          },
          {
            cells: ["`1.0.0+internal.3`", "Local version: PyPI từ chối, chỉ dùng nội bộ."],
            why: "Spec: PyPI không được nhận local version identifier; nó chỉ dùng cho bản build riêng từ mã nguồn (https://packaging.python.org/en/latest/specifications/version-specifiers/).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Không upload lại cùng tên file**, kể cả sau khi xoá rồi tạo lại project; sửa lỗi thì tăng version rồi build lại.",
      why: "Tên file gồm tên project, version và loại distribution; cấm dùng lại để không ai tráo nội dung file đã phát hành (https://docs.pypi.org/publishing/troubleshooting/). Rút bản lỗi bằng yank: xem Library Release & Deprecation.",
    },
    {
      t: "**Thử trên TestPyPI trước**: `twine upload --repository testpypi dist/*` đẩy lên một index riêng.",
      why: "TestPyPI là instance riêng cho thử nghiệm và thỉnh thoảng xoá package lẫn tài khoản (https://packaging.python.org/en/latest/tutorials/packaging-projects/).",
    },
    {
      t: "**Phát hành cả sdist và wheel**: wheel cho cài nhanh, sdist cho nền tảng không có wheel khớp tag.",
      why: "pip chọn wheel khớp tag Python, ABI, platform; không có thì build từ sdist (https://packaging.python.org/en/latest/tutorials/packaging-projects/, https://packaging.python.org/en/latest/specifications/binary-distribution-format/).",
    },
  ],
  tips: [
    "Được hỏi cách publish an toàn: trusted publishing, tách job build và publish, `id-token: write` chỉ ở job publish, environment có duyệt.",
  ],
  cards: [
    ["sdist khác wheel ở đâu?", "sdist là mã nguồn, cài phải build; wheel đã build sẵn, cài chỉ là giải nén vào site-packages."],
    ["Upload nhầm bản 1.2.3 có lỗi, xoá rồi upload lại được không?", "Không. PyPI cấm dùng lại tên file; phát bản 1.2.4 và yank 1.2.3."],
    ["Trusted publishing thay API token bằng gì?", "Token OIDC của CI đổi lấy API token PyPI sống 15 phút, chỉ cho project đã khai publisher đó."],
  ],
});
