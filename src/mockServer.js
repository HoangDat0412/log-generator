/**
 * Server HTTP đơn giản để test thử Log Generator.
 * Chạy: node src/mockServer.js
 * Nhận log tại POST http://localhost:8080/logs và in ra console.
 */
const http = require('http');

const PORT = process.env.MOCK_PORT || 8080;
let count = 0;

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/logs') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      count += 1;
      if (count % 50 === 0) {
        console.log(`[mockServer] đã nhận ${count} log. Mẫu gần nhất: ${body}`);
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('OK');
    });
  } else {
    res.writeHead(404);
    res.end();
  }
});

server.listen(PORT, () => {
  console.log(`[mockServer] Log Processing Service (giả lập) đang lắng nghe tại http://localhost:${PORT}/logs`);
});
