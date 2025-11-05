import { Timestamp } from 'firebase/firestore';

/**
 * KYC (Know Your Customer) Types
 */
export enum KYCLevel {
  TIER_1 = 'TIER_1',  // Basic - Email + Phone
  TIER_2 = 'TIER_2',  // Intermediate - ID + Selfie
  TIER_3 = 'TIER_3'   // Full - Proof of Address + Enhanced Due Diligence
}

export interface KYCLimits {
  dailyTransactionLimit: number;
  monthlyTransactionLimit: number;
  allowedFeatures: string[];
}

export interface KYCDocument {
  type: 'ID_CARD' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'PROOF_OF_ADDRESS';
  fileUrl: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  uploadedAt: Timestamp;
  verifiedAt?: Timestamp;
  metadata: Record<string, any>;
}

/**
 * Compliance Types
 */
export interface ComplianceCheck {
  id: string;
  type: 'KYC' | 'AML' | 'RISK' | 'DISPUTE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  timestamp: Timestamp;
  data: Record<string, any>;
  reviewerId?: string;
  notes?: string;
}

export interface ComplianceAudit {
  action: string;
  checkId: string;
  timestamp: Timestamp;
  deviceInfo: DeviceInfo;
  data: any;
  retentionDate: Timestamp;
}

/**
 * Device & Security Types
 */
export interface DeviceInfo {
  deviceId: string;
  userAgent: string;
  platform: string;
  browser: string;
  screenResolution: string;
  timezone: string;
  language: string;
  webGLFingerprint: string;
  canvasFingerprint: string;
}

export interface SignedIntent {
  nonce: string;
  timestamp: number;
  amount: number;
  recipient: string;
  sender: string;
  signature: string;
  deviceId: string;
  offlineCapLimit: number;
}

/**
 * Risk Assessment Types
 */
export interface RiskScore {
  score: number;
  reasons: string[];
  deviceRiskLevel: RiskLevel;
  velocityFlags: string[];
  simSwapRisk: boolean;
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}

export interface TransactionRiskAssessment {
  isAllowed: boolean;
  requiresVerification: boolean;
  reasons: string[];
  score: number;
}