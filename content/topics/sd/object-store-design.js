BK.topic({
  id: "object-store-design",
  track: "sd",
  section: "sd-tech",
  title: "Object Store Design kiểu S3",
  goal: "Thiết kế object store: tách metadata khỏi byte, tính chỗ đặt object, đọc thấy ngay sau ghi",
  needs: ["blob", "erasure-coding-durability", "consistent-hashing"],
  tldr: {
    t: "Object store kiểu S3 tách **metadata service** (bucket, key sang vị trí byte) khỏi **data node** giữ byte. Chỗ đặt byte tính bằng hash; **strong read-after-write** đến từ điểm commit nguyên tử của từng object.",
    why: "S3 cam kết GET hay LIST bắt đầu sau một PUT thành công trả dữ liệu mới, kể cả khi ghi đè hay DELETE (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel). Ceph tính vị trí object bằng hash và CRUSH thay vì tra bảng (https://docs.ceph.com/en/latest/architecture/dynamic-cluster-management/).",
  },
  story: {
    problem: "Hàng tỷ object trên nghìn đĩa hỏng dần: không máy nào giữ nổi bảng vị trí, mà client vẫn đòi đọc ngay bản vừa ghi.",
    idea: "Tính chỗ đặt byte bằng hash, chỉ lưu metadata nhỏ ở tầng shard riêng có thứ tự ghi rõ ràng cho từng key.",
    tradeoff: "Metadata nằm trên đường nóng của mọi request; LIST phải gộp nhiều shard nên chậm hơn GET.",
  },
  diagrams: [
    {
      src: "content/svg/object-store-design-rgw-write.svg",
      caption: "Đường ghi của một object kiểu S3 trên Ceph RGW: entry pending ở bucket index, byte và HEAD trên OSD do CRUSH chọn, chốt index rồi mới trả 200.",
      source: "https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/",
    },
  ],
  sections: [
    {
      title: "Ba tầng và việc của mỗi tầng",
      table: {
        head: ["Tầng", "Giữ gì", "Scale bằng cách"],
        rows: [
          {
            cells: ["Gateway", "Nhận request S3, ghép metadata với byte của object.", "Thêm gateway trước cùng một cụm lưu trữ."],
            why: "Trong Ceph, RADOS Gateway (RGW) ghép một object S3 từ nhiều RADOS object: object đầu là `HEAD`, giữ manifest, ACL, content type, ETag và metadata của user trong xattr (https://docs.ceph.com/en/latest/radosgw/layout/).",
          },
          {
            cells: ["Metadata service", "Index (bucket, key, version) sang kích thước, ETag và vị trí byte.", "Shard index theo bucket; tách shard khi đầy."],
            why: "Bucket index của RGW nằm trong omap; omap của một RADOS object có giới hạn thực tế 100.000 entry, và shard còn tăng song song khi ghi (https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/). Dynamic resharding tự thêm shard, mặc định tối đa 1999; lúc reshard ghi có thể bị chặn một lúc, đọc thì không (https://docs.ceph.com/en/latest/radosgw/dynamicresharding/).",
          },
          {
            cells: ["Data node", "Byte của object, chép nhiều bản hoặc erasure coding.", "Thêm node vào cluster map; CRUSH tính lại chỗ đặt."],
            why: "Chọn replication hay erasure coding và đọc số 9 durability: xem Erasure Coding & Durability.",
          },
        ],
      },
    },
    {
      title: "Placement: tính chỗ đặt, không tra bảng",
      intro: "Bốn bước client Ceph tự làm để biết ghi object vào đâu, không cần hỏi một máy trung tâm.",
      flow: true,
      points: [
        {
          t: "**Hash tên object** — client băm object ID ra một số nguyên.",
          why: "Ceph docs viết thẳng: vị trí object phải được tính, vì tính nhanh hơn hỏi qua nhiều lượt mạng (https://docs.ceph.com/en/latest/architecture/dynamic-cluster-management/).",
        },
        {
          t: "**Lấy dư theo số placement group** — hash modulo số PG của pool ra PG ID, gắn thêm pool ID phía trước.",
          why: "Ví dụ trong docs: dư 58, pool 4, ra PG `4.58` (https://docs.ceph.com/en/latest/architecture/dynamic-cluster-management/). Mỗi PG thuộc đúng một pool; `mon_target_pg_per_osd` mặc định 100, docs khuyên 200 cho đa số cụm (https://docs.ceph.com/en/latest/rados/operations/placement-groups/).",
        },
        {
          t: "**CRUSH chọn tập OSD** — từ PG ID và cluster map, thuật toán CRUSH tính ra các OSD giữ PG đó.",
          why: "Client giữ bản cluster map và chạy CRUSH để tính chính xác OSD cần gọi (https://docs.ceph.com/en/latest/architecture/dynamic-cluster-management/). Một OSD được dùng chung cho nhiều PG (https://docs.ceph.com/en/latest/rados/operations/placement-groups/).",
        },
        {
          t: "**Gửi thẳng tới primary OSD** — client ghi vào OSD primary của PG, không qua máy trung gian.",
          why: "Primary là OSD duy nhất trong PG nhận lệnh ghi từ client (https://docs.ceph.com/en/latest/architecture/dynamic-cluster-management/). Tính chỗ đặt từ một map chung thay vì tra bảng cũng là ý tưởng của Consistent Hashing.",
        },
      ],
    },
    {
      title: "Ghi một object để đọc thấy ngay",
      intro: "Cách RGW giữ bucket index khớp với object; index và object HEAD là hai RADOS object riêng.",
      flow: true,
      points: [
        {
          t: "**Prepare trên bucket index** — ghi một entry ở trạng thái pending vào shard index của key.",
          why: "Mọi lần ghi hay xoá object đều phải cập nhật index, mà index và `HEAD` nằm ở hai RADOS object khác nhau nên cần giao dịch hai pha (https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/).",
        },
        {
          t: "**Ghi byte, HEAD sau cùng** — ghi các phần dữ liệu trước, object HEAD cuối cùng; từ lúc HEAD ghi xong, GET thấy object.",
          why: "RGW ghi object `HEAD` sau cùng và dùng nó làm điểm commit nguyên tử cho request đọc (https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/). Object lớn trải qua nhiều RADOS object; manifest trong `HEAD` ghi cách trải (https://docs.ceph.com/en/latest/radosgw/layout/). Ghi lỗi thì huỷ entry pending.",
        },
        {
          t: "**Complete trên index** — chốt entry; LIST đọc entry đã chốt mà không phải kiểm thêm.",
          why: "Gateway chết giữa chừng thì entry kẹt ở pending. Lúc LIST, RGW kiểm object `HEAD` của entry pending có tồn tại không trước khi đưa vào kết quả, rồi gửi gợi ý \"dir suggest\" để index tự sửa (https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/).",
        },
        {
          t: "**Trả thành công cho client** — mọi GET, LIST bắt đầu sau lúc này phải thấy bản vừa ghi.",
          why: "Đó là hợp đồng strong read-after-write của S3: PUT thành công thì GET hay LIST bắt đầu sau đó trả dữ liệu mới, kể cả ghi đè và DELETE (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Cache metadata phải coherent** — chỉ phục vụ từ cache khi biết giá trị chưa cũ, nếu không thì đọc tầng lưu bền.",
      why: "AWS docs chỉ nêu hợp đồng, không nêu cơ chế. Theo blog của CTO Amazon, S3 trước đây trả bản cũ vì ghi đi qua một phần cache còn đọc hỏi phần khác. Bản mới thêm cache coherence protocol và một witness được báo mỗi lần object đổi (https://www.allthingsdistributed.com/2021/04/s3-strong-consistency.html).",
    },
    {
      t: "**Ghi đồng thời: bản sau thắng** — hai PUT cùng key không có lock; tránh ghi đè bằng conditional write.",
      why: "S3 dùng last-writer-wins cho ghi đồng thời và không update atomic nhiều key (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel). Header `If-None-Match`, `If-Match`: xem Blob Storage.",
    },
    {
      t: "**LIST đắt hơn GET** — namespace phẳng chia theo shard nên liệt kê có thứ tự phải gộp kết quả từ mọi shard.",
      why: "RGW không có thứ tự từ điển chung giữa các shard; LIST có thứ tự đọc từng lô ở mỗi shard rồi chọn dần theo thứ tự (https://docs.ceph.com/en/latest/dev/radosgw/bucket_index/).",
    },
    {
      t: "**Cấu hình bucket là eventual** — strong consistency chỉ áp cho object, không áp cho thao tác trên bucket.",
      why: "Xoá bucket xong có thể vẫn thấy nó trong danh sách; bật versioning lần đầu thì AWS khuyên chờ 15 phút rồi mới PUT hay DELETE (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel).",
    },
  ],
  tips: [
    "Đề thiết kế S3: vẽ gateway, metadata service shard theo bucket, data node; nói placement bằng hash và điểm commit của mỗi object.",
  ],
  cards: [
    [
      "Vì sao client Ceph không cần hỏi máy trung tâm object nằm ở đâu?",
      "Client băm tên object, lấy dư theo số PG ra PG ID, rồi chạy CRUSH trên cluster map để tính OSD.",
    ],
    [
      "Strong read-after-write của object store đến từ đâu?",
      "Từ một điểm commit nguyên tử: RGW ghi object HEAD sau cùng; S3 thêm cache coherence và witness để cache không trả bản cũ.",
    ],
    [
      "Vì sao bucket index phải shard?",
      "Một bucket có thể có hàng triệu key, mà omap của một RADOS object có giới hạn thực tế 100.000 entry.",
    ],
  ],
});
