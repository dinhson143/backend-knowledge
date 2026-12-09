BK.topic({
  id: "lld-connect-four",
  track: "lld",
  section: "lld-problems",
  title: "Lời giải LLD: Connect Four",
  goal: "Thiết kế Connect Four theo năm bước, code xét thắng từ ô vừa đặt",
  needs: ["lld-delivery", "lld-problems-list"],
  tldr: {
    t: "Ba class: `Game` điều phối lượt và kết quả, `Board` giữ lưới và luật đặt quân, `Player` chỉ là dữ liệu. **Xét thắng từ ô vừa đặt** theo bốn hướng.",
    why: "Chỉ quân vừa đặt tạo được chuỗi mới, nên đếm hai phía của ô đó trên bốn trục là đủ: mỗi trục tối đa 6 ô, không quét cả bàn. Phạm vi và chia class theo bài Connect Four của Hello Interview (https://www.hellointerview.com/learn/low-level-design/problem-breakdowns/connect-four).",
  },
  story: {
    problem: "Code dồn vào một hàm `play()`: lưới, lượt, xét thắng trộn nhau, hỏi “thêm bot” là sửa khắp nơi.",
    idea: "`Board` biết luật hình học, `Game` biết luật lượt chơi; mỗi luật nằm ở class giữ state của nó.",
    tradeoff: "Thêm một class và một lớp gọi hàm cho đề nhỏ; đổi lại thêm bot hay undo không đụng luật thắng.",
  },
  diagrams: [
    {
      src: "content/svg/lld-connect-four-make-move.svg",
      caption: "An thả quân vào cột 3 để lấp giữa chuỗi đỏ ở hàng đáy: `place` tính hàng từ `heights`, `wins_at` đếm hai phía trên trục ngang được 1 + 2 + 1 = 4.",
      source: "https://www.hellointerview.com/learn/low-level-design/problem-breakdowns/connect-four",
    },
  ],
  sections: [
    {
      title: "Bước 1: Requirements",
      intro: "Đề chỉ một câu “thiết kế Connect Four”, nên phút đầu hỏi để chốt luật chơi, cách báo lỗi và phạm vi.",
      points: [
        {
          t: "**Câu hỏi làm rõ** — Bàn cố định 6×7 hay tuỳ chỉnh, mấy người chơi, nước đi sai thì báo thế nào, có cần undo không.",
          why: "Mỗi câu trả lời đổi một chỗ của thiết kế: bàn tuỳ chỉnh thành tham số constructor, nhiều người chơi đổi cách đổi lượt, undo thêm stack lịch sử. Hỏi trước thì code một lần.",
        },
        {
          t: "**Ngoài phạm vi** — UI, nhiều ván cùng lúc, lịch sử nước đi, undo, kích thước bàn tuỳ chỉnh.",
          why: "Danh sách này lấy theo bài Connect Four của Hello Interview. Ghi rõ lên bảng để khi interviewer hỏi thêm, bạn biết đó là câu mở rộng chứ không phải lỗi thiếu.",
        },
      ],
      table: {
        head: ["#", "Yêu cầu"],
        rows: [
          ["R1", "Hai người lần lượt thả quân vào một cột của bàn 6 hàng × 7 cột."],
          ["R2", "Quân rơi xuống ô trống thấp nhất của cột đã chọn."],
          ["R3", "Bốn quân liền ngang, dọc hoặc chéo thì thắng; bàn đầy thì hoà."],
          {
            cells: ["R4", "Từ chối nước sai: cột đầy, ngoài bàn, sai lượt, ván đã kết thúc."],
            why: "R4 là nơi interviewer hay thử edge case. Báo bằng exception có tên (`InvalidMove`) để chỗ gọi phân biệt lỗi nghiệp vụ với bug lập trình.",
          },
        ],
      },
    },
    {
      title: "Bước 2: Entities",
      intro: "Danh từ có state thay đổi hoặc giữ luật thành class; thông tin chỉ gắn vào object khác thành field hoặc enum.",
      table: {
        head: ["Danh từ", "Thành", "Lý do"],
        rows: [
          ["Game", "Class điều phối.", "Giữ lượt hiện tại, trạng thái ván và người thắng."],
          ["Board", "Class giữ state.", "Giữ lưới và luật hình học: rơi quân, đầy cột, bốn liền."],
          {
            cells: ["Player", "Dataclass bất biến.", "Chỉ có tên và màu quân, không có luật."],
            why: "Player không đổi sau khi tạo, nên `@dataclass(frozen=True)` cho so sánh bằng giá trị và chặn gán nhầm. Khi thêm bot, Player mới có hành vi chọn cột.",
          },
          ["Quân, màu quân", "Enum `Color`.", "Ô trong lưới chỉ cần biết màu nào chiếm, không cần object riêng."],
          {
            cells: ["Trạng thái ván", "Enum `State`.", "Ba giá trị IN_PROGRESS, WON, DRAW thay cho nhiều cờ boolean."],
            why: "Hai cờ `is_over` và `has_winner` cho phép tổ hợp vô nghĩa như “chưa kết thúc mà đã có người thắng”. Enum chỉ cho đúng ba trạng thái hợp lệ.",
          },
          {
            cells: ["Move, Cell", "Không thành class.", "Nước đi chỉ là số cột; ô chỉ là phần tử của lưới."],
            why: "Tạo class `Move` hay `Cell` khi chưa có hành vi là thêm code không được chấm. Khi thêm undo thì `Move` mới cần, vì phải nhớ hàng và cột để gỡ.",
          },
        ],
      },
    },
    {
      title: "Bước 3: Class design",
      intro: "Luật đặt ở class giữ state liên quan: luật lượt ở `Game`, luật hình học ở `Board`.",
      table: {
        head: ["Class", "State", "Method public", "Luật giữ"],
        rows: [
          {
            cells: ["`Game`", "`players`, `turn`, `state`, `winner`, `board`.", "`make_move(player, col)` trả về `State`.", "Đúng lượt, ván chưa kết thúc, đổi lượt sau nước hợp lệ."],
            why: "`make_move` là method chính thể hiện các class phối hợp: kiểm lượt, gọi `Board.place`, hỏi `Board.wins_at`, rồi mới đổi lượt. Game không đọc lưới trực tiếp.",
          },
          {
            cells: ["`Board`", "`grid`, `heights` mỗi cột, `filled`.", "`can_place`, `place`, `wins_at`, `is_full`.", "Quân rơi đáy, cột đầy, bốn liền một hàng."],
            why: "`heights[col]` cho biết ô trống thấp nhất ngay, không phải quét cột. `filled` đếm số quân để `is_full` là O(1). Board không biết ai đang tới lượt.",
          },
          ["`Player`", "`name`, `color`.", "Không có method.", "Không giữ luật nào."],
        ],
      },
    },
    {
      title: "Một nước đi qua make_move",
      intro: "Đỏ đã có quân ở cột 1, 2, 4 hàng đáy; An thả quân vào cột 3.",
      flow: true,
      points: [
        {
          t: "**Kiểm lượt** — `Game` từ chối nếu ván đã kết thúc hoặc chưa tới lượt người gọi.",
          why: "Luật lượt nằm ở `Game` vì `Game` giữ `turn` và `state`. `Board` không biết ai đang chơi, nên thêm bot hay ba người chơi không đụng luật hình học.",
        },
        {
          t: "**Đặt quân** — `place(3, RED)` lấy hàng từ `heights[3]`, ghi lưới rồi tăng `heights[3]`.",
          why: "`heights` lưu số quân mỗi cột, cũng là hàng trống thấp nhất, nên đặt quân là O(1) thay vì quét cột. Cột đầy hay ngoài bàn thì ném `InvalidMove` trước khi ghi, nên nước sai không đổi lưới.",
        },
        {
          t: "**Xét thắng từ ô vừa đặt** — Mỗi trục tính 1 cộng số quân cùng màu ở hai phía.",
          why: "Chỉ ô vừa đặt mới có thể tạo chuỗi bốn mới, nên không cần quét cả bàn. Đếm cả hai phía bắt được quân lấp giữa chuỗi: ở đây trái 2, phải 1, tổng 4.",
        },
        {
          t: "**Chốt kết quả** — Đủ bốn thì WON; không thì bàn đầy là DRAW; còn lại đổi lượt.",
          why: "Kiểm thắng trước kiểm đầy vì nước cuối vừa lấp bàn vừa tạo bốn liền vẫn là thắng. Chỉ đổi lượt khi ván còn tiếp tục, nên `turn` không nhảy sau nước kết thúc ván.",
        },
      ],
    },
    {
      title: "Bước 4: Implementation (Python 3.12+)",
      intro: "Code chạy được; đã thử thắng ngang, dọc, hai chéo, quân lấp giữa chuỗi, hoà bàn đầy và bốn lỗi của R4.",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "from enum import Enum",
          "",
          ["class Color(Enum):","Màu quân là giá trị ô trong lưới; `None` là ô trống."],
          "    RED = \"R\"",
          "    YELLOW = \"Y\"",
          "",
          "class State(Enum):",
          "    IN_PROGRESS = 1",
          "    WON = 2",
          "    DRAW = 3",
          "",
          "@dataclass(frozen=True)",
          "class Player:",
          "    name: str",
          "    color: Color",
          "",
          ["class InvalidMove(Exception):","Lỗi nghiệp vụ có tên riêng, phủ cả bốn trường hợp của R4."],
          "    pass",
          "",
          "class Board:",
          ["    DIRS = ((0, 1), (1, 0), (1, 1), (1, -1))","Bốn trục: ngang, dọc, chéo lên phải, chéo lên trái. Chiều ngược lại lấy bằng `-dr, -dc`."],
          "",
          "    def __init__(self, rows=6, cols=7):",
          "        self.rows, self.cols = rows, cols",
          "        self.grid = [[None] * cols for _ in range(rows)]",
          ["        self.heights = [0] * cols","Số quân mỗi cột cũng là hàng trống thấp nhất, nên `place` là O(1)."],
          "        self.filled = 0",
          "",
          "    def can_place(self, col):",
          "        return 0 <= col < self.cols and self.heights[col] < self.rows",
          "",
          "    def place(self, col, color):",
          ["        if not self.can_place(col):","Kiểm trước khi ghi: nước sai không làm đổi lưới."],
          "            raise InvalidMove(f\"cột {col} đầy hoặc ngoài bàn\")",
          "        row = self.heights[col]",
          "        self.grid[row][col] = color",
          "        self.heights[col] += 1",
          "        self.filled += 1",
          "        return row",
          "",
          "    def is_full(self):",
          "        return self.filled == self.rows * self.cols",
          "",
          "    def count(self, row, col, dr, dc, color):",
          "        n, r, c = 0, row + dr, col + dc",
          "        while 0 <= r < self.rows and 0 <= c < self.cols and self.grid[r][c] == color:",
          "            n, r, c = n + 1, r + dr, c + dc",
          "        return n",
          "",
          ["    def wins_at(self, row, col, k=4):","Chỉ xét từ ô vừa đặt: 1 + số quân cùng màu ở hai phía, trên mỗi trục."],
          "        color = self.grid[row][col]",
          "        return any(1 + self.count(row, col, dr, dc, color)",
          "                   + self.count(row, col, -dr, -dc, color) >= k",
          "                   for dr, dc in self.DIRS)",
          "",
          "class Game:",
          "    def __init__(self, p1, p2, board=None):",
          "        self.players = (p1, p2)",
          "        self.board = board or Board()",
          "        self.turn = 0",
          "        self.state = State.IN_PROGRESS",
          "        self.winner = None",
          "",
          "    def make_move(self, player, col):",
          "        if self.state is not State.IN_PROGRESS:",
          "            raise InvalidMove(\"ván đã kết thúc\")",
          ["        if player != self.players[self.turn]:","Luật lượt nằm ở `Game`; `Board` không biết ai đang chơi."],
          "            raise InvalidMove(f\"chưa tới lượt {player.name}\")",
          "        row = self.board.place(col, player.color)",
          ["        if self.board.wins_at(row, col):","Kiểm thắng trước kiểm đầy: nước cuối vừa lấp bàn vừa tạo bốn liền là thắng."],
          "            self.state, self.winner = State.WON, player",
          "        elif self.board.is_full():",
          "            self.state = State.DRAW",
          "        else:",
          ["            self.turn = 1 - self.turn","Chỉ đổi lượt khi ván còn tiếp tục."],
          "        return self.state",
        ],
      },
    },
    {
      title: "Edge case cần dò tay",
      points: [
        {
          t: "**Quân lấp giữa chuỗi** — Đếm cả hai phía của ô vừa đặt, không chỉ đi một chiều.",
          why: "Đặt vào cột 2 khi đã có quân cùng màu ở cột 0, 1 và 3 tạo chuỗi bốn mà ô mới nằm giữa. Chỉ đếm một chiều sẽ bỏ sót thắng này.",
        },
        {
          t: "**Thắng ở nước cuối** — Kiểm thắng trước rồi mới kiểm bàn đầy.",
          why: "Nước thứ 42 vừa lấp bàn vừa tạo bốn liền thì là thắng, không phải hoà. Đảo thứ tự hai lệnh `if` sẽ báo hoà sai.",
        },
        {
          t: "**Nước đi sai không đổi state** — Kiểm hết điều kiện trước khi ghi vào lưới.",
          why: "`Board.place` ném lỗi trước khi sửa `grid`, và `Game` chỉ đổi lượt sau khi đặt thành công. Nhờ vậy người chơi đi sai vẫn giữ lượt.",
        },
      ],
    },
    {
      title: "Bước 5: Extensibility",
      intro: "Mỗi câu mở rộng chỉ ra state đổi ở đâu và class nào thêm, không viết lại luật thắng.",
      table: {
        head: ["Câu hỏi", "Đổi thiết kế", "Sửa ở đâu"],
        rows: [
          {
            cells: ["Bàn N×M, cần K quân để thắng", "`Board` đã nhận `rows`, `cols`; chỉ cần đưa `k` thành field.", "Constructor `Board` và lời gọi `wins_at`."],
            why: "`wins_at` đã có tham số `k` nhưng `make_move` chưa truyền, nên lưu `k` trong `Board` là đủ. Xét thắng theo vector hướng không phụ thuộc kích thước bàn. Viết bốn hàm `check_horizontal`, `check_vertical`… riêng thì mỗi lần đổi luật phải sửa cả bốn.",
          },
          {
            cells: ["Undo nước đi", "Stack lịch sử `(row, col)` trong `Game`, thêm `Board.clear(row, col)`.", "`Game`, `Board`; luật thắng giữ nguyên."],
            why: "Undo trả lại lượt và đặt state về IN_PROGRESS nếu ván vừa kết thúc. Muốn undo và redo nhiều loại thao tác thì dùng Command: mỗi nước là object có `execute()` và `undo()`, tự lưu state trước đó. Xem Undo/Redo với Command Pattern.",
          },
          {
            cells: ["Chơi với máy", "Interface `MoveStrategy.choose(board)`; bot là Player có strategy.", "Thêm class bot; `Game` chỉ nhận cột."],
            why: "Thuật toán chọn cột (ngẫu nhiên, minimax) là trục hay đổi nên tách Strategy. `Game` vẫn chỉ kiểm luật, nên bot không đi được nước sai.",
          },
          {
            cells: ["Ba người chơi trở lên", "`players` thành danh sách, lượt là `(turn + 1) % len(players)`.", "`Game` và enum `Color`."],
          },
          {
            cells: ["Nhiều ván chạy song song trên server", "Mỗi ván một `Game` riêng, một lock cho mỗi `Game`.", "Lớp quản lý ván; `Board` giữ nguyên."],
            why: "Hai request cùng ván có thể cùng qua bước kiểm lượt rồi cùng đặt quân. Lock quanh `make_move` biến kiểm và đặt thành một bước; các ván khác nhau không chặn nhau. Xem Concurrency & Deadlock.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói to quy tắc chia luật trước khi code: luật lượt ở `Game`, luật hình học ở `Board`.",
      why: "Interviewer chấm việc luật đặt đúng class. Câu này cũng trả lời trước câu hỏi “thêm bot thì sửa đâu”.",
    },
  ],
  cards: [
    [
      "Vì sao chỉ xét thắng từ ô vừa đặt?",
      "Chuỗi bốn mới chỉ có thể chứa quân vừa đặt, nên đếm hai phía trên bốn trục là đủ, không quét cả bàn.",
    ],
    [
      "Vì sao trạng thái ván là enum thay vì hai cờ boolean?",
      "Enum chỉ cho ba trạng thái hợp lệ; hai cờ cho phép tổ hợp vô nghĩa như chưa kết thúc mà đã có người thắng.",
    ],
    [
      "Vì sao `Move` không thành class ở bản đầu?",
      "Nước đi chỉ là số cột, chưa có hành vi; chỉ khi thêm undo mới cần nhớ hàng và cột.",
    ],
  ],
});
