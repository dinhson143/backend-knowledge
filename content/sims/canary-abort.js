BK.sim({
  id: "canary-abort",
  title: "Canary so với baseline cùng cỡ: đạt thì tăng bậc, trượt thì tự abort",
  topics: ["canary-analysis"],
  scenario: "Deploy v2 lên 5% traffic cạnh baseline v1 cùng cỡ, analyzer so error rate và p99 hai bên; một lượt đạt, một lượt canary lỗi.",
  context: "Spinnaker khuyên so canary với baseline deploy cùng lúc, cùng cỡ, chạy đúng bản production, thay vì so với cụm production đang chạy lâu (https://spinnaker.io/docs/guides/user/canary/best-practices/). Với Argo Rollouts, phân tích trượt làm rollout abort và canary weight về 0 (https://argo-rollouts.readthedocs.io/en/stable/features/analysis/).",
  nodes: [
    { id: "lb", x: 110, y: 220, label: "Load balancer", s: "100% → v1" },
    { id: "prod", x: 400, y: 50, label: "Production v1", s: "chạy lâu, ấm" },
    { id: "base", x: 400, y: 145, label: "Baseline v1", s: "chưa có" },
    { id: "can", x: 400, y: 305, label: "Canary v2", s: "chưa có" },
    { id: "an", x: 690, y: 220, label: "Analyzer", s: "chờ dữ liệu" },
  ],
  h: 360,
  variants: [
    {
      name: "Canary đạt",
      steps: [
        {
          note: "Deploy baseline v1 và canary v2 **cùng cỡ, cùng lúc**, cạnh production.",
          set: { base: "mới deploy", can: "mới deploy" },
          detail: "Hai nhóm cùng vừa khởi động nên cache, heap như nhau; khác biệt còn lại chỉ là phiên bản.",
        },
        {
          note: "Load balancer chia 90% cho production, mỗi nhóm canary và baseline 5%.",
          msgs: [{ par: [["lb", "prod", "90%"], ["lb", "base", "5%"], ["lb", "can", "5%"]] }],
          set: { lb: "90 / 5 / 5" },
        },
        {
          note: "Analyzer lấy error rate và p99 gắn nhãn phiên bản của hai nhóm rồi so bằng phép thử thống kê.",
          msgs: [{ par: [["base", "an", "error rate, p99"], ["can", "an", "error rate, p99"]] }],
          set: { an: "đủ điểm dữ liệu" },
          detail: "Kayenta so phân phối bằng Mann-Whitney U (https://spinnaker.io/docs/guides/user/canary/judge/). Spinnaker cần ít nhất 50 điểm time series mỗi metric.",
        },
        {
          note: "Hai nhóm không khác biệt đáng kể, analyzer cho **đạt** và rollout tăng lên bậc kế.",
          msgs: [["an", "lb", "đạt → tăng bậc", "ok"]],
          set: { an: "đạt", lb: "bậc kế: 25%" },
          good: ["can", "an"],
          detail: "Mỗi bậc sau có nhóm canary lớn hơn và lặp lại đo, quyết định (https://sre.google/workbook/canarying-releases/).",
          lesson: "So với baseline cùng cỡ chạy cùng lúc thì dao động giờ cao điểm tác động cả hai nhóm như nhau, nên quyết định tăng bậc dựa trên khác biệt thật.",
        },
      ],
    },
    {
      name: "Canary trượt, tự abort",
      steps: [
        {
          note: "Baseline v1 và canary v2 cùng cỡ nhận mỗi bên 5% traffic.",
          msgs: [{ par: [["lb", "prod", "90%"], ["lb", "base", "5%"], ["lb", "can", "5%"]] }],
          set: { base: "5%", can: "5%", lb: "90 / 5 / 5" },
        },
        {
          note: "Error rate của canary tăng vọt trong khi baseline vẫn như cũ.",
          msgs: [{ par: [["base", "an", "error rate thấp"], ["can", "an", "error rate tăng", "err"]] }],
          set: { can: "5xx tăng" },
          bad: ["can"],
          detail: "Baseline cùng chịu tải giờ đó mà không tăng, nên chênh lệch quy được về v2. Nên kiểm cả SLO tuyệt đối, vì canary xấu có thể kéo baseline xấu theo qua backend chung.",
        },
        {
          note: "Metric canary trượt ngưỡng nên analyzer **abort**: weight canary về 0, traffic quay hết về v1.",
          msgs: [["an", "lb", "trượt → abort", "err"], ["lb", "prod", "traffic về v1"]],
          set: { an: "trượt", lb: "canary weight 0", can: "đã rollback" },
          bad: ["can"],
          good: ["lb", "prod"],
          detail: "Không cần người trực mở dashboard. Kết quả không rõ thì Argo Rollouts dừng ở bước hiện tại chờ người, chứ không coi là đạt.",
          lesson: "Ngưỡng tự abort giữ thiệt hại ở mức 5% traffic trong thời gian phân tích, thay vì để bản lỗi lên 100%.",
        },
      ],
    },
  ],
});
