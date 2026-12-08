// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), Pydantic 2.13.4; output lấy từ
// lần chạy đó. Câu ghi "chạy thử" là hành vi quan sát được, docs không nói thẳng.
// Ranh giới: v1 → v2, lax mode và field_validator mặc định ở py-fastapi; chọn dataclass hay Pydantic ở py-dataclasses;
// đọc config ở py-settings. Bài này dạy validator mode, Annotated, serialization, TypeAdapter, strict mode.
BK.topic({
  id: "py-pydantic",
  track: "py",
  section: "py-backend",
  title: "Pydantic v2: Validators & Serialization",
  goal: "Chọn đúng validator mode, dùng TypeAdapter và strict mode để kiểm dữ liệu ở biên service",
  needs: ["py-dataclasses", "py-typing"],
  tldr: {
    t: "Validator **before** nhận dữ liệu thô, **after** nhận giá trị đã đúng kiểu, wrap bọc quanh bước validate, plain thay hẳn nó. `TypeAdapter` validate kiểu không phải model; **strict** tắt ép kiểu.",
    why: "Before chạy trước bước parse nên phải chịu mọi kiểu đầu vào; after chạy sau nên chỉ thấy giá trị đã qua kiểm kiểu (https://pydantic.dev/docs/validation/latest/concepts/validators/). `TypeAdapter` cho validate, serialize và JSON schema với `list[Model]`, `TypedDict`, kiểu nguyên thủy mà không cần `BaseModel` (https://pydantic.dev/docs/validation/latest/concepts/type_adapter/).",
  },
  story: {
    problem: "Client gửi ngày dạng `05/12/2026`, validator `after` đổi định dạng không bao giờ chạy vì Pydantic đã báo lỗi parse.",
    idea: "Chọn mode theo dữ liệu validator cần: dữ liệu thô dùng before, giá trị đúng kiểu dùng after, cần bắt lỗi dùng wrap.",
    tradeoff: "Before và wrap nhận mọi kiểu đầu vào nên phải tự xử lý từng trường hợp; plain bỏ luôn kiểm kiểu.",
  },
  diagrams: [
    {
      src: "content/svg/py-pydantic-validator-order.svg",
      caption: "Before chạy từ phải sang trái trên dữ liệu thô, Pydantic parse theo kiểu, rồi after chạy từ trái sang phải trên giá trị đúng kiểu.",
      source: "https://pydantic.dev/docs/validation/latest/concepts/validators/",
    },
  ],
  table: {
    head: ["Mode", "Nhận gì", "Dùng khi"],
    rows: [
      {
        cells: ["`after` (mặc định)", "Giá trị đã parse đúng kiểu", "Kiểm thêm điều kiện hoặc chuẩn hoá giá trị"],
        why: "Validator after phải trả về giá trị đã kiểm; giá trị trả về thay giá trị cũ (https://pydantic.dev/docs/validation/latest/concepts/validators/). Đây là mode của `@field_validator` khi không ghi `mode`.",
      },
      {
        cells: ["`before`", "Dữ liệu thô, kiểu bất kỳ", "Đổi định dạng trước khi Pydantic parse"],
        why: "Giá trị before trả về vẫn bị kiểm theo annotation, nên trả sai kiểu vẫn ra `ValidationError` (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
      },
      {
        cells: ["`wrap`", "Dữ liệu thô và `handler`", "Chạy code trước, sau, hoặc bắt lỗi của bước validate"],
        why: "Gọi `handler(value)` để chạy validate của Pydantic; validator có thể bắt lỗi của handler, trả sớm, hoặc không gọi handler (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
      },
      {
        cells: ["`plain`", "Dữ liệu thô", "Thay hẳn bước validate, không kiểm kiểu"],
        why: "Plain kết thúc validate ngay khi trả về: validator sau không chạy và Pydantic không kiểm giá trị theo annotation (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
      },
    ],
  },
  points: [
    {
      t: "**Thứ tự trong `Annotated`**: before và wrap chạy từ phải sang trái, rồi after chạy từ trái sang phải.",
      why: "Validator viết bằng decorator được đổi thành dạng annotated và thêm vào cuối, nên cùng luật thứ tự (https://pydantic.dev/docs/validation/latest/concepts/validators/). Đặt `Sku = Annotated[str, ...]` một lần rồi dùng lại cho nhiều model và cả hàm.",
    },
    {
      t: "**Báo lỗi bằng `raise ValueError`**, không dùng `assert` để kiểm dữ liệu đầu vào.",
      why: "`assert` bị bỏ qua khi Python chạy với `-O`, nên kiểm tra biến mất trên production. Cần đặt mã lỗi riêng thì dùng `PydanticCustomError` (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
    },
    {
      t: "**Kiểm chéo field bằng `@model_validator`**: mode `after` chạy trên object đã validate và phải `return self`.",
      why: "Mode before của model nhận dữ liệu thô, thường là dict nhưng không chắc, ví dụ khi dùng `from_attributes` (https://pydantic.dev/docs/validation/latest/concepts/validators/). Chạy thử: lỗi `ValueError` trong validator ra loại `value_error`.",
    },
    {
      t: "**`model_dump(mode=\"json\")`** cho kiểu JSON được; `model_dump()` mặc định giữ object Python như `date`, `tuple`.",
      why: "`model_dump_json()` trả thẳng chuỗi JSON; kiểu không serialize được ném `PydanticSerializationError` (https://pydantic.dev/docs/validation/latest/concepts/serialization/).",
    },
    {
      t: "**`exclude_unset=True`** chỉ dump field client đã gửi, hợp cho PATCH; `exclude_none=True` bỏ field có giá trị `None`.",
      why: "Pydantic ghi field được truyền lúc tạo vào `model_fields_set`; gán field sau đó cũng đánh dấu là đã set (https://pydantic.dev/docs/validation/latest/concepts/serialization/). Nhờ vậy field client không gửi không bị ghi đè thành default.",
    },
    {
      t: "**`@field_serializer` đổi cách xuất một field**; mỗi field hoặc model chỉ có một serializer.",
      why: "Plain serializer được gọi vô điều kiện và bỏ logic sẵn có; wrap serializer nhận `handler` để chạy code trước hoặc sau logic đó (https://pydantic.dev/docs/validation/latest/concepts/serialization/). Chạy thử: serializer áp cho cả `model_dump()` lẫn JSON.",
    },
    {
      t: "**Tạo `TypeAdapter` một lần ở cấp module**, rồi dùng lại; đừng tạo trong vòng lặp hay trong handler.",
      why: "Tạo `TypeAdapter` phải build core schema nên tốn chi phí (https://pydantic.dev/docs/validation/latest/concepts/type_adapter/). `dump_json` trả `bytes`, không phải `str`.",
    },
  ],
  sections: [
    {
      title: "Một giá trị đi qua các validator",
      intro: "Năm bước theo các số trên sơ đồ, với `ShipDate = Annotated[date, AfterValidator(not_past), AfterValidator(within_90_days), BeforeValidator(dmy_to_iso), BeforeValidator(strip)]`.",
      flow: true,
      points: [
        {
          t: "**Before chạy từ phải sang trái** — `strip` đứng cuối danh sách nên chạy đầu tiên, nhận chuỗi thô.",
          why: "Before và wrap chạy từ phải sang trái, rồi after chạy từ trái sang phải; validator viết bằng decorator theo cùng luật (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
        },
        {
          t: "**Before tiếp theo đổi định dạng** — `dmy_to_iso` biến `\"15/12/2026\"` thành `\"2026-12-15\"`.",
          why: "Giá trị before trả về vẫn bị kiểm theo annotation, nên trả sai kiểu vẫn ra `ValidationError` (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
        },
        {
          t: "**Pydantic parse theo kiểu** — chuỗi ISO thành `date(2026, 12, 15)`; sai thì dừng ở đây.",
          why: "Đây là lý do validator after không cứu được ngày sai định dạng: parse lỗi thì after không chạy.",
        },
        {
          t: "**After chạy từ trái sang phải** — `not_past` nhận `date` đã đúng kiểu, lỗi thì `raise ValueError`.",
          why: "`assert` bị bỏ khi chạy `python -O`, nên kiểm dữ liệu bằng `ValueError`; lỗi ra loại `value_error` trong `ValidationError`.",
        },
        {
          t: "**After cuối ra giá trị** — `within_90_days` chạy sau `not_past`, giá trị nó trả về được gán vào field.",
          why: "Validator after phải trả về giá trị; giá trị trả về thay giá trị cũ (https://pydantic.dev/docs/validation/latest/concepts/validators/).",
        },
      ],
    },
    {
      title: "Strict mode: bật ở đâu",
      table: {
        head: ["Cách bật", "Phạm vi"],
        rows: [
          {
            cells: ["`model_validate(data, strict=True)`", "Chỉ lần validate đó"],
            why: "`TypeAdapter` cũng nhận `strict=True` ở các method validate (https://pydantic.dev/docs/validation/latest/concepts/strict_mode/).",
          },
          ["`Field(strict=True)` hoặc `Annotated[int, Strict()]`", "Một field, kể cả khi model đang ở lax mode"],
          ["`StrictInt`, `StrictStr`, `StrictBool`", "Alias có sẵn cho từng kiểu"],
          {
            cells: ["`model_config = ConfigDict(strict=True)`", "Cả model; field mở lại bằng `Field(strict=False)`"],
            why: "Strict thường chỉ nhận đúng instance của kiểu, nên `'123'` cho field `int` báo lỗi (https://pydantic.dev/docs/validation/latest/concepts/strict_mode/).",
          },
        ],
      },
      points: [
        {
          t: "**Strict lỏng hơn với JSON**: `validate_json` vẫn nhận chuỗi ngày cho `date`, còn `validate_python` thì báo `date_type`.",
          why: "JSON không có kiểu ngày nên strict mode cho phép chuỗi khi input là JSON (https://pydantic.dev/docs/validation/latest/concepts/strict_mode/).",
        },
      ],
    },
    {
      title: "Validator mode, serializer, TypeAdapter, strict",
      code: {
        lang: "python",
        lines: [
          "from datetime import date",
          "from typing import Annotated",
          "from pydantic import (AfterValidator, BaseModel, BeforeValidator, Field, TypeAdapter,",
          "                      ValidationError, WrapValidator, field_serializer, model_validator)",
          "",
          "def log(tag):",
          "    def f(v):",
          "        print(tag, repr(v))",
          "        return v",
          "    return f",
          "",
          "Sku = Annotated[str, BeforeValidator(log(\"before-1\")), BeforeValidator(log(\"before-2\")),",
          "                AfterValidator(log(\"after-1\")), AfterValidator(str.upper)]",
          ["print(TypeAdapter(Sku).validate_python(\"ab-1\"))", "→ in `before-2`, `before-1`, `after-1` rồi `AB-1`."],
          "",
          "def zero_on_error(v, handler):",
          "    try:",
          ["        return handler(v)", "Chạy bước validate của Pydantic."],
          "    except ValidationError:",
          "        return 0",
          "",
          ["print(TypeAdapter(Annotated[int, WrapValidator(zero_on_error)]).validate_python(\"x\"))", "→ `0`."],
          "",
          "class Booking(BaseModel):",
          "    start: date",
          "    end: date",
          "    note: str | None = None",
          "",
          "    @model_validator(mode=\"after\")",
          "    def check_range(self):",
          "        if self.end < self.start:",
          "            raise ValueError(\"end phải sau start\")",
          ["        return self", "Quên `return self` là sai."],
          "",
          "    @field_serializer(\"start\", \"end\")",
          "    def as_text(self, d: date) -> str:",
          "        return d.strftime(\"%d/%m/%Y\")",
          "",
          "try:",
          "    Booking(start=\"2026-12-05\", end=\"2026-12-01\")",
          "except ValidationError as e:",
          ["    print(e.errors()[0][\"type\"])", "→ `value_error`."],
          "",
          "b = Booking.model_validate_json('{\"start\": \"2026-12-01\", \"end\": \"2026-12-05\"}')",
          ["print(b.model_dump())", "→ `{'start': '01/12/2026', 'end': '05/12/2026', 'note': None}`."],
          ["print(b.model_dump(exclude_unset=True))", "→ không có `note` vì client không gửi."],
          "",
          ["ta = TypeAdapter(list[Booking])", "Tạo một lần, dùng lại."],
          "items = ta.validate_json(b'[{\"start\": \"2026-01-01\", \"end\": \"2026-01-02\"}]')",
          ["print(ta.dump_json(items))", "→ `b'[{\"start\":\"01/01/2026\",\"end\":\"02/01/2026\",\"note\":null}]'`."],
          "",
          "class Order(BaseModel):",
          "    qty: Annotated[int, Field(strict=True, gt=0)]",
          "    page: int",
          "",
          ["print(Order.model_validate({\"qty\": 2, \"page\": \"3\"}))", "→ `qty=2 page=3`: `page` vẫn lax."],
          "try:",
          "    Order.model_validate({\"qty\": \"2\", \"page\": \"3\"})",
          "except ValidationError as e:",
          ["    print(e.errors()[0][\"loc\"], e.errors()[0][\"type\"])", "→ `('qty',) int_type`."],
          ["print(TypeAdapter(date).validate_json('\"2000-01-01\"', strict=True))", "→ `2000-01-01`: JSON strict vẫn nhận chuỗi ngày."],
        ],
      },
    },
  ],
  tips: [
    { t: "Hỏi \"validator chạy khi nào?\": nói mode trước, rồi thứ tự before phải sang trái, after trái sang phải.", why: "Câu trả lời giải thích luôn vì sao validator after không cứu được dữ liệu sai định dạng. Lax mode và đổi tên v1 → v2: xem FastAPI in Depth." },
  ],
  cards: [
    ["Validator nào chạy được khi chuỗi ngày sai định dạng?", "`before` hoặc `wrap`, vì chạy trước bước parse; `after` không chạy khi parse đã lỗi."],
    ["Strict mode có nhận `\"2000-01-01\"` cho field `date` không?", "Có nếu input là JSON (`validate_json`); không nếu input là Python (`validate_python`)."],
    ["Validate `list[User]` từ JSON mà không tạo model bọc ngoài?", "Dùng `TypeAdapter(list[User]).validate_json(...)`, tạo adapter một lần ở cấp module."],
  ],
});
