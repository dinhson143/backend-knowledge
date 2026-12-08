BK.topic({
  id: "gitops",
  track: "cloud",
  section: "cloud-k8s",
  title: "GitOps với Argo CD & Flux",
  goal: "Deploy bằng merge vào Git, để agent sửa drift, promote và rollback qua commit",
  needs: ["image-delivery", "helm-kustomize"],
  tldr: {
    t: "**GitOps**: trạng thái mong muốn của cluster nằm trong Git, agent trong cluster **tự kéo về** và **reconcile liên tục**. Deploy là merge, rollback là revert. Argo CD và Flux là hai agent phổ biến.",
    why: "OpenGitOps định nghĩa bốn nguyên tắc: khai báo, có version và bất biến, agent tự kéo, reconcile liên tục (https://opengitops.dev/). CI không cần quyền ghi vào cluster, vì agent chạy bên trong cluster và chỉ đọc Git.",
  },
  story: {
    problem: "CI chạy `kubectl apply` thẳng vào prod; ai đó sửa tay lúc sự cố, không ai biết cluster đang lệch Git.",
    idea: "Git là nguồn sự thật duy nhất; agent so cluster với Git liên tục và kéo cluster về theo Git.",
    tradeoff: "Sửa nóng phải đi qua commit; cấu hình bị tool khác đổi (HPA) phải khai báo để agent bỏ qua.",
  },
  diagrams: [
    {
      src: "content/svg/gitops-sync-loop.svg",
      caption: "Một thay đổi GitOps: CI chỉ ghi vào repo config, agent trong cluster kéo về, render, sync theo phase và wave, chờ Healthy; sửa tay bị kéo về theo Git.",
      source: "https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/",
    },
  ],
  sections: [
    {
      title: "Một thay đổi đi từ Git tới cluster",
      intro: "Năm bước theo thứ tự, từ lúc CI ghi phiên bản mới tới lúc agent báo app khoẻ.",
      flow: true,
      points: [
        {
          t: "**Ghi phiên bản vào repo config** — CI mở PR đổi tag hoặc digest image trong overlay của môi trường.",
          why: "Argo CD khuyên tách repo config khỏi repo code: đổi replica không cần build lại, lịch sử audit sạch, quyền commit prod tách riêng (https://argo-cd.readthedocs.io/en/stable/user-guide/best_practices/). Chuỗi build, digest, ký image ở topic khác. Xem Build, tag, push, deploy.",
        },
        {
          t: "**Agent phát hiện commit** — Argo CD poll Git tối đa mỗi 3 phút; Flux reconcile theo `spec.interval`.",
          why: "Argo CD dùng `timeout.reconciliation` 120 giây cộng jitter tới 60 giây; có webhook thì commit được phát hiện ngay khi webhook gọi tới, và có thể giãn chu kỳ poll (https://argo-cd.readthedocs.io/en/stable/faq/). Flux khuyên `interval` tối thiểu 60 giây, còn revision mới của source được xử lý ngay (https://fluxcd.io/flux/components/kustomize/kustomizations/).",
        },
        {
          t: "**Render và so sánh** — agent chạy Helm hoặc Kustomize ra YAML cuối, so với cluster để biết có lệch không.",
          why: "Argo CD chỉ dùng Helm để render bằng `helm template`, rồi tự quản vòng đời app (https://argo-cd.readthedocs.io/en/stable/user-guide/helm/). Flux `HelmRelease` thì chạy thật các action install, upgrade, rollback của Helm (https://fluxcd.io/flux/components/helm/helmreleases/).",
        },
        {
          t: "**Sync theo phase và wave** — Argo CD chạy hook `PreSync`, apply manifest, rồi `PostSync`; trong mỗi phase, wave nhỏ chạy trước.",
          why: "Wave khai bằng annotation `argocd.argoproj.io/sync-wave`, mặc định 0, được âm (https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/). Job migration hay đặt ở `PreSync`; hook `PreSync` lỗi thì sync dừng.",
        },
        {
          t: "**Chờ khoẻ** — app chỉ coi là xong khi resource Healthy; Flux dùng `healthChecks` hoặc `wait: true`.",
          why: "Hook `PostSync` chỉ chạy khi mọi resource Healthy (https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/). Với Flux, rollout lỗi hoặc quá timeout làm condition `Ready` thành `False` (https://fluxcd.io/flux/components/kustomize/kustomizations/).",
        },
      ],
    },
    {
      title: "Drift: cluster lệch Git",
      points: [
        {
          t: "**Argo CD không tự sửa drift**: phải bật `selfHeal: true` thì sửa tay trên cluster mới bị kéo về.",
          why: "Không có `selfHeal`, thay đổi trên cluster không kích hoạt auto-sync; bật lên thì Argo CD sync lại sau self-heal timeout mặc định 5 giây (https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/).",
        },
        {
          t: "**Flux ghi đè sửa tay**: mỗi `interval`, controller apply lại và hoàn tác mọi thay đổi bằng `kubectl`.",
          why: "Chính sách apply mặc định `Override` làm mọi thay đổi bị revert khi reconcile (https://fluxcd.io/flux/components/kustomize/kustomizations/). Cần dừng tạm thì đặt `spec.suspend: true`; khi đó revision mới cũng không được áp.",
        },
        {
          t: "**Prune xoá resource thừa**: resource đã bỏ khỏi Git bị xoá; Argo CD tắt mặc định, Flux bắt khai `spec.prune`.",
          why: "Không prune thì xoá file YAML khỏi Git nhưng resource vẫn chạy. Argo CD còn có `allowEmpty` (tắt mặc định) chặn prune khi Git trả về rỗng (https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/).",
        },
        {
          t: "**Field do tool khác quản lý** như `replicas` của HPA: bỏ khỏi manifest hoặc khai `ignoreDifferences`.",
          why: "Nếu không, agent và HPA giành nhau số replica. Argo CD bỏ qua bằng `ignoreDifferences` với `jsonPointers: [/spec/replicas]` (https://argo-cd.readthedocs.io/en/stable/user-guide/diffing/).",
        },
      ],
    },
    {
      title: "Promote giữa các môi trường",
      intro: "Promote là commit đưa cùng một phiên bản từ overlay staging sang overlay prod. Ba cách tổ chức repo hay gặp:",
      table: {
        head: ["Cách", "Promote bằng", "Đánh đổi"],
        rows: [
          {
            cells: ["Một repo, thư mục overlay mỗi môi trường", "PR đổi tag trong `overlays/prod`.", "Đơn giản; quyền prod phải chặn bằng CODEOWNERS hoặc branch protection."],
            why: "Flux mô tả cấu trúc `apps/base`, `apps/staging`, `apps/production` và một thư mục cho mỗi cluster (https://fluxcd.io/flux/guides/repository-structure/). Overlay là khái niệm của Kustomize. Xem Helm & Kustomize.",
          },
          {
            cells: ["Repo prod riêng", "PR sang repo prod sau khi staging đạt.", "Giới hạn phạm vi thay đổi prod, nhưng promote chậm hơn."],
            why: "Hướng dẫn của Flux ghi repo prod riêng giới hạn phạm vi thay đổi nhưng làm promote tốn thời gian hơn (https://fluxcd.io/flux/guides/repository-structure/).",
          },
          {
            cells: ["Staging tự động, prod duyệt tay", "Bot cập nhật image ở staging, mở PR cho prod.", "Nhanh ở staging, vẫn có người duyệt prod."],
            why: "Flux đưa release mới tự động vào staging và đẩy thay đổi prod lên nhánh mới để mở PR duyệt tay (https://fluxcd.io/flux/guides/repository-structure/). Promote vẫn là commit, nên ai duyệt và lúc nào đều nằm trong Git. Deploy cùng app ra nhiều cluster xem Multi-cluster & ApplicationSet.",
          },
        ],
      },
    },
    {
      title: "Rollback",
      points: [
        {
          t: "**Revert commit trong Git** là cách rollback chuẩn; agent tự kéo cluster về phiên bản cũ.",
          why: "Lịch sử Git giữ đúng ai rollback, lúc nào. Ghim base Kustomize hay chart bằng tag hoặc SHA, vì trỏ vào nhánh đang đổi thì cùng commit có thể render ra YAML khác (https://argo-cd.readthedocs.io/en/stable/user-guide/best_practices/).",
        },
        {
          t: "**`argocd app rollback`** quay về bản đã deploy trước, nhưng không chạy được khi app đang bật auto-sync.",
          why: "Lệnh quay về History ID, bỏ trống thì về bản liền trước (https://argo-cd.readthedocs.io/en/stable/user-guide/commands/argocd_app_rollback/). Trang auto-sync ghi rõ không rollback được app đang bật auto-sync (https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/).",
        },
        {
          t: "**Flux `HelmRelease`** tự rollback khi upgrade lỗi nếu `upgrade.remediation.retries` ≥ 1 hoặc `remediateLastFailure: true`.",
          why: "`retries` mặc định 0; `remediateLastFailure` mặc định `false` trừ khi `retries` > 0; `strategy` mặc định `rollback`, hoặc `uninstall` rồi cài lại (https://fluxcd.io/flux/components/helm/helmreleases/). Rollback tự động không đổi Git, nên vẫn phải revert commit lỗi.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “GitOps khác CI/CD đẩy thẳng” thì nói: agent trong cluster kéo, sửa drift liên tục, CI không cần credential của cluster.",
  ],
  cards: [
    [
      "Sửa tay Deployment trên cluster mà Argo CD không kéo về. Vì sao?",
      "Auto-sync chưa bật `selfHeal`; khi đó thay đổi trên cluster không kích hoạt sync.",
    ],
    [
      "Argo CD và HPA giành nhau số replica. Sửa thế nào?",
      "Bỏ `replicas` khỏi manifest, hoặc khai `ignoreDifferences` cho `/spec/replicas`.",
    ],
    [
      "Vì sao rollback trong GitOps nên là revert commit, không phải lệnh trên cluster?",
      "Agent kéo cluster theo Git; với Flux hoặc Argo CD bật `selfHeal`, quay tay trên cluster thì lần reconcile sau lại áp bản lỗi.",
    ],
  ],
});
