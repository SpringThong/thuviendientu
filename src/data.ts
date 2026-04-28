import { CircuitData, ComponentData } from './types';

export const DATABASE: CircuitData[] = [
  {
    id: "led-blinker-555",
    name: "Mạch Nhấp Nháy LED (NE555)",
    level: "Cơ bản",
    description: "Mạch điện cơ bản nhưng vô cùng phổ biến sử dụng IC định thời NE555 để tạo xung vuông, làm cho đèn LED nhấp nháy theo chu kỳ có thể điều chỉnh được.",
    schematic_svg: `<svg viewBox=\"0 0 800 500\" xmlns=\"http://www.w3.org/2000/svg\" style=\"background-color:#ffffff; font-family:sans-serif;\">
      <!-- Wires -->
      <path d=\"M200 150 L200 100 L400 100\" stroke=\"#e11d48\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M400 100 L600 100 L600 200\" stroke=\"#e11d48\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M200 150 L200 200\" stroke=\"#3b82f6\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M200 280 L200 350 L400 350\" stroke=\"#3b82f6\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M400 350 L600 350 L600 280\" stroke=\"#0f172a\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M400 100 L400 200\" stroke=\"#e11d48\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M400 280 L400 350\" stroke=\"#0f172a\" stroke-width=\"3\" fill=\"none\" />
      <path d=\"M500 240 L600 240\" stroke=\"#16a34a\" stroke-width=\"3\" fill=\"none\" />
      <!-- Power symbols -->
      <circle cx=\"200\" cy=\"100\" r=\"5\" fill=\"#e11d48\" />
      <text x=\"190\" y=\"85\" fill=\"#e11d48\" font-weight=\"bold\" font-size=\"14\">+9V</text>
      <circle cx=\"400\" cy=\"350\" r=\"5\" fill=\"#0f172a\" />
      <path d=\"M380 370 L420 370 M390 380 L410 380 M395 390 L405 390\" stroke=\"#0f172a\" stroke-width=\"3\" />
      <text x=\"430\" y=\"380\" fill=\"#0f172a\" font-weight=\"bold\" font-size=\"14\">GND</text>
      
      <!-- Component: IC 555 -->
      <rect x=\"350\" y=\"200\" width=\"100\" height=\"80\" fill=\"#f1f5f9\" stroke=\"#334155\" stroke-width=\"3\" rx=\"4\" />
      <text x=\"400\" y=\"245\" text-anchor=\"middle\" font-weight=\"bold\" fill=\"#334155\">NE555</text>
      <text x=\"360\" y=\"220\" font-size=\"10\" fill=\"#64748b\">VCC</text>
      <text x=\"360\" y=\"270\" font-size=\"10\" fill=\"#64748b\">GND</text>
      <text x=\"425\" y=\"245\" font-size=\"10\" fill=\"#64748b\">OUT</text>
      <circle cx=\"350\" cy=\"200\" r=\"3\" fill=\"#334155\" />
      <circle cx=\"450\" cy=\"270\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"450\" y=\"275\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">1</text>
      
      <!-- Component: R1 -->
      <rect x=\"180\" y=\"200\" width=\"40\" height=\"80\" fill=\"#fff\" stroke=\"#16a34a\" stroke-width=\"3\" />
      <text x=\"200\" y=\"245\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#16a34a\">R1</text>
      <circle cx=\"170\" cy=\"240\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"170\" y=\"245\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">2</text>
      
      <!-- Component: R2 -->
      <rect x=\"580\" y=\"200\" width=\"40\" height=\"80\" fill=\"#fff\" stroke=\"#eab308\" stroke-width=\"3\" />
      <text x=\"600\" y=\"245\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#ca8a04\">R2</text>
      <circle cx=\"635\" cy=\"240\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"635\" y=\"245\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">3</text>
    </svg>`,
    schematic_explanation: "Mạch sử dụng IC NE555 mắc ở chế độ Astable (Đa hài tự dao động). Tụ điện C1 nạp điện qua điện trở R1 và R2, sau đó xả điện qua R2 vào chân số 7 của IC. Quá trình nạp xả luân phiên này tạo ra sự thay đổi điện áp tại chân ngưỡng (ngưỡng trên và ngưỡng dưới), làm đầu ra (chân 3) bật tắt liên tục.",
    applications: [
      "Đèn xi-nhan nhấp nháy cho xe máy, ô tô.",
      "Mạch cảnh báo nguy hiểm trong giao thông (đèn rào chắn).",
      "Xung nhịp Clock cơ bản cho các mạch kỹ thuật số (Digital) thời xưa.",
      "Chế độ còi hụ ngắt quãng trong các mạch báo động."
    ],
    images: {
      schematics: {
        easy: "https://placehold.co/800x500/e2e8f0/475569.png?text=So+Do+Mach+De",
        medium: "", hard: ""
      },
      altium_pcb: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80"
    },
    altium_tips: [
      "Đi dây cho đường nguồn (VCC, GND) với kích thước tối thiểu 0.5mm (20mil).",
      "Sử dụng Copper Pour (đổ đồng) cho toàn bộ GND để giảm nhiễu và dễ hàn.",
      "Đặt tụ gốm 10nf (104) và 100nf (104) càng gần các chân nguồn IC NE555 càng tốt."
    ],
    components: [
      {
        id: "ic-555",
        number: 1,
        name: "IC Định Thời NE555",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"20\" y=\"20\" width=\"60\" height=\"60\" fill=\"#334\"/><text x=\"50\" y=\"55\" fill=\"#fff\" font-size=\"16\" text-anchor=\"middle\">555</text></svg>",
        function: "Tạo ra xung vuông đặn theo chu kỳ.",
        how_it_works: "Bên trong có hệ thống cầu phân áp, 2 bộ so sánh (comparator) và 1 flip-flop để đóng ngắt trạng thái đầu ra tùy thuộc vào điện áp nạp xả ở chân 2 và 6.",
        calculation_guide: "Tần số f = 1.44 / ((R1 + 2*R2) * C1). Thường chọn C1 = 10uF, R1 = 1k, R2 = 100k để LED nháy ~1Hz.",
        real_image: "https://images.unsplash.com/photo-1555664424-778a1e5e1b48?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo tần số (Hz) hoặc Thang DCV",
          steps: ["Đo nguội: Kiểm tra chạm chập giữa chân 8 (VCC) và 1 (GND)", "Đo nóng: Dùng VOM hoặc Oscilloscope đo tại chân số 3 so với mass để xem xung vuông đầu ra."],
          symptoms_of_failure: ["VCC và GND bị chập (0 Ohm).", "Đầu ra chân 3 luôn ở mức cao (VCC) hoặc mức thấp (0V) không thay đổi."]
        }
      },
      {
        id: "resistor-10k",
        number: 2,
        name: "Điện trở 10kΩ & 100kΩ",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"20\" y=\"40\" width=\"60\" height=\"20\" fill=\"none\" stroke=\"#16a34a\" stroke-width=\"4\"/></svg>",
        function: "Xác định thời gian nạp và xả của tụ điện.",
        how_it_works: "Hạn chế dòng điện nạp vào tụ C1. Tích R*C càng lớn thì thời gian nhấp nháy chậm hơn.",
        calculation_guide: "Thời gian nạp T_high = 0.693 * (R1 + R2) * C1. Thời gian xả T_low = 0.693 * R2 * C1.",
        real_image: "https://images.unsplash.com/photo-1592659762303-90081d34b277?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo Điện trở",
          steps: ["Nhả một chân điện trở ra khỏi mạch", "Đo giá trị và so sánh với vòng màu"],
          symptoms_of_failure: ["Đứt (OL) dãn tới LED không nháy hoặc nháy liên tục ở 1 trạng thái."]
        }
      },
      {
        id: "led-component",
        number: 3,
        name: "Đèn LED viền 5mm",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><path d=\"M50 20 L80 80 L20 80 Z\" fill=\"none\" stroke=\"#ca8a04\" stroke-width=\"4\"/><path d=\"M20 20 L80 20\" stroke=\"#ca8a04\" stroke-width=\"4\"/></svg>",
        function: "Hiển thị trạng thái xung ra trực quan.",
        how_it_works: "Phát sáng khi dòng điện chạy qua từ Anode sang Cathode. Luôn cần điện trở hạn dòng đi kèm.",
        calculation_guide: "R_led = (Vcc - V_led) / I_led. Với Vcc=9V, V_led=2V, I_led=15mA => R_led ≈ 470Ω.",
        real_image: "https://images.unsplash.com/photo-1558485940-84f5211b572d?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo Diode",
          steps: ["Chạm que đỏ vào chân dài (+), que đen vào chân ngắn (-)", "LED sẽ sáng mờ và đồng hồ hiện sụt áp ~1.8V tới 3V."],
          symptoms_of_failure: ["LED không sáng khi test (đứt)", "Đo bị thông mạch hai chiều (chập)."]
        }
      }
    ]
  },
  {
    id: "motor-driver-l298",
    name: "Mạch Điều Khiển Động Cơ L298N",
    level: "Trung bình",
    description: "Sử dụng IC cầu H L298N để điều khiển chiều quay và tốc độ (qua PWM) cho 2 động cơ DC độc lập, thường dùng trong chế tạo robot tránh vật cản.",
    schematic_svg: `<svg viewBox=\"0 0 800 500\" xmlns=\"http://www.w3.org/2000/svg\" style=\"background-color:#ffffff; font-family:sans-serif;\">
      <!-- IC -->
      <rect x=\"300\" y=\"150\" width=\"200\" height=\"200\" fill=\"#f8fafc\" stroke=\"#dc2626\" stroke-width=\"4\" rx=\"8\" />
      <text x=\"400\" y=\"250\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"24\" fill=\"#dc2626\">L298N</text>
      <!-- Connections -->
      <path d=\"M200 200 L300 200\" stroke=\"#3b82f6\" stroke-width=\"3\" />
      <path d=\"M200 300 L300 300\" stroke=\"#3b82f6\" stroke-width=\"3\" />
      <path d=\"M500 200 L600 200\" stroke=\"#ca8a04\" stroke-width=\"5\" />
      <path d=\"M500 300 L600 300\" stroke=\"#ca8a04\" stroke-width=\"5\" />
      
      <!-- Motors -->
      <circle cx=\"630\" cy=\"200\" r=\"30\" fill=\"none\" stroke=\"#64748b\" stroke-width=\"4\" />
      <text x=\"630\" y=\"205\" text-anchor=\"middle\" font-weight=\"bold\" fill=\"#64748b\">M1</text>
      <circle cx=\"700\" cy=\"200\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"700\" y=\"205\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">2</text>
      
      <!-- Controller -->
      <rect x=\"50\" y=\"180\" width=\"150\" height=\"140\" fill=\"#f0fdf4\" stroke=\"#16a34a\" stroke-width=\"3\" />
      <text x=\"125\" y=\"250\" text-anchor=\"middle\" font-weight=\"bold\" fill=\"#16a34a\">Arduino (PWM)</text>
      <circle cx=\"125\" cy=\"150\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"125\" y=\"155\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">1</text>
      
      <!-- Power -->
      <path d=\"M400 50 L400 150\" stroke=\"#e11d48\" stroke-width=\"5\" />
      <text x=\"410\" y=\"90\" font-weight=\"bold\" fill=\"#e11d48\">+12V Power</text>
      <circle cx=\"350\" cy=\"100\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"350\" y=\"105\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">3</text>
    </svg>`,
    schematic_explanation: "L298N bao gồm 2 Mạch Cầu H (H-Bridge) độc lập. Mạch nhận tín hiệu điều khiển logic (thường là 5V từ Arduino) ở các ngõ IN1 tới IN4 để thay đổi phân cực cấp nguồn cho động cơ, giúp đảo chiều. Tín hiệu ENA, ENB điều khiển tốc độ thông qua băm xung PWM.",
    applications: [
      "Bộ điều khiển trong các xe đua STEM, robot tránh vật cản.",
      "Hệ thống thiết bị tời, kéo cáp yêu cầu đảo chiều động cơ.",
      "Giao tiếp phần mềm máy tính CNC mini."
    ],
    images: {
      schematics: {
        easy: "https://placehold.co/800x500/e2e8f0/dc2626.png?text=L298N+Schematic",
        medium: "", hard: ""
      },
      altium_pcb: "https://images.unsplash.com/photo-1590494165264-1e0e85acdeac?auto=format&fit=crop&w=800&q=80"
    },
    altium_tips: [
      "Track dẫn nguồn +12V và nguồn ra động cơ phải vẽ với độ rộng ít nhất 2mm (80mil) hoặc vẽ Polygon để chịu dòng tải lớn (có thể lên tới 2A).",
      "Sử dụng diode Schottky (vd: 1N5819) nối song song ngược tại các ngõ ra để triệt tiêu dòng điện cảm ứng từ cuộn dây động cơ dội về IC.",
      "IC L298N kiểu cắm ZIP-15 sinh nhiệt rất mạnh, phải chừa không gian để lắp thêm tản nhiệt bằng nhôm."
    ],
    components: [
      {
        id: "arduino-uno",
        number: 1,
        name: "Vi Điều Khiển (Arduino Uno)",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"10\" y=\"10\" width=\"80\" height=\"80\" fill=\"#16a34a\"/></svg>",
        function: "Tạo ra tín hiệu logic và băm xung PWM điều khiển.",
        how_it_works: "Sử dụng CODE tải vào từ máy tính để tự động ra lệnh trạng thái tiến/lùi, nhanh/chậm cho động cơ.",
        calculation_guide: "Tốc độ v ∝ PWM Duty Cycle. Với 8-bit PWM, giá trị 255 (100%) là tốc độ tối đa, 127 (50%) là trung bình.",
        real_image: "https://images.unsplash.com/photo-1561149830-28bcc8542475?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo DCV",
          steps: ["Đo điện áp ở các ngõ ra khi cấp lệnh.", "Sử dụng Oscilloscope để xem tần số và chu kỳ xung PWM có đúng không."],
          symptoms_of_failure: ["Mất nguồn (Led nguồn không sáng), chập cháy chip."]
        }
      },
      {
        id: "l298n-ic",
        number: 2,
        name: "IC Cầu H (L298N)",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"20\" y=\"20\" width=\"60\" height=\"60\" fill=\"#dc2626\"/></svg>",
        function: "Khuếch đại dòng điện, đóng ngắt phân cực mạch cầu H.",
        how_it_works: "Dùng transistor công suất ghép bên trong chịu dòng lớn, cách ly phần điều khiển (dòng thấp) với động cơ (dòng cao, sụt áp).",
        calculation_guide: "Dòng cực đại I_peak = 2A mỗi kênh. Cần diode thoát dòng (flyback) để bảo vệ Transistor khỏi điện áp ngược.",
        real_image: "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo Điện trở",
          steps: ["Đo điện trở giữa ngõ vào và mass, hoặc ngõ ra và mass khi mất nguồn để kiểm tra chập."],
          symptoms_of_failure: ["Động cơ không quay dù có tín hiệu điều khiển (IC chết đứt).", "IC bốc khói nổ, chập nguồn tổng."]
        }
      },
      {
        id: "dc-motor-12v",
        number: 3,
        name: "Động Cơ DC Giảm Tốc 12V",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><circle cx=\"50\" cy=\"50\" r=\"30\" fill=\"none\" stroke=\"#64748b\" stroke-width=\"4\"/><text x=\"50\" y=\"55\" font-size=\"20\" text-anchor=\"middle\">M</text></svg>",
        function: "Tạo chuyển động quay ứng dụng làm bánh xe.",
        how_it_works: "Điện trở và cuộn cảm nhỏ bên trong chuyển từ trường thành động năng. Tích hợp hộp số để giảm tốc độ, tăng mô men xoắn.",
        calculation_guide: "Moment xoắn T = (P * 60) / (2 * π * n). Với động cơ 12V 100rpm, moment thường đạt 2-5 kg.cm.",
        real_image: "https://images.unsplash.com/photo-159742324403d-1125097a8dd2?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thang đo Ohm",
          steps: ["Đo 2 cực của động cơ, thường nằm ở mức vài Ohm đến vài chục Ohm."],
          symptoms_of_failure: ["Đứt (OL): Rớt chổi than mài mòn vỡ. Chập (0 Ohm): Chập cuộn dây."]
        }
      }
    ]
  },
  {
    id: "esp32-weather",
    name: "Trạm Thời Tiết IoT (ESP32)",
    level: "Nâng cao",
    description: "Hệ thống cao cấp sử dụng vi điều khiển ESP32 kết hợp cảm biến siêu nhỏ để đọc nhiệt độ, độ ẩm và cập nhật lên máy chủ đám mây (Cloud) qua WiFi.",
    schematic_svg: `<svg viewBox=\"0 0 800 500\" xmlns=\"http://www.w3.org/2000/svg\" style=\"background-color:#ffffff; font-family:sans-serif;\">
      <!-- ESP32 -->
      <rect x=\"300\" y=\"100\" width=\"200\" height=\"300\" fill=\"#1e293b\" stroke=\"#94a3b8\" stroke-width=\"2\" />
      <text x=\"400\" y=\"250\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"30\" fill=\"#fff\">ESP32</text>
      <circle cx=\"400\" cy=\"200\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"400\" y=\"205\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">1</text>
      
      <!-- Sensor -->
      <rect x=\"50\" y=\"150\" width=\"120\" height=\"100\" fill=\"#d946ef\" stroke=\"#a21caf\" stroke-width=\"3\" rx=\"4\" />
      <text x=\"110\" y=\"205\" text-anchor=\"middle\" font-weight=\"bold\" fill=\"#fff\">BME280</text>
      <circle cx=\"110\" cy=\"175\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"110\" y=\"180\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">2</text>
      
      <!-- OLED -->
      <rect x=\"600\" y=\"150\" width=\"150\" height=\"100\" fill=\"#0284c7\" stroke=\"#0369a1\" stroke-width=\"4\" />
      <text x=\"675\" y=\"205\" text-anchor=\"middle\" font-weight=\"bold\" fill=\"#fff\">OLED I2C</text>
      <circle cx=\"675\" cy=\"175\" r=\"14\" fill=\"#bfdbfe\" />
      <text x=\"675\" y=\"180\" text-anchor=\"middle\" font-weight=\"bold\" font-size=\"12\" fill=\"#1d4ed8\">3</text>
      
      <!-- I2C Bus -->
      <path d=\"M170 180 L300 180\" stroke=\"#fbbf24\" stroke-width=\"3\" stroke-dasharray=\"4\" />
      <text x=\"235\" y=\"170\" font-size=\"12\" font-weight=\"bold\">SDA</text>
      <path d=\"M170 220 L300 220\" stroke=\"#38bdf8\" stroke-width=\"3\" stroke-dasharray=\"4\" />
      <text x=\"235\" y=\"210\" font-size=\"12\" font-weight=\"bold\">SCL</text>
      
      <path d=\"M500 180 L600 180\" stroke=\"#fbbf24\" stroke-width=\"3\" stroke-dasharray=\"4\" />
      <path d=\"M500 220 L600 220\" stroke=\"#38bdf8\" stroke-width=\"3\" stroke-dasharray=\"4\" />
    </svg>`,
    schematic_explanation: "Đây là thiết kế dạng hệ thống nhúng (Embedded System) thông qua chuẩn giao tiếp số I2C. Vi điều khiển ESP32 đóng vai trò là Master, gọi và thu nhận dữ liệu nhiệt độ/độ ẩm/áp suất từ module BME280 (Slave 1). Sau đó kết xuất hình ảnh lên màn hình OLED (Slave 2) chung 1 đường bus dữ liệu, và bật WiFi đồng bộ hóa với Server.",
    applications: [
      "Trạm thời tiết mini ghi log dữ liệu khí hậu tự động.",
      "Mạch cảm biến cho Smart Home (đo nhiệt độ kích hoạt điều hòa).",
      "Camera đồng hồ LED trang trí để bàn kết hợp theo dõi thời tiết."
    ],
    images: {
      schematics: {
        easy: "https://placehold.co/800x500/e2e8f0/1e293b.png?text=ESP32+I2C+Bus",
        medium: "", hard: ""
      },
      altium_pcb: "https://images.unsplash.com/photo-1590494165264-1e0e85acdeac?auto=format&fit=crop&w=800&q=80"
    },
    altium_tips: [
      "Thiết kế ăng-ten của module ESP32 (khu vực zig-zag) tuyệt đối KHÔNG được đổ đồng bọc bên dưới, nếu không sẽ bị chặn mất sóng WiFi.",
      "Đường I2C (SDA, SCL) cần thiết kế song song, chiều dài càng ngắn càng tốt và có trở kéo lên (Pull-up Resistor) 4.7kΩ nối lên 3.3V.",
      "Thêm tụ lọc nguồn nhiều loại màng gốm và tantalum gần chân 3.3V cấp cho ESP32 vì thiết bị này kéo dòng bột phắt khi bật WiFi."
    ],
    components: [
      {
        id: "esp32-soc",
        number: 1,
        name: "Module ESP32-WROOM-32",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"25\" y=\"10\" width=\"50\" height=\"80\" fill=\"#1e293b\"/><path d=\"M35 15 L65 15 L65 30 L40 30 L40 25 L60 25\" stroke=\"#fbbf24\" fill=\"none\"/></svg>",
        function: "Trái tim hệ thống: Tính toán, giao tiếp WiFi và I2C.",
        how_it_works: "Vi xử lý 32-bit lõi kép có tích hợp giao thức mạng. Quản lý việc đọc mã nhị phân từ cảm biến và đóng gói gửi TCP/IP.",
        calculation_guide: "Dòng tiêu thụ khi bật WiFi đạt đỉnh 240mA. Cần tụ 220uF tại chân 3V3 để ổn định điện áp.",
        real_image: "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "USB UART Debug",
          steps: ["Không dùng VOM thông thường, mà cắm cáp USB nối với máy tính", "Mở Serial Monitor ở Boudrate 115200 để xem các bản ghi lỗi boot crash."],
          symptoms_of_failure: ["Máy tính không nhận cổng COM, Nóng ran khi vừa cấp điện (chập chip internal)."]
        }
      },
      {
        id: "bme280-sensor",
        number: 2,
        name: "Cảm Biến BME280",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"30\" y=\"30\" width=\"40\" height=\"40\" fill=\"#d946ef\"/></svg>",
        function: "Đo nhiệt độ, độ ẩm, áp suất.",
        how_it_works: "Phần tử áp điện và tụ điện bù nhiệt vi mạch. Thay đổi thông số nguyên tử rồi số hóa ADC xuất ra chuẩn I2C.",
        calculation_guide: "Độ phân giải áp suất 0.18Pa. Sai số nhiệt độ ±1.0°C. Cần hiệu chỉnh h_slp (áp suất mực nước biển) để tính độ cao chính xác.",
        real_image: "https://images.unsplash.com/photo-1555664424-778a1e5e1b48?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "I2C Scanner Tool",
          steps: ["Chạy mã nguồn quét địa chỉ I2C.", "Phải hiện đúng địa chỉ 0x76 hoặc 0x77."],
          symptoms_of_failure: ["Không quét thấy địa chỉ I2C (hỏng khối giao tiếp) do cắm lộn VCC và GND."]
        }
      },
      {
        id: "oled-1306",
        number: 3,
        name: "Màn Hình OLED 0.96 (SSD1306)",
        symbol_svg: "<svg viewBox=\"0 0 100 100\"><rect x=\"20\" y=\"30\" width=\"60\" height=\"40\" fill=\"#0284c7\"/></svg>",
        function: "Tạo đồ họa hiển thị dữ liệu cục bộ.",
        how_it_works: "Màn hình cấu tạo từ hàng ngàn bóng LED hữu cơ, không cần đèn nền, độ tương phản rất lớn.",
        calculation_guide: "Kích thước 128x64 pixel. Tiêu thụ dòng trung bình 20mA. Giao tiếp I2C tốc độ tối đa 400kHz.",
        real_image: "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=400&auto=format&fit=crop",
        testing_guide: {
          vom_mode: "Thị giác, I2C Scan",
          steps: ["Quét tìm mác quét địa chỉ I2C (thường là 0x3C).", "Giảm tần số bus nếu màn hình hiển thị chớp nháy loạn xạ."],
          symptoms_of_failure: ["Chết một dãy pixel sọc ngang/dọc, vỡ màn hình thủy tinh bên trong."]
        }
      }
    ]
  }
];
