// ============================================
// HANDLER — ENTRY POINT (Lambda triggers this)
// ============================================

import { S3Event } from 'aws-lambda';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { validateFile, validateRecord } from './validators';
import { parseCSV } from './parser';
import { routeResults } from './router';

const s3Client = new S3Client({});

export const handler = async (event: S3Event): Promise<void> => {
  for (const record of event.Records) {
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));

    console.log(`Processing file: ${key} from bucket: ${bucket}`);

    // Layer 1: Validate file
    const fileCheck = validateFile(key);
    if (!fileCheck.valid) {
      console.error(`File validation failed: ${fileCheck.reasons.join(', ')}`);
      return;
    }
    console.log('Layer 1 passed: file validation OK');

    // Read file from S3
    const response = await s3Client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key })
    );
    const body = await response.Body?.transformToString();

    if (!body) {
      console.error('Empty file');
      return;
    }

    // Parse CSV into records
    const shipments = parseCSV(body);
    console.log(`Parsed ${shipments.length} records`);

    // Layer 2: Validate each record
    const results = shipments.map(shipment => validateRecord(shipment));
    console.log('Layer 2 complete: all records validated');

    // Layer 3: Route to clean/ or quarantine/
    const fileName = key.split('/').pop()?.replace('.csv', '') || 'unknown';
    const counts = await routeResults(bucket, fileName, results);

    // Summary
    const avgScore = Math.round(
      results.reduce((sum, r) => sum + r.score, 0) / results.length
    );
    console.log(`Layer 3 complete: ${counts.clean} clean, ${counts.quarantined} quarantined`);
    console.log(`Average quality score: ${avgScore}/100`);
  }
};