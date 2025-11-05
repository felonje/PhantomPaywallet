import { db } from '../config/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getDeviceId } from './deviceUtils';
import { signMessage, verifySignature } from './cryptoUtils';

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

export class TransactionSecurity {
  private static readonly OFFLINE_BASE_CAP = 1000; // Base offline transaction limit in KES
  private static readonly NONCE_COLLECTION = 'usedNonces';
  
  /**
   * Generate cryptographically secure nonce for transaction
   */
  static generateNonce(): string {
    return crypto.randomUUID();
  }
  
  /**
   * Calculate offline transaction cap based on user tier and history
   */
  static calculateOfflineCap(userTier: string, accountAge: number): number {
    let multiplier = 1;
    
    switch (userTier) {
      case 'VIP':
        multiplier = 5;
        break;
      case 'PLUS':
        multiplier = 2;
        break;
      default:
        multiplier = 1;
    }
    
    // Increase cap based on account age (in months)
    const ageMultiplier = Math.min(accountAge / 3, 2); // Max 2x after 6 months
    
    return this.OFFLINE_BASE_CAP * multiplier * ageMultiplier;
  }
  
  /**
   * Sign a transaction intent for offline processing
   */
  static async signTransactionIntent(
    intent: Omit<SignedIntent, 'signature'>
  ): Promise<SignedIntent> {
    const message = this.serializeIntent(intent);
    const signature = await signMessage(message);
    
    return {
      ...intent,
      signature
    };
  }
  
  /**
   * Verify a signed transaction intent
   */
  static async verifyTransactionIntent(intent: SignedIntent): Promise<{
    isValid: boolean;
    reason?: string;
  }> {
    try {
      // 1. Verify signature
      const message = this.serializeIntent(intent);
      const isSignatureValid = await verifySignature(message, intent.signature);
      
      if (!isSignatureValid) {
        return { isValid: false, reason: 'Invalid signature' };
      }
      
      // 2. Check if nonce was already used
      const isNonceUsed = await this.checkNonceUsed(intent.nonce);
      if (isNonceUsed) {
        return { isValid: false, reason: 'Nonce already used' };
      }
      
      // 3. Validate offline cap
      if (intent.amount > intent.offlineCapLimit) {
        return { 
          isValid: false, 
          reason: `Amount exceeds offline cap of ${intent.offlineCapLimit}` 
        };
      }
      
      // 4. Check transaction age (max 72 hours old)
      const age = Date.now() - intent.timestamp;
      if (age > 72 * 60 * 60 * 1000) {
        return { isValid: false, reason: 'Transaction too old' };
      }
      
      return { isValid: true };
    } catch (error) {
      console.error('Error verifying transaction intent:', error);
      return { 
        isValid: false, 
        reason: 'Verification error: ' + (error as Error).message 
      };
    }
  }
  
  /**
   * Record used nonce in Firestore to prevent replay attacks
   */
  static async recordNonceUsage(nonce: string): Promise<void> {
    const nonceRef = doc(db, this.NONCE_COLLECTION, nonce);
    await setDoc(nonceRef, {
      usedAt: Date.now(),
      deviceId: getDeviceId()
    });
  }
  
  /**
   * Check if a nonce was already used
   */
  private static async checkNonceUsed(nonce: string): Promise<boolean> {
    const nonceRef = doc(db, this.NONCE_COLLECTION, nonce);
    const nonceDoc = await getDoc(nonceRef);
    return nonceDoc.exists();
  }
  
  /**
   * Serialize intent for signing (deterministic order)
   */
  private static serializeIntent(
    intent: Omit<SignedIntent, 'signature'>
  ): string {
    const ordered = {
      nonce: intent.nonce,
      timestamp: intent.timestamp,
      amount: intent.amount,
      sender: intent.sender,
      recipient: intent.recipient,
      deviceId: intent.deviceId,
      offlineCapLimit: intent.offlineCapLimit
    };
    
    return JSON.stringify(ordered);
  }
}