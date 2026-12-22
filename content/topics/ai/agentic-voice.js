BK.topic({
  id: "agentic-voice",
  track: "ai",
  section: "ai-agentic",
  title: "Voice agent: nói chuyện thời gian thực",
  goal: "Dựng vòng nghe, nghĩ, nói của voice agent và xử lý khi người dùng nói chen",
  needs: ["agentic-ui-protocol"],
  tldr: {
    t: "**Voice agent** đi qua bốn chặng mỗi lượt: nhận audio, chốt hết lượt, model trả lời, phát audio. Khó nhất là biết lúc người dùng nói xong và dừng đúng khi họ nói chen.",
    why: "Pipecat ghi rằng một lượt nói tự nhiên thường xong trong 500–800 ms (https://docs.pipecat.ai/guides/learn/overview). Khi bị ngắt, agent phải dừng nói và cắt history về phần người dùng đã nghe, vì nếu không model sẽ tin rằng người dùng đã nghe cả câu (https://docs.livekit.io/agents/build/turns/).",
  },
  story: {
    problem: "Gắn chatbot vào micro và loa thì agent cắt lời người dùng khi họ ngập ngừng, hoặc vẫn nói tiếp khi bị ngắt.",
    idea: "Mọi chặng đều stream; turn detection đoán lúc người dùng nói xong; khi họ nói chen (barge-in), agent dừng phát và sửa history.",
    tradeoff: "Chốt lượt sớm thì nhanh nhưng dễ cắt lời; chốt muộn thì an toàn nhưng chậm.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-voice.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một lượt nói, từ micro tới loa\": bước 1–5 là lượt thường qua transport, STT, turn detection, LLM, TTS; bước 6–7 (đỏ) là nhánh barge-in khi người dùng nói chen.",
      source: "https://docs.pipecat.ai/guides/learn/overview",
    },
  ],
  sections: [
    {
      title: "Một lượt nói, từ micro tới loa",
      intro: "Bảy bước khớp với sơ đồ, theo kiến trúc nối tầng STT → LLM → TTS. Bước 6–7 chỉ chạy khi người dùng nói chen lúc agent đang phát.",
      flow: true,
      points: [
        {
          t: "**Nhận audio** — client gửi audio từ micro tới agent server qua một transport như WebRTC, WebSocket hoặc SIP, chia thành từng frame nhỏ.",
          why: "Pipecat mô tả transport nhận audio stream và tạo audio frame, rồi các processor nối nhau xử lý frame đó (https://docs.pipecat.ai/guides/learn/overview). Chọn transport nào nằm ở bảng \"Transport\" bên dưới; cách WebRTC thiết lập kết nối nằm ở bài WebRTC: signaling, NAT traversal, SFU.",
        },
        {
          t: "**Chép lời liên tục** — STT (speech-to-text, chuyển giọng nói thành chữ) chép lời ngay trong lúc người dùng còn nói, không chờ hết câu.",
          why: "Pipecat mô tả processor STT chép lời theo thời gian thực thành text frame, và mọi chặng chạy song song thay vì chờ chặng trước xong hẳn (https://docs.pipecat.ai/guides/learn/overview). Thời gian từ lúc hết tiếng nói tới lúc có transcript cuối gọi là `transcription_delay` (https://docs.livekit.io/deploy/observability/data/).",
        },
        {
          t: "**Chốt hết lượt** — turn detection đoán người dùng đã nói xong, thường dựa trên VAD (phát hiện có tiếng nói), rồi gửi transcript cuối cho LLM.",
          why: "Cơ sở là VAD (voice activity detection, phát hiện có tiếng nói hay không): đủ một khoảng im lặng thì coi là hết lượt. Các bộ turn detection tốt hơn còn đoán từ nghĩa của câu (https://docs.livekit.io/agents/build/turns/). Thời gian từ lúc VAD thấy hết tiếng tới lúc chốt lượt là `end_of_utterance_delay`, đã gồm thời gian chờ transcript cuối (https://docs.livekit.io/deploy/observability/data/).",
        },
        {
          t: "**Model trả lời** — LLM đọc history làm context, stream token ra ngay, và có thể gọi tool giữa chừng.",
          why: "Chặng này đo bằng TTFT (time to first token): thời gian để LLM sinh token đầu tiên (https://docs.livekit.io/deploy/observability/data/). Vòng gọi tool nói chung nằm ở bài LLM Agent: tool use và vòng lặp; phần riêng của giọng nói nằm ở mục \"Gọi tool giữa cuộc nói\".",
        },
        {
          t: "**Phát audio** — TTS (text-to-speech, đọc chữ thành giọng) đổi từng đoạn text thành audio, và transport phát ra loa của người dùng.",
          why: "Chặng này đo bằng TTFB (time to first byte): thời gian để TTS sinh byte audio đầu tiên. Cộng thời gian chốt lượt, TTFT và TTFB sẽ ra latency gần đúng của một lượt (https://docs.livekit.io/deploy/observability/data/).",
        },
        {
          t: "**Dừng khi bị nói chen** — khi VAD thấy người dùng nói lúc agent đang phát (barge-in), agent dừng phát và huỷ response đang tạo.",
          why: "Khi bật VAD, OpenAI Realtime API phát hiện tiếng nói, huỷ response đang chạy và bắt đầu response mới (https://developers.openai.com/api/docs/guides/realtime-conversations). Gemini Live API cũng huỷ phần đang sinh và bỏ các function call đang chờ; client nào tự phát audio phải dừng phát và xoá queue audio chưa phát (https://aistudio.google.com/docs/live-api/capabilities).",
        },
        {
          t: "**Cắt history về phần đã nghe** — agent chỉ giữ trong history đoạn trả lời mà người dùng thực sự đã nghe trước khi nói chen.",
          why: "LiveKit cắt history về đúng phần lời người dùng đã nghe (https://docs.livekit.io/agents/build/turns/); Gemini chỉ giữ phần đã gửi tới client (https://aistudio.google.com/docs/live-api/capabilities). Nếu giữ cả câu, ở lượt sau model tin rằng người dùng đã nghe những điều họ chưa nghe. Ở OpenAI, `conversation.item.truncate` cắt audio tại mốc `audio_end_ms` và bỏ transcript của phần chưa phát, nhưng không trả về transcript đã cắt (https://developers.openai.com/api/docs/guides/realtime-conversations).",
        },
      ],
    },
    {
      title: "Nối tầng hay speech-to-speech",
      intro: "Hai cách dựng phần giữa của sơ đồ (bước 2–5).",
      table: {
        head: ["Kiến trúc", "Cách làm", "Được gì", "Chọn khi"],
        rows: [
          {
            cells: ["Nối tầng STT → LLM → TTS", "Ba thành phần riêng, app nối chúng bằng text.", "App xem và sửa được text ở giữa, thay từng thành phần độc lập.", "Cần lưu transcript, kiểm policy hoặc duyệt câu trả lời trước khi nói."],
            why: "OpenAI viết rằng kiến trúc này cho phép xem hoặc biến đổi text ở giữa và thay từng thành phần độc lập. Nó hợp khi mỗi chặng phải thấy được hoặc thay được, ví dụ để audit, kiểm policy hay gọi hệ thống nội bộ trước khi nói (https://developers.openai.com/api/docs/guides/voice-agents). Pipecat dựng quanh pipeline này (https://docs.pipecat.ai/guides/learn/overview), và LiveKit có những tính năng chỉ chạy được với pipeline STT-LLM-TTS (https://docs.livekit.io/agents/build/external-data/).",
          },
          {
            cells: ["Speech-to-speech", "Một model nghe audio, quyết định và trả lời bằng audio.", "Một session lo cả lượt nói, tool, nói chen và chuyển giao.", "Muốn một model làm cả việc nghe, quyết định và nói."],
            why: "Mô tả lấy từ hướng dẫn voice agent của OpenAI (https://developers.openai.com/api/docs/guides/voice-agents). Gemini Live API cũng có model native audio, loại chỉ trả về audio (https://aistudio.google.com/docs/live-api/capabilities). Vì câu trả lời đi thẳng ra audio, app khó chen một bước kiểm tra trước khi model nói.",
          },
        ],
      },
    },
    {
      title: "Chốt hết lượt: bốn cách",
      intro: "Bước 3 của sơ đồ. Các cách dưới đây là lựa chọn thay cho nhau; framework thường cho chọn một cách cho mỗi session.",
      table: {
        head: ["Cách", "Dựa vào", "Đánh đổi"],
        rows: [
          {
            cells: ["VAD theo khoảng im lặng", "Âm lượng và một khoảng im lặng tối thiểu.", "Nhanh và đơn giản, nhưng dễ cắt lời khi người dùng ngập ngừng."],
            why: "OpenAI server VAD cắt audio theo khoảng im lặng. Nó được chỉnh bằng `threshold` (ngưỡng cao cần tiếng to hơn, hợp chỗ ồn), `prefix_padding_ms` (giữ đoạn audio ngay trước tiếng nói) và `silence_duration_ms` (ngắn thì chốt lượt nhanh hơn) (https://developers.openai.com/api/docs/guides/realtime-vad). Gemini khuyên khoảng im lặng 500–800 ms, mặc định khoảng 800 ms (https://aistudio.google.com/docs/live-api/capabilities).",
          },
          {
            cells: ["Model đoán theo nghĩa", "Nghĩa của câu, cộng tín hiệu âm thanh, chạy trên VAD.", "Ít cắt lời hơn, đổi lại phải chạy thêm một model."],
            why: "LiveKit gọi đây là turn detector model, cách mặc định và được khuyên dùng cho phần lớn agent (https://docs.livekit.io/agents/build/turns/). OpenAI semantic VAD dùng một classifier đọc lời người dùng để đoán họ đã nói xong chưa, nên ít cắt lời hơn server VAD. Với tham số `eagerness`, `low` để người dùng thong thả, còn `high` chốt lượt sớm nhất có thể (https://developers.openai.com/api/docs/guides/realtime-vad).",
          },
          {
            cells: ["Endpointing của STT", "Chính dịch vụ STT báo hết câu.", "Gọn vì bớt một thành phần, nhưng phụ thuộc vào STT có tính năng này."],
            why: "LiveKit cho chọn `turn_detection=\"stt\"` với STT có turn detection riêng (https://docs.livekit.io/agents/build/turns/).",
          },
          {
            cells: ["Thủ công (push-to-talk)", "App hoặc người dùng tự báo lúc bắt đầu và kết thúc lượt.", "Không bao giờ cắt lời nhầm, nhưng người dùng phải bấm nút."],
            why: "LiveKit có `turn_detection=\"manual\"` (https://docs.livekit.io/agents/build/turns/). Gemini cho tắt VAD tự động, khi đó client gửi `activityStart` và `activityEnd` (https://aistudio.google.com/docs/live-api/capabilities).",
          },
        ],
      },
    },
    {
      title: "Transport: chọn theo đầu kia là ai",
      intro: "Bên nào phát audio thì bên đó biết người dùng đã nghe tới đâu, nên bên đó lo việc cắt khi bị ngắt.",
      table: {
        head: ["Đầu kia", "Kênh", "Cắt audio khi bị ngắt"],
        rows: [
          {
            cells: ["Trình duyệt, app di động", "WebRTC, kênh truyền media peer-to-peer chuẩn của trình duyệt.", "Ở OpenAI, server theo dõi phần đã phát nên tự cắt."],
            why: "W3C định nghĩa WebRTC là bộ API để trình duyệt trao đổi media và dữ liệu ứng dụng (https://www.w3.org/TR/webrtc/). OpenAI khuyên dùng WebRTC cho client trình duyệt và di động vì bền hơn trong đa số trường hợp (https://developers.openai.com/api/docs/guides/realtime-websocket), và với WebRTC hay SIP thì server tự cắt phần audio chưa phát (https://developers.openai.com/api/docs/guides/realtime-conversations). Cơ chế WebRTC nằm ở bài WebRTC: signaling, NAT traversal, SFU; các kênh realtime khác ở bài Realtime Updates.",
          },
          {
            cells: ["Backend của bạn", "WebSocket mang cả audio lẫn event JSON.", "Client giữ việc phát nên tự dừng và báo server đã phát tới mốc nào."],
            why: "OpenAI gọi WebSocket là lựa chọn tốt cho kết nối server-to-server (https://developers.openai.com/api/docs/guides/realtime-websocket). Vì client giữ việc phát audio, nó phải dừng phát khi nhận `input_audio_buffer.speech_started` rồi gửi `conversation.item.truncate` kèm `audio_end_ms` (https://developers.openai.com/api/docs/guides/realtime-conversations).",
          },
          {
            cells: ["Điện thoại", "SIP (giao thức thiết lập cuộc gọi VoIP) qua một nhà cung cấp SIP trunk.", "Ở OpenAI, server tự cắt như với WebRTC."],
            why: "LiveKit nối SIP trunk của nhà cung cấp bên thứ ba vào room của LiveKit; mỗi người gọi đến thành một SIP participant, còn cuộc gọi đi được tạo qua API (https://docs.livekit.io/agents/start/telephony/). Ở OpenAI, cuộc gọi đến kích hoạt webhook để backend nhận hoặc từ chối; SIP mang audio, còn một kết nối WebSocket phụ mang transcript, tool và lệnh điều khiển (https://developers.openai.com/api/docs/guides/realtime-sip). Phần audio chưa phát được server tự cắt khi người dùng nói chen (https://developers.openai.com/api/docs/guides/realtime-conversations).",
          },
        ],
      },
    },
    {
      title: "Gọi tool giữa cuộc nói",
      intro: "Chỉ ghi phần riêng của giọng nói. Cách Claude xử lý tool chạy hàng phút nằm ở bài Async tool: tool chạy hàng phút.",
      points: [
        {
          t: "**Không để im lặng** — khi tool chạy lâu, agent nói một câu báo trạng thái hoặc phát âm thanh \"đang nghĩ\".",
          why: "Trong cuộc gọi, im lặng lâu khiến người dùng dễ nghĩ máy đã treo. LiveKit khuyên báo bằng lời khi tool chạy lâu, ví dụ chỉ nói sau một khoảng timeout, hoặc tự phát âm thanh nền khi đang có tool call (https://docs.livekit.io/agents/build/external-data/).",
        },
        {
          t: "**Câu đệm đọc sẵn** — các câu cố định như \"để tôi kiểm tra\" được TTS đọc trước thành audio và lưu cache.",
          why: "Phát từ cache thì không tốn latency của TTS cho câu đó (https://docs.livekit.io/agents/build/external-data/).",
        },
        {
          t: "**Tool không chặn cuộc nói** — model tiếp tục nói chuyện trong lúc function chạy, rồi nhận kết quả khi xong.",
          why: "Gemini Live API có chế độ `NON_BLOCKING` cho function call, và cho chọn cách đưa kết quả vào: `SILENT`, `WHEN_IDLE` hoặc `INTERRUPTED`, tuỳ model và chế độ thinking (https://aistudio.google.com/docs/live-api/capabilities). Ở OpenAI, app gửi item `function_call_output` theo `call_id` rồi gửi `response.create` để model nói tiếp (https://developers.openai.com/api/docs/guides/realtime-conversations).",
        },
        {
          t: "**Tra cứu trước khi LLM chạy** — với pipeline nối tầng, app tìm tài liệu ngay khi chốt lượt và đưa vào context.",
          why: "Cách này tránh thêm vòng gọi tool, nhưng chỉ dùng được khi app có transcript của lượt nói dạng text, tức là pipeline nối tầng (https://docs.livekit.io/agents/build/external-data/). Cách tìm và xếp hạng tài liệu nằm ở bài Agentic RAG & GraphRAG.",
        },
        {
          t: "**Nói chen có thể huỷ tool** — khi người dùng nói chen, các function call đang chờ có thể bị bỏ.",
          why: "Gemini huỷ các function call đang chờ khi có barge-in và báo lại ID của các call bị huỷ (https://aistudio.google.com/docs/live-api/capabilities). Tool có tác dụng phụ như đặt lịch hay chuyển tiền phải chịu được việc bị huỷ giữa chừng và bị gọi lại.",
        },
      ],
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Ngắt nhầm** — tiếng ho hay tiếng ồn làm agent dừng nói dù người dùng không nói chen.",
          why: "LiveKit gọi đây là false interruption: phát hiện có tiếng nói nhưng không chép ra chữ nào. Mặc định agent nói tiếp từ chỗ dừng; `min_duration` và `min_words` đặt độ dài tối thiểu để tính là ngắt (https://docs.livekit.io/agents/build/turns/).",
        },
        {
          t: "**Tiếng ồn làm hỏng turn detection** — audio điện thoại nhiều tạp âm làm VAD và STT đoán sai.",
          why: "LiveKit dùng noise cancellation để làm rõ giọng người dùng, giúp cả turn detection, chép lời và ghi âm (https://docs.livekit.io/agents/start/telephony/). Ở OpenAI server VAD, nâng `threshold` để cần tiếng to hơn mới kích hoạt (https://developers.openai.com/api/docs/guides/realtime-vad).",
        },
        {
          t: "**Đo từng chặng** — ghi latency của chốt lượt, token đầu và audio đầu cho mỗi lượt, kèm transcript và ghi âm.",
          why: "Biết chặng nào chậm mới biết sửa ở đâu. LiveKit thu transcript, trace theo từng chặng pipeline, log và ghi âm cho mỗi session, với giọng agent và người dùng ở hai kênh riêng. Các chặng chạy chồng lên nhau nên tổng của chúng không bằng latency thật; latency thật đo bằng `e2e_latency` (https://docs.livekit.io/agents/observability/), (https://docs.livekit.io/deploy/observability/data/). Cách chấm chất lượng agent nói chung nằm ở bài Eval cho prompt & agent Claude.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi kể kiến trúc, tách latency thành chốt lượt, token đầu và audio đầu, rồi nói bạn tối ưu chặng nào.",
      why: "Công thức gần đúng `end_of_utterance_delay + ttft + ttfb` lấy từ tài liệu LiveKit (https://docs.livekit.io/deploy/observability/data/). Chặng chốt lượt gồm cả khoảng im lặng mà agent cố ý chờ, nên chỉnh turn detection tác động thẳng vào con số này.",
    },
    {
      t: "Khi nói về barge-in, luôn nhắc bước cắt history; chỉ dừng phát mà không sửa history là lỗi hay gặp.",
    },
  ],
  cards: [
    [
      "Agent bị ngắt giữa câu, lượt sau lại nhắc tới chi tiết người dùng chưa nghe. Thiếu bước nào?",
      "Thiếu bước cắt history về phần đã phát. Bên nào phát audio thì phải báo đã phát tới đâu; với OpenAI qua WebSocket, đó là client.",
    ],
    [
      "Người dùng hay ngập ngừng giữa câu và bị agent cắt lời. Chỉnh gì?",
      "Dùng turn detection đoán theo nghĩa thay cho VAD thuần im lặng, hoặc tăng khoảng im lặng; đổi lại agent trả lời chậm hơn một chút.",
    ],
    [
      "Vì sao bước kiểm policy trước khi nói khó làm với model speech-to-speech?",
      "Model đi thẳng từ audio tới audio, không có chặng text riêng để app kiểm. Pipeline nối tầng cho app đọc câu trả lời trước TTS.",
    ],
  ],
});
