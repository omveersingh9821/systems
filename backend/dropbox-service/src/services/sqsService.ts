import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  CreateQueueCommand,
  GetQueueUrlCommand,
} from '@aws-sdk/client-sqs';
import { config } from '../config';

export const sqsClient = new SQSClient({
  region: config.aws.region,
  credentials: {
    accessKeyId: config.aws.accessKeyId,
    secretAccessKey: config.aws.secretAccessKey,
  },
  ...(config.aws.endpointUrl ? { endpoint: config.aws.endpointUrl } : {}),
});

/**
 * Resolves a queue identifier to a URL.
 * Accepts either:
 *   - A full SQS URL: "https://sqs.ap-south-1.amazonaws.com/123456/my-queue"
 *   - A bare queue name: "my-queue"  (will call GetQueueUrl / CreateQueue)
 */
async function resolveQueueUrl(nameOrUrl: string): Promise<string> {
  if (nameOrUrl.startsWith('https://')) return nameOrUrl;

  try {
    const res = await sqsClient.send(new GetQueueUrlCommand({ QueueName: nameOrUrl }));
    return res.QueueUrl!;
  } catch {
    const res = await sqsClient.send(new CreateQueueCommand({ QueueName: nameOrUrl }));
    return res.QueueUrl!;
  }
}

export async function getQueueUrl(logicalName: string): Promise<string> {
  const nameOrUrl = config.aws.sqs[logicalName];
  if (!nameOrUrl) throw new Error(`[sqs] No queue configured for "${logicalName}"`);
  return resolveQueueUrl(nameOrUrl);
}

export async function sendMessage(queueUrl: string, body: object) {
  return sqsClient.send(
    new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(body) })
  );
}

export async function receiveMessages(queueUrl: string, maxMessages = 10) {
  return sqsClient.send(
    new ReceiveMessageCommand({
      QueueUrl: queueUrl,
      MaxNumberOfMessages: maxMessages,
      WaitTimeSeconds: 20,
    })
  );
}

export async function deleteMessage(queueUrl: string, receiptHandle: string) {
  return sqsClient.send(
    new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: receiptHandle })
  );
}
