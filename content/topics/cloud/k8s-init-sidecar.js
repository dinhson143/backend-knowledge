BK.topic({
  id: "k8s-init-sidecar",
  track: "cloud",
  section: "cloud-k8s",
  title: "Init container và native sidecar",
  goal: "Dùng init container và sidecar `restartPolicy: Always` để khởi động, tắt pod đúng thứ tự",
  needs: ["k8s-core", "k8s-operations"],
  tldr: {
    t: "**Init container** chạy lần lượt tới khi xong rồi app mới chạy. **Native sidecar** là init container có `restartPolicy: Always`: khởi động trước app, chạy suốt đời pod, tắt sau app.",
    why: "Kubernetes cài sidecar như trường hợp đặc biệt của init container, vẫn chạy sau khi pod khởi động xong (https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/). Tính năng có từ v1.28, bật mặc định từ v1.29, stable từ v1.33 (KEP-753).",
  },
  story: {
    problem: "Sidecar khai báo như container thường: proxy chưa sẵn sàng khi app gọi ra, Job không bao giờ xong, agent log tắt trước app.",
    idea: "Đưa sidecar vào `initContainers` với `restartPolicy: Always` để kubelet quản thứ tự khởi động và tắt.",
    tradeoff: "Request của sidecar cộng vào pod suốt đời, và thứ tự trong `initContainers` đổi cả cách tính request.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-init-sidecar-timeline.svg",
      caption: "Dòng thời gian của pod: init container chạy xong, sidecar started rồi app mới chạy, sidecar restart riêng, lúc tắt app dừng trước sidecar.",
      source: "https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/",
    },
  ],
  sections: [
    {
      title: "Ba loại container trong pod",
      table: {
        head: ["Loại", "Khai báo", "Chạy khi nào", "Probe"],
        rows: [
          {
            cells: ["Init container", "`initContainers`, không có `restartPolicy`", "Lần lượt, mỗi cái chạy xong mới tới cái sau.", "Không hỗ trợ."],
            why: "Init container thường không hỗ trợ `lifecycle`, `livenessProbe`, `readinessProbe`, `startupProbe` (https://kubernetes.io/docs/concepts/workloads/pods/init-containers/). Lỗi thì kubelet restart tới khi thành công; pod `restartPolicy: Never` thì cả pod failed.",
          },
          {
            cells: ["Native sidecar", "`initContainers` với `restartPolicy: Always`", "Khởi động trước app, chạy tới khi pod tắt.", "Có; readiness tính vào pod ready."],
            why: "KEP-753 (https://github.com/kubernetes/enhancements/blob/master/keps/sig-node/753-sidecar-containers/README.md) ghi sidecar vẫn được restart khi thoát dù pod đặt `restartPolicy` là `Never` hoặc `OnFailure`, vì `restartPolicy` của container ghi đè mức pod cho sidecar đó.",
          },
          {
            cells: ["App container", "`containers`", "Sau khi mọi init container xong và sidecar đã started.", "Có đủ ba loại."],
          },
        ],
      },
    },
    {
      title: "Vòng đời một pod có sidecar",
      flow: true,
      points: [
        {
          t: "**Init container chạy lần lượt** theo thứ tự khai báo; mỗi cái phải thoát thành công.",
          why: "Dùng cho việc phải xong trước app: chờ dependency, sinh config, tải dữ liệu vào volume chung. Pod restart thì mọi init container chạy lại, nên code phải idempotent, ví dụ file trong `emptyDir` có thể đã tồn tại.",
        },
        {
          t: "**Gặp sidecar thì kubelet chờ nó started** rồi mới chạy init container kế tiếp.",
          why: "Sidecar `started` khi process đang chạy và không có `startupProbe`, hoặc khi `startupProbe` thành công (https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/). Thêm `startupProbe` để proxy thật sự nhận kết nối trước khi app chạy.",
        },
        {
          t: "**App container khởi động** khi mọi init container đã xong và mọi sidecar đã started.",
        },
        {
          t: "**Sidecar chạy song song với app**, tự restart nếu thoát mà không làm app restart.",
          why: "Sidecar có vòng đời riêng: start, stop, restart không ảnh hưởng container chính hay init container khác (https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/). Readiness probe của sidecar góp vào trạng thái ready của pod.",
        },
        {
          t: "**Pod tắt: app dừng trước**, rồi sidecar tắt theo thứ tự ngược với khai báo.",
          why: "Kubelet hoãn tắt sidecar tới khi container chính dừng hẳn. Agent log còn chạy để gửi nốt log cuối, proxy còn chạy để app xử lý xong request dở.",
        },
      ],
    },
    {
      title: "Manifest mẫu: chờ DB rồi chạy proxy cạnh app",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: v1",
          "kind: Pod",
          "metadata:",
          "  name: api",
          "spec:",
          "  initContainers:",
          ["    - name: wait-db", "init thường: chờ Service db có bản ghi DNS"],
          "      image: busybox:1.28",
          "      command: ['sh', '-c', 'until nslookup db; do sleep 2; done']",
          ["    - name: proxy", "native sidecar"],
          "      image: example/proxy:1.0",
          ["      restartPolicy: Always", "dòng biến init container thành sidecar"],
          ["      startupProbe:", "app chỉ chạy khi probe này qua"],
          "        tcpSocket:",
          "          port: 15001",
          "  containers:",
          "    - name: app",
          "      image: example/api:1.0",
        ],
      },
    },
    {
      title: "Request tài nguyên của pod",
      points: [
        {
          t: "**Init container thường** không cộng dồn; pod giữ request của init container lớn nhất nếu nó lớn hơn tổng app.",
          why: "Init container chạy từng cái một và xong trước app (https://kubernetes.io/docs/concepts/workloads/pods/init-containers/). Node vẫn giữ phần request lớn đó cho pod cả sau khi khởi tạo xong.",
        },
        {
          t: "**Sidecar cộng vào request của app** vì chạy suốt đời pod.",
          why: "Khi một init container chạy, các sidecar khai báo trước nó đã chạy, nên request của chúng cộng với init container đó. Vì vậy đổi thứ tự trong `initContainers` có thể đổi request của pod (https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Sidecar khai báo trong `containers`** làm Job không bao giờ complete vì sidecar không tự thoát.",
          why: "Đây là vấn đề đầu tiên phần Motivation của KEP-753 nêu: xử lý chính xong nhưng pod không kết thúc tới khi sidecar thoát. Native sidecar không chặn Job complete sau khi container chính xong.",
        },
        {
          t: "**`activeDeadlineSeconds` chặn init container treo** nhưng Kubernetes chỉ khuyên dùng cho Job.",
          why: "Deadline tính cả thời gian init container nhưng vẫn có hiệu lực sau khi init xong, nên giết cả pod đang chạy tốt (https://kubernetes.io/docs/concepts/workloads/pods/init-containers/).",
        },
        {
          t: "**App tắt chậm, sidecar bị giết** — sidecar chỉ nhận TERM sau khi app dừng, cùng một `terminationGracePeriodSeconds`.",
          why: "Hết grace period mà chưa tắt xong thì pod bị ép tắt: mọi container còn lại bị dừng cùng lúc với grace ngắn, nên agent log có thể mất dòng cuối (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/#termination-with-sidecars). Đặt grace period đủ cho app cộng thời gian sidecar tắt.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Chọn theo vòng đời: việc chạy một lần trước app là init container; việc chạy suốt cạnh app là native sidecar.",
      why: "Sidecar dùng để làm gì và khi nào nên dùng mesh là câu hỏi kiến trúc riêng. Xem Sidecar & Service Mesh.",
    },
  ],
  cards: [
    [
      "Biến một init container thành sidecar bằng cách nào?",
      "Đặt `restartPolicy: Always` trên container đó trong `initContainers`.",
    ],
    [
      "Pod tắt thì sidecar và app dừng theo thứ tự nào?",
      "App dừng hẳn trước, sau đó các sidecar tắt theo thứ tự ngược với khai báo.",
    ],
    [
      "Vì sao code trong init container phải idempotent?",
      "Init container có thể bị restart, retry hoặc chạy lại khi pod restart, nên kết quả lần trước có thể còn đó.",
    ],
  ],
});
