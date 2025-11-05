import { db, storage } from '../config/firebase';
import { collection, doc, getDoc, setDoc, updateDoc, addDoc, Timestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { getDeviceFingerprint } from '../utils/deviceUtils';

export enum KYCLevel {
  TIER_1 = 'TIER_1',  // Basic - Email + Phone verification
  TIER_2 = 'TIER_2',  // Intermediate - Government ID + Selfie
  TIER_3 = 'TIER_3'   // Advanced - Proof of Address + Enhanced Due Diligence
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

export class KYCService {
  private static readonly COLLECTION_USERS = 'users';
  private static readonly COLLECTION_KYC = 'kyc';
  private static readonly COLLECTION_AML = 'aml_checks';
  private static readonly STORAGE_KYC_DOCS = 'kyc_documents';
  
  /**
   * Get KYC limits for a specific tier
   */
  static getLimitsForTier(tier: KYCLevel): KYCLimits {
    switch (tier) {
      case KYCLevel.TIER_3:
        return {
          dailyTransactionLimit: 1000000, // 1M KES
          monthlyTransactionLimit: 10000000, // 10M KES
          allowedFeatures: ['ALL']
        };
      case KYCLevel.TIER_2:
        return {
          dailyTransactionLimit: 100000, // 100K KES
          monthlyTransactionLimit: 1000000, // 1M KES
          allowedFeatures: ['SEND', 'RECEIVE', 'DEPOSIT', 'WITHDRAW', 'SAVINGS']
        };
      default: // TIER_1
        return {
          dailyTransactionLimit: 10000, // 10K KES
          monthlyTransactionLimit: 100000, // 100K KES
          allowedFeatures: ['SEND', 'RECEIVE', 'DEPOSIT']
        };
    }
  }
  
  /**
   * Submit KYC documents for verification
   */
  static async submitDocuments(
    userId: string,
    documents: {
      type: KYCDocument['type'];
      file: File;
      metadata: Record<string, any>;
    }[]
  ): Promise<void> {
    try {
      const deviceInfo = await getDeviceFingerprint();
      const timestamp = Timestamp.now();
      
      // Create KYC submission record
      const submissionRef = await addDoc(
        collection(db, this.COLLECTION_KYC),
        {
          userId,
          status: 'PENDING',
          submittedAt: timestamp,
          deviceInfo,
          documentCount: documents.length
        }
      );
      
      // Upload and process each document
      for (const doc of documents) {
        // Upload to Firebase Storage
        const storageRef = ref(
          storage,
          `${this.STORAGE_KYC_DOCS}/${userId}/${doc.type}_${Date.now()}`
        );
        
        await uploadBytes(storageRef, doc.file);
        const fileUrl = await getDownloadURL(storageRef);
        
        // Create document record
        await addDoc(
          collection(db, this.COLLECTION_KYC, submissionRef.id, 'documents'),
          {
            type: doc.type,
            fileUrl,
            verificationStatus: 'PENDING',
            uploadedAt: timestamp,
            metadata: {
              ...doc.metadata,
              fileName: doc.file.name,
              fileSize: doc.file.size,
              mimeType: doc.file.type
            }
          }
        );
      }
      
      // Update user's KYC status
      await updateDoc(doc(db, this.COLLECTION_USERS, userId), {
        kycStatus: 'PENDING_VERIFICATION',
        kycUpdatedAt: timestamp,
        kycSubmissionId: submissionRef.id
      });
      
      // Trigger AML check
      await this.performAMLCheck(userId);
      
    } catch (error) {
      console.error('Error submitting KYC documents:', error);
      throw new Error('Failed to submit KYC documents');
    }
  }
  
  /**
   * Perform AML (Anti-Money Laundering) check
   */
  private static async performAMLCheck(userId: string): Promise<void> {
    const timestamp = Timestamp.now();
    
    try {
      // Get user data
      const userDoc = await getDoc(doc(db, this.COLLECTION_USERS, userId));
      const userData = userDoc.data();
      
      if (!userData) {
        throw new Error('User not found');
      }
      
      // Create AML check record
      await addDoc(collection(db, this.COLLECTION_AML), {
        userId,
        timestamp,
        status: 'IN_PROGRESS',
        checks: [
          'SANCTIONS_LIST',
          'PEP_SCREENING',
          'ADVERSE_MEDIA',
          'HIGH_RISK_COUNTRIES'
        ]
      });
      
      // Note: In production, this would trigger external AML service
      // For now, we'll use a placeholder implementation
      
    } catch (error) {
      console.error('Error performing AML check:', error);
      throw new Error('Failed to perform AML check');
    }
  }
  
  /**
   * Get user's current KYC status and limits
   */
  static async getUserKYCStatus(userId: string): Promise<{
    currentTier: KYCLevel;
    limits: KYCLimits;
    status: string;
    documents: KYCDocument[];
  }> {
    const userDoc = await getDoc(doc(db, this.COLLECTION_USERS, userId));
    const userData = userDoc.data();
    
    if (!userData) {
      throw new Error('User not found');
    }
    
    // Get documents if they exist
    const documents: KYCDocument[] = [];
    if (userData.kycSubmissionId) {
      const docsSnapshot = await getDocs(
        collection(
          db,
          this.COLLECTION_KYC,
          userData.kycSubmissionId,
          'documents'
        )
      );
      
      docsSnapshot.forEach(doc => {
        documents.push(doc.data() as KYCDocument);
      });
    }
    
    return {
      currentTier: userData.kycTier || KYCLevel.TIER_1,
      limits: this.getLimitsForTier(userData.kycTier || KYCLevel.TIER_1),
      status: userData.kycStatus || 'NOT_STARTED',
      documents
    };
  }
  
  /**
   * Check if a transaction is allowed based on KYC limits
   */
  static async checkTransactionAllowed(
    userId: string,
    amount: number
  ): Promise<{
    allowed: boolean;
    reason?: string;
  }> {
    try {
      const { currentTier, limits } = await this.getUserKYCStatus(userId);
      
      // Check daily limit
      const dailyTotal = await this.getDailyTransactionTotal(userId);
      if (dailyTotal + amount > limits.dailyTransactionLimit) {
        return {
          allowed: false,
          reason: `Daily transaction limit of ${limits.dailyTransactionLimit} KES exceeded`
        };
      }
      
      // Check monthly limit
      const monthlyTotal = await this.getMonthlyTransactionTotal(userId);
      if (monthlyTotal + amount > limits.monthlyTransactionLimit) {
        return {
          allowed: false,
          reason: `Monthly transaction limit of ${limits.monthlyTransactionLimit} KES exceeded`
        };
      }
      
      return { allowed: true };
      
    } catch (error) {
      console.error('Error checking transaction limits:', error);
      throw new Error('Failed to check transaction limits');
    }
  }
  
  /**
   * Get total transactions for today
   */
  private static async getDailyTransactionTotal(
    userId: string
  ): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    
    const txQuery = query(
      collection(db, 'transactions'),
      where('sender', '==', userId),
      where('timestamp', '>=', Timestamp.fromDate(startOfDay))
    );
    
    const snapshot = await getDocs(txQuery);
    return snapshot.docs.reduce(
      (total, doc) => total + doc.data().amount,
      0
    );
  }
  
  /**
   * Get total transactions for this month
   */
  private static async getMonthlyTransactionTotal(
    userId: string
  ): Promise<number> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    
    const txQuery = query(
      collection(db, 'transactions'),
      where('sender', '==', userId),
      where('timestamp', '>=', Timestamp.fromDate(startOfMonth))
    );
    
    const snapshot = await getDocs(txQuery);
    return snapshot.docs.reduce(
      (total, doc) => total + doc.data().amount,
      0
    );
  }
}