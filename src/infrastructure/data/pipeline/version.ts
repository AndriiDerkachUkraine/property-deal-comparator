import { createHash } from 'node:crypto';

export function datasetVersion(dealsJson: string, rulesVersion: string, indexJson: string): string {
  return createHash('sha256').update(dealsJson).update(rulesVersion).update(indexJson).digest('hex').slice(0, 12);
}
