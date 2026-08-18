import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { config } from './config';
import routes from './routes';

const app = express();

app.use(cors({
  origin: config.server.corsOrigin,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());
app.use(morgan('dev'));

// All API routes live under /api/v1
app.use('/api/v1', routes);

// Health check — returns service identity
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: config.service.name,
    version: config.service.version,
    databases: Object.keys(config.databases),
    s3Buckets: Object.keys(config.aws.s3),
    sqsQueues: Object.keys(config.aws.sqs),
  });
});

export default app;
