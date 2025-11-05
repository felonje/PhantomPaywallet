import { 
  collection, 
  doc, 
  getDoc, 
  getDocs,
  query, 
  where,
  updateDoc, 
  addDoc, 
  Timestamp 
} from 'firebase/firestore';

import { db, storage } from '../config/firebase';
import { KYCService, KYCLevel } from './kycService';
import { TransactionRiskManager } from './transactionRiskManager';
import { getDeviceFingerprint } from '../utils/deviceUtils';

export interface ComplianceCheck {
  id: string;
  type: 'KYC' | 'AML' | 'RISK' | 'DISPUTE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  timestamp: Timestamp;
  data: Record<string, any>;
  reviewerId?: string;
  notes?: string;
}

export class ComplianceService {
  private static readonly COLLECTION_COMPLIANCE = 'compliance_checks';
  private static readonly COLLECTION_AUDIT = 'compliance_audit';
  private static readonly RETENTION_YEARS = 7; // 7 year data retention
  
  /**
   * Process a new transaction through compliance checks
   */
  static async processTransaction(
    transaction: {
      id: string;
      amount: number;
      sender: string;
      recipient: string;
      type: string;
    }
  ): Promise<{
    approved: boolean;
    requiresReview: boolean;
    reason?: string;
  }> {
    try {
      // 1. Check KYC limits
      const kycCheck = await KYCService.checkTransactionAllowed(
        transaction.sender,
        transaction.amount
      );
      
      if (!kycCheck.allowed) {
        await this.createComplianceCheck({
          type: 'KYC',
          status: 'REJECTED',
          data: {
            transactionId: transaction.id,
            reason: kycCheck.reason
          }
        });
        
        return {
          approved: false,
          requiresReview: false,
          reason: kycCheck.reason
        };
      }
      
      // 2. Check risk score
      const riskAssessment = await TransactionRiskManager.assessTransactionRisk(
        transaction
      );
      
      if (!riskAssessment.isAllowed) {
        await this.createComplianceCheck({
          type: 'RISK',
          status: 'REJECTED',
          data: {
            transactionId: transaction.id,
            score: riskAssessment.score,
            reasons: riskAssessment.reasons
          }
        });
        
        return {
          approved: false,
          requiresReview: true,
          reason: riskAssessment.reasons.join(', ')
        };
      }
      
      // 3. Create compliance record
      await this.createComplianceCheck({
        type: 'RISK',
        status: 'APPROVED',
        data: {
          transactionId: transaction.id,
          score: riskAssessment.score,
          requiresVerification: riskAssessment.requiresVerification
        }
      });
      
      return {
        approved: true,
        requiresReview: riskAssessment.requiresVerification
      };
      
    } catch (error) {
      console.error('Error in compliance check:', error);
      throw new Error('Compliance check failed');
    }
  }
  
  /**
   * Create a compliance check record
   */
  private static async createComplianceCheck(
    check: Omit<ComplianceCheck, 'id' | 'timestamp'>
  ): Promise<string> {
    const deviceInfo = await getDeviceFingerprint();
    
    const docRef = await addDoc(
      collection(db, this.COLLECTION_COMPLIANCE),
      {
        ...check,
        timestamp: Timestamp.now(),
        deviceInfo
      }
    );
    
    // Create audit trail
    await this.createAuditRecord({
      action: 'CREATE_COMPLIANCE_CHECK',
      checkId: docRef.id,
      data: check
    });
    
    return docRef.id;
  }
  
  /**
   * Create an audit trail record
   */
  private static async createAuditRecord(
    data: {
      action: string;
      checkId: string;
      data: any;
    }
  ): Promise<void> {
    const deviceInfo = await getDeviceFingerprint();
    
    await addDoc(collection(db, this.COLLECTION_AUDIT), {
      ...data,
      timestamp: Timestamp.now(),
      deviceInfo,
      retentionDate: this.calculateRetentionDate()
    });
  }
  
  /**
   * Calculate retention date for compliance data
   */
  private static calculateRetentionDate(): Timestamp {
    const date = new Date();
    date.setFullYear(date.getFullYear() + this.RETENTION_YEARS);
    return Timestamp.fromDate(date);
  }
  
  /**
   * Get all compliance checks for a transaction
   */
  static async getComplianceChecks(
    transactionId: string
  ): Promise<ComplianceCheck[]> {
    const checksQuery = query(
      collection(db, this.COLLECTION_COMPLIANCE),
      where('data.transactionId', '==', transactionId)
    );
    
    const snapshot = await getDocs(checksQuery);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as ComplianceCheck));
  }
  
  /**
   * Review a compliance check
   */
  static async reviewComplianceCheck(
    checkId: string,
    reviewerId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes: string
  ): Promise<void> {
    const checkRef = doc(db, this.COLLECTION_COMPLIANCE, checkId);
    
    await updateDoc(checkRef, {
      status: decision,
      reviewerId,
      notes,
      reviewedAt: Timestamp.now()
    });
    
    // Create audit record
    await this.createAuditRecord({
      action: 'REVIEW_COMPLIANCE_CHECK',
      checkId,
      data: { decision, notes }
    });
  }
  
  /**
   * Export compliance data for a date range
   */
  static async exportComplianceData(
    startDate: Date,
    endDate: Date
  ): Promise<ComplianceCheck[]> {
    const checksQuery = query(
      collection(db, this.COLLECTION_COMPLIANCE),
      where('timestamp', '>=', Timestamp.fromDate(startDate)),
      where('timestamp', '<=', Timestamp.fromDate(endDate))
    );
    
    const snapshot = await getDocs(checksQuery);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as ComplianceCheck));
  }
}