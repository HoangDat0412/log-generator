const net = require('net');
const axios = require('axios');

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
 * Sender qua TCP: giữ 1 socket mở, mỗi log là 1 dòng text kết thúc bằng \n.
 * Phù hợp khi Log Processing Service là 1 TCP server (giống syslog).
 */
class TcpSender {
  constructor({ tcpHost, tcpPort }) {
    this.tcpHost = tcpHost;
    this.tcpPort = tcpPort;
    this.socket = null;
    this.connected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection(
        { host: this.tcpHost, port: this.tcpPort },
        () => {
          this.connected = true;
          resolve();
        }
      );
      this.socket.on('error', (err) => {
        this.connected = false;
        reject(err);
      });
      this.socket.on('close', () => {
        this.connected = false;
      });
    });
  }

  async send(entry, textLine) {
    if (!this.connected) {
      await this.connect();
    }
    return new Promise((resolve, reject) => {
      this.socket.write(textLine + '\n', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async close() {
    if (this.socket) this.socket.end();
  }
}

function createSender(config) {
  if (config.protocol === 'tcp') {
    return new TcpSender(config);
  }
  return new HttpSender(config);
}

module.exports = { createSender };
