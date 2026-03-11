// ============================================
// ROUTER — ROUTES RESULTS TO CLEAN / QUARANTINE
// ============================================

import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { ValidationResult } from './types';

const s3Client = new S3Client({});

export async function routeResults(
  bucket: string,
  fileName: string,
  results: ValidationResult[]
): Promise<{ clean: number; quarantined: number }> {

  const cleanRecords = results.filter(r => r.score === 100);
  const quarantinedRecords = results.filter(r => r.score < 100);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  // Write clean records
  if (cleanRecords.length > 0) {
    await s3Client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: `clean/${fileName}_${timestamp}.json`,
      Body: JSON.stringify(cleanRecords, null, 2),
      ContentType: 'application/json',
    }));
  }

  // Write quarantined records with failure details
  if (quarantinedRecords.length > 0) {
    await s3Client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: `quarantine/${fileName}_${timestamp}.json`,
      Body: JSON.stringify(quarantinedRecords, null, 2),
      ContentType: 'application/json',
    }));
  }

  return { clean: cleanRecords.length, quarantined: quarantinedRecords.length };
}