BK.topic({
  id: "conc-actor-model",
  track: "cs",
  section: "cs-async",
  title: "Actor Model",
  goal: "Tránh lock bằng message passing và xử lý mailbox đầy",
  needs: ["async-concurrency-models"],
  tldr: {
    t: "**Actor** giữ trạng thái riêng và một mailbox; xử lý **từng message một**. Bên ngoài chỉ gửi message, không chạm vào trạng thái, nên không cần lock.",
    why: "Chỉ actor chạm vào trạng thái của nó, nên không có dữ liệu chung để race. Erlang gọi chúng là process vì không chia sẻ dữ liệu (https://www.erlang.org/doc/system/conc_prog.html).",
  },
  story: {
    problem: "Ví tiền mỗi user bị nhiều thread sửa; thêm lock rồi lại deadlock khi chuyển tiền giữa hai ví.",
    idea: "Mỗi ví là một actor; chuyển tiền là gửi message rút ở ví này, nạp ở ví kia.",
    tradeoff: "Mất transaction atomic qua nhiều actor, và mailbox có thể đầy hoặc một actor thành nút cổ chai.",
  },
  diagrams: [
    {
      src: "content/svg/conc-actor-model.svg",
      caption: "Bên gửi chỉ đưa message vào mailbox, actor lấy từng cái một, và khi mailbox có giới hạn đã đầy thì message mới đi sang dead letters.",
      source: "https://doc.akka.io/libraries/akka-core/current/typed/mailboxes.html",
    },
  ],
  table: {
    head: ["Khía cạnh", "Erlang/Elixir", "Akka (JVM)", "Go channel"],
    rows: [
      {
        cells: ["Đơn vị", "Process nhẹ, không chia sẻ bộ nhớ", "Actor, chạy chung trên ít thread", "Goroutine + channel, không phải actor"],
        why: "Akka cho mỗi actor cảm giác có thread riêng nhưng chạy nhiều actor trên vài thread thật (https://doc.akka.io/libraries/akka-core/current/general/actors.html).",
      },
      {
        cells: ["Mailbox", "Queue riêng mỗi process, selective receive", "Mặc định không giới hạn, chọn được bounded", "Channel có buffer cố định"],
        why: "`receive` của Erlang bỏ qua message không khớp mẫu, để nó lại trong queue (https://www.erlang.org/doc/system/conc_prog.html).",
      },
      {
        cells: ["Mailbox đầy", "Queue dài làm `receive` chọn lọc chậm", "Đẩy sang dead letters, hoặc chặn bên gửi", "Bên gửi bị chặn"],
        why: "Erlang `receive` có thể phải duyệt cả queue (https://www.erlang.org/doc/system/eff_guide_processes.html). Bounded mailbox của Akka chuyển message mới sang `deadletters`; chặn bên gửi chỉ khi đặt `mailbox-push-timeout-time` (https://doc.akka.io/libraries/akka-core/current/typed/mailboxes.html).",
      },
      {
        cells: ["Lỗi", "Link: process chết thì báo process liên kết", "Cha giám sát con, restart theo chiến lược", "Panic làm chết cả chương trình"],
        why: "Exit bất thường giết luôn process liên kết, trừ khi nó bật `trap_exit` để nhận lỗi như message (https://www.erlang.org/doc/system/robustness.html).",
      },
    ],
  },
  points: [
    {
      t: "**Thứ tự chỉ giữ trong từng cặp gửi–nhận.** A gửi B hai message thì đến đúng thứ tự; A và C gửi thì xen nhau.",
      why: "Erlang bảo đảm thứ tự tín hiệu từ một bên gửi tới một bên nhận (https://www.erlang.org/doc/system/ref_man_processes.html).",
    },
    {
      t: "**Mailbox đầy: chọn chính sách như queue.** Chặn bên gửi, bỏ message (dead letters), hoặc trả lỗi để bên gửi thử lại.",
      why: "Mailbox không giới hạn chỉ dời quá tải sang bộ nhớ; actor chậm hơn tốc độ gửi thì sớm muộn cũng hết RAM (`async-backpressure`).",
    },
    {
      t: "**Một actor là một hàng tuần tự.** Actor nóng (một bộ đếm toàn cục) thành nút cổ chai; chia theo key thành nhiều actor.",
      why: "Mỗi actor xử lý từng message một, nên throughput của nó là trần của mọi thứ đi qua nó.",
    },
    {
      t: "**Hai actor chờ trả lời của nhau là deadlock.** A `ask` B và chờ; B xử lý message đó lại `ask` A và chờ.",
      why: "Không có lock nhưng vẫn có vòng chờ; tránh bằng gửi một chiều, hoặc timeout trên mọi `ask`.",
    },
    {
      t: "**\"Let it crash\" cần supervisor.** Actor lỗi thì chết và được khởi động lại với trạng thái sạch, thay vì cố sửa trạng thái hỏng.",
      why: "Trạng thái nằm gọn trong actor nên restart không ảnh hưởng actor khác (https://doc.akka.io/libraries/akka-core/current/general/actors.html).",
    },
    {
      t: "**Không chia sẻ object có thể sửa qua message.** Gửi tham chiếu tới object mutable là quay lại chia sẻ bộ nhớ.",
      why: "Erlang chép dữ liệu message giữa process nên không gặp (https://www.erlang.org/doc/system/eff_guide_processes.html); JVM và Python phải tự gửi dữ liệu bất biến.",
    },
    {
      t: "**Go: share memory by communicating**, nhưng đếm tham chiếu thì một mutex quanh số nguyên vẫn gọn hơn.",
      why: "Chính Effective Go nói đừng đẩy ý này tới cực đoan (https://go.dev/doc/effective_go).",
    },
  ],
  sections: [
    {
      title: "Python asyncio: actor với mailbox có giới hạn",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          "class Wallet:",
          "    def __init__(self, balance, capacity=8):",
          ["        self.balance = balance", "Chỉ coroutine `run` chạm vào biến này."],
          "        self.mailbox = asyncio.Queue(maxsize=capacity)",
          "",
          "    async def run(self):",
          "        while True:",
          ["            op, amount, reply = await self.mailbox.get()", "Lấy từng message một: không cần lock."],
          "            if op == \"withdraw\" and self.balance < amount:",
          "                reply.set_result(False)",
          "            else:",
          "                self.balance += amount if op == \"deposit\" else -amount",
          "                reply.set_result(True)",
          "",
          "    def ask(self, op, amount):",
          "        reply = asyncio.get_running_loop().create_future()",
          ["        self.mailbox.put_nowait((op, amount, reply))", "Mailbox đầy thì ném `QueueFull`: bên gửi biết ngay để từ chối hoặc thử lại."],
          "        return reply",
          "",
          "async def main():",
          "    w = Wallet(100)",
          "    actor = asyncio.create_task(w.run())",
          "    replies = [w.ask(\"withdraw\", 30) for _ in range(5)]",
          ["    ok = await asyncio.wait_for(asyncio.gather(*replies), 1)", "Mọi `ask` có timeout."],
          "    assert ok == [True, True, True, False, False] and w.balance == 10",
          "",
          "    full = Wallet(0, capacity=2)",
          ["    full.ask(\"deposit\", 1); full.ask(\"deposit\", 1)", "Chưa chạy `run`: mailbox không ai lấy."],
          "    try:",
          "        full.ask(\"deposit\", 1)",
          "    except asyncio.QueueFull:",
          "        print(\"ok\", w.balance, \"mailbox đầy\")",
          "    actor.cancel()",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Đề xuất actor thì nói luôn cái giá: không có transaction qua nhiều actor, cần tính mailbox đầy và actor nóng.",
    "Ở mức hệ thống, actor theo key giống partition của Kafka: mỗi key một hàng tuần tự, nhiều key thì song song.",
  ],
  cards: [
    ["Actor tránh lock bằng cách nào?", "Trạng thái chỉ do actor sở hữu, xử lý từng message một; bên ngoài chỉ gửi message."],
    ["Vì sao gửi object mutable qua message phá actor model?", "Hai actor cùng giữ tham chiếu nên lại chia sẻ bộ nhớ và race. Gửi dữ liệu bất biến hoặc bản sao."],
    ["Actor model còn deadlock được không?", "Có: hai actor cùng `ask` nhau và chờ trả lời. Dùng gửi một chiều hoặc timeout."],
  ],
});
