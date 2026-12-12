import { createServer } from './app.ts';
import { config } from './config.ts';

const server = createServer();

server.listen(config.port, () => {
  console.log(`MyDay API listening on http://localhost:${config.port}`);
});
