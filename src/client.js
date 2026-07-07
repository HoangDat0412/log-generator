const {
  generateClientIp,
  generateServiceName,
  generateLogEntry,
  formatAsText,
} = require('./logGenerator');
const { createSender } = require('./sender');

class LogClient {
  constructor(clientId, tps, config, stats) {
    this.clientId = clientId;
    this.tps = tps; // số log/giây mà client này phải bắn
    this.config = config;
    this.stats = stats; // object dùng chung để gom số liệu tổng
    this.ip = generateClientIp(clientId);
    this.serviceName = generateServiceName(clientId);
    this.sender = createSender(config);
    this.timer = null;
    this.running = false;
  }

  start() {
    this.running = true;
    const intervalMs = 1000 / this.tps;
    this.timer = setInterval(() => this._tick(), intervalMs);
  }

  async _tick() {
    if (!this.running) return;
    const entry = generateLogEntry(this.ip, this.serviceName);
    const textLine = formatAsText(entry);
    try {
      await this.sender.send(entry, textLine);
      this.stats.sent += 1;
    } catch (err) {
      this.stats.errors += 1;
    }
  }

  async stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    await this.sender.close();
  }
}

module.exports = LogClient;
