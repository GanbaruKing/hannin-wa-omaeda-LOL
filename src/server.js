'use strict';

const { loadConfig } = require('./config');
const { createApp } = require('./app');

const config = loadConfig();
const app = createApp(config);

app.listen(config.port, () => {
  console.log(`[server] http://localhost:${config.port} で起動しました（モード: ${config.mode}）`);
});
