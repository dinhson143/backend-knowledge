// Lộ trình (ROADMAP: giai đoạn → chặng → topic id) và bảng "Nguồn & phạm vi" ở trang chủ (MIRO_GAPS, HI_GAPS).

/* Nhánh trên Miro đang trống — đã bổ sung nội dung trong prototype này */
window.MIRO_GAPS = [
  ["Security", "Gốc CS › Security trống — đã có topic auth và rate-limiting ở giai đoạn 1."],
  ["4 - Database", "Gốc CS › 4 - Database trống — nội dung DB nằm trong Key Technologies › Core Database."],
  ["Polymorphism, Inheritance, Encapsulation", "OOP › 4 tính chất — chỉ Abstraction có nội dung."],
  ["Factory Method", "Chỉ có link Hello Interview, chưa có định nghĩa."],
  ["CDN, Load Balancer, API Gateway", "Key Technologies — 3 node trống."],
  ["Streams / Event Sourcing, Distributed Lock", "Key Technologies — node trống; đã có topic Distributed Lock (giai đoạn 3) và Streams."],
  ["Core Entities, Data Flow", "Delivery Framework — chưa ghi nội dung."],
  ["Graph, Binary Tree, DFS, BFS, Backtracking, Greedy, DP", "DSA — chỉ có tên; đã có topic khi nào dùng cho Binary Tree, Graph, Backtracking, Greedy, DP (nhánh Coding & DSA)."],
  ["Numbers to Know, LLD Delivery Framework", "Hello Interview có, Miro chưa có nhánh."],
  ["Question Breakdowns, Technology Deep Dives", "Miro chưa có bài System Design / LLD nào và chưa có deep dive công nghệ — xem tab Bài SD."],
];

/* Lộ trình ôn — thứ tự điều hướng của toàn bộ app.
   Giai đoạn → chặng (`parts`, id "<giai đoạn>.<tên>") → topic id. Chặng "Đào sâu" có `optional: true`.
   Chỉ thêm chặng cùng commit với topic đầu tiên của nó (check.mjs báo chặng rỗng).
   Cây đầy đủ, kể cả chỗ cho topic sắp viết: docs/proposals/product-learning-flow.md §7.2 */
window.ROADMAP = [
  { id: "s1", title: "Nền móng", goal: "Học xong bạn trình bày được một bài theo khung 6 bước và chọn giao thức, API, database cho bài đơn giản.",
    parts: [
      { id: "s1.frame", title: "Khung trả lời", topics: ["delivery", "numbers", "capacity-estimation"] },
      { id: "s1.io", title: "Networking & API", topics: ["networking", "api-design", "batch-bulk-api", "serialization-payload", "api-partial-response", "api-partial-update", "lb-gateway-cdn", "cdn-push-pull", "edge-compute", "forward-reverse-proxy", "auth", "authz-models", "rate-limiting", "webrtc"] },
      { id: "s1.data", title: "Database", topics: ["data-modeling", "core-db", "indexing", "db-isolation-anomalies", "nosql-data-modeling"] },
      { id: "s1.scale", title: "Scalability & Availability", topics: ["latency-throughput", "queueing-utilization", "horizontal-scaling", "performance-scalability-elasticity", "scale-cube", "universal-scalability-law", "scale-up-first", "availability-redundancy"] },
      { id: "s1.db-deep", title: "Đào sâu: Database Internals", optional: true, topics: ["db-query-tuning", "db-join-algorithms", "db-sql-handwriting", "storage-engines", "db-mvcc", "postgresql", "db-table-partitioning", "serializability-implementations", "temporal-data-history", "sql-schema-patterns", "mysql-innodb"] },
    ] },
  { id: "s2", title: "Scale dữ liệu", goal: "Học xong bạn biết khi nào một database không đủ, mở rộng bằng cache, shard, replica và nói rõ consistency model.",
    parts: [
      { id: "s2.cache", title: "Caching", topics: ["caching", "dist-cache", "cache-sizing", "cache-eviction-policies", "cdn-cache-ops", "cache-warming-refresh"] },
      { id: "s2.split", title: "Sharding", topics: ["sharding", "consistent-hashing", "partition-rebalancing", "hot-key-skew", "secondary-index-partitioning", "id-generation"] },
      { id: "s2.tenant", title: "Multi-tenant", topics: ["multi-tenant-isolation", "tenant-quota-fairness", "tenant-lifecycle"] },
      { id: "s2.consistency", title: "Consistency & Replication", topics: ["replication", "cap", "follower-reads", "multi-region", "dns-traffic-routing", "geo-partitioning"] },
      { id: "s2.lifecycle", title: "Vòng đời dữ liệu", topics: ["data-tiering", "live-data-migration", "data-retention-deletion"] },
      { id: "s2.tech", title: "Công nghệ trọng tâm", topics: ["redis"] },
      { id: "s2.dist-deep", title: "Đào sâu: Distributed Systems", optional: true, topics: ["dist-failure-models", "linearizability", "state-machine-replication", "chain-replication", "gossip-failure-detection", "anti-entropy-repair", "time-ordering", "crdt-conflict-resolution", "distributed-snapshot"] },
      { id: "s2.tech-deep", title: "Đào sâu: công nghệ", optional: true, topics: ["dynamodb", "cassandra", "distributed-sql", "mongodb"] },
      { id: "s2.patterns", title: "Common Patterns", topics: ["pattern-scaling-reads", "fan-out-timeline", "pattern-scaling-writes", "distributed-counter"] },
    ] },
  { id: "s3", title: "Async & Coordination", goal: "Học xong bạn tách được việc chậm khỏi request, xử lý sự kiện tin cậy, xử lý contention giữa nhiều máy và điều phối quy trình nhiều bước.",
    parts: [
      { id: "s3.async", title: "Message Queue & Streaming", topics: ["queue", "pubsub-routing", "streams", "kafka", "message-ordering", "message-priority", "batch-consumer"] },
      { id: "s3.resilience", title: "Resilience & Idempotency", topics: ["resilience", "stability-antipatterns", "metastable-failures", "cell-architecture", "graceful-degradation", "idempotency", "outbound-api-quota", "end-to-end-integrity"] },
      { id: "s3.contention", title: "Contention & Locking", topics: ["db-locking", "dist-lock", "global-concurrency-limit", "consensus", "pattern-contention", "lease-work-distribution"] },
      { id: "s3.workflow", title: "Multi-step Processes", topics: ["pattern-multi-step", "command-delivery-ack", "outbox-cdc", "inbox-pattern", "webhook-delivery", "notification-system", "email-deliverability", "wf-chain", "wf-fan-out-fan-in", "wf-branch-wait", "durable-execution", "distributed-transactions", "money-ledger", "job-scheduling", "timing-wheel-delay-queue", "order-state-machine"] },
      { id: "s3.workflow-deep", title: "Đào sâu: workflow", optional: true, topics: ["wf-map-batch", "wf-dag"] },
      { id: "s3.tech-deep", title: "Đào sâu: công nghệ", optional: true, topics: ["zookeeper-etcd", "temporal", "kafka-kinesis-pulsar", "rabbitmq", "sqs-sns", "redis-streams-consumer-groups", "mqtt", "kafka-connect-schema-registry", "kafka-transactions", "kafka-consumer-autoscaling", "kafka-multi-cluster-replication", "kafka-cluster-operations", "messaging-security", "nats-jetstream"] },
      { id: "s3.stream-deep", title: "Đào sâu: Stream Processing", optional: true, topics: ["apache-flink", "stream-windowing", "stream-reprocessing", "kafka-streams", "stream-deduplication", "complex-event-processing", "lambda-architecture"] },
      { id: "s3.patterns", title: "Common Patterns", topics: ["pattern-realtime", "realtime-gateway-scale", "realtime-presence", "pattern-long-tasks", "offline-sync"] },
    ] },
  { id: "svc", title: "Hệ thống nhiều service", goal: "Học xong bạn tách được service theo nghiệp vụ, cho chúng tìm và gọi nhau an toàn, chia sẻ dữ liệu qua event hoặc CQRS và kiểm thử hợp đồng giữa các service.",
    parts: [
      { id: "svc.split", title: "Tách service", topics: ["service-decomposition", "shared-library-vs-service", "event-storming", "strangler-fig", "service-data-ownership"] },
      { id: "svc.comm", title: "Giao tiếp giữa service", topics: ["sync-vs-async-comm", "distributed-fallacies", "service-discovery", "lb-algorithms", "lb-health-checks", "api-gateway-bff", "graphql-production", "service-mesh", "svc-to-svc-auth", "microservice-antipatterns"] },
      { id: "svc.data", title: "Dữ liệu giữa các service", topics: ["event-driven-architecture", "cqrs", "event-sourcing", "schema-evolution-compat", "event-versioning-erasure", "svc-reference-data", "unbundled-database"] },
      { id: "svc.ops", title: "Kiểm thử & cấu hình", topics: ["contract-testing", "microservice-testing", "twelve-factor-config", "api-errors-evolution", "api-schema-governance", "asyncapi-event-contracts", "svc-release-order", "service-decommission", "svc-catalog-golden-path"] },
    ] },
  { id: "s4", title: "Lưu trữ chuyên dụng", goal: "Học xong bạn chọn đúng kho cho file lớn, tìm kiếm full-text, tìm theo vị trí hoặc vector, đếm/lọc ở quy mô lớn, và so sánh nhanh các công nghệ.",
    parts: [
      { id: "s4.stores", title: "Kho chuyên dụng", topics: ["blob", "distributed-file-system", "erasure-coding-durability", "object-store-design", "pattern-blobs", "upload-resumable", "content-defined-chunking", "image-pipeline", "live-video-ingest", "video-adaptive-streaming", "search", "search-distributed-query", "search-relevance-eval", "typeahead-system", "pattern-proximity", "vector-search", "bigdata-ds", "near-duplicate-detection", "olap-columnar", "time-series-db", "graph-db", "user-facing-analytics"] },
      { id: "s4.ml", title: "Đào sâu: ML & LLM", optional: true, topics: ["ml-basics-for-swe", "ml-serving", "ml-monitoring-drift", "llm-inference-serving", "recsys-retrieval-ranking", "llm-app-architecture", "llm-agent-tool-use", "llm-gateway", "llm-eval-observability", "mcp-server-design", "fraud-risk-scoring"] },
      { id: "s4.choose", title: "Chọn công nghệ", topics: ["tech-cheatsheet", "managed-vs-self-hosted", "compute-choice"] },
      { id: "s4.tech-deep", title: "Đào sâu: công nghệ", optional: true, topics: ["elasticsearch", "query-understanding", "ab-testing-platform"] },
      { id: "s4.bigdata", title: "Đào sâu: Big Data", optional: true, topics: ["batch-processing", "data-pipelines", "data-quality-contracts", "data-lineage-catalog", "data-lakehouse", "dimensional-modeling", "batch-join-strategies", "graph-processing-pregel", "batch-ingestion-patterns", "query-federation", "reverse-etl-data-sharing", "semantic-metrics-layer", "batch-serving-views", "identity-resolution", "data-mesh-principles", "data-product-design"] },
    ] },
  { id: "s5", title: "Ghép pattern & luyện đề", goal: "Học xong bạn nhận ra dạng bài, gọi đúng pattern, tự giải từ Khởi động tới Nâng cao.", problems: true,
    parts: [
      { id: "s5.patterns", title: "Common Patterns", topics: ["patterns"] },
      { id: "s5.solve", title: "Cách giải đề", topics: ["problem-families", "deep-dive-tradeoffs", "sd-interview-rubric", "sd-practice-method", "scaling-evolution", "hld-spof-review"] },
    ] },
  { id: "cs", title: "Nền tảng CS", goal: "Học xong bạn giải thích được process, thread, I/O, mạng và viết code chạy đồng thời không race, không deadlock.", parallel: true,
    parts: [
      { id: "cs.process", title: "Process, Thread & Memory", topics: ["os-process-lifecycle", "thr-thread-vs-process", "os-context-switch", "os-memory-layout", "os-virtual-memory", "os-memory-allocator", "os-huge-pages", "os-memory-overcommit", "os-syscall-kernel-mode", "os-scheduling", "os-containers-primitives", "code-memory-gc"] },
      { id: "cs.thread", title: "Thread trong thực tế", topics: ["thr-io-vs-cpu-bound", "thr-thread-pool", "io-connection-pool", "thr-green-threads", "thr-work-stealing", "thr-goroutine-channel"] },
      { id: "cs.io", title: "I/O & hệ điều hành", topics: ["os-file-descriptors", "io-blocking-models", "io-epoll-kqueue", "io-reactor-proactor", "io-uring", "io-buffering-fsync", "io-mmap-page-cache", "os-filesystem", "os-ipc", "os-file-locking", "os-file-watching", "os-signals-shutdown", "tools-unix-shell", "os-linux-diagnostics", "os-core-dump"] },
      { id: "cs.concurrency", title: "Concurrency", topics: ["conc-race-condition", "concurrency", "conc-monitor-rwlock", "conc-semaphore-condvar", "conc-livelock-starvation", "conc-atomic-cas", "conc-memory-model", "conc-thread-safe-collections", "conc-producer-consumer", "conc-barrier-latch", "conc-parallelism-amdahl", "conc-classic-problems", "conc-testing-debugging"] },
      { id: "cs.async", title: "Async Programming", topics: ["async-concurrency-models", "async-event-loop", "async-callback-promise-await", "async-microtask-queue", "async-coroutine", "async-future-combinators", "async-error-handling", "async-cancellation-timeout", "async-structured-concurrency", "async-backpressure", "async-reactive-streams", "async-blocking-in-loop", "async-sync-primitives", "conc-actor-model"] },
      { id: "cs.net", title: "Mạng máy tính", topics: ["net-url-to-page", "net-dns-deep", "net-tcp-deep", "net-sockets", "net-udp", "net-zero-copy", "net-nic-rx-path", "net-http-semantics", "net-http-caching", "net-http-versions", "net-websocket", "net-grpc", "net-tls", "net-quic-transport", "net-cors-cookies", "net-ip-subnet-nat", "net-netfilter", "net-mtu-pmtud", "net-packet-diagnostics", "net-bgp-anycast", "net-ipv6-dual-stack", "lb-l4-dataplane"] },
      { id: "cs.arch", title: "Kiến trúc máy tính", topics: ["hw-numbers-float", "hw-text-encoding", "hw-endianness", "hw-cpu-execution", "os-cpu-cache-locality"] },
      { id: "cs.lang", title: "Compiler & Interpreter", topics: ["pl-compile-vs-interpret", "pl-type-systems", "pl-parsing-ast", "pl-regex-automata", "pl-linking-loading", "pl-calling-convention", "pl-compiler-optimizations", "pl-memory-safety", "jvm-runtime-internals"] },
      { id: "cs.security", title: "Bảo mật & mật mã", topics: ["sec-crypto-primitives", "sec-web-attacks", "sec-xss-csp", "sec-security-headers", "sec-injection", "sec-request-smuggling", "sec-threat-modeling", "sec-api-top10", "sec-account-abuse", "sec-webhook-signing", "sec-audit-logging", "sec-session-lifecycle", "sec-mfa-passkeys", "sec-ssrf-egress", "sec-file-upload", "sec-pki-certificates", "sec-saml-sso", "sec-scim-provisioning", "sec-ldap-kerberos", "sec-sender-constrained-tokens", "api-key-lifecycle", "oauth-client-integrations", "sec-federated-login"] },
    ] },
  { id: "code", title: "Kỹ năng viết code", goal: "Học xong bạn đi trọn một vòng coding có nhịp rõ ràng và viết code đọc được, có tự test, đủ nhanh và an toàn.", parallel: true,
    parts: [
      { id: "code.interview", title: "Vòng coding", topics: ["code-interview-communication", "code-language-choice"] },
      { id: "code.clean", title: "Clean Code", topics: ["code-clean-naming", "code-error-handling", "code-resource-cleanup", "code-defensive-validation", "code-design-by-contract", "code-null-option-result", "code-time-zones", "code-immutability", "code-fp-vs-oop", "code-generics-types", "code-sum-types", "code-api-design-code", "code-dead-code-removal", "code-deep-modules"] },
      { id: "code.testing", title: "Kiểm thử & debug", topics: ["code-testing-fundamentals", "code-readable-tests", "code-mocking-styles", "code-testable-design", "code-test-coverage", "code-flaky-tests", "code-advanced-testing", "code-fuzz-testing", "code-debugging", "code-characterization-tests", "code-refactoring", "technical-debt", "code-review", "code-static-analysis"] },
      { id: "code.perf", title: "Hiệu năng & an toàn", topics: ["code-complexity-perf", "code-microbenchmark", "code-secure-coding"] },
      { id: "code.collab", title: "Làm việc nhóm", topics: ["code-commit-pr", "code-git-history", "code-release-branches", "code-library-release", "code-design-doc", "code-task-breakdown", "code-living-docs", "code-dev-environment", "code-reading-codebase", "code-ownership", "code-branch-protection", "code-fast-ci"] },
    ] },
  { id: "py", title: "Python", goal: "Học xong bạn giải thích được Python chạy code thế nào, viết Python đúng idiom, có typing và test, và trả lời được câu hỏi về GIL, asyncio, framework backend.", parallel: true,
    parts: [
      { id: "py.core", title: "Ngôn ngữ cốt lõi", topics: ["py-object-model", "py-builtin-types-complexity", "py-str-bytes", "py-binary-data", "py-data-model", "py-scope-closures", "py-function-signatures", "py-iterators-generators", "py-decorators", "py-context-managers", "py-files-pathlib", "py-exceptions", "py-pitfalls"] },
      { id: "py.interview", title: "Python cho vòng coding", topics: ["py-coding-stdlib", "py-idioms", "py-regex"] },
      { id: "py.oop", title: "OOP & typing", topics: ["py-classes-mro", "py-descriptors-properties", "py-dataclasses", "py-abc-protocols", "py-enum-dispatch", "py-typing", "py-typing-generics", "py-type-narrowing", "py-metaprogramming"] },
      { id: "py.runtime", title: "Bên trong CPython", topics: ["py-memory-gc", "py-cpython-execution", "py-import-system"] },
      { id: "py.concurrency", title: "Concurrency trong Python", topics: ["thr-gil", "py-threading-multiprocessing", "py-asyncio", "py-async-iterators", "py-asyncio-pitfalls", "py-asyncio-queue-streams", "py-contextvars", "py-subinterpreters"] },
      { id: "py.tooling", title: "Packaging & Testing", topics: ["py-packaging-env", "py-library-publishing", "py-docker-image", "py-pytest", "py-async-testing", "py-coverage", "py-code-quality", "py-cli-scripts"] },
      { id: "py.perf", title: "Hiệu năng", topics: ["py-profiling", "py-performance"] },
      { id: "py.backend", title: "Python cho backend", topics: ["py-wsgi-asgi", "py-pydantic", "py-fastapi", "py-websocket-sse", "py-http-client", "py-subprocess", "py-logging-config", "py-settings", "py-serialization", "py-datetime-zoneinfo", "py-security-pitfalls", "py-django", "py-sqlalchemy", "py-task-queues", "py-celery-ops", "py-alembic-migrations"] },
    ] },
  { id: "beh", title: "Behavioral", goal: "Học xong bạn kể được câu chuyện theo STAR, trình bày sâu một dự án đã làm có trade-off và số liệu, và biết mỗi vòng phỏng vấn chấm gì theo cấp độ.", parallel: true,
    parts: [
      { id: "beh.stories", title: "Câu chuyện của bạn", topics: ["beh-star-stories", "beh-common-questions", "beh-new-grad-stories", "beh-project-deep-dive", "beh-ai-questions", "beh-cross-functional", "beh-lead-without-title", "beh-mentoring", "beh-feedback-growth", "beh-company-values", "beh-motivation-questions", "beh-answer-mistakes"] },
      { id: "beh.process", title: "Quy trình & cấp độ", topics: ["beh-interview-process", "beh-resume", "beh-recruiter-screen", "beh-self-intro", "beh-mock-practice", "beh-english-interview", "beh-senior-signals", "beh-staff-signals", "beh-em-round", "beh-hiring-manager", "beh-online-followup", "beh-offer-negotiation"] },
      { id: "beh.hard", title: "Tình huống khó", topics: ["beh-influence-disagreement", "beh-prioritization", "beh-failure-stories", "beh-ownership-ambiguity", "beh-leaving-gaps", "beh-perseverance", "beh-incident-stories", "beh-tech-debt-stories", "beh-pressure-oncall"] },
    ] },
  { id: "cloud", title: "Container & Kubernetes", goal: "Học xong bạn giải thích được container, Kubernetes và chọn nền chạy container cho một hệ thống trên AWS.", parallel: true,
    parts: [
      { id: "cloud.basics", title: "Container cơ bản", topics: ["container-basics", "dockerfile", "container-networking"] },
      { id: "cloud.k8s", title: "Kubernetes", topics: ["k8s-core", "k8s-networking", "k8s-ingress-gateway", "k8s-operations", "k8s-init-sidecar", "k8s-storage", "k8s-rightsizing", "k8s-troubleshooting", "k8s-security", "k8s-secrets-delivery", "k8s-operators", "k8s-rbac", "k8s-admission-policy", "k8s-scheduling", "k8s-upgrade", "k8s-backup-velero", "k8s-quota-limitrange"] },
      { id: "cloud.delivery", title: "Từ build tới deploy", topics: ["image-delivery", "devsecops-pipeline", "iac-terraform", "helm-kustomize", "gitops", "k8s-multi-cluster"] },
      { id: "cloud.aws", title: "Trên AWS", topics: ["aws-shared-responsibility", "aws-iam", "aws-multi-account", "ec2-foundations", "ec2-auto-scaling","ecs","eks", "ecs-vs-eks", "vpc-network-cost", "aws-security-groups-nacl", "aws-vpc-connectivity", "aws-lambda", "aws-rds-aurora", "aws-elb", "aws-api-gateway", "aws-service-quotas"] },
    ] },
  { id: "ops", title: "Vận hành production", goal: "Học xong bạn đo được hệ thống đang chạy tốt tới đâu, tìm ra chỗ chậm và biết khi nào phải dừng lại sửa, deploy bản mới mà không làm gián đoạn người dùng và quản lý secret an toàn.", parallel: true,
    parts: [
      { id: "ops.observe", title: "Observability", topics: ["observability", "metric-types-histograms", "structured-logging", "log-pipeline-retention", "context-propagation", "distributed-tracing", "otel-auto-instrumentation", "error-tracking", "load-testing", "incident-response", "incident-communication", "prod-troubleshooting", "oncall-toil", "slo-alerting", "postmortem-followup", "synthetic-monitoring", "rum-client-monitoring", "dashboard-design", "k8s-monitoring", "prometheus-at-scale", "queue-lag-slo", "telemetry-cost-governance", "log-based-metrics", "otel-collector-ops", "batch-job-monitoring", "alert-rule-testing", "alertmanager-routing", "db-monitoring"] },
      { id: "ops.perf", title: "Hiệu năng production", topics: ["capacity-planning", "adaptive-concurrency", "tail-latency", "prod-profiling", "prod-leak-hunting", "ebpf-observability", "perf-regression-ci", "continuous-profiling", "gc-tuning-production"] },
      { id: "ops.deploy", title: "Deployment", topics: ["deployment-safety", "graceful-shutdown-drain", "graceful-shutdown-workers", "deploy-warmup-cold-start", "feature-flags", "dynamic-config", "canary-analysis", "shadow-traffic", "deploy-waves-bake-time", "delivery-metrics-dora", "change-management", "production-readiness", "online-schema-change", "db-major-version-upgrade"] },
      { id: "ops.chaos", title: "Resilience Testing", topics: ["business-impact-analysis", "failure-mode-analysis", "chaos-engineering", "deterministic-simulation-testing", "backup-strategy", "silent-data-corruption", "dr-drill", "db-backup-physical-logical", "outage-case-studies"] },
      { id: "ops.security", title: "Bảo mật vận hành", topics: ["secrets-management", "field-level-encryption", "zero-trust-architecture", "prod-access-control", "dependency-management", "supply-chain-security", "node-image-patching", "vuln-management", "dast-pentest-bug-bounty", "security-detection", "signing-key-rotation", "runtime-threat-detection", "honeytoken-detection", "security-incident-response", "edge-ddos-waf", "edge-bot-scraping", "privacy-engineering", "data-classification-dlp", "db-access-hardening", "security-compliance-engineering"] },
      { id: "ops.cost", title: "FinOps", topics: ["cost-awareness", "spot-interruption", "cost-commitment-discounts"] },
    ] },
  { id: "lld", title: "Low-Level Design", goal: "Học xong bạn thiết kế lớp cho một bài LLD: entity, nguyên tắc, pattern, UML và state machine, rồi code xong trong vòng machine coding.", parallel: true,
    parts: [
      { id: "lld.oop", title: "Khung trả lời & OOP", topics: ["lld-delivery", "oop-pillars", "ood-uml-diagrams"] },
      { id: "lld.principles", title: "Design Principles", topics: ["solid", "principles-other"] },
      { id: "lld.patterns", title: "Design Patterns", topics: ["patterns-gof", "patterns-behavioral", "patterns-decorator-facade", "patterns-creational", "patterns-composite-adapter", "lld-di-composition", "ood-state-machine", "lld-undo-redo"] },
      { id: "lld.practice", title: "Luyện đề LLD", topics: ["lld-problems-list", "lld-movie-booking", "lld-rate-limiter", "lld-logging-service", "lld-connect-four", "lld-file-system", "lld-elevator", "lld-inventory", "lld-amazon-locker", "lld-parking-lot", "lld-splitwise", "lld-vending-machine", "lld-atm", "lld-board-games", "lld-chess", "lld-library", "lld-task-scheduler", "lld-pubsub", "lld-kv-store", "lld-room-booking", "mc-machine-coding-round", "lld-cache-eviction"] },
    ] },
  { id: "arch", title: "Kiến trúc & phương pháp", goal: "Học xong bạn giải thích được code phụ thuộc theo hướng nào, khi nào tách service và cách TDD/DDD khớp với nhau.", parallel: true,
    parts: [
      { id: "arch.code", title: "Tổ chức code", topics: ["arch-coupling-cohesion", "code-architecture", "hexagonal-testing", "arch-ddd-tactical", "arch-plugin-architecture"] },
      { id: "arch.system", title: "Tổ chức hệ thống", topics: ["system-architecture", "arch-characteristics", "arch-c4-model", "modular-monolith", "arch-service-based", "arch-monorepo-polyrepo", "arch-team-topologies", "arch-ddd-context-map", "arch-service-granularity", "arch-fitness-functions", "arch-adr-lifecycle"] },
      { id: "arch.process", title: "Phương pháp phát triển", topics: ["dev-methods", "arch-risk-storming"] },
    ] },
  { id: "dsa", title: "Coding & DSA", goal: "Học xong bạn nhận dạng pattern thuật toán từ ràng buộc đề bài.", parallel: true,
    parts: [
      { id: "dsa.complexity", title: "Độ phức tạp", topics: ["bigo", "dsa-recursion", "math-probability", "dsa-number-theory", "dsa-amortized-analysis"] },
      { id: "dsa.ds", title: "Cấu trúc dữ liệu", topics: ["ds", "dsa-arrays-hashing", "dsa-linked-list", "dsa-stack-monotonic", "dsa-heap-topk", "dsa-trees", "dsa-tree-construction", "dsa-trie", "dsa-range-trees", "dsa-design-ds", "dsa-union-find", "dsa-ordered-set"] },
      { id: "dsa.algo", title: "Thuật toán", topics: ["algo", "dsa-two-pointers", "dsa-sliding-window", "dsa-prefix-sum", "dsa-strings", "dsa-string-matching", "dsa-sorting", "dsa-cyclic-sort", "dsa-binary-search-answer", "dsa-partition-binary-search", "dsa-intervals", "dsa-greedy", "dsa-backtracking", "dsa-meet-in-the-middle", "dsa-graphs", "dsa-state-space-bfs", "dsa-bipartite", "dsa-matrix", "dsa-shortest-path-mst", "dsa-scc-bridges", "dsa-euler-path", "dsa-bit-manipulation", "dsa-dp", "dsa-kadane-stock", "dsa-dp-advanced", "dsa-game-dp", "dsa-quickselect"] },
    ] },
];

/* So sánh với mục lục Hello Interview (mục lục kiểm ngày 2026-11-01, phần đã có đối chiếu repo ngày 2026-12-04) */
window.HI_GAPS = [
  ["Question Breakdowns (System Design)", "32 bài", "49 đề luyện, trong đó đủ 32 đề của Hello Interview có liên kết bản gốc, mỗi đề có HLD chạy trực tiếp và 5 cấp mở rộng", "—"],
  ["Technology Deep Dives", "15 bài", "Kafka, Redis chi tiết (6 mô phỏng) + bảng tóm tắt 15 công nghệ", "Đã có bài sâu: Elasticsearch, Cassandra, DynamoDB, PostgreSQL, Vector DB, Time-series DB; Temporal, Flink, ZooKeeper & etcd; CDC nằm trong Outbox & CDC"],
  ["Delivery Framework", "Có Capacity Estimation", "Đã bổ sung", "—"],
  ["Core Concepts", "9", "9 (Numbers to Know là bổ sung)", "Miro thiếu Numbers to Know"],
  ["Key Technologies", "10", "10", "Miro để trống CDN, LB, API Gateway, Streams"],
  ["Common Patterns", "7", "8 (thêm Proximity)", "Đã tách thành topic riêng cho từng pattern; `patterns` là bản đồ tổng hợp"],
  ["LLD Concurrency", "Correctness · Coordination · Scarcity", "Đã gom theo 3 nhóm", "Miro chỉ có primitive + deadlock"],
  ["LLD Problem Breakdowns", "9 bài", "Bảng entity + pattern, và 9 topic lời giải đủ 5 bước có code Python đã chạy thử", "—"],
];
