const http = require('http');
const fs = require('fs').promises;
const path = require('path');
const { program } = require('commander');
const superagent = require('superagent');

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

// Функція для отримання шляху до файлу кешу
function getCachePath(statusCode) {
  return path.join(options.cache, `${statusCode}.jpg`);
}

// Функція для читання картинки з кешу
async function readFromCache(statusCode) {
  const cachePath = getCachePath(statusCode);
  try {
    const data = await fs.readFile(cachePath);
    return data;
  } catch (error) {
    return null;
  }
}

// Функція для запису картинки у кеш
async function writeToCache(statusCode, data) {
  const cachePath = getCachePath(statusCode);
  await fs.writeFile(cachePath, data);
}

// Функція для видалення картинки з кешу
async function deleteFromCache(statusCode) {
  const cachePath = getCachePath(statusCode);
  try {
    await fs.unlink(cachePath);
    return true;
  } catch (error) {
    return false;
  }
}

// Функція для отримання картинки з http.cat
async function fetchFromHttpCat(statusCode) {
  try {
    const response = await superagent
      .get(`https://http.cat/${statusCode}`)
      .responseType('blob');
    return response.body;
  } catch (error) {
    console.error(`Помилка запиту до http.cat для коду ${statusCode}:`, error.message);
    return null;
  }
}

// Обробник GET запиту - з інтеграцією http.cat
async function handleGet(res, statusCode) {
  // Спробуємо прочитати з кешу
  let imageData = await readFromCache(statusCode);

  // Якщо в кеші немає, запитуємо з http.cat
  if (!imageData) {
    console.log(`Картинка ${statusCode} не знайдена в кеші, запитуємо з http.cat`);
    imageData = await fetchFromHttpCat(statusCode);

    if (!imageData) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    // Зберігаємо в кеш
    await writeToCache(statusCode, imageData);
    console.log(`Картинка ${statusCode} збережена в кеш`);
  } else {
    console.log(`Картинка ${statusCode} знайдена в кеші`);
  }

  res.writeHead(200, { 'Content-Type': 'image/jpeg' });
  res.end(imageData);
}

// Обробник PUT запиту
async function handlePut(req, res, statusCode) {
  const chunks = [];

  req.on('data', chunk => {
    chunks.push(chunk);
  });

  req.on('end', async () => {
    const imageData = Buffer.concat(chunks);
    await writeToCache(statusCode, imageData);
    console.log(`Картинка ${statusCode} збережена через PUT`);

    res.writeHead(201, { 'Content-Type': 'text/plain' });
    res.end('Created');
  });

  req.on('error', (error) => {
    console.error('Помилка при отриманні даних:', error);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Internal Server Error');
  });
}

// Обробник DELETE запиту
async function handleDelete(res, statusCode) {
  const deleted = await deleteFromCache(statusCode);

  if (!deleted) {
    console.log(`Картинка ${statusCode} не знайдена для видалення`);
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  console.log(`Картинка ${statusCode} видалена з кешу`);
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('OK');
}

// Створення HTTP сервера
const server = http.createServer(async (req, res) => {
  console.log(`${req.method} ${req.url}`);

  // Отримуємо статусний код з URL
  const statusCode = req.url.slice(1); // Видаляємо перший слеш

  if (!statusCode) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request: Status code is required');
    return;
  }

  try {
    switch (req.method) {
      case 'GET':
        await handleGet(res, statusCode);
        break;

      case 'PUT':
        await handlePut(req, res, statusCode);
        break;

      case 'DELETE':
        await handleDelete(res, statusCode);
        break;

      default:
        res.writeHead(405, { 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
    }
  } catch (error) {
    console.error('Помилка обробки запиту:', error);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Internal Server Error');
  }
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