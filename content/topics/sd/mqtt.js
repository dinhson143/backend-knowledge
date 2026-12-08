// Ranh giới: mô hình pub/sub và routing chung nằm ở pubsub-routing; giao lệnh at-least-once tới thiết bị
// (push wake, pull, ack) nằm ở command-delivery-ack; online/offline bằng heartbeat nằm ở realtime-presence.
// Bài này: giao thức MQTT (chuẩn OASIS 3.1.1 và 5.0) và các tham số broker mà backend IoT phải chọn.
BK.topic({
  id: "mqtt",
  track: "sd",
  section: "sd-deep",
  title: "MQTT cho thiết bị IoT",
  goal: "Chọn QoS, session, retained message, will và shared subscription cho backend MQTT",
  needs: ["pubsub-routing", "command-delivery-ack"],
  tldr: {
    t: "**MQTT** là giao thức pub/sub nhẹ qua broker: thiết bị giữ kết nối lâu dài, publish và subscribe theo topic. Độ tin cậy nằm ở **QoS** từng chặng, **session** bền và keep alive.",
    why: "Chuẩn OASIS định nghĩa ba mức QoS: at most once, at least once, exactly once (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Port TCP 1883 cho kết nối thường và 8883 cho TLS đã đăng ký với IANA (https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html).",
  },
  story: {
    problem: "Hàng triệu thiết bị mạng chập chờn; HTTP poll tốn pin và băng thông, lại không đẩy lệnh xuống ngay được.",
    idea: "Thiết bị giữ một kết nối MQTT tới broker, subscribe topic lệnh của mình; broker giữ message khi thiết bị rớt mạng.",
    tradeoff: "Broker giữ trạng thái từng kết nối và session, nên scale broker khó hơn scale HTTP stateless.",
  },
  diagrams: [
    {
      src: "content/svg/mqtt-device-session.svg",
      caption: "Thiết bị `dev-42` kết nối, subscribe, nhận retained message và lệnh, giữ kết nối bằng `PINGREQ`; rớt mạng thì broker publish Will, quay lại thì vào session cũ; khớp bảy bước của mục kế tiếp.",
      source: "https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html",
    },
  ],
  sections: [
    {
      title: "Một thiết bị kết nối và nhận message",
      flow: true,
      points: [
        {
          t: "**CONNECT** — gửi Client Identifier, Keep Alive, Session Expiry Interval và Will message.",
          why: "Clean Start bằng 1 thì client và server bỏ session cũ, bắt đầu session mới. Session Expiry bằng 0 hoặc vắng thì session hết khi kết nối đóng; bằng `0xFFFFFFFF` thì không bao giờ hết (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html).",
        },
        {
          t: "**SUBSCRIBE** — đăng ký topic filter kèm QoS tối đa muốn nhận.",
          why: "`+` khớp đúng một level, `#` khớp mọi level còn lại, đứng riêng hoặc sau dấu `/` và luôn ở cuối filter (https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html). Ví dụ `devices/+/cmd` khớp lệnh của mọi thiết bị.",
        },
        {
          t: "**Nhận retained message** — broker gửi ngay message cuối cùng được giữ của topic.",
          why: "Retain Handling chọn khi nào gửi: 0 là mỗi lần subscribe, 1 chỉ khi subscription chưa tồn tại, 2 là không gửi (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Thiết bị mới kết nối có ngay cấu hình hiện tại mà không chờ lần publish sau.",
        },
        {
          t: "**PUBLISH và ack** — mỗi chặng publisher tới broker và broker tới subscriber ack theo QoS riêng.",
          why: "QoS 1 dùng `PUBACK`; QoS 2 dùng ba gói `PUBREC`, `PUBREL`, `PUBCOMP`. Broker giao cho subscriber ở QoS nhỏ hơn giữa QoS lúc publish và QoS tối đa đã cấp cho subscription (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html).",
        },
        {
          t: "**Keep alive** — im lặng quá 1,5 lần Keep Alive thì broker đóng kết nối.",
          why: "Keep Alive tính bằng giây, tối đa 65.535 (khoảng 18 giờ). Không có gói nào khác để gửi thì client gửi `PINGREQ` (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Nhờ vậy broker phát hiện kết nối chết dù TCP không báo.",
        },
        {
          t: "**Rớt mạng thì broker publish Will** — sau Will Delay Interval, trừ khi client quay lại kịp.",
          why: "Will được publish khi client đóng kết nối mà không gửi `DISCONNECT` reason code `0x00`; nhận `DISCONNECT` bình thường thì broker xoá Will. Will Delay chờ tới hết khoảng trễ hoặc hết session, tuỳ cái nào trước (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html).",
        },
        {
          t: "**Reconnect vào session cũ** — nhận lại subscription và message QoS 1 tồn khi offline.",
          why: "Session state gắn với Client Identifier; server bỏ nó khi kết nối đóng và Session Expiry đã qua (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). AWS IoT Core lưu subscription và message QoS 1 chưa ack của persistent session rồi gửi lại khi thiết bị quay lại (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html).",
        },
      ],
    },
    {
      title: "Chọn QoS",
      table: {
        head: ["QoS", "Bảo đảm", "Gói tin", "Hợp với"],
        rows: [
          {
            cells: ["0", "At most once; có thể mất.", "`PUBLISH`", "Telemetry gửi dày, mất một mẫu không sao."],
            why: "Message tới receiver một lần hoặc không tới (https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html). AWS IoT Core bỏ message QoS 0 gửi tới shared subscription khi có lỗi (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html).",
          },
          {
            cells: ["1", "At least once; có thể trùng.", "`PUBLISH`, `PUBACK`", "Lệnh, cảnh báo; receiver idempotent."],
            why: "Sender gửi lại tới khi nhận `PUBACK`, nên receiver có thể nhận hai lần (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html). Dedup bằng ID lệnh ở tầng ứng dụng; xem Idempotency.",
          },
          {
            cells: ["2", "Exactly once mỗi chặng.", "`PUBREC`, `PUBREL`, `PUBCOMP`", "Khi trùng gây hại và broker hỗ trợ."],
            why: "Bốn gói mỗi message nên tốn round trip hơn QoS 1 (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). AWS IoT Core chỉ hỗ trợ QoS 0 và 1, không hỗ trợ QoS 2 (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html).",
          },
        ],
      },
    },
    {
      title: "Tính năng broker hay dùng",
      table: {
        head: ["Tính năng", "Làm gì", "Dùng cho"],
        rows: [
          {
            cells: ["Retained message", "Broker giữ một message cuối của mỗi topic.", "Cấu hình, trạng thái mới nhất của thiết bị."],
            why: "Publish payload rỗng với cờ RETAIN thì broker xoá retained message của topic đó (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Message retained mới thay message cũ, mỗi topic chỉ giữ một (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html).",
          },
          {
            cells: ["Will message", "Broker publish thay client khi client chết bất thường.", "Báo offline cho hệ thống theo dõi."],
            why: "Bật Will Retain thì broker publish Will như retained message, nên người subscribe sau vẫn thấy trạng thái offline (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Cách chống nhấp nháy online/offline xem Presence: online, offline, last seen.",
          },
          {
            cells: ["Shared subscription", "Mỗi message chỉ tới một client trong nhóm.", "Nhiều worker backend chia tải một topic."],
            why: "Chuẩn 5.0 định nghĩa cú pháp `$share/{ShareName}/{filter}` và message khớp shared subscription chỉ gửi tới một session (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). AWS IoT Core hỗ trợ cả với MQTT 3.1.1 và chọn ngẫu nhiên một client trong nhóm (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html).",
          },
          {
            cells: ["Message Expiry Interval", "Message quá hạn chưa giao thì broker xoá.", "Lệnh chỉ có nghĩa trong vài phút."],
            why: "Hết hạn trước khi bắt đầu giao thì server phải xoá bản sao cho subscriber đó; không đặt thì message không hết hạn (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Thiết bị online lại sau một ngày không nhận lệnh mở cửa cũ.",
          },
          {
            cells: ["Response Topic, Correlation Data", "Request/response trên pub/sub.", "Gửi lệnh và chờ kết quả của thiết bị."],
            why: "Response Topic cho biết message là request và topic nhận trả lời; Correlation Data giúp bên gửi biết response thuộc request nào (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Thứ tự giữ theo topic** — broker mặc định coi mỗi topic là ordered topic.",
      why: "Chuẩn 3.1.1 yêu cầu server mặc định giữ thứ tự trong từng topic (https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html). Hai topic khác nhau không có thứ tự chung, nên lệnh cần đúng thứ tự phải đi chung một topic.",
    },
    {
      t: "**Topic `$` tránh wildcard** — filter bắt đầu bằng `#` hay `+` không khớp `$SYS/...`.",
      why: "Server không được khớp topic filter bắt đầu bằng `#` hoặc `+` với topic name bắt đầu bằng `$` (https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html). Topic hệ thống của broker vì vậy không lẫn vào subscription chung.",
    },
    {
      t: "**Receive Maximum giới hạn số message QoS 1, 2 chưa ack** gửi tới một client.",
      why: "Vắng thì mặc định 65.535 (https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html). Thiết bị yếu đặt nhỏ để broker không dồn quá nhiều message khi vừa reconnect.",
    },
    {
      t: "**Session bền tốn bộ nhớ broker**: đặt Session Expiry theo thời gian thiết bị thường offline.",
      why: "Broker giữ subscription và message tồn cho từng session tới khi hết hạn. AWS IoT Core với MQTT 3 mặc định giữ persistent session một giờ (https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html). Hết hạn thì message tồn bị bỏ, thiết bị cần đường đồng bộ lại.",
    },
    {
      t: "**QoS tính từng chặng** — ack của broker chưa có nghĩa thiết bị đã thực thi.",
      why: "`PUBACK` từ broker chỉ xác nhận chặng publisher tới broker. Muốn biết thiết bị đã thực thi lệnh thì thiết bị gửi kết quả ở tầng ứng dụng; xem Giao lệnh tới thiết bị.",
    },
  ],
  tips: [
    "Thiết kế IoT: vẽ topic theo `devices/{id}/...`, nói QoS từng loại message, session bền, Will báo offline và shared subscription cho worker backend.",
  ],
  cards: [
    [
      "Publisher gửi QoS 2, subscriber đăng ký QoS 1. Subscriber nhận ở QoS nào?",
      "QoS 1: broker giao ở mức nhỏ hơn giữa QoS publish và QoS tối đa của subscription.",
    ],
    [
      "Client gửi `DISCONNECT` reason code `0x00`. Will có được publish không?",
      "Không: ngắt bình thường thì broker xoá Will. Will chỉ dành cho ngắt bất thường.",
    ],
    [
      "Thiết bị mới cần trạng thái cấu hình hiện tại ngay khi subscribe. Dùng gì?",
      "Retained message trên topic cấu hình; broker gửi message cuối ngay lúc subscribe.",
    ],
  ],
});
