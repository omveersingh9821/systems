import { config } from './config';
import app from './app';
import { connectDB } from './db';
import { startWorker } from './workers/s3EventWorker';

async function main() {
  console.log(`[${config.service.name}] v${config.service.version} starting…`);
  console.log(`[${config.service.name}] Databases : ${Object.keys(config.databases).join(', ')}`);
  console.log(`[${config.service.name}] S3 buckets: ${Object.keys(config.aws.s3).join(', ')}`);
  console.log(`[${config.service.name}] SQS queues: ${Object.keys(config.aws.sqs).join(', ')}`);

  await connectDB();

  startWorker().catch(console.error);

  app.listen(config.server.port, () => {
    console.log(`[${config.service.name}] Listening on port ${config.server.port}`);
    console.log(`[${config.service.name}] Routes: /api/v1/{auth,uploads,files,folders}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
