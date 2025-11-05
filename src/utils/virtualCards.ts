/**
 * Virtual Card Management System
 * Create and manage virtual debit cards for online payments
 */

import { addDoc, collection, doc, updateDoc, getDoc, query, where, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';

export interface VirtualCard {
  id: string;
  userId: string;
  cardNumber: string; // Masked: 4356 **** **** 1234
  fullCardNumber?: string; // Encrypted, only shown once
  cvv?: string; // Encrypted
  expiryMonth: string;
  expiryYear: string;
  cardholderName: string;
  brand: 'visa' | 'mastercard';
  type: 'single-use' | 'multi-use' | 'subscription';
  status: 'active' | 'frozen' | 'expired' | 'cancelled';
  balance: number;
  spendLimit?: number;
  monthlyLimit?: number;
  merchantCategory?: string;
  allowedMerchants?: string[];
  blockedCountries?: string[];
  totalSpent: number;
  transactionCount: number;
  lastUsed?: Date;
  createdAt: Date;
  expiresAt: Date;
}

export interface CardTransaction {
  id: string;
  cardId: string;
  userId: string;
  merchant: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'declined';
  reason?: string;
  timestamp: Date;
  location?: string;
  category?: string;
}

export interface CreateCardRequest {
  userId: string;
  type: 'single-use' | 'multi-use' | 'subscription';
  amount: number; // Initial funding
  label: string;
  spendLimit?: number;
  monthlyLimit?: number;
  allowedMerchants?: string[];
  expiryMonths?: number; // How many months until expiry
}

/**
 * Generate card number (mock - production would use card issuer API)
 */
const generateCardNumber = (brand: 'visa' | 'mastercard'): string => {
  const prefix = brand === 'visa' ? '4' : '5';
  let cardNumber = prefix;
  
  for (let i = 0; i < 15; i++) {
    cardNumber += Math.floor(Math.random() * 10);
  }
  
  return cardNumber;
};

/**
 * Generate CVV
 */
const generateCVV = (): string => {
  return Math.floor(100 + Math.random() * 900).toString();
};

/**
 * Mask card number
 */
export const maskCardNumber = (cardNumber: string): string => {
  if (cardNumber.length !== 16) return cardNumber;
  return `${cardNumber.slice(0, 4)} **** **** ${cardNumber.slice(-4)}`;
};

/**
 * Create virtual card
 */
export const createVirtualCard = async (
  request: CreateCardRequest,
  userBalance: number
): Promise<{
  success: boolean;
  card?: VirtualCard;
  error?: string;
}> => {
  try {
    // 1. Check balance
    if (userBalance < request.amount) {
      return {
        success: false,
        error: `Insufficient balance. Required: ${request.amount}, Available: ${userBalance}`
      };
    }

    // 2. Generate card details
    const brand: 'visa' | 'mastercard' = Math.random() > 0.5 ? 'visa' : 'mastercard';
    const fullCardNumber = generateCardNumber(brand);
    const cvv = generateCVV();
    
    const now = new Date();
    const expiryDate = new Date(now);
    expiryDate.setMonth(expiryDate.getMonth() + (request.expiryMonths || 12));

    // 3. Create card object
    const card: Omit<VirtualCard, 'id'> = {
      userId: request.userId,
      cardNumber: maskCardNumber(fullCardNumber),
      fullCardNumber: fullCardNumber, // Would be encrypted in production
      cvv: cvv,
      expiryMonth: (expiryDate.getMonth() + 1).toString().padStart(2, '0'),
      expiryYear: expiryDate.getFullYear().toString().slice(-2),
      cardholderName: 'PhantomPay User', // Would use real name
      brand: brand,
      type: request.type,
      status: 'active',
      balance: request.amount,
      spendLimit: request.spendLimit,
      monthlyLimit: request.monthlyLimit,
      allowedMerchants: request.allowedMerchants,
      totalSpent: 0,
      transactionCount: 0,
      createdAt: now,
      expiresAt: expiryDate
    };

    // 4. Save to Firestore
    const docRef = await addDoc(collection(db, 'virtual_cards'), card);

    // 5. Deduct from user balance
    // (Implementation would update user balance)

    console.log(`✅ Virtual card created: ${card.cardNumber}`);

    return {
      success: true,
      card: {
        id: docRef.id,
        ...card
      }
    };

  } catch (error: any) {
    console.error('Card creation error:', error);
    return {
      success: false,
      error: error.message || 'Card creation failed'
    };
  }
};

/**
 * Get user's virtual cards
 */
export const getUserVirtualCards = async (userId: string): Promise<VirtualCard[]> => {
  try {
    const q = query(
      collection(db, 'virtual_cards'),
      where('userId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as VirtualCard[];
  } catch (error) {
    console.error('Error getting cards:', error);
    return [];
  }
};

/**
 * Get card by ID
 */
export const getVirtualCard = async (cardId: string): Promise<VirtualCard | null> => {
  try {
    const cardDoc = await getDoc(doc(db, 'virtual_cards', cardId));
    
    if (!cardDoc.exists()) {
      return null;
    }

    return {
      id: cardDoc.id,
      ...cardDoc.data()
    } as VirtualCard;
  } catch (error) {
    console.error('Error getting card:', error);
    return null;
  }
};

/**
 * Freeze card
 */
export const freezeCard = async (cardId: string): Promise<boolean> => {
  try {
    await updateDoc(doc(db, 'virtual_cards', cardId), {
      status: 'frozen'
    });
    return true;
  } catch (error) {
    console.error('Error freezing card:', error);
    return false;
  }
};

/**
 * Unfreeze card
 */
export const unfreezeCard = async (cardId: string): Promise<boolean> => {
  try {
    await updateDoc(doc(db, 'virtual_cards', cardId), {
      status: 'active'
    });
    return true;
  } catch (error) {
    console.error('Error unfreezing card:', error);
    return false;
  }
};

/**
 * Cancel card
 */
export const cancelCard = async (cardId: string): Promise<boolean> => {
  try {
    const card = await getVirtualCard(cardId);
    if (!card) return false;

    await updateDoc(doc(db, 'virtual_cards', cardId), {
      status: 'cancelled'
    });

    // Refund remaining balance to user wallet
    if (card.balance > 0) {
      // Implementation would credit user wallet
      console.log(`Refunding ${card.balance} to user wallet`);
    }

    return true;
  } catch (error) {
    console.error('Error cancelling card:', error);
    return false;
  }
};

/**
 * Fund card
 */
export const fundCard = async (
  cardId: string,
  amount: number,
  userBalance: number
): Promise<{
  success: boolean;
  newBalance?: number;
  error?: string;
}> => {
  try {
    // Check user balance
    if (userBalance < amount) {
      return {
        success: false,
        error: 'Insufficient wallet balance'
      };
    }

    const card = await getVirtualCard(cardId);
    if (!card) {
      return { success: false, error: 'Card not found' };
    }

    if (card.status !== 'active') {
      return { success: false, error: 'Card is not active' };
    }

    // Update card balance
    const newBalance = card.balance + amount;
    await updateDoc(doc(db, 'virtual_cards', cardId), {
      balance: newBalance
    });

    // Deduct from user wallet
    // (Implementation would update user balance)

    return {
      success: true,
      newBalance: newBalance
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Funding failed'
    };
  }
};

/**
 * Process card transaction (webhook from card processor)
 */
export const processCardTransaction = async (
  cardId: string,
  transaction: {
    merchant: string;
    amount: number;
    currency: string;
    location?: string;
  }
): Promise<{
  approved: boolean;
  reason?: string;
}> => {
  try {
    const card = await getVirtualCard(cardId);
    
    if (!card) {
      return { approved: false, reason: 'Card not found' };
    }

    // Check card status
    if (card.status !== 'active') {
      return { approved: false, reason: 'Card is not active' };
    }

    // Check expiry
    if (new Date() > card.expiresAt) {
      return { approved: false, reason: 'Card expired' };
    }

    // Check balance
    if (card.balance < transaction.amount) {
      return { approved: false, reason: 'Insufficient card balance' };
    }

    // Check spend limit
    if (card.spendLimit && transaction.amount > card.spendLimit) {
      return { approved: false, reason: 'Transaction exceeds spend limit' };
    }

    // Check monthly limit
    if (card.monthlyLimit) {
      // Check if total spent this month + this transaction > monthly limit
      // (Implementation would check transactions from current month)
    }

    // Check allowed merchants
    if (card.allowedMerchants && card.allowedMerchants.length > 0) {
      const merchantAllowed = card.allowedMerchants.some(m => 
        transaction.merchant.toLowerCase().includes(m.toLowerCase())
      );
      
      if (!merchantAllowed) {
        return { approved: false, reason: 'Merchant not allowed' };
      }
    }

    // Approve and process
    const newBalance = card.balance - transaction.amount;
    await updateDoc(doc(db, 'virtual_cards', cardId), {
      balance: newBalance,
      totalSpent: card.totalSpent + transaction.amount,
      transactionCount: card.transactionCount + 1,
      lastUsed: new Date()
    });

    // Record transaction
    await addDoc(collection(db, 'card_transactions'), {
      cardId: cardId,
      userId: card.userId,
      merchant: transaction.merchant,
      amount: transaction.amount,
      currency: transaction.currency,
      status: 'completed',
      timestamp: new Date(),
      location: transaction.location
    });

    // Cancel single-use cards after first transaction
    if (card.type === 'single-use') {
      await updateDoc(doc(db, 'virtual_cards', cardId), {
        status: 'cancelled'
      });
    }

    return { approved: true };

  } catch (error: any) {
    console.error('Transaction processing error:', error);
    return { approved: false, reason: 'Processing error' };
  }
};

/**
 * Get card transactions
 */
export const getCardTransactions = async (cardId: string): Promise<CardTransaction[]> => {
  try {
    const q = query(
      collection(db, 'card_transactions'),
      where('cardId', '==', cardId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as CardTransaction[];
  } catch (error) {
    console.error('Error getting transactions:', error);
    return [];
  }
};

/**
 * Get card spending analytics
 */
export const getCardAnalytics = async (userId: string): Promise<{
  totalCards: number;
  activeCards: number;
  totalSpent: number;
  avgTransactionAmount: number;
  topMerchants: Array<{ merchant: string; amount: number; count: number }>;
}> => {
  const cards = await getUserVirtualCards(userId);
  
  const totalCards = cards.length;
  const activeCards = cards.filter(c => c.status === 'active').length;
  const totalSpent = cards.reduce((sum, c) => sum + c.totalSpent, 0);
  const totalTransactions = cards.reduce((sum, c) => sum + c.transactionCount, 0);
  const avgTransactionAmount = totalTransactions > 0 ? totalSpent / totalTransactions : 0;

  return {
    totalCards,
    activeCards,
    totalSpent,
    avgTransactionAmount,
    topMerchants: [] // Would aggregate from transactions
  };
};

/**
 * Generate card for subscription
 */
export const createSubscriptionCard = async (
  userId: string,
  subscriptionName: string,
  monthlyAmount: number,
  userBalance: number
): Promise<{
  success: boolean;
  card?: VirtualCard;
  error?: string;
}> => {
  return createVirtualCard({
    userId,
    type: 'subscription',
    amount: monthlyAmount,
    label: subscriptionName,
    monthlyLimit: monthlyAmount,
    expiryMonths: 12
  }, userBalance);
};
