BK.topic({
  id: "container-networking",
  track: "cloud",
  section: "cloud-k8s",
  title: "Mạng container trên Docker",
  goal: "Cho container gọi nhau bằng tên, publish port an toàn và chọn đúng network driver",
  needs: ["container-basics", "net-ip-subnet-nat"],
  tldr: {
    t: "Container gọi nhau qua **user-defined network** bằng tên service và container port. Chỉ **publish** (`-p`) port cần mở ra ngoài host, và bind `127.0.0.1` khi chỉ máy host dùng.",
    why: "Trên network tự tạo, Docker có DNS nội bộ ở `127.0.0.11` để đổi tên container thành IP (https://docs.docker.com/engine/network/). Mặc định Docker publish port lên mọi địa chỉ của host, tức `0.0.0.0` và `[::]` (https://docs.docker.com/engine/network/port-publishing/).",
  },
  story: {
    problem: "App gọi `localhost:5432` mà không thấy database, còn port Redis publish để debug lại lộ ra internet.",
    idea: "Gom container vào network riêng, gọi nhau bằng tên, chỉ mở ra host đúng port cần và đúng địa chỉ.",
    tradeoff: "Phải hiểu NAT và firewall của Docker; host network nhanh hơn nhưng mất cách ly.",
  },
  diagrams: [
    {
      src: "content/svg/container-networking-compose.svg",
      caption: "Một project Compose: client vào qua port publish và bảng nat, app gắn hai network và tra tên db qua DNS nhúng, db chỉ mở cho chính máy host.",
      source: "https://docs.docker.com/compose/how-tos/networking/",
    },
  ],
  sections: [
    {
      title: "Một request đi qua mạng Docker",
      flow: true,
      points: [
        {
          t: "Client gọi `host:8080`; bảng `nat` của iptables chuyển vào `proxy:80`.",
          why: "Docker định tuyến traffic tới port publish ở bảng `nat` trước khi luật ufw chạy, nên ufw không chặn được port này (https://docs.docker.com/engine/network/packet-filtering-firewalls/).",
        },
        {
          t: "`proxy` gọi `app` bằng tên service trên network `frontend`.",
          why: "Compose tạo network cho project và service gọi nhau bằng tên; nếu dùng default bridge thì không có DNS theo tên, phải dùng IP (https://docs.docker.com/compose/how-tos/networking/).",
        },
        {
          t: "`app` hỏi DNS nhúng `127.0.0.11` để đổi tên `db` thành IP container.",
          why: "Container trên user-defined network dùng DNS nhúng của Docker; IP container đổi mỗi lần tạo lại, còn tên thì không (https://docs.docker.com/engine/network/).",
        },
        {
          t: "`app` gọi `db:5432`, tức container port, trên network `backend`.",
          why: "Traffic giữa container đi thẳng tới container port; host port như `8001` chỉ có nghĩa với máy host (https://docs.docker.com/compose/how-tos/networking/).",
        },
        {
          t: "Shell trên host gọi `127.0.0.1:8001`; máy khác không vào được.",
          why: "Có `127.0.0.1` trong cờ publish thì chỉ Docker host truy cập được port đó; bỏ địa chỉ thì port mở trên mọi địa chỉ của host (https://docs.docker.com/engine/network/port-publishing/).",
        },
        {
          t: "`proxy` không chung network nào với `db` nên không gọi được `db`.",
          why: "Service không chung network thì không thấy nhau; chỉ `app` gắn cả hai network nên proxy bị chiếm cũng không với thẳng tới DB (https://docs.docker.com/compose/how-tos/networking/).",
        },
      ],
    },
    {
      title: "Network driver",
      table: {
        head: ["Driver", "Container nhận gì", "Dùng khi"],
        rows: [
          {
            cells: ["`bridge` (mặc định)", "IP riêng trên mạng ảo của host, ra ngoài qua NAT", "Hầu hết app chạy trên một host."],
            why: "Container chạy không có `--network` sẽ vào default bridge (https://docs.docker.com/engine/network/). Nên tự tạo bridge riêng thay vì dùng default, vì default không có DNS theo tên.",
          },
          {
            cells: ["`host`", "Dùng chung network namespace của host, không có IP riêng", "Cần bỏ NAT để giảm overhead mạng."],
            why: "`-p` và `-P` bị bỏ qua kèm cảnh báo, vì app nghe thẳng trên port của host (https://docs.docker.com/engine/network/drivers/host/). Chạy trên Docker Engine Linux và Docker Desktop 4.34 trở lên khi bật trong Settings.",
          },
          {
            cells: ["`none`", "Không nối mạng với host hay container khác", "Job xử lý dữ liệu không được gọi ra ngoài."],
            why: "Docker mô tả `none` là cách ly hoàn toàn container khỏi host và container khác (https://docs.docker.com/engine/network/).",
          },
          {
            cells: ["`overlay`", "Mạng nối container trên nhiều Docker daemon", "Docker Swarm nhiều host."],
            why: "Trên Kubernetes, CNI plugin làm việc này thay overlay của Docker. Xem Networking trong cluster Kubernetes.",
          },
          {
            cells: ["`macvlan`, `ipvlan`", "Container hiện như thiết bị trên mạng vật lý hoặc VLAN", "App cũ cần IP thật trong mạng công ty."],
            why: "Docker mô tả `macvlan` là container hiện như thiết bị trên mạng của host, `ipvlan` là nối container vào VLAN bên ngoài (https://docs.docker.com/engine/network/).",
          },
        ],
      },
    },
    {
      title: "Default bridge hay user-defined bridge",
      table: {
        head: ["Tiêu chí", "Default bridge", "User-defined bridge"],
        rows: [
          {
            cells: ["Gọi nhau bằng tên", "Không; chỉ bằng IP hoặc `--link` (legacy)", "Có, bằng tên hoặc alias."],
            why: "Container trên network tự tạo dùng DNS nhúng của Docker; container trên default bridge chỉ nhận bản sao `/etc/resolv.conf` của host (https://docs.docker.com/engine/network/).",
          },
          {
            cells: ["Cách ly", "Mọi container không khai network đều chung mạng", "Chỉ container gắn vào network mới gọi được nhau."],
            why: "Container cùng một user-defined bridge thấy mọi port của nhau, kể cả port không publish (https://docs.docker.com/engine/network/drivers/bridge/).",
          },
          {
            cells: ["Đổi mạng khi đang chạy", "Phải dừng và tạo lại container", "Connect và disconnect lúc container đang chạy."],
            why: "Muốn gỡ container khỏi default bridge thì phải dừng rồi tạo lại với tuỳ chọn mạng khác (https://docs.docker.com/engine/network/drivers/bridge/).",
          },
          {
            cells: ["Production", "Docker khuyên không dùng", "Cách nên dùng."],
            why: "Docker gọi default bridge là chi tiết legacy, không khuyên dùng cho production (https://docs.docker.com/engine/network/drivers/bridge/).",
          },
        ],
      },
    },
    {
      title: "Publish port",
      points: [
        {
          t: "**`-p 8080:80`** mở port 80 của container thành port 8080 trên mọi địa chỉ của host.",
          why: "Docker gọi việc publish port là không an toàn theo mặc định, vì port mở cho cả mạng ngoài chứ không chỉ host (https://docs.docker.com/engine/network/port-publishing/).",
        },
        {
          t: "**`-p 127.0.0.1:5432:5432`** chỉ cho chính máy host gọi vào; dùng cho DB và cache lúc dev.",
          why: "Có địa chỉ `127.0.0.1` hoặc `::1` trong cờ publish thì chỉ Docker host truy cập được port đó (https://docs.docker.com/engine/network/port-publishing/).",
        },
        {
          t: "**`EXPOSE` không publish port**; nó chỉ ghi chú port app nghe.",
          why: "`EXPOSE` là tài liệu giữa người build image và người chạy container; `-P` mới publish mọi port đã expose ra port cao ngẫu nhiên (https://docs.docker.com/reference/dockerfile/#expose).",
        },
        {
          t: "**ufw không chặn được port Docker publish**; muốn chặn thì bind `127.0.0.1` hoặc lọc ở firewall ngoài host.",
          why: "Traffic tới port publish được định tuyến ở bảng `nat` trước khi luật của ufw chạy, nên Docker và ufw không tương thích (https://docs.docker.com/engine/network/packet-filtering-firewalls/).",
        },
      ],
    },
    {
      title: "Compose: gọi nhau giữa service",
      points: [
        {
          t: "Compose tự tạo network **`<project>_default`**; service gọi nhau bằng **tên service**.",
          why: "Ví dụ service `web` gọi DB qua `postgres://db:5432` (https://docs.docker.com/compose/how-tos/networking/).",
        },
        {
          t: "Gọi giữa service dùng **container port**; host port chỉ dành cho máy host.",
          why: "Với `8001:5432`, service khác gọi `db:5432`, còn máy host gọi `localhost:8001` (https://docs.docker.com/compose/how-tos/networking/).",
        },
        {
          t: "Tách network `frontend` và `backend` để proxy không với tới DB.",
          why: "Service không chung network nào thì không gọi được nhau; chỉ `app` gắn cả hai network mới nói chuyện với cả proxy và DB (https://docs.docker.com/compose/how-tos/networking/).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Lỗi \"connection refused\" giữa container: kiểm tra app nghe `0.0.0.0`, cùng network, và dùng container port.",
      why: "Ba lỗi này hay gặp nhất: `localhost` trong container là chính nó, hai container khác network không thấy nhau, host port không có nghĩa bên trong network (xem Container là gì?).",
    },
  ],
  cards: [
    [
      "Vì sao container trên default bridge không gọi nhau bằng tên được?",
      "Default bridge không dùng DNS nhúng của Docker; container chỉ nhận resolv.conf của host. User-defined network mới đổi tên container thành IP.",
    ],
    [
      "Vì sao publish `-p 6379:6379` cho Redis lúc dev là rủi ro?",
      "Port mở trên mọi địa chỉ của host, kể cả mạng ngoài, và ufw không chặn được. Bind `127.0.0.1:6379:6379` thay thế.",
    ],
    [
      "Compose map `8001:5432`: vì sao `web` gọi `db:5432` chứ không gọi `localhost:8001`?",
      "Trong network, DNS của Docker đổi tên service thành IP và traffic đi thẳng tới container port. `localhost` trong `web` là chính `web`; host port chỉ dành cho máy host.",
    ],
  ],
});
