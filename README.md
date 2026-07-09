# log-generator

## Chạy qua RabbitMQ

RabbitMQ mặc định:

- URL: `amqp://admin:admin123@localhost:5672`
- Queue: `application_logs`
- Format: JSON
- Elasticsearch URL: `http://localhost:9200`
- Elasticsearch index theo ngày: `application-logs-YYYY.MM.DD`
- Bulk index: 500 logs hoặc 1000ms
- Local log theo ngày: `logs/YYYY-MM-DD/application.log`
- Local log rotate theo size: `application.log`, `application.log.1`, `application.log.2`, ...

Chạy service nhận log và index vào Elasticsearch:

```bash
ELASTICSEARCH_PASSWORD=your_elastic_password npm run log-service
```

Chạy generator gửi log vào RabbitMQ:

```bash
npm start
```

Có thể override bằng biến môi trường:

```bash
RABBITMQ_URL=amqp://admin:admin123@localhost:5672 \
RABBITMQ_QUEUE=application_logs \
ELASTICSEARCH_URL=http://localhost:9200 \
ELASTICSEARCH_USERNAME=elastic \
ELASTICSEARCH_PASSWORD=your_elastic_password \
ELASTICSEARCH_INDEX_PREFIX=application-logs \
ELASTICSEARCH_BULK_SIZE=500 \
ELASTICSEARCH_FLUSH_INTERVAL_MS=1000 \
RABBITMQ_PREFETCH=1000 \
LOG_FILE_ENABLED=true \
LOG_DIR=logs \
LOG_FILE_MAX_SIZE_MB=10 \
npm run log-service
```

Generator chỉ cần cấu hình RabbitMQ:

```bash
RABBITMQ_URL=amqp://admin:admin123@localhost:5672 \
RABBITMQ_QUEUE=application_logs \
FORMAT=json \
PROTOCOL=rabbitmq \
npm start
```
