import { Timestamp } from 'firebase/firestore';

export type TransactionType = 'send' | 'receive' | 'deposit' | 'withdraw' | 'savings';
export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'reversed';

export interface Transaction {
  id?: string;
  amount: number;
  sender: string;
  recipient: string;
  type: TransactionType;
  status: TransactionStatus;
  description?: string;
  metadata?: Record<string, any>;
  fee: number;
  timestamp: Timestamp;
  signedIntent?: any;
  deviceInfo?: any;
}

export interface TransactionRequest {
  amount: number;
  sender: string;
  recipient: string;
  type: TransactionType;
}

export interface RiskAssessmentRequest {
  amount: number;
  type: TransactionType;
  sender: string;
  recipient: string;
  calculatedFee: number;
}

export interface ComplianceRequest {
  amount: number;
  type: TransactionType;
  sender: string;
  recipient: string;
  transactionId: string;
  calculatedFee: number;
}