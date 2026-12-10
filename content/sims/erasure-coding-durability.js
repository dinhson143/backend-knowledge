(() => {
// Hai variant dùng chung nodes: hàng trên là 9 host giữ 9 mảnh RS 6+3, hàng dưới là Object, Repair worker, Host mới.
const ECD_HOSTS = ["d1", "d2", "d3", "d4", "d5", "d6", "p1", "p2", "p3"].map((m, i) => ({
  id: "h" + (i + 1), x: 50 + i * 87.5, y: 60, w: 78, label: `H${i + 1} · ${m}`,
}));
const ECD_NODES = [
  ...ECD_HOSTS,
  { id: "obj", x: 110, y: 270, w: 150, label: "Object", s: "đủ 9/9 mảnh" },
  { id: "rep", x: 400, y: 270, w: 150, label: "Repair worker", s: "rảnh" },
  { id: "new", x: 690, y: 270, w: 150, label: "Host mới", s: "trống" },
];
const ECD_START = {
  note: "Object được chia thành **6 mảnh data** và tính thêm **3 mảnh parity**, mỗi mảnh nằm trên một host riêng.",
  set: { obj: "6 data + 3 parity" },
  detail: "Với RS 6+3, còn 6 mảnh bất kỳ trong 9 là dựng lại được object, nên chịu mất tối đa 3 mảnh. 6 block dữ liệu chỉ tốn 9 block đĩa, thay vì 18 block khi chép 3 bản (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html). Ceph mặc định `crush-failure-domain=host` để các mảnh không nằm chung một host (https://docs.ceph.com/en/latest/rados/operations/erasure-code/).",
};

BK.sim({
  id: "erasure-coding-durability",
  title: "RS 6+3: mất mảnh, rebuild và cuộc đua với lần hỏng tiếp",
  topics: ["erasure-coding-durability"],
  scenario: "Một object lưu bằng RS 6+3 trên 9 host; các host lần lượt chết, xem object còn hay mất tuỳ vào việc rebuild có kịp không.",
  context: "**Rebuild** là dựng lại mảnh đã mất từ các mảnh còn lại rồi ghi lên host khác. Dữ liệu chỉ mất khi số mảnh còn sống tụt dưới k = 6. Theo dõi dòng trạng thái dưới Object: còn bao nhiêu mảnh.",
  h: 340,
  nodes: ECD_NODES,
  variants: [
    {
      name: "Hỏng rải rác, rebuild kịp",
      steps: [
        ECD_START,
        {
          note: "Host H4 **chết**, mảnh d4 mất; object còn 8 mảnh nên vẫn đọc được.",
          set: { h4: "chết", obj: "còn 8/9 · đọc được", rep: "phát hiện d4 mất" },
          bad: ["h4"],
          detail: "Client đọc thiếu mảnh thì gửi thêm yêu cầu đọc để decode phần còn thiếu. Trong HDFS, NameNode phát hiện block hỏng và chọn một DataNode làm việc sửa ở chế độ nền (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html).",
        },
        {
          note: "Repair worker **đọc song song 6 mảnh** còn lại, đúng số tối thiểu cần để decode.",
          msgs: [{ par: [["h1", "rep", "d1", "ok"], ["h2", "rep", "d2", "ok"], ["h3", "rep", "d3", "ok"], ["h5", "rep", "d5", "ok"], ["h6", "rep", "d6", "ok"], ["h7", "rep", "p1", "ok"]] }],
          set: { rep: "đọc 6 mảnh · decode" },
          detail: "HDFS đọc dữ liệu từ các node nguồn bằng một thread pool riêng và chỉ đọc số block tối thiểu cần cho việc dựng lại. Sửa một mảnh phải kéo 6 mảnh qua mạng, nên rebuild tốn mạng và CPU hơn chép lại một bản sao.",
        },
        {
          note: "Worker **decode ra d4** và ghi lên Host mới; object trở lại đủ 9 mảnh.",
          msgs: [["rep", "new", "ghi d4", "ok"]],
          set: { new: "d4 · dựng lại", rep: "xong d4", obj: "đủ 9/9 mảnh" },
          good: ["new"],
          detail: "Mảnh mất được decode từ dữ liệu đầu vào, rồi chuyển tới DataNode đích (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSErasureCoding.html). Từ lúc này object lại chịu được mất 3 mảnh bất kỳ.",
        },
        {
          note: "Vài ngày sau Host H8 **chết**; object còn 8 mảnh và repair bắt đầu dựng p2.",
          set: { h8: "chết", obj: "còn 8/9 · đọc được", rep: "dựng p2" },
          bad: ["h8"],
          detail: "Lần hỏng thứ hai đến khi lần rebuild trước đã xong, nên mỗi lúc object chỉ thiếu một mảnh. Còn 8 mảnh, cao hơn ngưỡng k = 6 hai mảnh.",
        },
        {
          note: "Hai host đã chết nhưng chưa bao giờ thiếu quá một mảnh cùng lúc, nên **không mất dữ liệu**.",
          set: { obj: "an toàn · dư 2 mảnh" },
          good: ["obj"],
          detail: "Ceph định nghĩa M là số OSD được phép thiếu mà cluster không mất dữ liệu (https://docs.ceph.com/en/latest/rados/operations/erasure-code/). Điều cần đếm là số mảnh mất **cùng lúc**, không phải tổng số host đã hỏng trong năm.",
          lesson: "Erasure coding giữ được dữ liệu khi rebuild xong trước lần hỏng kế tiếp: số mảnh mất cùng lúc phải luôn ≤ m.",
        },
      ],
    },
    {
      name: "Hỏng quá m trước khi rebuild xong",
      steps: [
        ECD_START,
        {
          note: "Ba host H4, H8, H9 **chết gần cùng lúc**; còn đúng 6 mảnh, không còn mảnh dư.",
          set: { h4: "chết", h8: "chết", h9: "chết", obj: "còn 6/9 · hết dư", rep: "phát hiện 3 mảnh mất" },
          bad: ["h4", "h8", "h9"],
          detail: "Object vẫn đọc được vì còn đủ k = 6 mảnh, nhưng đã dùng hết khả năng chịu lỗi của RS 6+3. Thêm một mảnh mất nữa là dưới ngưỡng.",
        },
        {
          note: "Repair worker đọc 6 mảnh còn lại và bắt đầu **dựng lại 3 mảnh**; việc này tốn nhiều ngày.",
          msgs: [{ par: [["h1", "rep", "d1", "ok"], ["h2", "rep", "d2", "ok"], ["h3", "rep", "d3", "ok"], ["h5", "rep", "d5", "ok"], ["h6", "rep", "d6", "ok"], ["h7", "rep", "p1", "ok"]] }],
          set: { rep: "đang dựng · nhiều ngày" },
          detail: "Backblaze dùng quy tắc ước lượng: mỗi 1 TB cần dựng lại thì tính một ngày; khi tính durability họ giả định rebuild một ổ hỏng mất trung bình 6,5 ngày (https://www.backblaze.com/blog/cloud-storage-durability/). Trong suốt khoảng đó object không còn mảnh dư nào.",
        },
        {
          note: "Host H2 **chết** khi rebuild chưa xong; chỉ còn 5 mảnh, dưới k = 6.",
          msgs: [["h2", "rep", "mất d2", "err"]],
          set: { h2: "chết", rep: "thiếu mảnh · dừng", obj: "còn 5/9 < k=6" },
          bad: ["h2", "rep"],
          detail: "Worker cần 6 mảnh đầu vào để decode, giờ chỉ còn 5 nên không dựng được mảnh nào. Backblaze mô tả đúng kịch bản này với 17+3: mất file khi bốn ổ hỏng trước khi kịp dựng lại ổ đầu tiên.",
        },
        {
          note: "Không có cách nào dựng lại object: **dữ liệu đã mất**.",
          set: { obj: "MẤT dữ liệu", new: "trống · không có gì ghi" },
          bad: ["obj"],
          detail: "Ceph ghi rõ: còn ít hơn K mảnh thì dữ liệu mất (https://docs.ceph.com/en/latest/rados/operations/erasure-code/). Rebuild nhanh hơn hoặc trải mảnh qua failure domain độc lập (rack, zone) làm giảm khả năng nhiều mảnh hỏng cùng lúc.",
          lesson: "Durability là cuộc đua giữa thời gian rebuild và lần hỏng kế tiếp: mất quá m mảnh trước khi rebuild xong là mất object.",
        },
      ],
    },
  ],
});
})();
