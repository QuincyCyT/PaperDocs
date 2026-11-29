import { createApp } from './app.js';
import { config } from './config.js';
import { store } from './store.js';

store.init();

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`PaperlessLink API listening on http://localhost:${config.port}`);
  console.log(`Repository data: ${store.dbPath}`);
  console.log(`Uploaded files:  ${store.uploadsDir}`);
});

function shutdown(signal: string): void {
  console.log(`\n${signal} received. Closing HTTP server...`);
  server.close((error) => {
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
