BK.topic({
  id: "dist-lock",
  track: "sd",
  section: "sd-tech",
  title: "Distributed Lock",
  goal: "Khoá tài nguyên xuyên nhiều máy an toàn với TTL và fencing token",
  needs: ["redis", "cap"],
  tldr: {
    t: "Nhiều server tranh tài nguyên thì khoá bằng Redis (`SET key NX PX ttl`) hoặc DB (`SELECT ... FOR UPDATE`). Process pause làm lock TTL mất an toàn, cần **fencing token**.",
    why: "Redis chạy lệnh tuần tự nên chỉ một client tạo được key. Nhưng GC pause có thể vượt TTL mà holder không biết. Cho tối đa N holder cùng lúc thì xem Global Concurrency Limit.",
  },
  story: {
    problem: "`mutex` chỉ có tác dụng trong một server; 10 instance vẫn có thể cùng bán chiếc ghế cuối.",
    idea: "Dùng kho chung có thao tác atomic làm trọng tài, gắn TTL để lock tự nhả khi holder chết.",
    tradeoff: "Holder chậm hơn TTL vẫn tưởng mình giữ lock; trọng tài thành điểm phụ thuộc.",
  },
  points: [
    {
      t: "**Database lock** — `SELECT ... FOR UPDATE` trong transaction.",
      why: "Không cần hạ tầng thêm, lock tự nhả khi connection chết. Nhưng phải giữ connection suốt thời gian lock.",
    },
    {
      t: "**Redlock** — lấy lock trên N node Redis độc lập; thành công khi đa số chấp nhận trong thời gian dưới TTL.",
      why: "Ví dụ 5 node thì cần ít nhất 3. Các node là master độc lập, không replica: replication bất đồng bộ nên failover sang replica chưa nhận lock cho hai client cùng giữ. Node restart mất dữ liệu cũng phá an toàn, nên trì hoãn restart lâu hơn TTL (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/).",
    },
    {
      t: "**Process pause vượt TTL** — A lấy lock TTL 10s, GC pause 11s, B lấy lock; A tỉnh dậy vẫn ghi.",
      why: "Lock hết hạn theo đồng hồ của Redis, còn với A dòng code tiếp theo chạy ngay sau lần kiểm tra lock. Redis không dùng monotonic clock cho TTL, nên chỉnh giờ server cũng làm lock hết sớm.",
    },
    {
      t: "**Fencing token** — số tăng dần mỗi lần acquire; resource từ chối token nhỏ hơn token lớn nhất đã thấy.",
      why: "A cầm 33, B cầm 34 và ghi trước. Resource nhớ 34 nên từ chối A.",
    },
    {
      t: "+ **Nhả lock bằng compare-and-delete** — value ngẫu nhiên riêng mỗi holder; chỉ xoá khi value còn khớp, bằng Lua hoặc `DELEX … IFEQ` (Redis 8.4).",
      why: "`DEL` trần có thể xoá lock của client khác khi lock cũ đã hết hạn (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). `DELEX key IFEQ value` chỉ xoá khi value bằng giá trị đưa vào, có từ Redis 8.4 (https://redis.io/docs/latest/commands/delex/).",
    },
    {
      t: "+ **Gia hạn lease** — TTL ngắn, việc dài thì gia hạn giữa chừng bằng script chỉ kéo TTL khi value còn là của mình.",
      why: "Gia hạn không chứng minh lock còn đó khi process pause, nên vẫn cần fencing token. Giới hạn số lần gia hạn để lock không bị giữ mãi (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/).",
    },
    "+ Dùng cho: giữ ghế 10 phút khi checkout (Ticketmaster), tránh 2 worker xử lý cùng job (lock theo `job_id`).",
  ],
  cards: [
    [
      "Vì sao Redlock chưa đủ an toàn?",
      "Process pause có thể vượt TTL; lock hết hạn, client khác lấy lock trong khi client cũ vẫn tưởng mình giữ.",
    ],
    [
      "Fencing token hoạt động thế nào?",
      "Mỗi lần lấy lock nhận một số tăng dần; storage nhớ token lớn nhất và từ chối token nhỏ hơn.",
    ],
  ],
});
