// Запуск локального MongoDB (бинарник mongod из окружения conda myenv3.14).
// Данные хранятся в ./data/db, сервер слушает 127.0.0.1:27017.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = path.join(root, 'data', 'db');
mkdirSync(dbPath, { recursive: true });

const port = process.env.MONGO_PORT || '27017';
const mongod = spawn('mongod', ['--dbpath', dbPath, '--port', port, '--bind_ip', '127.0.0.1', '--quiet'], {
  stdio: 'inherit',
});

mongod.on('error', (err) => {
  console.error('Не удалось запустить mongod. Активируйте окружение: conda activate myenv3.14');
  console.error(err.message);
  process.exit(1);
});
mongod.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => mongod.kill(sig));
