BK.topic({
  id: "serializability-implementations",
  track: "sd",
  section: "sd-core",
  title: "Serializable: serial, 2PL hay SSI",
  goal: "So sánh ba cách đạt Serializable và chọn theo tải đọc ghi, độ tranh chấp",
  needs: ["db-isolation-anomalies", "db-mvcc"],
  tldr: {
    t: "Serializable: kết quả giống như transaction chạy lần lượt. Ba cách làm: **chạy lần lượt thật**, **2PL** (khoá, bên sau chờ), **SSI** (chạy song song, huỷ một bên khi xung đột).",
    why: "Ba cách trả giá ở ba chỗ khác nhau: chạy lần lượt mất song song, 2PL mất thời gian chờ và gặp deadlock, SSI phải retry. Chọn cách nào là chọn chỗ chịu giá hợp với tải của bạn.",
  },
  story: {
    problem: "Hai bác sĩ cùng xin nghỉ khi chỉ còn hai người trực; Repeatable Read cho cả hai qua, ca trực trống.",
    idea: "Để database bảo đảm kết quả tương đương một thứ tự lần lượt, thay vì app tự đoán chỗ nào cần khoá.",
    tradeoff: "Mỗi cách đổi tính đúng lấy một thứ: song song, thời gian chờ, hoặc tỷ lệ retry.",
  },
  diagrams: [
    {
      src: "content/svg/serializability-implementations-compare.svg",
      caption: "Cùng bài hai bác sĩ xin nghỉ: chạy lần lượt cho T2 thấy kết quả của T1, 2PL rơi vào deadlock rồi huỷ một bên, SSI để cả hai chạy rồi huỷ một bên khi thấy phụ thuộc rw hai chiều.",
      source: "https://wiki.postgresql.org/wiki/SSI",
    },
  ],
  table: {
    head: ["", "Chạy lần lượt", "2PL", "SSI"],
    rows: [
      {
        cells: ["Xử lý xung đột", "Không có xung đột: mỗi lúc một transaction", "Khoá, bên đến sau chờ", "Cho chạy, huỷ một bên khi nguy hiểm"],
        why: "Chạy lần lượt loại bỏ song song nên không cần kiểm soát gì. 2PL ngăn xung đột trước khi xảy ra; SSI để xảy ra rồi kiểm tra trước khi cho commit (https://arxiv.org/abs/1208.4179).",
      },
      {
        cells: ["Đọc có chặn ghi?", "Không áp dụng", "Có: khoá đọc chặn ghi", "Không: chỉ ghi nhận phụ thuộc"],
        why: "Trong 2PL, khoá chia sẻ của người đọc khiến người ghi phải chờ tới khi người đọc commit. SSI dùng khoá SIREAD không chặn ai (https://www.postgresql.org/docs/current/transaction-iso.html).",
      },
      ["Giá phải trả", "Một lõi CPU mỗi partition; transaction phải rất ngắn", "Chờ khoá, deadlock", "CPU theo dõi phụ thuộc, retry"],
      ["Hợp khi", "Dữ liệu vừa RAM, transaction ngắn gói sẵn", "Ghi nhiều, tranh chấp cao trên ít dòng", "Đọc nhiều, tranh chấp thấp"],
      ["Hệ thống tiêu biểu", "H-Store, Redis `MULTI`/`EXEC`", "MySQL InnoDB `SERIALIZABLE`", "PostgreSQL `SERIALIZABLE` (từ 9.1)"],
    ],
  },
  sections: [
    {
      title: "Chạy lần lượt thật sự",
      intro: "Cách đơn giản nhất: một luồng chạy hết transaction này mới tới transaction kia. Nó chỉ nhanh khi đủ bốn điều kiện dưới đây.",
      points: [
        {
          t: "**Dữ liệu nằm trong RAM** — transaction không bao giờ chờ đọc đĩa giữa chừng.",
          why: "Một luồng chờ I/O thì cả hệ thống đứng. H-Store giữ dữ liệu trong bộ nhớ và chạy mỗi lệnh tới khi xong, không bị ngắt (https://www.vldb.org/conf/2007/papers/industrial/p1150-stonebraker.pdf).",
        },
        {
          t: "**Transaction gửi nguyên khối** dưới dạng stored procedure, không hỏi qua lại với app.",
          why: "Nếu luồng duy nhất phải chờ app suy nghĩ hay chờ mạng giữa hai câu lệnh, mọi transaction khác xếp hàng theo. Redis cũng vậy: `MULTI`/`EXEC` hoặc script Lua chạy cả khối, không client nào chen vào giữa (https://redis.io/docs/latest/develop/using-commands/transactions/).",
        },
        {
          t: "**Mỗi partition một luồng** — throughput tăng theo số lõi nếu transaction chỉ đụng một partition.",
          why: "H-Store chia bộ nhớ mỗi máy thành các site logic, mỗi site một lõi và một luồng. Trên TPC-C, prototype đạt 70.416 transaction/giây, nhanh gấp 82 lần một RDBMS thương mại được tinh chỉnh cùng phần cứng.",
        },
        {
          t: "**Transaction đụng nhiều partition** phải phối hợp giữa các luồng, nên chậm hơn hẳn.",
          why: "H-Store chỉ bỏ được kiểm soát đồng thời cho transaction nằm gọn trong một site; loại khác phải chịu thêm chi phí phối hợp. Vì vậy cần chọn khoá partition sao cho phần lớn transaction chỉ đụng một partition, như bài Sharding & Partitioning.",
        },
      ],
    },
    {
      title: "2PL: khoá đọc và khoá ghi giữ tới commit",
      intro: "Two-phase locking: pha một chỉ lấy khoá, pha hai chỉ nhả khoá. Bản strict 2PL mà database dùng nhả mọi khoá lúc commit.",
      flow: true,
      points: [
        {
          t: "**Đọc lấy khoá chia sẻ (S)** — nhiều người đọc cùng giữ được, nhưng người ghi phải chờ.",
          why: "InnoDB định nghĩa khoá S cho phép đọc dòng, khoá X cho phép sửa hoặc xoá; ai giữ X thì mọi yêu cầu khoá khác trên dòng đó phải chờ (https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html). Đây là điểm khác MVCC: người đọc chặn người ghi.",
        },
        {
          t: "**Khoá cả khoảng đã quét**, không chỉ dòng đã thấy, để chặn phantom.",
          why: "Phantom là dòng mới chèn vào khoảng bạn vừa đọc. S2PL cần khoá theo điều kiện, thường làm bằng khoá khoảng trên index (https://arxiv.org/abs/1208.4179). InnoDB dùng next-key lock: khoá bản ghi index cộng khoảng trống trước nó.",
        },
        {
          t: "**Ghi xin khoá độc quyền (X)** — chờ tới khi mọi khoá S trên dòng đó được nhả.",
          why: "Bên ghi không được sửa dữ liệu mà transaction khác đã đọc và chưa commit; nếu được, thứ tự lần lượt sẽ không còn tồn tại.",
        },
        {
          t: "**Giữ mọi khoá tới commit hoặc rollback**, rồi nhả cùng lúc.",
          why: "Nhả sớm thì transaction khác có thể đọc dữ liệu chưa commit hoặc chen vào giữa. PostgreSQL ghi rõ khoá đã lấy thường được giữ tới cuối transaction (https://www.postgresql.org/docs/current/explicit-locking.html).",
        },
        {
          t: "**Vòng chờ thành deadlock**: database huỷ một transaction, app phải retry.",
          why: "Bài hai bác sĩ: cả hai giữ khoá S trên các dòng ca trực, rồi mỗi bên xin khoá X trên dòng của mình, nên chờ khoá S của bên kia. Cách phòng deadlock: xem bài Database Locking.",
        },
      ],
    },
    {
      title: "SSI: chạy trên snapshot, huỷ khi có cấu trúc nguy hiểm",
      intro: "SSI thêm một lớp theo dõi lên snapshot isolation. Năm bước dưới đây theo cách PostgreSQL hiện thực.",
      flow: true,
      points: [
        {
          t: "**Đọc trên snapshot** như Repeatable Read, và để lại khoá **SIREAD** trên dữ liệu đã đọc.",
          why: "Khoá SIREAD (`SIReadLock` trong `pg_locks`) không chặn ai và không gây deadlock; nó chỉ ghi lại \"ai đã đọc gì\" (https://www.postgresql.org/docs/current/transaction-iso.html). Snapshot hoạt động thế nào: xem MVCC & Snapshot.",
        },
        {
          t: "**Ghi đụng khoá SIREAD** của transaction khác tạo một cạnh **rw-conflict** từ người đọc sang người ghi.",
          why: "Cạnh rw nghĩa là người đọc đã thấy bản cũ, nên trong thứ tự lần lượt nó phải đứng trước người ghi. Khoá SIREAD phải giữ cả sau khi người đọc commit, vì xung đột có thể đến muộn (https://arxiv.org/abs/1208.4179).",
        },
        {
          t: "**Kiểm cấu trúc nguy hiểm**: một transaction vừa có cạnh rw đi vào, vừa có cạnh rw đi ra.",
          why: "Mọi vòng trong đồ thị phụ thuộc dưới snapshot isolation đều chứa hai cạnh rw liền nhau. Kiểm cấu trúc này rẻ hơn tìm vòng đầy đủ, nhưng đôi khi huỷ cả lịch thực ra vẫn hợp lệ (false positive).",
        },
        {
          t: "**Huỷ một bên** với lỗi SQLSTATE `40001`; bên còn lại commit bình thường.",
          why: "Trong ví dụ của wiki PostgreSQL, bên commit trước thắng và bên kia bị rollback, nên retry ngay sẽ thành công (https://wiki.postgresql.org/wiki/SSI). Mọi kết quả đã đọc trong transaction bị huỷ phải bỏ đi.",
        },
        {
          t: "**App chạy lại cả transaction** từ `BEGIN`, có giới hạn số lần.",
          why: "Khó đoán trước transaction nào sẽ bị huỷ, nên tài liệu khuyên có một chỗ xử lý chung cho lỗi `40001` thay vì xử lý từng câu lệnh (https://www.postgresql.org/docs/current/transaction-iso.html).",
        },
      ],
    },
    {
      title: "Chọn và vận hành",
      points: [
        {
          t: "**SSI rẻ khi tải đọc nhiều**: theo bài báo, chi phí dưới 7% so với snapshot isolation và vượt rõ 2PL.",
          why: "2PL bắt transaction cập nhật chờ các truy vấn đọc dài, còn SSI cho chúng chạy song song. Trên benchmark nhỏ, riêng việc theo dõi phụ thuộc đọc tốn 10–20% CPU (https://arxiv.org/abs/1208.4179).",
        },
        {
          t: "**Tranh chấp cao trên vài dòng nóng** làm SSI retry liên tục; khoá dòng hoặc ghi tương đối thường tốt hơn.",
          why: "Đây là suy luận từ cơ chế, không phải số đo. SSI chỉ phát hiện xung đột lúc gần commit. Khi xung đột gần như chắc chắn xảy ra, phần lớn lần thử bị huỷ và phải làm lại từ đầu, công đã làm bị bỏ đi. Khoá dòng bắt bên đến sau chờ ngay từ đầu, nên mỗi transaction chỉ chạy một lần.",
        },
        {
          t: "**InnoDB `SERIALIZABLE` là khoá**: khi tắt autocommit, mọi `SELECT` thường thành `SELECT … FOR SHARE`.",
          why: "Vì vậy người đọc chặn người ghi như 2PL. Khi bật autocommit, một `SELECT` đứng riêng vẫn đọc snapshot, không khoá (https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html).",
        },
        {
          t: "**Khai báo `READ ONLY`**; báo cáo dài dùng `READ ONLY DEFERRABLE` để chạy mà không bao giờ bị huỷ.",
          why: "`DEFERRABLE` chờ tới khi có snapshot an toàn rồi mới chạy, không cần khoá SIREAD. Đây là trường hợp duy nhất Serializable chặn còn Repeatable Read thì không (https://www.postgresql.org/docs/current/transaction-iso.html).",
        },
        {
          t: "**Seq scan khoá cả bảng** ở mức predicate, làm tỷ lệ lỗi `40001` tăng.",
          why: "Khoá SIREAD dồn từ dòng lên trang rồi lên cả bảng khi thiếu bộ nhớ. Tăng `max_pred_locks_per_transaction` và để query dùng index giúp giảm huỷ oan (https://www.postgresql.org/docs/current/transaction-iso.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"làm sao đạt Serializable\": nêu cả ba cách và mỗi cách trả giá ở đâu: song song, thời gian chờ, hay retry.",
      why: "Người phỏng vấn muốn thấy bạn biết đây là lựa chọn kỹ thuật, không phải một nút bật trong config.",
    },
    "Bật SSI thì vòng retry `40001` là bắt buộc, kèm metric tỷ lệ retry để biết lúc nào tranh chấp đã quá cao.",
  ],
  cards: [
    ["Vì sao 2PL chậm với tải đọc nhiều?", "Khoá chia sẻ của người đọc giữ tới commit, nên mọi transaction ghi cùng dữ liệu phải chờ truy vấn đọc dài xong."],
    ["SSI phát hiện nguy cơ thế nào?", "Ghi nhận cạnh rw khi ghi đụng khoá SIREAD; transaction có cả cạnh vào lẫn cạnh ra thì huỷ một bên với `40001`."],
    ["Khi nào chạy lần lượt trên một luồng lại nhanh?", "Dữ liệu trong RAM, transaction ngắn gửi nguyên khối, và phần lớn transaction chỉ đụng một partition."],
  ],
  related: ["db-mvcc"],
});
