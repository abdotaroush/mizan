import { createApp } from './app';
import { loadEnv } from './config/env';

const env = loadEnv();
const app = createApp(env);

app.listen(env.PORT, env.HOST, () => {
  console.log(`Mizan API listening on http://${env.HOST}:${env.PORT}`);
});
