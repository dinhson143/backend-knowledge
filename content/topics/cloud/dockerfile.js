BK.topic({
  id: "dockerfile",
  track: "cloud",
  section: "cloud-k8s",
  title: "Dockerfile & Build Cache",
  goal: "Viết Dockerfile nhỏ, chạy non-root và build lại nhanh nhờ cache layer",
  needs: ["container-basics"],
  tldr: {
    t: "Cache đi **theo thứ tự**: một lệnh đổi thì mọi lệnh sau build lại. Bước ít đổi lên trước, **multi-stage**, **non-root**, secret qua `RUN --mount=type=secret`, pin base theo **digest**.",
    why: "Cache gắn với layer cha cộng input của lệnh, nên cha đổi là con chạy lại (https://docs.docker.com/build/cache/invalidation/). `ARG`/`ENV` được ghi vào image, ai có image cũng đọc được (https://docs.docker.com/build/building/secrets/).",
  },
  story: {
    problem: "`FROM node:latest`, `COPY . .` rồi `npm install`, chạy root, token qua `ARG`: image 1 GB, sửa một dòng chờ cài lại hết.",
    idea: "Xếp lệnh theo tần suất đổi, tách stage build và chạy, secret qua mount, khoá base bằng digest.",
    tradeoff: "Distroless không có shell nên khó debug; pin digest thì phải chủ động cập nhật base để nhận bản vá.",
  },
  sections: [
    {
      title: "Dockerfile mẫu, từng dòng",
      table: {
        head: ["Dòng", "Làm gì"],
        rows: [
          {
            cells: ["`# syntax=docker/dockerfile:1`", "Dùng frontend Dockerfile mới nhất của BuildKit"],
            why: "`RUN --mount` dùng được kể cả khi Docker Engine trên máy cũ hơn.",
          },
          {
            cells: ["`FROM node:22-slim@sha256:… AS build`", "Stage build: base nhỏ, pin digest"],
            why: "Publisher trỏ tag sang image khác được; digest luôn ra đúng một image (https://docs.docker.com/build/building/best-practices/). Bản `slim` ít gói nên ít CVE hơn.",
          },
          {
            cells: ["`WORKDIR /app`", "Thư mục làm việc cố định"],
          },
          {
            cells: ["`COPY package.json package-lock.json ./`", "Chỉ copy file khai báo dependency"],
            why: "Input của `COPY` chỉ là file nó copy. Sửa code không chạm hai file này nên layer cài dependency phía sau hit.",
          },
          {
            cells: ["`RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci`", "Cài đúng theo lock file"],
            why: "**Cache mount** giữ cache npm qua các lần build mà không vào image; **secret mount** đưa token vào đúng lệnh này, không ghi vào layer (https://docs.docker.com/build/building/secrets/). Build: `docker build --secret id=npmrc,src=$HOME/.npmrc .`",
          },
          {
            cells: ["`COPY . .`", "Copy mã nguồn, đặt sau"],
            why: "Layer này miss mỗi lần sửa code. `.dockerignore` quyết định “`.`” gồm những gì.",
          },
          {
            cells: ["`RUN npm run build && npm prune --omit=dev`", "Compile rồi bỏ dev dependency"],
            why: "`node_modules` copy sang stage cuối chỉ còn dependency runtime.",
          },
          {
            cells: ["`FROM gcr.io/distroless/nodejs22-debian13@sha256:…`", "Stage chạy: chỉ runtime Node"],
            why: "Không có shell hay `apt` cho kẻ tấn công, ít gói nên ít CVE (https://github.com/GoogleContainerTools/distroless). Chỉ những gì `COPY --from` chỉ định mới đi theo.",
          },
          {
            cells: ["`WORKDIR /app`", "Đặt lại thư mục ở stage chạy"],
            why: "`WORKDIR` không đi theo sang stage mới; Docker khuyên luôn dùng đường dẫn tuyệt đối (https://docs.docker.com/build/building/best-practices/).",
          },
          {
            cells: ["`COPY --from=build /app/node_modules ./node_modules` và `COPY --from=build /app/dist ./dist`", "Chỉ lấy artifact cần chạy"],
            why: "Image cuối chỉ gồm layer của stage cuối (https://docs.docker.com/build/building/best-practices/).",
          },
          {
            cells: ["`USER 10001:10001`", "Chạy bằng UID không phải root"],
            why: "Root trong container vẫn là UID 0 trên kernel chung nếu không có user namespace (xem `container-basics`). Ghi UID dạng số; hoặc dùng tag `:nonroot` của distroless (README không ghi UID).",
          },
          {
            cells: ["`EXPOSE 8080`", "Ghi chú port app nghe"],
            why: "`EXPOSE` chỉ là tài liệu. Port > 1024 vì non-root không bind được port thấp.",
          },
          {
            cells: ["`CMD [\"dist/server.js\"]`", "Exec form; distroless đặt entrypoint `node`"],
            why: "Exec form chạy thẳng process nên app là PID 1, nhận `SIGTERM`. Shell form bọc trong shell không chuyển tín hiệu, `docker stop` phải chờ rồi `SIGKILL` (https://docs.docker.com/reference/dockerfile/).",
          },
        ],
      },
    },
    {
      title: "File .dockerignore đi kèm",
      points: [
        {
          t: "Đặt `.dockerignore` ở gốc build context: `.git`, `node_modules`, `dist`, `.env`, `*.log`, `coverage`.",
          why: "Builder loại file trước khi gửi context (https://docs.docker.com/build/concepts/context/). Thiếu nó thì `COPY . .` miss mỗi commit và `.env` có thể lọt vào image.",
        },
        {
          t: "Loại `node_modules` của máy dev là bắt buộc.",
          why: "Có thể chứa binary native cho macOS/Windows, chạy lỗi trên Linux, và ghi đè kết quả `npm ci`.",
        },
      ],
    },
    {
      title: "Những lỗi hay gặp và cách sửa",
      table: {
        head: ["Lỗi", "Hậu quả", "Sửa"],
        rows: [
          {
            cells: ["`COPY . .` trước `npm ci`", "Sửa code là cài lại dependency", "Copy lock file, cài, rồi copy code"],
            why: "Cha đổi thì con miss dù lệnh giống hệt (xem mô phỏng build cache).",
          },
          {
            cells: ["`RUN apt-get update` tách riêng `RUN apt-get install`", "Cài từ danh sách cũ, có khi 404", "Gộp update, install, xoá list trong một `RUN`"],
            why: "`apt-get update` riêng hit mãi nên install dùng danh sách cũ. Dùng `--no-install-recommends` và `rm -rf /var/lib/apt/lists/*` trong cùng `RUN` (https://docs.docker.com/build/building/best-practices/).",
          },
          {
            cells: ["`ARG NPM_TOKEN` / `ENV API_KEY=…`", "Ai kéo image là đọc được", "`RUN --mount=type=secret`"],
            why: "Build arg và env nằm lại trong image (https://docs.docker.com/build/building/secrets/). Secret mount chỉ là file `/run/secrets/<id>` trong một lệnh, không tính vào cache.",
          },
          {
            cells: ["`FROM node:latest`", "Build hôm nay khác hôm qua", "Tag cụ thể + digest"],
            why: "`latest` nhảy major version khi publisher phát hành. Digest biến cập nhật base thành thay đổi có review.",
          },
          {
            cells: ["Xoá file ở layer sau để giảm size", "Image không nhỏ đi", "Xoá trong cùng `RUN`, hoặc multi-stage"],
            why: "Layer trên chỉ đánh dấu “đã xoá”, byte ở layer dưới vẫn được tải.",
          },
          {
            cells: ["Shell form `CMD npm start`", "`docker stop` chờ rồi kill cứng", "Exec form, chạy thẳng `node`"],
            why: "`npm` và `sh` không chuyển `SIGTERM`; script khởi động dùng `exec \"$@\"` ở dòng cuối (https://docs.docker.com/build/building/best-practices/). Chờ mặc định 10 giây trên Linux, 30 giây trên Windows (https://docs.docker.com/reference/cli/docker/container/stop/).",
          },
        ],
      },
    },
    {
      title: "HEALTHCHECK và tín hiệu dừng",
      points: [
        {
          t: "`HEALTHCHECK [--interval=30s --timeout=30s --start-period=0s --start-interval=5s --retries=3] CMD …`, mặc định như trong ngoặc. Exit `0` healthy, `1` unhealthy, `2` không dùng; chỉ cái cuối có hiệu lực.",
          why: "Trạng thái đi `starting`, rồi `healthy`, fail đủ `retries` lần thì `unhealthy` (https://docs.docker.com/reference/dockerfile/). Fail trong `--start-period` không bị tính.",
        },
        {
          t: "Distroless không có `curl` hay shell: health check phải là chương trình chạy bằng exec form.",
          why: "Không thì check luôn fail và container bị đánh dấu `unhealthy`.",
        },
        {
          t: "Trên Kubernetes, khai báo **liveness/readiness/startup probe** trong pod spec thay vì dựa vào `HEALTHCHECK`.",
          why: "Kubelet dùng probe để restart hay rút pod khỏi Service (https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/). `HEALTHCHECK` hữu ích với `docker run`, Compose.",
        },
        {
          t: "`STOPSIGNAL` mặc định là `SIGTERM`; app phải ngừng nhận request mới, xử lý xong request đang chạy, rồi thoát.",
          why: "Hết thời gian chờ mới `SIGKILL`; Kubernetes dùng `terminationGracePeriodSeconds`. Bỏ qua `SIGTERM` thì mỗi lần deploy cắt ngang request.",
        },
      ],
    },
    {
      title: "Quy trình build lại và cache",
      table: {
        head: ["Tình huống", "Làm gì", "Layer nào build lại"],
        rows: [
          {
            cells: ["Sửa code", "`docker build` bình thường", "Từ `COPY . .` trở xuống"],
          },
          {
            cells: ["Thêm/bớt dependency", "Build bình thường; cache mount giữ cache", "Từ `COPY package*.json` trở xuống"],
            why: "Cache mount giúp chỉ tải phần mới (https://docs.docker.com/build/cache/optimize/).",
          },
          {
            cells: ["Base có bản vá bảo mật", "Cập nhật digest, hoặc build định kỳ `--pull`", "Toàn bộ"],
            why: "Không làm định kỳ thì image giữ CVE của base cũ dù code không đổi.",
          },
          {
            cells: ["CI chạy trên runner mới mỗi lần", "`--cache-to` / `--cache-from type=registry,ref=…`", "Như máy dev, nếu kéo được cache"],
            why: "Runner mới không có cache cục bộ, nên xuất cache lên registry rồi kéo về lần sau.",
          },
          {
            cells: ["Nghi cache sai, cần build sạch", "`--no-cache`", "Toàn bộ"],
            why: "Dùng khi `RUN` phụ thuộc thứ ngoài input (tải “bản mới nhất” từ internet).",
          },
          {
            cells: ["Đổi giá trị `ARG`", "Đặt `ARG` sát chỗ dùng", "Từ lệnh đầu tiên dùng `ARG`"],
            why: "Build arg tham gia cache (https://docs.docker.com/build/cache/invalidation/); dùng sớm thì đổi một label cũng miss gần hết.",
          },
        ],
      },
    },
  ],
  tips: [
    "Tối ưu Dockerfile theo ba trục: **build nhanh** (thứ tự layer, `.dockerignore`, cache mount), image nhỏ (multi-stage, distroless), an toàn (non-root, secret mount, digest).",
    {
      t: "Nhắc PID 1 và `SIGTERM` khi nói về deploy không downtime.",
      why: "Rolling update chỉ êm khi pod cũ nhận tín hiệu và tự đóng gọn; shell form làm hỏng điều này mà nhìn không ra.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/dockerfile-multi-stage.svg",
      caption: "Chỉ `node_modules` đã prune và `dist/` được `COPY --from=build` sang stage distroless chạy bằng `USER 10001:10001`.",
      source: "https://docs.docker.com/build/building/multi-stage/",
    },
  ],
  cards: [
    [
      "Đổi một dòng code mà `npm install` chạy lại. Vì sao, sửa thế nào?",
      "`COPY . .` đứng trước lệnh cài nên layer đó miss, mọi layer sau miss theo. Copy lock file, cài, rồi mới copy code.",
    ],
    [
      "Vì sao `ENV API_KEY=…` lúc build là lộ secret?",
      "`ENV`, `ARG` nằm trong config/lịch sử image. Dùng `RUN --mount=type=secret`: secret chỉ có trong một lệnh, không vào layer.",
    ],
    [
      "`CMD npm start` có vấn đề gì?",
      "Shell form chạy qua `/bin/sh -c` và npm, app không là PID 1 nên không nhận `SIGTERM`; dừng phải chờ timeout rồi `SIGKILL`.",
    ],
  ],
  related: ["docker-build-cache"],
});
