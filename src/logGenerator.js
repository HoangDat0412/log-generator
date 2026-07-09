const { randomUUID } = require('crypto');

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];

const PATHS = [
  '/login',
  '/logout',
  '/payment',
  '/orders',
  '/products',
  '/cart',
  '/profile',
  '/search',
];

const SERVICE_NAMES = [
  'auth-service',
  'payment-service',
  'order-service',
  'catalog-service',
  'cart-service',
  'profile-service',
  'search-service',
];

// Status thiên về 200 nhiều hơn để giống traffic thật, thỉnh thoảng lỗi
const STATUSES = [200, 200, 200, 200, 201, 301, 400, 401, 404, 500, 503];

function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Sinh 1 IP giả cho 1 client, cố định theo clientId để mô phỏng
 * "một nguồn log" ổn định (giống 1 server/client thật có IP riêng).
 */
function generateClientIp(clientId) {
  const octet3 = (clientId % 254) + 1;
  const octet4 = ((clientId * 7) % 254) + 1;
  return `10.10.${octet3}.${octet4}`;
}

/**
 * Sinh service name cố định theo clientId để mô phỏng mỗi client là một service.
 */
function generateServiceName(clientId) {
  return SERVICE_NAMES[clientId % SERVICE_NAMES.length];
}

function generateMessage(method, path, status) {
  if (status >= 500) {
    return `Request failed due to upstream error: ${method} ${path}`;
  }

  if (status >= 400) {
    return `Request rejected by application rule: ${method} ${path}`;
  }

  if (status >= 300) {
    return `Request redirected successfully: ${method} ${path}`;
  }

  return `Request completed successfully: ${method} ${path}`;
}

/**
 * Sinh 1 dòng log dạng object.
 */
function generateLogEntry(ip, serviceName) {
  const method = randomItem(METHODS);
  const path = randomItem(PATHS);
  const status = randomItem(STATUSES);

  return {
    eventId: randomUUID(),
    timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    ip,
    serviceName,
    method,
    path,
    status,
    message: generateMessage(method, path, status),
  };
}

/**
 * Format log entry theo dạng text tối thiểu:
 * <timestamp> <ip> <serviceName> <method> <path> <status> "<message>"
 */
function formatAsText(entry) {
  return `${entry.timestamp} ${entry.ip} ${entry.serviceName} ${entry.method} ${entry.path} ${entry.status} "${entry.message}"`;
}

module.exports = {
  generateClientIp,
  generateServiceName,
  generateLogEntry,
  formatAsText,
};
