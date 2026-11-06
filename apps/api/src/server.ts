import { createApp } from './app.js';
import { config } from '@docgen/config';

const app = createApp();

app.listen(config.api.port, () => {
  console.log(`API server running on port ${config.api.port}`);
});
