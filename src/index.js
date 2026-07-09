const config = require('./config');
const LogClient = require('./client');

function formatTarget(config) {
  if (config.protocol === 'rabbitmq') {
    return `${config.rabbitmqUrl}/${config.rabbitmqQueue}`;
  }

  return config.targetUrl;
}

function main() {
  const { totalTps, numClients, durationSec, protocol, format } = config;

  if (totalTps <= 0 || numClients <= 0) {
    console.error('TOTAL_TPS và NUM_CLIENTS phải > 0');
    process.exit(1);
  }

  // Chia đều TPS cho từng client (tối thiểu 1 log/giây mỗi client)
  const tpsPerClient = Math.max(totalTps / numClients, 0.1);

  const stats = { sent: 0, errors: 0 };
  const clients = [];

  console.log('=== Log Generator ===');
  console.log(`Protocol      : ${protocol}`);
  console.log(`Target        : ${formatTarget(config)}`);
  console.log(`Format        : ${format}`);
  console.log(`Total TPS     : ${totalTps}`);
  console.log(`Num clients   : ${numClients} (~${tpsPerClient.toFixed(2)} TPS/client)`);
  console.log(`Duration      : ${durationSec > 0 ? durationSec + 's' : 'vô hạn (Ctrl+C để dừng)'}`);
  console.log('======================\n');

  for (let i = 0; i < numClients; i++) {
    const client = new LogClient(i, tpsPerClient, config, stats);
    client.start();
    clients.push(client);
  }

  // In thống kê mỗi giây
  let lastSent = 0;
  const statsInterval = setInterval(() => {
    const currentTps = stats.sent - lastSent;
    lastSent = stats.sent;
    console.log(
      `[stats] sent=${stats.sent} errors=${stats.errors} currentTps=${currentTps}`
    );
  }, 1000);

  const shutdown = async () => {
    console.log('\nĐang dừng các client...');
    clearInterval(statsInterval);
    await Promise.all(clients.map((c) => c.stop()));
    console.log(`Tổng kết: sent=${stats.sent} errors=${stats.errors}`);
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  if (durationSec > 0) {
    setTimeout(shutdown, durationSec * 1000);
  }
}

main();
