BK.sim({
  id: "token-bucket",
  custom: "bucket",
  title: "Token bucket tương tác",
  topics: ["api-design", "rate-limiting", "tenant-quota-fairness", "lld-rate-limiter"],
  scenario: "Bucket được nạp token đều đặn tới sức chứa tối đa, mỗi request lấy một token: cho phép burst tới sức chứa của bucket, và chặn request khi tốc độ trung bình vượt tốc độ nạp.",
});
