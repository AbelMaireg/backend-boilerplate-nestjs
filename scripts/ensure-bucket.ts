import 'dotenv/config';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';

async function main() {
  if (process.env.STORAGE_DRIVER !== 's3') {
    console.log('[ensure-bucket] STORAGE_DRIVER is not "s3", skipping.');
    return;
  }

  const bucket = process.env.STORAGE_S3_BUCKET;
  if (!bucket) {
    throw new Error('STORAGE_S3_BUCKET must be set when STORAGE_DRIVER=s3');
  }

  const client = new S3Client({
    region: process.env.STORAGE_S3_REGION,
    endpoint: process.env.STORAGE_S3_ENDPOINT,
    forcePathStyle: process.env.STORAGE_S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.STORAGE_S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.STORAGE_S3_SECRET_ACCESS_KEY ?? '',
    },
  });

  try {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    console.log(`[ensure-bucket] created bucket "${bucket}".`);
  } catch (err) {
    const code = (err as { name?: string }).name;
    if (code === 'BucketAlreadyOwnedByYou' || code === 'BucketAlreadyExists') {
      console.log(`[ensure-bucket] bucket "${bucket}" already exists.`);
      return;
    }
    throw err;
  }
}

await main();
