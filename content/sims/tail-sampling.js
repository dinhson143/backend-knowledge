BK.sim({
  id: "tail-sampling",
  title: "Tail sampling hai tầng: route span theo trace id để giữ đúng trace lỗi",
  topics: ["distributed-tracing"],
  scenario: "Trace `4bf9` có một span DB lỗi, trace `7a1c` chạy bình thường; so tầng 1 route theo trace id với load balancer chia span không theo trace.",
  context: "Tail sampling processor yêu cầu mọi span của một trace tới **cùng một collector instance**; để scale thì dùng hai tầng: load balancing exporter rồi tầng tail sampling (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md). Với trace, exporter mặc định dùng `routing_key` là `traceID` (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/loadbalancingexporter/README.md).",
  nodes: [
    { id: "app", x: 110, y: 50, label: "App + SDK", s: "head giữ 100%" },
    { id: "lb", x: 110, y: 260, label: "LB exporter", s: "routing_key: traceID" },
    { id: "ca", x: 450, y: 50, label: "Collector A", s: "tail_sampling" },
    { id: "cb", x: 450, y: 260, label: "Collector B", s: "tail_sampling" },
    { id: "be", x: 710, y: 155, label: "Backend", s: "trống" },
  ],
  h: 330,
  variants: [
    {
      name: "Route theo trace id",
      steps: [
        {
          note: "App gửi **mọi span** của hai trace `4bf9` và `7a1c` tới tầng 1.",
          msgs: [["app", "lb", "span 4bf9, 7a1c"]],
          detail: "Head sampling giữ hết để tail còn dữ liệu chọn; span đã bị head bỏ thì tail không lấy lại được (https://opentelemetry.io/docs/concepts/sampling/).",
        },
        {
          note: "Tầng 1 hash trace id: mọi span `4bf9` về collector A, mọi span `7a1c` về collector B.",
          msgs: [{ par: [["lb", "ca", "mọi span 4bf9"], ["lb", "cb", "mọi span 7a1c"]] }],
          set: { ca: "4bf9: đủ span", cb: "7a1c: đủ span" },
        },
        {
          note: "Mỗi collector chờ `decision_wait` rồi áp policy: A giữ `4bf9` vì có span lỗi, còn B lấy mẫu `7a1c` theo tỉ lệ và lần này không chọn nó.",
          msgs: [["ca", "be", "giữ trace 4bf9 (lỗi)", "ok"]],
          set: { ca: "4bf9: giữ (status_code)", cb: "7a1c: không được chọn", be: "4bf9 đủ span" },
          good: ["ca", "be"],
          detail: "`decision_wait` (thời gian chờ đủ span trước khi quyết định) mặc định 30 giây; policy `status_code` giữ trace lỗi, `latency` giữ trace chậm, `probabilistic` lấy mẫu phần còn lại.",
        },
        {
          note: "Một span `4bf9` tới muộn vẫn về A; nhờ đã bật decision cache, A cho nó đi theo quyết định giữ trước đó.",
          msgs: [["app", "lb", "span muộn 4bf9"], ["lb", "ca", "span muộn 4bf9"], ["ca", "be", "span muộn 4bf9", "ok"]],
          good: ["be"],
          detail: "`sampled_cache_size` mặc định 0, tức tắt. Không bật thì A coi span muộn như trace mới, chờ lại `decision_wait` rồi quyết định lần nữa, và có thể ra kết quả khác lần đầu (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
          lesson: "Route theo trace id cho mỗi collector thấy cả trace, nên policy \"giữ trace lỗi\" quyết định trên dữ liệu đầy đủ.",
        },
      ],
    },
    {
      name: "LB không theo trace id",
      nodes: [
        { id: "app", x: 110, y: 50, label: "App + SDK", s: "head giữ 100%" },
        { id: "lb", x: 110, y: 260, label: "LB thường", s: "không theo trace id" },
        { id: "ca", x: 450, y: 50, label: "Collector A", s: "tail_sampling" },
        { id: "cb", x: 450, y: 260, label: "Collector B", s: "tail_sampling" },
        { id: "be", x: 710, y: 155, label: "Backend", s: "trống" },
      ],
      steps: [
        {
          note: "App gửi span gốc HTTP và span DB lỗi của trace `4bf9`.",
          msgs: [["app", "lb", "span gốc + span DB lỗi"]],
        },
        {
          note: "Load balancer không nhìn trace id nên chia hai span của cùng trace đi hai nơi: span gốc về A, span DB lỗi về B.",
          msgs: [{ par: [["lb", "ca", "4bf9: span gốc"], ["lb", "cb", "4bf9: span DB lỗi", "warn"]] }],
          set: { ca: "4bf9: thiếu span lỗi", cb: "4bf9: chỉ span lỗi" },
          bad: ["lb"],
        },
        {
          note: "A không thấy lỗi nên bỏ phần của nó theo tỉ lệ lấy mẫu, còn B chỉ giữ được một span lỗi lẻ.",
          msgs: [["ca", "be", "bỏ span gốc", "err"], ["cb", "be", "span DB lỗi (mồ côi)", "warn"]],
          set: { ca: "4bf9: bỏ", cb: "4bf9: giữ mảnh", be: "4bf9 thiếu span gốc" },
          bad: ["ca", "be"],
          detail: "Hai collector quyết định độc lập trên hai nửa trace nên kết quả trái nhau. Người trực mở trace lỗi chỉ thấy span DB, không thấy request nào gây ra.",
          lesson: "Tail sampling chỉ đúng khi mọi span của một trace về cùng một collector; thiếu tầng route theo trace id thì chính trace lỗi cần giữ lại bị cắt vụn.",
        },
      ],
    },
  ],
});
