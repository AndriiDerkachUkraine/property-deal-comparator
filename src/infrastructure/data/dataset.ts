import type { Deal } from '@/domain/types';
import generated from '../../../data/generated/deals.json';

export interface GeneratedDataset { datasetVersion: string; indexAvailable: boolean; indexMonth: string | null; deals: Deal[] }
export const dataset = generated as unknown as GeneratedDataset;
