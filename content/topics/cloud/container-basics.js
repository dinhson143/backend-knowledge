BK.topic({
  id: "container-basics",
  track: "cloud",
  section: "cloud-k8s",
  title: "Container là gì?",
  goal: "Giải thích container khác VM nhờ namespace, cgroup và image nhiều layer",
  needs: ["networking"],
  tldr: {
    t: "Container là **một process Linux** được **namespace** cho thấy thế giới riêng và **cgroup** giới hạn tài nguyên. Filesystem đến từ **image** nhiều layer chỉ đọc. Mọi container trên máy **dùng chung kernel**.",
    why: "Không có gì phải boot: tạo container chỉ là tạo process trong namespace mới và gắn cgroup (https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/). Chung kernel nên lỗ hổng kernel có thể cho container thoát ra host.",
  },
  story: {
    problem: "Service chạy trên máy dev nhưng hỏng trên server vì khác thư viện; mỗi service một VM thì nặng GB, boot chậm.",
    idea: "Đóng gói app cùng thư viện thành image, chạy như process cách ly trên kernel có sẵn.",
    tradeoff: "Cách ly yếu hơn VM; dữ liệu ghi vào container mất khi container bị xoá.",
  },
  sections: [
    {
      title: "Container và VM",
      table: {
        head: ["", "VM", "Container"],
        rows: [
          {
            cells: ["Cách ly bằng", "Hypervisor giả lập phần cứng", "Namespace + cgroup của kernel host"],
            why: "Hypervisor cho mỗi VM CPU, RAM, đĩa ảo để boot cả OS. Container là process trên kernel host, không có tầng giả lập.",
          },
          {
            cells: ["Kernel", "Mỗi VM một kernel", "Dùng chung kernel host"],
            why: "Không chạy được container Windows trên kernel Linux. Mọi syscall đi thẳng vào kernel host, nên lỗ hổng kernel chạm mọi container.",
          },
          {
            cells: ["Khởi động", "Phải boot OS", "Gần bằng khởi động process"],
            why: "Thời gian còn lại chủ yếu là tải image (nếu chưa có) và chính app khởi động.",
          },
          {
            cells: ["Kích thước", "GB (cả OS)", "MB tới vài trăm MB"],
            why: "Image không chứa kernel. Layer dùng chung chỉ lưu một lần, nên 20 service cùng base chỉ tốn đĩa cho base một lần.",
          },
          {
            cells: ["Hợp cho", "Cách ly mạnh, multi-tenant không tin nhau", "Đóng gói service, mật độ cao"],
            why: "Thường kết hợp: Fargate cho mỗi task/pod một micro-VM để hai khách hàng không chung kernel (xem `ecs`, `eks`).",
          },
        ],
      },
    },
    {
      title: "Namespace: process thấy gì",
      table: {
        head: ["Namespace", "Cách ly", "Hệ quả thực tế"],
        rows: [
          {
            cells: ["PID", "Số hiệu process", "App thấy mình là PID 1"],
            why: "PID 1 phải nhận `SIGTERM` và dọn process con. App không xử lý tín hiệu thì bị kill cứng sau timeout (xem `dockerfile`).",
          },
          {
            cells: ["Network", "Card mạng, IP, port, route", "`localhost` trong container khác host"],
            why: "Nghe `127.0.0.1:8080` thì host không gọi được; phải nghe `0.0.0.0` và map port. Container trong một Pod **chung** network namespace nên gọi nhau qua `localhost` (xem `k8s-core`).",
          },
          {
            cells: ["Mount", "Điểm mount, cây thư mục", "Filesystem của image làm `/`"],
            why: "Volume và bind mount là cách duy nhất để thư mục host xuất hiện bên trong.",
          },
          {
            cells: ["UTS", "Hostname", "Mỗi container hostname riêng"],
          },
          {
            cells: ["IPC", "System V IPC, POSIX message queue", "Shared memory không lọt giữa container"],
          },
          {
            cells: ["User", "UID/GID", "root bên trong có thể là user thường ngoài"],
            why: "Thoát container cũng chỉ có quyền user thường. Docker **không bật mặc định** (https://docs.docker.com/engine/security/), nên vẫn chạy app bằng user không phải root.",
          },
          {
            cells: ["Cgroup, Time", "Gốc cgroup; đồng hồ boot/monotonic", "Không thấy cgroup của host"],
            why: "Time namespace không cách ly giờ thực, nên mọi container vẫn chung giờ hệ thống.",
          },
        ],
      },
    },
    {
      title: "Cgroup: dùng được bao nhiêu",
      points: [
        {
          t: "**Memory**: `memory.max` là trần cứng. Vượt mà không thu hồi được thì **OOM killer** giết process (exit code 137, `OOMKilled`).",
          why: "Theo tài liệu cgroup v2, chạm trần mà không giảm được thì OOM killer chạy (https://docs.kernel.org/admin-guide/cgroup-v2.html); vượt `memory.high` chỉ bị throttle. Ví dụ của Kubernetes cho thấy `exitCode: 137` và kubelet restart liên tục (https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/).",
        },
        {
          t: "**CPU**: `cpu.max` dạng `$MAX $PERIOD` (mặc định 100 ms). Hết quota thì bị **throttle** tới chu kỳ sau, **không bị kill**.",
          why: "Hệ quả: p99 tăng vọt dù CPU trung bình thấp. `cpu.weight` (mặc định 100) chỉ chia tỉ lệ khi tranh nhau, không phải trần.",
        },
        {
          t: "**IO và số process**: `io.max` giới hạn BPS/IOPS; `pids.max` chặn fork bomb.",
          why: "Vượt `io.max` thì IO bị trì hoãn. Vượt `pids.max` thì `fork()`/`clone()` trả `EAGAIN`, không cạn bảng process của host.",
        },
        {
          t: "Kubernetes biến `resources.limits` thành giá trị cgroup; `requests` là thứ scheduler dùng để xếp pod.",
          why: "Vì vậy pod bị OOMKilled dù node còn RAM: cgroup đã chạm `memory.max` do limit đặt thấp.",
        },
      ],
    },
    {
      title: "Image, layer và container layer",
      points: [
        {
          t: "**Image = layer chỉ đọc + config** (lệnh chạy, env, user). Mỗi layer là một changeset so với layer dưới.",
          why: "Theo OCI image spec, config quyết định thứ tự layer (https://github.com/opencontainers/image-spec/blob/main/spec.md). Mỗi `RUN`/`COPY` tạo một layer, nên thứ tự lệnh quyết định build cache (xem `dockerfile`).",
        },
        {
          t: "**Định danh bằng digest** (`sha256:…`): hai image chung base thì layer base chỉ lưu, chỉ tải **một lần**.",
          why: "Digest là hash nội dung, tải về tự kiểm được (https://github.com/opencontainers/image-spec/blob/main/descriptor.md). Tag như `node:22` trỏ được sang nội dung khác bất cứ lúc nào.",
        },
        {
          t: "**Container layer**: mỗi container thêm một layer **ghi được**; sửa file image thì copy lên layer này (copy-on-write). Xoá container là mất.",
          why: "Các container chung layer chỉ đọc, mỗi cái giữ phần đổi của riêng nó (https://docs.docker.com/engine/storage/drivers/). Dữ liệu cần giữ phải ở volume hoặc dịch vụ ngoài, nên service phải stateless.",
        },
        {
          t: "**Volume và bind mount** gắn thư mục ngoài vào container; ghi nhiều thì dùng volume.",
          why: "Lần ghi đầu vào file lớn của image phải copy cả file lên. Volume đi thẳng vào filesystem host, không chịu chi phí đó.",
        },
      ],
    },
    {
      title: "Chuẩn OCI và ai chạy container",
      points: [
        {
          t: "**OCI** có ba spec: **image-spec** (định dạng), **runtime-spec** (chạy bundle thành container), **distribution-spec** (API registry).",
          why: "Nhờ chuẩn chung, image build bằng Docker chạy trên containerd, Podman, Kubernetes và đẩy lên ECR, GHCR, Docker Hub (https://opencontainers.org/about/overview/).",
        },
        {
          t: "**runc** là runtime tham chiếu của OCI: tạo namespace, gắn cgroup, chạy process. Docker, containerd lo tải image, giải nén layer, mạng.",
          why: "Cuối cùng chỉ là `clone()`/`unshare()` với cờ `CLONE_NEW*`, ghi cgroup, rồi `exec` app (https://man7.org/linux/man-pages/man7/namespaces.7.html).",
        },
        {
          t: "**Kubernetes không cần Docker**: kubelet gọi runtime (containerd, CRI-O) qua **CRI**, một giao thức gRPC.",
          why: "Nguồn: https://kubernetes.io/docs/concepts/architecture/cri/. Image build bằng Docker vẫn chạy vì là image OCI.",
        },
      ],
    },
    {
      title: "Bảo mật ở mức cần nói trong phỏng vấn",
      points: [
        {
          t: "Root trong container **bớt quyền hơn** root thật (Docker bỏ capability không cần), nhưng vẫn là UID 0 trên kernel chung nếu không có user namespace.",
          why: "Nguồn: https://docs.docker.com/engine/security/. Lỗ hổng kernel hay mount sai (`/var/run/docker.sock`, `--privileged`) vẫn biến nó thành root trên host.",
        },
        {
          t: "Lớp phòng thủ: user không phải root, bỏ capability thừa, seccomp/AppArmor, filesystem chỉ đọc; multi-tenant thì dùng micro-VM.",
          why: "Không lớp nào biến container thành VM, nên code không tin cậy vẫn cần hypervisor (Firecracker, Fargate, gVisor).",
        },
      ],
    },
  ],
  tips: [
    "Mở đầu bằng “một process cách ly bằng namespace, giới hạn bằng cgroup” rồi mới so với VM.",
    {
      t: "Vượt memory limit là **bị kill**, vượt CPU limit là **bị chậm**.",
      why: "Hai loại sự cố khác nhau: pod restart liên tục (OOMKilled) và latency tăng bí ẩn (CPU throttling).",
    },
  ],
  diagrams: [
    {
      src: "content/svg/container-basics-vm-vs-container.svg",
      caption: "Mỗi VM boot kernel riêng; mọi container chung kernel host, mỗi cái có namespace riêng và bị cgroup giới hạn.",
      source: "https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/",
    },
    {
      src: "content/svg/container-basics-image-layers.svg",
      caption: "Layer chỉ đọc dùng chung giữa container; mỗi container thêm một layer ghi được, mất khi xoá container.",
      source: "https://docs.docker.com/engine/storage/drivers/",
    },
  ],
  cards: [
    [
      "Container vượt memory limit thì sao? Vượt CPU limit thì sao?",
      "Memory: không thu hồi được thì OOM killer giết process (exit 137, OOMKilled). CPU: bị throttle tới chu kỳ sau, chậm nhưng không bị kill.",
    ],
    [
      "App nghe ở 127.0.0.1 trong container, vì sao host gọi không được?",
      "Container có network namespace riêng, loopback khác host. Phải nghe 0.0.0.0 và map port.",
    ],
    [
      "Kubernetes có cần Docker không?",
      "Không. Kubelet gọi containerd, CRI-O qua CRI. Image build bằng Docker vẫn chạy vì là image OCI.",
    ],
  ],
  related: ["container-stack"],
});
