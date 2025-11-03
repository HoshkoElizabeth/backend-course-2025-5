const http = require('http');
const fs = require('fs').promises;
const path = require('path');
const { program } = require('commander');

// Налаштування параметрів командного рядка
program
  .requiredOption('-H, --host <host>', 'адреса сервера')
  .requiredOption('-p, --port <port>', 'порт сервера')
  .requiredOption('-c, --cache <path>', 'шлях до директорії кешу')
  .parse(process.argv);

const options = program.opts();

// Функція для створення директорії кешу, якщо вона не існує
async function ensureCacheDirectory() {
  try {
    await fs.access(options.cache);
    console.log(`Директорія кешу вже існує: ${options.cache}`);
  } catch (error) {
    await fs.mkdir(options.cache, { recursive: true });
    console.log(`Створено директорію кешу: ${options.cache}`);
  }
}

// Створення HTTP сервера
const server = http.createServer(async (req, res) => {
  console.log(`${req.method} ${req.url}`);
  
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Proxy server is running');
});

// Запуск сервера
async function startServer() {
  await ensureCacheDirectory();
  
  const port = parseInt(options.port, 10);
  
  server.listen(port, options.host, () => {
    console.log(`Проксі-сервер запущено на http://${options.host}:${port}`);
    console.log(`Директорія кешу: ${options.cache}`);
  });
}

startServer();