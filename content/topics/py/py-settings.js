// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), pydantic-settings 2.14.2,
// Pydantic 2.13.4; output lấy từ lần chạy đó. Câu ghi "chạy thử" là hành vi quan sát được, docs không nói thẳng.
// Ranh giới: vì sao tách config khỏi code ở twelve-factor-config; lưu và xoay secret ở secrets-management.
// Bài này chỉ dạy cách một service Python đọc, ép kiểu và kiểm config lúc khởi động.
BK.topic({
  id: "py-settings",
  track: "py",
  section: "py-backend",
  title: "Config service: pydantic-settings",
  goal: "Đọc config từ env, .env và secret file, kiểm kiểu lúc khởi động để service chết sớm",
  needs: ["twelve-factor-config", "py-dataclasses"],
  tldr: {
    t: "Khai báo config là một class `BaseSettings` có kiểu. Tạo object một lần lúc khởi động: thiếu biến hoặc sai kiểu thì ném `ValidationError` và service **fail fast**, trước khi nhận request.",
    why: "`BaseSettings` là model Pydantic tự đọc giá trị từ biến môi trường, file `.env` và thư mục secret, rồi validate như mọi model (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/). Chạy thử: một lần tạo object liệt kê mọi field lỗi cùng lúc, không dừng ở lỗi đầu.",
  },
  story: {
    problem: "Service chạy cả tuần rồi mới nổ `KeyError: 'SMTP_HOST'` ở đúng request gửi mail đầu tiên.",
    idea: "Gom mọi config vào một class có kiểu và tạo object ngay lúc khởi động để thiếu gì là chết ngay.",
    tradeoff: "Thêm một dependency, và đổi config cần restart vì object chỉ đọc env một lần.",
  },
  diagrams: [
    {
      src: "content/svg/py-settings-sources.svg",
      caption: "Mỗi field tra nguồn từ tham số, env, .env, secret tới default rồi được validate; lỗi gom thành một ValidationError lúc khởi động.",
      source: "https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/",
    },
  ],
  table: {
    head: ["Nguồn", "Ưu tiên", "Dùng cho"],
    rows: [
      {
        cells: ["Tham số truyền vào `Settings(...)`", "Cao nhất", "Test ghi đè một field"],
        why: "Thứ tự cao xuống thấp: CLI (khi bật `cli_parse_args`), tham số khởi tạo, biến môi trường, file `.env`, thư mục secret, default của field (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/).",
      },
      {
        cells: ["Biến môi trường", "Thứ hai", "Giá trị thật khi deploy"],
        why: "Biến môi trường luôn thắng giá trị cùng tên trong `.env` (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/). Mặc định tên biến không phân biệt hoa thường và `env_prefix` rỗng.",
      },
      {
        cells: ["File `.env`", "Thứ ba", "Máy dev, không commit"],
        why: "Bật bằng `env_file` trong `model_config` hoặc `_env_file` khi khởi tạo. Dòng `.env` không khớp field nào làm ném `ValidationError` vì `extra` mặc định là `forbid` (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/).",
      },
      {
        cells: ["Thư mục secret (`secrets_dir`)", "Thứ tư", "Secret mount thành file"],
        why: "Chạy thử: file tên `app_api_key` trong `secrets_dir` cấp giá trị cho field `api_key` khi `env_prefix=\"APP_\"`. Thư mục không tồn tại chỉ sinh cảnh báo (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/).",
      },
      ["Default của field", "Thấp nhất", "Giá trị an toàn khi không ai đặt"],
    ],
  },
  points: [
    {
      t: "**Field không default là bắt buộc**: thiếu biến môi trường thì lỗi `missing` ngay khi tạo object.",
      why: "Chạy thử trên pydantic-settings 2.14.2: thiếu `APP_DATABASE_URL` cho lỗi loại `missing` trong `ValidationError`. Đừng đặt default giả như chuỗi rỗng cho field bắt buộc, vì lỗi sẽ dời sang lúc dùng.",
    },
    {
      t: "**List từ env phải là JSON**: `list[str]` cần `'[\"a\", \"b\"]'`, không phải `a,b`.",
      why: "`list`, `set`, `dict` và sub-model được parse như JSON; JSON sai ném `SettingsError` (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/). Muốn tự tách chuỗi thì đánh dấu field `NoDecode` rồi viết validator.",
    },
    {
      t: "**Secret khai báo `SecretStr`**: in ra hay `repr` chỉ thấy `**********`, lấy giá trị thật bằng `get_secret_value()`.",
      why: "`SecretStr` che giá trị khi in và khi serialize JSON (https://pydantic.dev/docs/validation/latest/api/pydantic/types/). Chạy thử: `PostgresDsn` chứa mật khẩu vẫn hiện nguyên trong `repr`, nên tách mật khẩu ra field `SecretStr` riêng.",
    },
    {
      t: "**Ràng buộc giá trị bằng `Field`**: `port: int = Field(8000, ge=1, le=65535)` chặn cổng sai ngay lúc khởi động.",
      why: "Validate của Pydantic chạy cho mọi nguồn, nên `APP_PORT=70000` báo lỗi `less_than_equal` thay vì để `bind()` lỗi sau.",
    },
    {
      t: "**Tạo object một lần**, truyền vào nơi cần hoặc bọc trong hàm `@lru_cache`; không gọi `Settings()` ở mỗi request.",
      why: "Mỗi lần `Settings()` đọc lại `.env` từ đĩa. FastAPI gợi ý `get_settings()` có `@lru_cache` và thay nó bằng `dependency_overrides` trong test (https://fastapi.tiangolo.com/advanced/settings/).",
    },
    {
      t: "**`env_prefix=\"APP_\"`** tránh đụng biến chung như `PORT`, `DEBUG` của nền tảng hay service khác.",
      why: "Prefix mặc định rỗng nên field `debug` đọc thẳng biến `DEBUG` (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/).",
    },
  ],
  sections: [
    {
      title: "Config được đọc và kiểm lúc khởi động",
      intro: "Năm bước theo các số trên sơ đồ; mọi bước chạy trước khi service nhận request đầu tiên.",
      flow: true,
      points: [
        {
          t: "**Tạo object một lần** — app khởi động gọi `get_settings()`, hàm có `@lru_cache` nên `Settings()` chỉ chạy một lần.",
          why: "Mỗi lần `Settings()` đọc lại `.env` từ đĩa; FastAPI gợi ý mẫu `get_settings()` có `@lru_cache` (https://fastapi.tiangolo.com/advanced/settings/).",
        },
        {
          t: "**Tra nguồn cho từng field** — tham số, biến môi trường, `.env`, thư mục secret, default; gặp đâu lấy đó.",
          why: "Thứ tự ưu tiên từ cao xuống thấp do pydantic-settings quy định; biến môi trường luôn thắng giá trị cùng tên trong `.env` (https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/).",
        },
        {
          t: "**Ép kiểu và kiểm ràng buộc** — `\"8080\"` thành `8080`, `Field(ge=1, le=65535)` chặn cổng sai, `list` đọc dạng JSON.",
          why: "Validate của Pydantic chạy cho mọi nguồn, nên `APP_PORT=70000` báo `less_than_equal` lúc khởi động thay vì để `bind()` lỗi sau.",
        },
        {
          t: "**Thiếu hoặc sai thì chết sớm** — mọi field lỗi gom vào một `ValidationError`, process thoát mã khác 0.",
          why: "Field không default là bắt buộc, thiếu thì lỗi `missing`. Exception lúc khởi động không ai bắt nên process thoát trước khi phục vụ request nào.",
        },
        {
          t: "**Hợp lệ thì dùng chung** — mọi handler nhận cùng object; test thay `get_settings` bằng `dependency_overrides`.",
          why: "Object chỉ đọc env một lần, nên đổi config cần restart (https://fastapi.tiangolo.com/advanced/settings/).",
        },
      ],
    },
    {
      title: "Đọc env, ép kiểu, che secret, chết sớm",
      code: {
        lang: "python",
        lines: [
          "import os, tempfile",
          "from pathlib import Path",
          "from pydantic import Field, PostgresDsn, SecretStr, ValidationError",
          ["from pydantic_settings import BaseSettings, SettingsConfigDict", "Cài bằng `pip install pydantic-settings`."],
          "",
          "class Settings(BaseSettings):",
          "    model_config = SettingsConfigDict(env_prefix=\"APP_\", env_file=\".env\")",
          ["    database_url: PostgresDsn", "Không default: bắt buộc."],
          "    api_key: SecretStr",
          "    port: int = Field(8000, ge=1, le=65535)",
          "    allowed_hosts: list[str] = [\"localhost\"]",
          "    debug: bool = False",
          "",
          "tmp = Path(tempfile.mkdtemp())",
          "os.chdir(tmp)",
          "(tmp / \".env\").write_text(\"APP_PORT=9000\\nAPP_API_KEY=from-dotenv\\n\")",
          "os.environ[\"APP_DATABASE_URL\"] = \"postgresql://u:p@db:5432/app\"",
          ["os.environ[\"APP_API_KEY\"] = \"s3cr3t\"", "Env thắng `.env` khi trùng tên."],
          ["os.environ[\"APP_ALLOWED_HOSTS\"] = '[\"api.example.com\"]'", "List đọc từ env phải là JSON."],
          "",
          "s = Settings()",
          ["print(s.port, s.allowed_hosts, s.database_url.scheme)", "→ `9000 ['api.example.com'] postgresql`: port lấy từ `.env`."],
          ["print(s.api_key, repr(s.api_key))", "→ cả `str` lẫn `repr` chỉ hiện dãy dấu sao, không lộ giá trị."],
          ["print(s.api_key.get_secret_value())", "→ `s3cr3t`: giá trị env, không phải `from-dotenv`."],
          ["print(s.model_dump()[\"api_key\"])", "→ `**********`: dump vẫn giữ `SecretStr`."],
          ["print(Settings(port=7000).port)", "→ `7000`: tham số khởi tạo thắng mọi nguồn."],
          "",
          "os.environ[\"APP_PORT\"] = \"70000\"",
          "os.environ[\"APP_DEBUG\"] = \"maybe\"",
          "del os.environ[\"APP_DATABASE_URL\"]",
          "try:",
          "    Settings()",
          "except ValidationError as e:",
          ["    print(e.error_count(), [(x[\"loc\"][0], x[\"type\"]) for x in e.errors()])", "→ `3 [('database_url', 'missing'), ('port', 'less_than_equal'), ('debug', 'bool_parsing')]`."],
          "",
          "os.environ[\"APP_DEBUG\"] = \"on\"",
          "os.environ[\"APP_PORT\"] = \"80\"",
          "os.environ[\"APP_DATABASE_URL\"] = \"postgresql://u:p@db/app\"",
          ["print(Settings().debug)", "→ `True`: Pydantic nhận `on` là bool đúng."],
          ["(tmp / \".env\").write_text(\"APP_TYPO=1\\n\")", "Gõ sai tên biến trong `.env`."],
          "try:",
          "    Settings()",
          "except ValidationError as e:",
          ["    print([(x[\"loc\"][0], x[\"type\"]) for x in e.errors()])", "→ `[('app_typo', 'extra_forbidden')]`."],
        ],
      },
    },
  ],
  tips: [
    { t: "Hỏi \"config sai thì phát hiện lúc nào?\": trả lời lúc khởi động, trước khi nhận traffic.", why: "`Settings()` chạy trong lúc khởi động app; exception không ai bắt làm process thoát với mã khác 0 trước khi phục vụ request nào." },
  ],
  cards: [
    ["Biến môi trường và `.env` cùng có `APP_PORT`, giá trị nào thắng?", "Biến môi trường; `.env` chỉ đứng trên thư mục secret và default."],
    ["Vì sao khai báo `api_key: SecretStr` thay vì `str`?", "`SecretStr` hiện `**********` khi in, log hay serialize JSON; lấy giá trị thật phải gọi `get_secret_value()`."],
    ["Truyền `list[str]` qua biến môi trường viết thế nào?", "Viết dạng JSON như `'[\"a\", \"b\"]'`, vì kiểu phức tạp được parse như JSON."],
  ],
});
