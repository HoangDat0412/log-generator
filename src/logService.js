const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const amqp = require('amqplib');
const { Client: ElasticsearchClient } = require('@elastic/elasticsearch');
const config = require('./config');

function createElasticsearchClient() {
  const clientOptions = {
    node: config.elasticsearchUrl,
  };

  if (config.elasticsearchUsername && config.elasticsearchPassword) {
    clientOptions.auth = {
      username: config.elasticsearchUsername,
      password: config.elasticsearchPassword,
    };
  }

  return new ElasticsearchClient(clientOptions);
}

function parseLogMessage(message) {
  const raw = message.content.toString('utf8');
  const log = JSON.parse(raw);

  if (!log || typeof log !== 'object' || Array.isArray(log)) {
    throw new Error('message JSON phải là object');
  }

  return {
    ...log,
    eventId: log.eventId || randomUUID(),
    '@timestamp': log['@timestamp'] || log.timestamp || new Date().toISOString(),
  };
}

function getDateParts(timestamp) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return getDateParts(new Date().toISOString());
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  return {
    folderDate: `${year}-${month}-${day}`,
    indexDate: `${year}.${month}.${day}`,
  };
}

function getIndexName(log) {
  const { indexDate } = getDateParts(log['@timestamp']);
  return `${config.elasticsearchIndexPrefix}-${indexDate}`;
}

class DailyRotatingLogWriter {
  constructor({ enabled, logDir, fileName, maxSizeMb }) {
    this.enabled = enabled;
    this.logDir = path.resolve(logDir);
    this.fileName = fileName;
    this.maxBytes = Math.max(maxSizeMb, 1) * 1024 * 1024;
    this.writeQueue = Promise.resolve();
  }

  write(log) {
    if (!this.enabled) return Promise.resolve();

    const line = JSON.stringify(log) + '\n';
    const writePromise = this.writeQueue.then(() => this.writeLine(log['@timestamp'], line));
    this.writeQueue = writePromise.catch(() => {});
    return writePromise;
  }

  async drain() {
    await this.writeQueue;
  }

  async writeLine(timestamp, line) {
    const { folderDate } = getDateParts(timestamp);
    const dayDir = path.join(this.logDir, folderDate);
    await fs.promises.mkdir(dayDir, { recursive: true });

    const filePath = await this.resolveFilePath(dayDir, Buffer.byteLength(line));
    await fs.promises.appendFile(filePath, line);
  }

  async resolveFilePath(dayDir, nextBytes) {
    let suffix = 0;

    while (true) {
      const candidate = path.join(
        dayDir,
        suffix === 0 ? this.fileName : `${this.fileName}.${suffix}`
      );

      const currentSize = await this.getFileSize(candidate);
      if (currentSize === 0 || currentSize + nextBytes <= this.maxBytes) {
        return candidate;
      }

      suffix += 1;
    }
  }

  async getFileSize(filePath) {
    try {
      const stat = await fs.promises.stat(filePath);
      return stat.size;
    } catch (err) {
      if (err.code === 'ENOENT') return 0;
      throw err;
    }
  }
}

function isDocumentFailureRetryable(statusCode) {
  if (!statusCode) return true;
  return statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

class BulkLogIndexer {
  constructor({ esClient, channel, bulkSize, flushIntervalMs, onIndexed }) {
    this.esClient = esClient;
    this.channel = channel;
    this.bulkSize = Math.max(bulkSize, 1);
    this.flushIntervalMs = Math.max(flushIntervalMs, 100);
    this.onIndexed = onIndexed;
    this.items = [];
    this.flushPromise = null;
    this.timer = setInterval(() => {
      this.flush().catch((err) => {
        console.error('[log-service] bulk flush lỗi:', err.message);
      });
    }, this.flushIntervalMs);
  }

  add(message, log) {
    this.items.push({ message, log });

    if (this.items.length >= this.bulkSize) {
      return this.flush();
    }

    return Promise.resolve();
  }

  async flush() {
    if (this.flushPromise) {
      await this.flushPromise;
      return;
    }

    if (this.items.length === 0) return;

    const batch = this.items;
    this.items = [];
    this.flushPromise = this.flushBatch(batch);

    try {
      await this.flushPromise;
    } finally {
      this.flushPromise = null;
    }
  }

  async flushBatch(batch) {
    const operations = [];

    for (const item of batch) {
      operations.push({
        index: {
          _index: getIndexName(item.log),
          _id: item.log.eventId,
        },
      });
      operations.push(item.log);
    }

    let response;
    try {
      response = await this.esClient.bulk({ operations });
    } catch (err) {
      console.error('[log-service] bulk request lỗi:', err.message);
      for (const item of batch) {
        this.channel.nack(item.message, false, true);
      }
      return;
    }

    if (!response.errors) {
      for (const item of batch) {
        this.channel.ack(item.message);
      }
      this.onIndexed(batch.length);
      return;
    }

    let successCount = 0;
    response.items.forEach((result, index) => {
      const item = batch[index];
      const action = result.index;

      if (!action.error) {
        this.channel.ack(item.message);
        successCount += 1;
        return;
      }

      const reason = action.error.reason || action.error.type || 'unknown error';
      if (isDocumentFailureRetryable(action.status)) {
        console.error(`[log-service] bulk item lỗi tạm thời (${action.status}): ${reason}`);
        this.channel.nack(item.message, false, true);
        return;
      }

      console.error(`[log-service] bulk item lỗi dữ liệu (${action.status}), bỏ qua: ${reason}`);
      this.channel.ack(item.message);
    });

    if (successCount > 0) {
      this.onIndexed(successCount);
    }
  }

  async close() {
    clearInterval(this.timer);
    await this.flush();
  }
}

async function main() {
  const esClient = createElasticsearchClient();
  await esClient.ping();

  const fileWriter = new DailyRotatingLogWriter({
    enabled: config.logFileEnabled,
    logDir: config.logDir,
    fileName: config.logFileName,
    maxSizeMb: config.logFileMaxSizeMb,
  });

  const connection = await amqp.connect(config.rabbitmqUrl);
  const channel = await connection.createChannel();
  await channel.assertQueue(config.rabbitmqQueue, { durable: true });
  channel.prefetch(config.rabbitmqPrefetch);

  let indexed = 0;
  let invalid = 0;

  const bulkIndexer = new BulkLogIndexer({
    esClient,
    channel,
    bulkSize: config.elasticsearchBulkSize,
    flushIntervalMs: config.elasticsearchFlushIntervalMs,
    onIndexed: (count) => {
      indexed += count;

      if (indexed % 500 === 0) {
        console.log(`[log-service] đã index ${indexed} log vào Elasticsearch`);
      }
    },
  });

  console.log('=== Log Receiver Service ===');
  console.log(`RabbitMQ URL      : ${config.rabbitmqUrl}`);
  console.log(`Queue             : ${config.rabbitmqQueue}`);
  console.log(`Elasticsearch URL : ${config.elasticsearchUrl}`);
  console.log(`Index prefix      : ${config.elasticsearchIndexPrefix}`);
  console.log(`Bulk size         : ${config.elasticsearchBulkSize}`);
  console.log(`Flush interval    : ${config.elasticsearchFlushIntervalMs}ms`);
  console.log(`RabbitMQ prefetch : ${config.rabbitmqPrefetch}`);
  console.log(`Local log files   : ${config.logFileEnabled ? path.resolve(config.logDir) : 'disabled'}`);
  console.log(`Max file size     : ${config.logFileMaxSizeMb}MB`);
  console.log('============================\n');

  await channel.consume(
    config.rabbitmqQueue,
    async (message) => {
      if (!message) return;

      let log;
      try {
        log = parseLogMessage(message);
      } catch (err) {
        invalid += 1;
        console.error('[log-service] message không phải JSON hợp lệ:', err.message);
        channel.ack(message);
        return;
      }

      try {
        await fileWriter.write(log);
        await bulkIndexer.add(message, log);
      } catch (err) {
        console.error('[log-service] xử lý log lỗi:', err.message);
        channel.nack(message, false, true);
      }
    },
    { noAck: false }
  );

  const shutdown = async () => {
    console.log('\nĐang dừng Log Receiver Service...');
    await fileWriter.drain();
    await bulkIndexer.close();
    console.log(`Tổng kết: indexed=${indexed} invalid=${invalid}`);
    await channel.close();
    await connection.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[log-service] lỗi khởi động:', err.message);
  process.exit(1);
});
