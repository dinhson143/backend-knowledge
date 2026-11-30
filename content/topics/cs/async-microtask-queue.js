BK.topic({
  id: "async-microtask-queue",
  track: "cs",
  section: "cs-async",
  title: "Microtask & Macrotask",
  goal: "Đoán đúng thứ tự chạy khi trộn Promise và setTimeout",
  needs: ["async-event-loop"],
  tldr: {
    t: "Mỗi vòng event loop chạy **một task** (macrotask: `setTimeout`, sự kiện, I/O), rồi chạy **hết microtask queue** (`Promise.then`, phần sau `await`, `queueMicrotask`). Microtask luôn chen trước task kế tiếp.",
    why: "Microtask sinh thêm microtask vẫn chạy trước task kế tiếp (https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide). Vì vậy `setTimeout(fn, 0)` luôn chạy sau mọi Promise đã resolve.",
  },
  story: {
    problem: "Code dùng `setTimeout(fn, 0)` để \"chạy sau Promise\", vài chỗ đúng, vài chỗ đọc state cũ.",
    idea: "Thuộc một luật: hết code đồng bộ, hết microtask, rồi mới tới một task; lặp lại.",
    tradeoff: "Microtask đệ quy không bao giờ nhường, nên treo trang hoặc chặn I/O như vòng `while` vô hạn.",
  },
  diagrams: [
    {
      src: "content/svg/async-microtask-queue.svg",
      caption: "Mỗi vòng event loop chạy hết code đồng bộ, rồi hết microtask, rồi mới lấy một task; số 1 đến 8 là thứ tự log của ví dụ.",
      source: "https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide",
    },
  ],
  table: {
    head: ["Queue", "Ai đưa vào", "Chạy khi"],
    rows: [
      {
        cells: ["Task (macrotask)", "`setTimeout`, `setInterval`, sự kiện, I/O", "Mỗi vòng lấy một task"],
        why: "Chạy script, sự kiện người dùng, timer hết hạn đều sinh task (https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide).",
      },
      {
        cells: ["Microtask", "`then`/`catch`/`finally`, sau `await`, `queueMicrotask`", "Ngay khi call stack rỗng, chạy tới hết"],
        why: "Task vừa xong và không còn JS nào trên stack thì loop chạy toàn bộ microtask queue.",
      },
      {
        cells: ["`process.nextTick` (Node.js)", "`process.nextTick(fn)`", "Ngay sau thao tác hiện tại, trước microtask"],
        why: "Mỗi lần next tick queue cạn, Node.js chạy cạn microtask queue ngay sau (https://nodejs.org/api/process.html).",
      },
      {
        cells: ["`setImmediate` (Node.js)", "`setImmediate(fn)`", "Phase check, sau poll I/O"],
        why: "Trong callback I/O, `setImmediate` luôn chạy trước `setTimeout(0)`; ở module chính thì thứ tự không xác định (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
      },
    ],
  },
  points: [
    {
      t: "**Phần trước `await` chạy đồng bộ**, phần sau thành microtask. Hàm `async` không nhường gì cho tới `await` đầu tiên.",
      why: "Một hàm `async` không có `await` chạy trọn trong lượt gọi, như hàm thường trả về Promise.",
    },
    {
      t: "**`then` nối chuỗi xếp từng nấc.** `then 2` chỉ vào queue khi `then 1` chạy xong, nên microtask khác có thể chen giữa.",
      why: "Mỗi `then` trả Promise mới; Promise đó resolve mới đưa callback kế vào queue.",
    },
    {
      t: "**Microtask đệ quy làm đói task.** Trình duyệt không vẽ lại, Node.js không tới được phase poll để đọc socket.",
      why: "Loop chạy hết hàng đợi microtask rồi mới sang bước kế, mà microtask mới sinh ra vẫn vào hàng đợi đó nên không bao giờ hết. `process.nextTick` đệ quy cũng chặn I/O như vậy (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
    },
    {
      t: "**Node.js: ưu tiên `queueMicrotask` hoặc `setImmediate` hơn `process.nextTick`** khi chỉ cần \"chạy sau\".",
      why: "`queueMicrotask` chạy được ở mọi runtime JS (https://nodejs.org/api/process.html). Hướng dẫn event loop khuyên `setImmediate` vì dễ đoán hơn (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
    },
    {
      t: "**CommonJS và ES module cho thứ tự khác nhau.** CJS: `nextTick` trước `queueMicrotask`; ESM: ngược lại.",
      why: "ESM vốn đã chạy bên trong microtask queue, nên microtask chạy trước next tick queue (https://nodejs.org/api/process.html).",
    },
    {
      t: "**Python asyncio không có hai tầng này.** `call_soon` và Task sẵn sàng cùng nằm một hàng FIFO; không có \"microtask chen trước\".",
      why: "Callback chạy theo thứ tự đăng ký (https://docs.python.org/3/library/asyncio-eventloop.html). Code đúng không nên dựa vào thứ tự lập lịch.",
    },
  ],
  sections: [
    {
      title: "Đoán thứ tự (chạy bằng `node file.cjs`)",
      code: {
        lang: "javascript",
        lines: [
          "const log = [];",
          ["setTimeout(() => log.push(\"timeout\"), 0);", "Task: chờ tới vòng sau."],
          "Promise.resolve()",
          "  .then(() => log.push(\"then 1\"))",
          ["  .then(() => log.push(\"then 2\"));", "Chỉ vào queue sau khi `then 1` xong."],
          "queueMicrotask(() => log.push(\"queueMicrotask\"));",
          "(async () => {",
          ["  log.push(\"async trước await\");", "Chạy đồng bộ ngay lúc gọi."],
          "  await null;",
          "  log.push(\"async sau await\");",
          "})();",
          ["process.nextTick(() => log.push(\"nextTick\"));", "CJS: next tick queue cạn trước microtask queue."],
          "log.push(\"sync cuối\");",
          "",
          "setTimeout(() => {",
          "  const want = [\"async trước await\", \"sync cuối\", \"nextTick\", \"then 1\",",
          "    \"queueMicrotask\", \"async sau await\", \"then 2\", \"timeout\"];",
          "  if (log.join() !== want.join()) throw new Error(log.join(\" | \"));",
          "  console.log(\"ok:\", log.join(\" | \"));",
          "}, 10);",
        ],
      },
    },
  ],
  tips: [
    "Gặp câu đoán thứ tự log thì chia ba cột: đồng bộ, microtask, task; điền từng dòng rồi đọc từ trái sang phải.",
    "Cần nhường cho trình duyệt vẽ lại thì dùng task (`setTimeout`), không dùng microtask.",
  ],
  cards: [
    ["`setTimeout(fn, 0)` và `Promise.resolve().then(g)`: cái nào chạy trước?", "`g`: microtask chạy hết trước khi loop lấy task kế tiếp."],
    ["Vì sao microtask đệ quy làm treo trang?", "Loop chạy microtask tới khi queue rỗng; queue không bao giờ rỗng nên không tới được task hay bước vẽ."],
    ["Trong hàm `async`, dòng nào chạy đồng bộ?", "Mọi dòng trước `await` đầu tiên; phần sau thành microtask."],
  ],
});
