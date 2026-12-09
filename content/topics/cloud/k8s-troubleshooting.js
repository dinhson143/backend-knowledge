BK.topic({
  id: "k8s-troubleshooting",
  track: "cloud",
  section: "cloud-k8s",
  title: "Debugging pod trên Kubernetes",
  goal: "Chẩn đoán pod Pending, ImagePullBackOff, CrashLoopBackOff theo từng bước",
  needs: ["k8s-operations"],
  tldr: {
    t: "Debugging pod đi theo thứ tự: trạng thái, **Events**, log lần chạy trước, cấu hình và phụ thuộc, cuối cùng mới `kubectl debug`.",
    why: "Mỗi bước loại một nhóm nguyên nhân. Pending là chưa xếp được lên node; Waiting là container chưa chạy được (kéo image lỗi, thiếu Secret, chờ backoff); Terminated là ứng dụng tự chết (https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/). Đoán mò mà sửa trước khi đọc Events thường mất thêm một vòng deploy.",
  },
  story: {
    problem: "Rollout xong pod mới nằm `CrashLoopBackOff`, cả đội đoán do code, mất một giờ mới thấy thiếu Secret.",
    idea: "Hỏi theo tầng: có được xếp lịch không, image có kéo được không, process có tự chết không và vì sao.",
    tradeoff: "Quy trình cố định chậm hơn trực giác ở ca dễ, nhưng ca khó không bỏ sót nhóm nguyên nhân nào.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-troubleshooting-pod-states.svg",
      caption: "Năm bước chẩn đoán pod theo thứ tự, và bước nào thường tìm ra lý do cho từng trạng thái Pending, Waiting, CrashLoopBackOff, không Ready.",
      source: "https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/",
    },
  ],
  sections: [
    {
      title: "Chẩn đoán pod theo bước",
      flow: true,
      points: [
        {
          t: "**Xem trạng thái**: `kubectl get pods` cho biết Pending, Waiting hay Terminated.",
          why: "Trạng thái chọn nhánh điều tra: Pending nghĩa là scheduler chưa chọn được node; Waiting là đã có node nhưng container chưa chạy; Terminated là container đã chạy rồi thoát (https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/). Cột `RESTARTS` tăng báo hiệu crash lặp.",
        },
        {
          t: "**Đọc Events**: `kubectl describe pod` và xem mục Events cuối cùng.",
          why: "Scheduler và kubelet ghi lý do thất bại vào Events, ví dụ không đủ CPU hoặc kéo image lỗi (https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/). Events chỉ giữ ngắn hạn, nên đọc ngay khi sự cố xảy ra.",
        },
        {
          t: "**Đọc log lần chạy trước**: `kubectl logs --previous`, thêm `-c <tên>` nếu pod nhiều container.",
          why: "Container vừa restart thì log hiện tại gần như trống, còn lỗi nằm ở lần chạy chết. `describe` cho `Last State` gồm reason và exit code (https://kubernetes.io/docs/tasks/debug/debug-application/determine-reason-pod-failure/).",
        },
        {
          t: "**Kiểm cấu hình và phụ thuộc**: biến môi trường, Secret, ConfigMap, kết nối tới database.",
          why: "Pod chết ngay lúc khởi động thường do thiếu Secret hay biến môi trường, hoặc không tới được database vì security group hay DNS. Tên Secret sai còn làm pod kẹt trước khi container được tạo.",
        },
        {
          t: "**Vào bên trong**: `kubectl debug` thêm container công cụ hoặc chạy bản sao của pod.",
          why: "Dùng khi image không có shell hoặc process chết quá nhanh để `exec` (https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/). Chỉ làm bước này khi bốn bước trước không ra lý do.",
        },
      ],
    },
    {
      title: "Triệu chứng và nguyên nhân hay gặp",
      table: {
        head: ["Triệu chứng", "Nguyên nhân hay gặp", "Kiểm bằng"],
        rows: [
          {
            cells: ["`Pending`", "Thiếu CPU hoặc memory trên node; `hostPort` trùng", "Events của `describe pod`"],
            why: "Scheduler chỉ lọc theo `requests`, không theo mức dùng thật. Hết tài nguyên thì xoá pod, giảm requests hoặc thêm node (https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/). Taint không có toleration và PVC chưa bind cũng gây Pending.",
          },
          {
            cells: ["`ErrImagePull`, `ImagePullBackOff`", "Sai tên hoặc tag, image chưa push, thiếu quyền kéo", "Events; thử `docker pull` thủ công"],
            why: "`ImagePullBackOff` nghĩa là kubelet đã thử kéo, thất bại và đang chờ lâu dần giữa các lần thử (https://kubernetes.io/docs/concepts/containers/images/). Registry riêng cần `imagePullSecrets` hoặc quyền gắn với node.",
          },
          {
            cells: ["`ContainerCreating` kéo dài, `CreateContainerConfigError`", "Secret hoặc ConfigMap không tồn tại, volume chưa mount được, CNI hết IP", "Events của `describe pod`"],
            why: "Pod đã có node nhưng kubelet chưa dựng xong container, nên log app còn trống. Trên EKS, subnet hết IP làm CNI báo `failed to create pod sandbox` (https://repost.aws/knowledge-center/eks-failed-create-pod-sandbox).",
          },
          {
            cells: ["`CrashLoopBackOff`", "Process thoát liên tục: thiếu config, lỗi code, không tới được phụ thuộc", "`logs --previous`, exit code"],
            why: "Kubelet restart với độ trễ tăng dần nên pod luân phiên Running và Waiting (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/). Đây là triệu chứng chứ không phải nguyên nhân; lý do nằm ở log lần chạy trước.",
          },
          {
            cells: ["`OOMKilled`, exit code 137", "Memory vượt `limits`", "`describe pod`, mục Last State"],
            why: "Code 137 là 128 cộng tín hiệu 9 (SIGKILL), kernel gửi khi container vượt memory limit. Tăng limit hoặc sửa rò rỉ; chi tiết requests và limits ở bài Chạy ổn định trên Kubernetes.",
          },
          {
            cells: ["`Running` nhưng `0/1 Ready`", "Readiness probe thất bại", "Events, endpoint của probe"],
            why: "Pod không Ready bị rút khỏi EndpointSlice nên Service không gửi traffic tới, nhưng container không bị restart (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/). Thường do app chưa warm up hoặc phụ thuộc chưa sẵn sàng.",
          },
        ],
      },
    },
    {
      title: "kubectl debug",
      code: {
        lang: "sh",
        lines: [
          ["kubectl debug -it myapp --image=busybox:1.28 --target=myapp", "Thêm container tạm có shell vào pod đang chạy, dùng chung process namespace với container `myapp`."],
          ["kubectl debug myapp -it --copy-to=myapp-debug --container=myapp -- sh", "Tạo bản sao pod chạy `sh` thay lệnh gốc, để vào xem pod đang crash khi khởi động."],
          ["kubectl debug myapp --copy-to=myapp-debug --set-image=*=ubuntu", "Đổi image của bản sao sang image có đủ công cụ; pod gốc không bị đụng tới."],
        ],
      },
    },
    {
      title: "Nguyên tắc vận hành",
      points: [
        {
          t: "Ghi log ra stdout và stderr, mỗi dòng một JSON có `trace_id`.",
          why: "Kubernetes thu log từ stdout và stderr của container (https://kubernetes.io/docs/concepts/cluster-administration/logging/). Log JSON một dòng cho phép lọc theo trường, còn `trace_id` nối một request qua nhiều service.",
        },
        {
          t: "Container ephemeral của `kubectl debug` không bao giờ tự restart và không gỡ ra được.",
          why: "Nó nằm trong spec của pod đến khi pod bị xoá (https://kubernetes.io/docs/concepts/workloads/pods/ephemeral-containers/). Sau khi debug xong nên xoá hẳn pod chứ không để lại.",
        },
        {
          t: "Pod lỗi sau rollout: rollback trước, điều tra sau.",
          why: "`kubectl rollout undo` quay Deployment về revision trước nhanh hơn nhiều so với đọc log dưới áp lực (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Thay đổi schema database không quay lại được bằng lệnh này; xem Chạy ổn định trên Kubernetes.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Phân biệt `Pending` (scheduler chưa chọn được node) với `ContainerCreating` (node đã nhận pod, chưa dựng xong container).",
      why: "Hai trạng thái chỉ sang hai nhóm nguyên nhân khác nhau: tài nguyên, taint, PVC với scheduler; mount volume, Secret, cấp IP với kubelet và CNI. Events của `describe pod` cho biết nhóm nào.",
    },
  ],
  cards: [
    [
      "Pod `Pending` thì kiểm gì đầu tiên?",
      "Events của `kubectl describe pod`: scheduler ghi vì sao không xếp được, thường là thiếu CPU hoặc memory so với requests.",
    ],
    [
      "Container vừa restart, log hiện tại trống. Làm gì?",
      "Chạy `kubectl logs --previous` để đọc log lần chạy trước và xem exit code ở Last State.",
    ],
    [
      "Image không có shell, `kubectl exec` hỏng. Debug thế nào?",
      "Dùng `kubectl debug --image=... --target=...` để thêm container công cụ, hoặc `--copy-to` để chạy bản sao.",
    ],
  ],
  related: ["k8s-reconcile"],
});
