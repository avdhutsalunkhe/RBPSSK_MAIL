import {
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const REGION = process.env.AWS_REGION || "us-east-1";
const BUCKET = process.env.AWS_S3_BUCKET || "";

function getS3Client(): S3Client | null {
  if (!BUCKET) return null;
  return new S3Client({ region: REGION });
}

export async function archiveEmailToS3(
  messageId: string,
  rawPayload: string
): Promise<string | undefined> {
  const client = getS3Client();
  if (!client) return undefined;

  const key = `rmail/archive/${new Date().toISOString().slice(0, 10)}/${messageId}.eml`;
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: rawPayload,
      ContentType: "message/rfc822",
    })
  );
  return key;
}

export async function getS3BucketStats(): Promise<{
  bucket: string;
  region: string;
  objectCount: number;
  totalBytes: number;
} | null> {
  const client = getS3Client();
  if (!client) return null;

  let objectCount = 0;
  let totalBytes = 0;
  let continuationToken: string | undefined;

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: BUCKET,
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      })
    );
    for (const obj of res.Contents ?? []) {
      objectCount += 1;
      totalBytes += obj.Size ?? 0;
    }
    continuationToken = res.NextContinuationToken;
  } while (continuationToken);

  return { bucket: BUCKET, region: REGION, objectCount, totalBytes };
}
