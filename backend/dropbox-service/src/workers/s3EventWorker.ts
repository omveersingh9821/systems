import { FileModel } from '../db';
import * as sqsService from '../services/sqsService';
import * as s3Service from '../services/s3Service';
import { CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { config } from '../config';

const BUCKET = config.aws.s3['files'];

async function ensureBucketExists() {
  try {
    await s3Service.s3Client.send(new HeadBucketCommand({ Bucket: BUCKET }));
    console.log(`[s3] Bucket verified: ${BUCKET}`);
  } catch {
    // Only auto-create when using a local endpoint (LocalStack).
    // For real AWS, create the bucket manually in the console.
    if (config.aws.endpointUrl) {
      await s3Service.s3Client.send(new CreateBucketCommand({ Bucket: BUCKET }));
      console.log(`[s3] Bucket created (local): ${BUCKET}`);
    } else {
      throw new Error(`[s3] Bucket "${BUCKET}" not found. Create it in the AWS console first.`);
    }
  }
}

async function processS3Event(body: any) {
  const records = body.Records || [];
  for (const record of records) {
    if (record.eventName?.startsWith('ObjectCreated')) {
      const key = decodeURIComponent(record.s3?.object?.key?.replace(/\+/g, ' ') || '');
      const size = record.s3?.object?.size || 0;

      const file = await FileModel.findOne({ storageKey: key });
      if (file && file.status === 'UPLOADING') {
        await FileModel.findByIdAndUpdate(file._id, { status: 'COMPLETED', size });
        console.log(`File confirmed uploaded via S3 event: ${file.name}`);
      }
    }
  }
}

export async function startWorker() {
  await ensureBucketExists();
  const queueUrl = await sqsService.getQueueUrl('s3Events');
  console.log(`SQS worker polling: ${queueUrl}`);

  const poll = async () => {
    try {
      const response = await sqsService.receiveMessages(queueUrl, 10);
      const messages = response.Messages || [];

      for (const message of messages) {
        try {
          const body = JSON.parse(message.Body || '{}');
          await processS3Event(body);
          await sqsService.deleteMessage(queueUrl, message.ReceiptHandle!);
        } catch (err) {
          console.error('Failed to process SQS message:', err);
        }
      }
    } catch (err) {
      console.error('SQS poll error:', err);
    }

    setImmediate(poll);
  };

  poll();
}
