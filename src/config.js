require('dotenv').config();

/**
 * Cấu hình mặc định, có thể override bằng biến môi trường (.env) hoặc CLI args.
 */
const config = {
  // Giao thức gửi log: 'http' hoặc 'tcp'
  protocol: process.env.PROTOCOL || 'http',

  // Nếu protocol = http
  targetUrl: process.env.TARGET_URL || 'http://localhost:8080/logs',

  // Nếu protocol = tcp
  tcpHost: process.env.TCP_HOST || 'localhost',
  tcpPort: parseInt(process.env.TCP_PORT || '9000', 10),

  // Tổng số TPS mong muốn (chia đều cho các client)
  totalTps: parseInt(process.env.TOTAL_TPS || '10', 10),

  // Số client đồng thời
  numClients: parseInt(process.env.NUM_CLIENTS || '1', 10),

  // Thời gian chạy (giây). 0 = chạy vô hạn tới khi Ctrl+C
  durationSec: parseInt(process.env.DURATION_SEC || '0', 10),

  // Định dạng log gửi đi: 'text' (mặc định theo đề bài) hoặc 'json'
  format: process.env.FORMAT || 'text',
};

module.exports = config;
