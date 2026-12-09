BK.topic({
  id: "erasure-coding-durability",
  track: "sd",
  section: "sd-tech",
  title: "Erasure Coding & Durability",
  goal: "Chọn replication hay erasure coding theo dung lượng và độ bền; hiểu số 9 durability",
  needs: ["blob", "replication"],
  tldr: {
    t: "**Erasure coding** chia object thành k mảnh data, tính thêm m mảnh parity; còn đủ k mảnh là dựng lại được. Chịu lỗi như replication mà tốn ít đĩa hơn nhiều.",
    why: "Ceph gọi K là số mảnh data, M là số mảnh coding. Profile mặc định k=2, m=2 chịu mất cùng lúc hai OSD, ngang pool 3 bản, nhưng cần 2 TB cho 1 TB thay vì 3 TB (https://docs.ceph.com/en/latest/rados/operations/erasure-code/). Backblaze lưu mỗi file thành 17 mảnh data và 3 parity, dựng lại từ 17 mảnh bất kỳ (https://www.backblaze.com/docs/cloud-storage-resiliency-durability-and-availability).",
  },
  story: {
    problem: "Giữ 3 bản sao cho hàng trăm PB nghĩa là mua gấp ba số đĩa cho cùng lượng dữ liệu.",
    idea: "Lưu parity thay cho bản sao đầy đủ, trải k + m mảnh trên k + m failure domain.",
    tradeoff: "Đọc khi hỏng và rebuild tốn CPU, mạng hơn; ghi đè một phần object khó.",
  },
  diagrams: [
    {
      src: "content/svg/erasure-coding-durability-rs-6-3.svg",
      caption: "RS 6+3: object thành 6 mảnh data và 3 mảnh parity trên 9 host; mất một host thì đọc 6 mảnh còn lại để dựng lại, tốn 1,5 lần dung lượng thay vì 3 lần.",
      source: "https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html",
    },
  ],
  sections: [
    {
      title: "Ghi một object bằng erasure coding",
      intro: "Bốn bước từ object tới các mảnh nằm trên đĩa. Bước cuối chạy nền suốt đời object.",
      flow: true,
      points: [
        {
          t: "**Chia** — object được cắt thành k phần data, mỗi phần sẽ nằm trên một máy khác nhau.",
          why: "HDFS cắt file thành các striping cell rải qua các block của một block group. Tên policy gồm codec, số block data, số block parity và cỡ cell, như `RS-6-3-1024k` (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
        },
        {
          t: "**Tính parity** — encoder như Reed-Solomon tính m mảnh parity từ k mảnh data.",
          why: "HDFS có năm policy dựng sẵn: `RS-3-2`, `RS-6-3`, `RS-10-4`, `RS-LEGACY-6-3` và `XOR-2-1`; mặc định là `RS-6-3-1024k` (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
        },
        {
          t: "**Rải theo failure domain** — k + m mảnh nằm trên k + m host hoặc rack khác nhau.",
          why: "Hai mảnh chung một host thì host chết là mất hai mảnh cùng lúc. Ceph đặt `crush-failure-domain=host` mặc định, và phần lớn pool erasure coding cần ít nhất k + m failure domain (https://docs.ceph.com/en/latest/rados/operations/erasure-code/).",
        },
        {
          t: "**Kiểm và sửa nền** — hệ thống định kỳ kiểm checksum, dựng lại mảnh hỏng từ các mảnh còn lại.",
          why: "S3 được thiết kế để phát hiện nhanh và sửa phần dư thừa bị mất, và định kỳ kiểm tính toàn vẹn bằng checksum (https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html). Dựng lại gồm đọc mảnh còn lại, decode, ghi mảnh mới lên máy khác.",
        },
      ],
    },
    {
      title: "Replication hay erasure coding",
      table: {
        head: ["Tiêu chí", "Replication 3 bản", "Erasure coding k + m"],
        rows: [
          {
            cells: ["Dung lượng", "Gấp 3 lần dữ liệu.", "Gấp (k + m) / k lần; RS 6+3 là 1,5 lần."],
            why: "HDFS: 3 bản tốn thêm 200%, còn erasure coding thường không quá 50%; file 6 block cần 18 block khi chép 3 bản, 9 block với 6 data + 3 parity (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
          },
          {
            cells: ["Chịu lỗi", "Mất 2 bản vẫn còn dữ liệu.", "Mất tới m mảnh bất kỳ vẫn dựng lại được."],
            why: "Ceph 2+2 chịu mất hai OSD như 3 bản (https://docs.ceph.com/en/latest/rados/operations/erasure-code/); Backblaze 17+3 chịu mất ba mảnh (https://www.backblaze.com/docs/cloud-storage-resiliency-durability-and-availability).",
          },
          {
            cells: ["Đọc bình thường", "Đọc một bản gần nhất.", "Đọc từ k máy; phần lớn đi qua rack khác."],
            why: "HDFS ghi rõ đọc ghi file striped phần lớn là off-rack, nên băng thông mạng giữa các rack rất quan trọng (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
          },
          {
            cells: ["Sửa khi hỏng", "Chép lại một bản từ bản còn sống.", "Đọc k mảnh, decode, ghi mảnh mới; tốn CPU và mạng."],
            why: "Ceph cảnh báo erasure coding đánh đổi hiệu năng đáng kể lúc recovery và backfill, nhất là trên HDD (https://docs.ceph.com/en/latest/rados/operations/erasure-code/).",
          },
          {
            cells: ["Ghi đè một phần", "Ghi thẳng vào bản sao.", "Pool Ceph mặc định chỉ nhận ghi cả object."],
            why: "RBD và CephFS trên pool erasure coding phải bật `allow_ec_overwrites` cho mỗi pool (https://docs.ceph.com/en/latest/rados/operations/erasure-code/). Object storage ghi nguyên object nên hợp erasure coding.",
          },
          {
            cells: ["Hợp với", "Dữ liệu nóng, ghi đè thường xuyên.", "Dữ liệu ấm và lạnh, object ghi một lần."],
            why: "HDFS nhắm erasure coding vào dữ liệu ấm và lạnh có I/O thấp (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
          },
        ],
      },
    },
    {
      title: "Parity XOR và chi phí từng cách (Python 3)",
      code: {
        lang: "python",
        lines: [
          "data = b\"hello world!\"",
          ["k = 2", "XOR chỉ cho m = 1; Reed-Solomon cho m tuỳ ý."],
          "size = -(-len(data) // k)",
          "chunks = [data[i * size:(i + 1) * size].ljust(size, b\"\\0\") for i in range(k)]",
          ["parity = bytes(a ^ b for a, b in zip(*chunks))", "Mảnh parity cỡ bằng một mảnh data."],
          "lost = chunks[0]",
          ["recovered = bytes(p ^ b for p, b in zip(parity, chunks[1]))", "Mất mảnh 0: XOR parity với mảnh còn lại."],
          "assert recovered == lost",
          ["print(recovered + chunks[1])", "b'hello world!'"],
          "",
          "for name, k, m in [(\"3 bản sao\", 1, 2), (\"RS 6+3\", 6, 3), (\"RS 10+4\", 10, 4), (\"17+3\", 17, 3)]:",
          ["    print(name, round((k + m) / k, 2), \"x, chịu mất\", m)", "Hệ số 3.0, 1.5, 1.4, 1.18; chịu mất 2, 3, 4, 3."],
          "",
          ["objects, annual_loss = 10_000_000, 1e-11", "11 số 9 tức xác suất mất mỗi object mỗi năm là 1e-11."],
          ["print(round(1 / (objects * annual_loss)))", "10000: kỳ vọng mất một object mỗi 10.000 năm"],
          "assert round(1 / (objects * annual_loss)) == 10_000",
        ],
      },
    },
    {
      title: "Đọc đúng số 9 durability",
      points: [
        {
          t: "**11 số 9 là mục tiêu thiết kế** cho mỗi object trong một năm, không phải lời hứa không bao giờ mất.",
          why: "S3 Standard được thiết kế cho 99,999999999% durability và 99,99% availability mỗi năm (https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html). Phép tính ở khối code chỉ là kỳ vọng từ con số đó.",
        },
        {
          t: "**Durability khác availability**: durability là dữ liệu còn, availability là đọc được ngay lúc này.",
          why: "S3 Standard: 11 số 9 durability nhưng 4 số 9 availability. Mất kết nối một lúc không làm mất dữ liệu; mất dữ liệu thì không có cách đọc lại. Xem High Availability & Redundancy.",
        },
        {
          t: "**Thời gian rebuild quyết định durability**: dữ liệu mất khi hỏng quá m mảnh trước lúc dựng lại xong.",
          why: "Backblaze tính với tỉ lệ hỏng đĩa 0,81% mỗi năm, rebuild trung bình 6,5 ngày, quy tắc mỗi 1 TB cần một ngày. Với 17+3, mất file khi bốn đĩa hỏng trước khi kịp dựng lại đĩa đầu (https://www.backblaze.com/blog/cloud-storage-durability/).",
        },
        {
          t: "**Trải mảnh qua nhiều zone**: chỉ vậy mới chịu được lỗi tương quan như mất cả một zone.",
          why: "S3 Standard lưu trên ít nhất ba Availability Zone và chịu mất trọn một zone. S3 One Zone-IA chỉ lưu trong một zone nên không chịu được mất zone đó (https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html, https://aws.amazon.com/s3/faqs/).",
        },
        {
          t: "**Durability không chống xoá nhầm**: lệnh xoá hợp lệ xoá thật, không mảnh parity nào cứu được.",
          why: "S3 FAQ ghi rõ durability không bảo vệ khỏi xoá nhầm hay xoá có chủ đích; phải tự bật versioning, replication hoặc Object Lock (https://aws.amazon.com/s3/faqs/). Xem Backup Strategy & Immutable Backup.",
        },
        {
          t: "**Rủi ro ngoài phần cứng**: quá khoảng tám số 9, thiên tai hay tài khoản bị xoá vì lỗi thanh toán mới là chính.",
          why: "Backblaze lập luận vượt khoảng tám số 9 thì chênh lệch chỉ còn là lý thuyết, vì những rủi ro ngoài phần cứng chiếm phần lớn khả năng mất dữ liệu (https://www.backblaze.com/blog/cloud-storage-durability/).",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi object storage bền nhờ đâu thì nói ba ý: parity hoặc bản sao, trải qua nhiều zone, kiểm checksum và sửa nền.",
  ],
  cards: [
    ["RS 6+3 so với 3 bản sao: tốn bao nhiêu dung lượng và chịu mất bao nhiêu?", "RS 6+3 tốn 1,5 lần và chịu mất 3 mảnh bất kỳ; 3 bản sao tốn 3 lần và chịu mất 2 bản."],
    ["Vì sao erasure coding không hợp với dữ liệu nóng hay ghi đè một phần?", "Đọc phải gom từ k máy qua mạng, sửa khi hỏng tốn CPU, và ghi đè một phần phải tính lại parity."],
    ["11 số 9 durability có nghĩa là không bao giờ mất dữ liệu?", "Không. Đó là mục tiêu thiết kế cho hỏng phần cứng; xoá nhầm, thiên tai lớn hay mất tài khoản không nằm trong con số đó."],
  ],
});
