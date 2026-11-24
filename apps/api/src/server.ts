import { buildApp } from "./app.js";
import { createDb, CORE_SCHEMA_SQL } from "./core/db.js";
import { getEnv } from "./config/env.js";
import { createLogger } from "./core/logger.js";

async function main() {
  const env = getEnv();
  const logger = createLogger();
  const db = await createDb();
  await db.exec(CORE_SCHEMA_SQL);
  const app = buildApp({ db, logger });

  app.listen(env.PORT, env.HOST, () => {
    logger.info({ port: env.PORT, host: env.HOST }, "mizan-api listening");
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
