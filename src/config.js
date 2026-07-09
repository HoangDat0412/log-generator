require('dotenv').config();

/**
 * Cấu hình mặc định, có thể override bằng biến môi trường (.env) hoặc CLI args.
 */
const config = {
  // Giao thức gửi log: 'http' hoặc 'rabbitmq'
  protocol: process.env.PROTOCOL || 'rabbitmq',

  // Nếu protocol = http
  targetUrl: process.env.TARGET_URL || 'http://localhost:8080/logs',

  // Nếu protocol = rabbitmq
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://admin:admin123@localhost:5672',
  rabbitmqQueue: process.env.RABBITMQ_QUEUE || 'application_logs',

  // Nếu log service đẩy vào Elasticsearch
  elasticsearchUrl: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
  elasticsearchUsername: process.env.ELASTICSEARCH_USERNAME || 'elastic',
  elasticsearchPassword: process.env.ELASTICSEARCH_PASSWORD || process.env.ELASTIC_PASSWORD || '',
  elasticsearchIndexPrefix:
    process.env.ELASTICSEARCH_INDEX_PREFIX || process.env.ELASTICSEARCH_INDEX || 'application-logs',
  elasticsearchBulkSize: parseInt(process.env.ELASTICSEARCH_BULK_SIZE || '500', 10),
  elasticsearchFlushIntervalMs: parseInt(
    process.env.ELASTICSEARCH_FLUSH_INTERVAL_MS || '1000',
    10
  ),
  rabbitmqPrefetch: parseInt(process.env.RABBITMQ_PREFETCH || '1000', 10),

  // File local dùng để audit/debug, lưu theo ngày và rotate theo size
  logFileEnabled: process.env.LOG_FILE_ENABLED !== 'false',
  logDir: process.env.LOG_DIR || 'logs',
  logFileName: process.env.LOG_FILE_NAME || 'application.log',
  logFileMaxSizeMb: parseInt(process.env.LOG_FILE_MAX_SIZE_MB || '10', 10),

  // Tổng số TPS mong muốn (chia đều cho các client)
  totalTps: parseInt(process.env.TOTAL_TPS || '10', 10),

  // Số client đồng thời
  numClients: parseInt(process.env.NUM_CLIENTS || '1', 10),

  // Thời gian chạy (giây). 0 = chạy vô hạn tới khi Ctrl+C
  durationSec: parseInt(process.env.DURATION_SEC || '0', 10),

  // Định dạng log gửi đi: 'json' hoặc 'text'
  format: process.env.FORMAT || 'json',
};

module.exports = config;
