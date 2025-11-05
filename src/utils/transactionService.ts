import { db } from '../config/firebase';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { TransactionSecurity, SignedIntent } from './transactionSecurity';
import { getDeviceFingerprint } from './deviceUtils';
import { localDB } from './localDatabase';

interface Transaction {
  id?: string;
  amount: number;
  sender: string;
  recipient: string;
  type: 'send' | 'receive' | 'deposit' | 'withdraw';
  status: 'pending' | 'completed' | 'failed';
  timestamp: Timestamp;
  description?: string;
  metadata?: Record<string, any>;
}

export class TransactionService {
  /**
   * Process a new transaction with offline support and double-spend prevention
   */
  static async processTransaction(transaction: Transaction): Promise<string> {
    try {
      // Get device fingerprint for security
      const deviceInfo = await getDeviceFingerprint();
      
      // Calculate offline cap based on user tier
      const offlineCap = TransactionSecurity.calculateOfflineCap(
        transaction.metadata?.userTier || 'BASIC',
        transaction.metadata?.accountAgeMonths || 0
      );
      
      // Create and sign transaction intent
      const intent = await TransactionSecurity.signTransactionIntent({
        nonce: TransactionSecurity.generateNonce(),
        timestamp: Date.now(),
        amount: transaction.amount,
        sender: transaction.sender,
        recipient: transaction.recipient,
        deviceId: deviceInfo.deviceId,
        offlineCapLimit: offlineCap
      });
      
      // Check if we're offline
      if (!navigator.onLine) {
        return this.handleOfflineTransaction(transaction, intent);
      }
      
      // If online, process immediately
      return this.processOnlineTransaction(transaction, intent);
    } catch (error) {
      console.error('Error processing transaction:', error);
      throw new Error('Transaction failed: ' + (error as Error).message);
    }
  }
  
  /**
   * Handle transaction while offline
   */
  private static async handleOfflineTransaction(
    transaction: Transaction,
    intent: SignedIntent
  ): Promise<string> {
    // Verify intent locally first
    const verification = await TransactionSecurity.verifyTransactionIntent(intent);
    if (!verification.isValid) {
      throw new Error(`Invalid transaction: ${verification.reason}`);
    }
    
    // Store in offline queue with intent
    const queueId = await localDB.addToSyncQueue('transactions', 'create', {
      ...transaction,
      signedIntent: intent,
      status: 'pending',
      timestamp: Timestamp.now()
    });
    
    return queueId;
  }
  
  /**
   * Process transaction while online
   */
  private static async processOnlineTransaction(
    transaction: Transaction,
    intent: SignedIntent
  ): Promise<string> {
    // Verify intent
    const verification = await TransactionSecurity.verifyTransactionIntent(intent);
    if (!verification.isValid) {
      throw new Error(`Invalid transaction: ${verification.reason}`);
    }
    
    // Record nonce usage to prevent replay
    await TransactionSecurity.recordNonceUsage(intent.nonce);
    
    // Add transaction to Firestore
    const txRef = await addDoc(collection(db, 'transactions'), {
      ...transaction,
      signedIntent: intent,
      status: 'completed',
      timestamp: Timestamp.now()
    });
    
    return txRef.id;
  }
}