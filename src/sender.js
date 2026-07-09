const axios = require('axios');
const amqp = require('amqplib');

/**
 * Sender qua HTTP: mỗi log là 1 POST request.
 * Body có thể là text thuần hoặc JSON tuỳ config.format.
 */
class HttpSender {
  constructor({ targetUrl, format }) {
    this.targetUrl = targetUrl;
    this.format = format;
    this.client = axios.create({ timeout: 5000 });
  }

  async send(entry, textLine) {
    if (this.format === 'json') {
      await this.client.post(this.targetUrl, entry, {
        headers: { 'Content-Type': 'application/json' },
      });
    } else {
      console.log(textLine)
      // await this.client.post(this.targetUrl, textLine, {
      //   headers: { 'Content-Type': 'text/plain' },
      // });
    }
  }

  async close() {
    // không cần làm gì với axios
  }
}

/**
 * Sender qua RabbitMQ: mỗi log là 1 message trong queue.
 * Service nhận log sẽ consume queue này và lưu ra file.
 */
class RabbitMqSender {
  constructor({ rabbitmqUrl, rabbitmqQueue, format }) {
    this.rabbitmqUrl = rabbitmqUrl;
    this.rabbitmqQueue = rabbitmqQueue;
    this.format = format;
    this.connection = null;
    this.channel = null;
    this.connectPromise = null;
  }

  async connect() {
    if (this.channel) return;

    if (this.connectPromise) {
      await this.connectPromise;
      return;
    }

    this.connectPromise = this._connect();
    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  async _connect() {
    this.connection = await amqp.connect(this.rabbitmqUrl);
    this.channel = await this.connection.createChannel();
    await this.channel.assertQueue(this.rabbitmqQueue, { durable: true });
  }

  async send(entry, textLine) {
    await this.connect();

    const payload = this.format === 'json' ? JSON.stringify(entry) : textLine;
    const contentType = this.format === 'json' ? 'application/json' : 'text/plain';
    const sent = this.channel.sendToQueue(
      this.rabbitmqQueue,
      Buffer.from(payload),
      {
        contentType,
        persistent: true,
        timestamp: Math.floor(Date.now() / 1000),
      }
    );

    if (!sent) {
      await new Promise((resolve) => this.channel.once('drain', resolve));
    }
  }

  async close() {
    if (this.channel) {
      await this.channel.close();
      this.channel = null;
    }

    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }
}

function createSender(config) {
  if (config.protocol === 'rabbitmq') {
    return new RabbitMqSender(config);
  }
  return new HttpSender(config);
}

module.exports = { createSender };
