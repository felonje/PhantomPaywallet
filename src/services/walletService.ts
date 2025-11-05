import { 
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limitToLast,
  Timestamp,
  increment
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { TransactionSecurity } from '../utils/transactionSecurity';
import { getDeviceFingerprint } from '../utils/deviceUtils';
import { KYCService } from './kycService';
import { ComplianceService } from './complianceService';
import { FraudDetection } from './fraudDetection';

import { Transaction, RiskAssessmentRequest } from '../types/transaction';

export interface WalletBalance {
  available: number;
  held: number;
  savings: number;
  total: number;
}

export class WalletService {
  /**
   * Get user's wallet balance
   */
  static async getBalance(userId: string): Promise<WalletBalance> {
    try {
      const walletDoc = await getDoc(doc(db, 'wallets', userId));
      
      if (!walletDoc.exists()) {
        // Create wallet if it doesn't exist
        const initialBalance = {
          available: 0,
          held: 0,
          savings: 0,
          total: 0
        };
        
        await this.createWallet(userId, initialBalance);
        return initialBalance;
      }
      
      return walletDoc.data() as WalletBalance;
    } catch (error) {
      console.error('Error getting wallet balance:', error);
      throw new Error('Failed to get wallet balance');
    }
  }

  /**
   * Create new wallet
   */
  private static async createWallet(
    userId: string,
    initialBalance: WalletBalance
  ): Promise<void> {
    try {
      await updateDoc(doc(db, 'wallets', userId), {
        ...initialBalance,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });
    } catch (error) {
      console.error('Error creating wallet:', error);
      throw new Error('Failed to create wallet');
    }
  }

  /**
   * Process a new transaction
   */
  static async processTransaction(transaction: Omit<Transaction, 'id' | 'timestamp' | 'fee'>): Promise<string> {
    try {
      // Get device info for security
      const deviceInfo = await getDeviceFingerprint();
      
      // Calculate transaction fee
      const fee = await this.calculateTransactionFee(
        transaction.amount,
        transaction.type
      );
      
      // Verify KYC and transaction limits
      await KYCService.checkTransactionAllowed(
        transaction.sender,
        transaction.amount
      );
      
      // Create signed intent for transaction
      const intent = await TransactionSecurity.signTransactionIntent({
        nonce: TransactionSecurity.generateNonce(),
        timestamp: Date.now(),
        amount: transaction.amount,
        sender: transaction.sender,
        recipient: transaction.recipient,
        deviceId: deviceInfo.deviceId,
        offlineCapLimit: await this.getTransactionLimit(transaction.sender)
      });
      
      // Check for fraud
      const riskAssessment = await FraudDetection.calculateRiskScore({
        amount: transaction.amount,
        type: transaction.type,
        sender: transaction.sender,
        recipient: transaction.recipient,
        calculatedFee: fee
      } as RiskAssessmentRequest);
      
      if (riskAssessment.score >= 0.7) {
        throw new Error('Transaction blocked: High risk detected');
      }
      
      // Verify compliance
      const complianceCheck = await ComplianceService.processTransaction({
        id: intent.nonce,
        amount: transaction.amount,
        type: transaction.type,
        sender: transaction.sender,
        recipient: transaction.recipient
      });
      
      if (!complianceCheck.approved) {
        throw new Error(`Transaction blocked: ${complianceCheck.reason}`);
      }
      
      // Create transaction record
      const txDoc = await addDoc(collection(db, 'transactions'), {
        ...transaction,
        fee,
        status: 'pending',
        timestamp: Timestamp.now(),
        signedIntent: intent,
        deviceInfo,
        metadata: {
          ...transaction.metadata,
          riskScore: riskAssessment.score,
          complianceCheck: complianceCheck
        }
      });
      
      // Update balances
      await this.updateBalances(
        transaction.sender,
        transaction.recipient,
        transaction.amount,
        fee
      );
      
      // Update transaction status
      await updateDoc(doc(db, 'transactions', txDoc.id), {
        status: 'completed'
      });
      
      return txDoc.id;
    } catch (error: any) {
      console.error('Error processing transaction:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Get transaction history
   */
  static async getTransactionHistory(
    userId: string,
    limit: number = 50
  ): Promise<Transaction[]> {
    try {
      const txQuery = query(
        collection(db, 'transactions'),
        where('sender', '==', userId),
        orderBy('timestamp', 'desc'),
        limitToLast(limit)
      );
      
      const snapshot = await getDocs(txQuery);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Transaction[];
    } catch (error) {
      console.error('Error getting transaction history:', error);
      throw new Error('Failed to get transaction history');
    }
  }

  /**
   * Calculate transaction fee
   */
  private static async calculateTransactionFee(
    amount: number,
    type: Transaction['type']
  ): Promise<number> {
    // Fee calculation based on transaction type and amount
    let feePercentage = 0;
    
    switch (type) {
      case 'send':
        feePercentage = amount <= 100 ? 0 : // Free for small amounts
          amount <= 500 ? 0.01 : // 1% up to 500
          amount <= 1000 ? 0.009 : // 0.9% up to 1000
          amount <= 5000 ? 0.0075 : // 0.75% up to 5000
          amount <= 10000 ? 0.005 : // 0.5% up to 10000
          0.003; // 0.3% for larger amounts
        break;
      case 'withdraw':
        feePercentage = 0.015; // 1.5% for withdrawals
        break;
      case 'deposit':
        feePercentage = 0; // Free deposits
        break;
      case 'savings':
        feePercentage = 0; // Free savings transfers
        break;
      default:
        feePercentage = 0.01; // 1% default fee
    }
    
    const fee = amount * feePercentage;
    return Math.min(fee, 600); // Cap at 600 KES
  }

  /**
   * Update wallet balances for a transaction
   */
  private static async updateBalances(
    senderId: string,
    recipientId: string,
    amount: number,
    fee: number
  ): Promise<void> {
    try {
      // Update sender's balance
      await updateDoc(doc(db, 'wallets', senderId), {
        available: increment(-(amount + fee)),
        total: increment(-(amount + fee)),
        updatedAt: Timestamp.now()
      });
      
      // Update recipient's balance
      await updateDoc(doc(db, 'wallets', recipientId), {
        available: increment(amount),
        total: increment(amount),
        updatedAt: Timestamp.now()
      });
      
      // Update platform fee collection
      await updateDoc(doc(db, 'platform', 'fees'), {
        total: increment(fee),
        updatedAt: Timestamp.now()
      });
    } catch (error) {
      console.error('Error updating balances:', error);
      throw new Error('Failed to update balances');
    }
  }

  /**
   * Get transaction limit for user
   */
  private static async getTransactionLimit(userId: string): Promise<number> {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (!userDoc.exists()) {
        throw new Error('User not found');
      }
      
      const { kycTier, premiumTier } = userDoc.data();
      
      // Base limits by KYC tier
      let limit = kycTier === 3 ? 1000000 : // 1M for Tier 3
                 kycTier === 2 ? 100000 : // 100K for Tier 2
                 10000; // 10K for Tier 1
      
      // Increase limit for premium users
      if (premiumTier === 'vip') {
        limit *= 2;
      } else if (premiumTier === 'plus') {
        limit *= 1.5;
      }
      
      return limit;
    } catch (error) {
      console.error('Error getting transaction limit:', error);
      throw new Error('Failed to get transaction limit');
    }
  }
}