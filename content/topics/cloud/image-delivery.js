BK.topic({
  id: "image-delivery",
  track: "cloud",
  section: "cloud-k8s",
  title: "Build, tag, push, deploy",
  goal: "Đưa image từ build tới cluster bằng digest, scan và SBOM",
  needs: ["dockerfile", "system-architecture"],
  tldr: {
    t: "**Build một lần**, tag theo commit, push, scan, SBOM, ký, rồi deploy và promote bằng **digest**. Tag là con trỏ đổi được; digest là hash nội dung, không đổi.",
    why: "Tag bị trỏ sang image khác thì pod cũ và mới có thể chạy lẫn hai bản code (https://kubernetes.io/docs/concepts/containers/images/). Pin digest thì mọi pod, mọi môi trường chạy đúng một bản build.",
  },
  story: {
    problem: "Ai đó push bản thử đè `payment:latest`; node mới kéo code thử, pod cũ chạy bản cũ, rollback không biết về đâu.",
    idea: "Mỗi build là image bất biến; pipeline kiểm rồi ghi **digest** vào manifest, môi trường sau nhận lại đúng digest đó.",
    tradeoff: "Digest khó đọc nên cần GitOps/CI tự cập nhật; scan và ký thêm thời gian; registry thành phụ thuộc khi scale.",
  },
  diagrams: [
    {
      src: "content/svg/image-delivery-digest-pipeline.svg",
      caption: "Pipeline từ build tới deploy chốt image bằng digest sau khi push, nên tag bị đè không làm các pod chạy lẫn hai bản code.",
      source: "https://kubernetes.io/docs/concepts/containers/images/",
    },
  ],
  sections: [
    {
      title: "Pipeline từ build tới deploy",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Làm gì", "Mục đích"],
        rows: [
          {
            cells: ["Build", "`docker buildx build`, multi-stage, amd64 và arm64", "Một lần build cho mọi môi trường"],
            why: "Twelve-Factor tách build, release, run; release đã tạo thì không sửa (https://12factor.net/build-release-run). Dockerfile và cache layer ở bài `dockerfile`.",
          },
          {
            cells: ["Tag", "Commit SHA (`payment:3f9c2ab`), semver khi release", "Biết image từ commit nào"],
            why: "Kubernetes khuyên tránh `:latest` ở production vì khó biết bản nào đang chạy và khó rollback (https://kubernetes.io/docs/concepts/containers/images/). Tag SHA duy nhất theo commit nên không ai vô tình ghi đè.",
          },
          {
            cells: ["Push", "Blob trước, manifest sau; registry trả digest", "Layer đã có thì không tải lại"],
            why: "Theo OCI distribution spec, manifest được `PUT` sau cùng và chỉ trỏ tới blob đã có (https://github.com/opencontainers/distribution-spec/blob/main/spec.md). Registry không bao giờ có image nửa vời.",
          },
          {
            cells: ["Scan", "Quét CVE và secret trên đúng digest vừa push", "Chặn lỗ hổng đã biết trước cluster"],
            why: "`trivy image` mặc định quét vulnerability và secret (https://trivy.dev/docs/latest/target/container_image/). Quét theo digest nên kết quả gắn đúng bản sẽ deploy. Mức chặn và cờ để CI fail xem CI/CD an toàn (DevSecOps).",
          },
          {
            cells: ["SBOM + provenance", "`--sbom=true`, `--provenance=mode=max`, gắn làm attestation", "Biết image chứa gì, build ra sao"],
            why: "Attestation nằm trong image index; BuildKit thêm provenance `mode=min` **mặc định** (https://docs.docker.com/build/metadata/attestations/). CVE mới công bố thì tra SBOM là biết image nào dính.",
          },
          {
            cells: ["Ký", "`cosign sign` digest; chỉ chạy image đã ký", "Chứng minh image do pipeline tạo"],
            why: "Cosign ký keyless qua OIDC, chữ ký lưu cạnh image theo OCI 1.1 referrers (https://docs.sigstore.dev/cosign/signing/signing_with_containers/). Verify mặc định kiểm digest khớp (https://docs.sigstore.dev/cosign/verifying/verify/), nên ký theo `image@sha256:…`.",
          },
          {
            cells: ["Deploy + promote", "Ghi `image@sha256:…` vào Git; cùng digest lên production", "Môi trường nào cũng chạy bản đã kiểm"],
            why: "GitOps: trạng thái mong muốn có version, agent liên tục kéo thực tế về theo nó (https://opengitops.dev/). CI chỉ sửa digest trong Git, nên rollback là revert một commit. Xem GitOps với Argo CD & Flux.",
          },
        ],
      },
    },
    {
      title: "Digest, pull policy và vận hành",
      points: [
        {
          t: "**Digest định danh theo nội dung**: `sha256:` + hash của manifest. Ghi cả tag và digest thì chỉ digest được dùng để kéo.",
          why: "Client nên kiểm nội dung khớp digest (https://github.com/opencontainers/distribution-spec/blob/main/spec.md), nên proxy ở giữa không lén đổi được image. Quy tắc tag và digest: https://kubernetes.io/docs/concepts/containers/images/.",
        },
        {
          t: "**`imagePullPolicy` đặt lúc tạo object**: digest thì `IfNotPresent`; `:latest` hoặc không tag thì `Always`; tag khác `IfNotPresent`. Sửa image sau **không** đổi policy.",
          why: "Push đè `v1.2` rồi restart thì node cũ chạy bản cũ, node mới kéo bản mới (https://kubernetes.io/docs/concepts/containers/images/).",
        },
        {
          t: "**Khoá tag và scan on push**: registry chặn push đè tag đã có và quét mọi image mới.",
          why: "ECR từ chối push đè với `ImageTagAlreadyExistsException`, khai ngoại lệ bằng wildcard được (https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html). ECR quét khi push nên kết quả sẵn trước khi triển khai (https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html).",
        },
        {
          t: "**Image nhiều kiến trúc là image index** trỏ tới nhiều manifest; node tự kéo đúng bản cho CPU. Deploy bằng digest của index.",
          why: "Cùng tên chạy trên x86 lẫn Graviton (https://kubernetes.io/docs/concepts/containers/images/). Build bằng QEMU (chậm khi tính nặng), builder native, hoặc cross-compile (https://docs.docker.com/build/building/multi-platform/).",
        },
        {
          t: "**Registry là phụ thuộc lúc chạy**: kéo lỗi thì pod kẹt `ImagePullBackOff`, thử lại với độ trễ tăng tới 300 giây.",
          why: "Thường do sai tên hoặc thiếu `imagePullSecret` (https://kubernetes.io/docs/concepts/containers/images/). Registry sập lúc autoscale thì pod mới không lên, nên dùng registry cùng region, replication hoặc pull-through cache.",
        },
        {
          t: "**Scan không phải việc một lần**: quét lại định kỳ image đang chạy, rebuild khi base có bản vá.",
          why: "Danh sách CVE tăng theo thời gian còn image không đổi. Rebuild rồi đi lại đúng pipeline với digest mới.",
        },
      ],
    },
    {
      title: "Promote giữa môi trường và dọn registry",
      points: [
        {
          t: "**Promote nguyên image đã test**, mỗi môi trường chỉ thêm một cổng kiểm (acceptance, scan, duyệt tay).",
          why: "Staging và production nhận đúng digest đã qua QA, nên không có lần build lại nào chen vào giữa. Cổng kiểm đạt thì gắn thêm tag release (ví dụ semver) lên cùng digest, không build lại. Cách đặt cổng kiểm và duyệt tay xem CI/CD an toàn (DevSecOps).",
        },
        {
          t: "**Ghim cả bộ digest vào một release manifest** gồm mọi image và artifact của một lần phát hành.",
          why: "Manifest có commit, digest từng image và người duyệt, nên biết chính xác production đang chạy gì. Bước trước deploy chỉ cần kiểm mọi digest trong manifest còn tồn tại trong registry.",
        },
        {
          t: "**Một công cụ sở hữu image**: không để IaC và CI/CD cùng ghi.",
          why: "Nếu pipeline CI cập nhật image còn IaC giữ giá trị cũ, lần apply sau đè bản mới bằng bản cũ và gây rollback ngoài ý muốn. Kubernetes dùng field ownership để phát hiện xung đột này (https://kubernetes.io/docs/reference/using-api/server-side-apply/); trước khi apply IaC, đối chiếu image đang chạy.",
        },
        {
          t: "**Đặt lifecycle policy**: giữ N image tag gần nhất, hết hạn image không tag sau vài ngày.",
          why: "ECR thực thi lifecycle policy trong vòng 24 giờ sau khi image đủ điều kiện hết hạn; nên chạy preview trước khi áp (https://docs.aws.amazon.com/AmazonECR/latest/userguide/LifecyclePolicies.html). Giữ đủ số tag để rollback tới bản cũ vẫn kéo được.",
        },
      ],
    },
    {
      title: "Pipeline tối giản (shell, chạy trong CI)",
      code: {
        lang: "sh",
        lines: [
          "IMAGE=registry.example.com/payment",
          ["TAG=$(git rev-parse --short HEAD)", "Tag = commit SHA: duy nhất theo commit, đọc được."],
          "",
          "docker buildx build \\",
          ["  --platform linux/amd64,linux/arm64 \\", "Một lần build cho hai kiến trúc: kết quả là một image index."],
          ["  --sbom=true --provenance=mode=max \\", "Gắn SBOM và provenance vào image dưới dạng attestation."],
          ["  --metadata-file meta.json \\", "Buildx ghi digest vào `meta.json` (trường `containerimage.digest`)."],
          ["  -t \"$IMAGE:$TAG\" --push .", "`--push` đẩy thẳng lên registry: blob trước, manifest sau."],
          "",
          "DIGEST=$(python3 -c 'import json; print(json.load(open(\"meta.json\"))[\"containerimage.digest\"])')",
          "REF=\"$IMAGE@$DIGEST\"",
          "",
          ["trivy image --exit-code 1 --severity CRITICAL \"$REF\"", "Mặc định Trivy thoát 0 kể cả khi có lỗ hổng; `--exit-code 1` mới làm CI dừng."],
          ["cosign sign \"$REF\"", "Ký theo digest, không theo tag."],
          "",
          ["# Bước deploy: sửa manifest trong Git thành image: $REF", "GitOps: CI chỉ đổi digest trong Git; Argo CD/Flux reconcile cluster theo Git."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Build lại image cho từng môi trường.",
          why: "Base `:latest` hay dependency không ghim có thể đã đổi, nên production chạy thứ chưa test. Khác biệt môi trường để ở config (ConfigMap, Secret), không ở image.",
        },
        {
          t: "Push đè tag cũ để “hotfix” thay vì commit mới, tag mới, digest mới.",
          why: "Hệ quả là hai phiên bản cùng chạy, như ở `imagePullPolicy` phía trên. Secret lọt vào layer là bẫy lúc build, xem Dockerfile & Build Cache.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi “deploy lên Kubernetes thế nào” thì kể đủ chuỗi: build một lần, tag SHA, push, scan/SBOM/ký, ghi digest vào Git, GitOps reconcile, promote.",
      why: "Mỗi mắt xích trả lời một câu tiếp theo: rollback (revert commit), đang chạy gì (digest + SBOM), image có bị thay không (digest + chữ ký).",
    },
  ],
  cards: [
    [
      "Không khai `imagePullPolicy`, dùng tag `v1.2` thì policy là gì? Push đè `v1.2` thì sao?",
      "`IfNotPresent`. Node đã có `v1.2` cũ chạy bản cũ, node mới kéo bản mới: hai phiên bản lẫn nhau.",
    ],
    [
      "Vì sao ký và deploy theo digest, không theo tag?",
      "Tag là con trỏ đổi được; digest là hash nội dung. Chữ ký và manifest theo digest luôn trỏ đúng một bản build.",
    ],
    [
      "Rollback trong GitOps làm thế nào?",
      "Revert commit đã đổi digest trong Git; agent GitOps reconcile cluster về digest cũ.",
    ],
  ],
  related: ["docker-build-cache", "k8s-reconcile"],
});
