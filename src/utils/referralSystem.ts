/**
 * Referral and Rewards System
 * Earn rewards by referring friends and completing actions
 */

import { addDoc, collection, doc, updateDoc, getDoc, query, where, getDocs, increment } from 'firebase/firestore';
import { db } from '../config/firebase';
import { updateUserDocument } from './firestoreHelpers';

export interface ReferralCode {
  code: string;
  userId: string;
  userName: string;
  createdAt: Date;
  usedCount: number;
  maxUses?: number;
  expiresAt?: Date;
}

export interface Referral {
  id: string;
  referrerId: string;
  referrerName: string;
  referredUserId: string;
  referredUserName: string;
  referralCode: string;
  signupDate: Date;
  rewardStatus: 'pending' | 'earned' | 'paid';
  rewardAmount: number;
  firstTransactionDate?: Date;
  metadata?: Record<string, any>;
}

export interface RewardAction {
  id: string;
  type: 'signup' | 'first_deposit' | 'first_transaction' | 'savings_created' | 'loan_taken' | 'referral' | 'premium_upgrade' | 'custom';
  name: string;
  description: string;
  points: number;
  cashReward?: number;
  icon: string;
  repeatable: boolean;
  maxCompletions?: number;
}

export interface UserReward {
  id: string;
  userId: string;
  actionId: string;
  actionType: string;
  points: number;
  cashReward?: number;
  completedAt: Date;
  claimed: boolean;
  claimedAt?: Date;
}

export interface RewardsSummary {
  totalPoints: number;
  totalCashEarned: number;
  totalCashClaimed: number;
  pendingCash: number;
  referralCount: number;
  completedActions: number;
}

/**
 * Reward actions catalog
 */
export const REWARD_ACTIONS: RewardAction[] = [
  {
    id: 'signup_complete',
    type: 'signup',
    name: 'Complete Signup',
    description: 'Create your PhantomPay account',
    points: 100,
    cashReward: 50,
    icon: '🎉',
    repeatable: false
  },
  {
    id: 'first_deposit',
    type: 'first_deposit',
    name: 'First Deposit',
    description: 'Make your first deposit of KES 500+',
    points: 200,
    cashReward: 100,
    icon: '💰',
    repeatable: false
  },
  {
    id: 'first_transaction',
    type: 'first_transaction',
    name: 'First Transaction',
    description: 'Send your first payment',
    points: 150,
    cashReward: 0,
    icon: '📤',
    repeatable: false
  },
  {
    id: 'savings_created',
    type: 'savings_created',
    name: 'Start Saving',
    description: 'Create your first savings plan',
    points: 300,
    cashReward: 50,
    icon: '🏦',
    repeatable: false
  },
  {
    id: 'premium_upgrade',
    type: 'premium_upgrade',
    name: 'Upgrade to Premium',
    description: 'Upgrade to Plus or VIP tier',
    points: 500,
    cashReward: 200,
    icon: '👑',
    repeatable: false
  },
  {
    id: 'referral_success',
    type: 'referral',
    name: 'Refer a Friend',
    description: 'Refer friends and earn when they make their first deposit',
    points: 500,
    cashReward: 200,
    icon: '🎁',
    repeatable: true,
    maxCompletions: 50
  }
];

/**
 * Generate unique referral code
 */
export const generateReferralCode = (userId: string, userName: string): string => {
  const namePart = userName.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
  const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${namePart}${randomPart}`;
};

/**
 * Create referral code for user
 */
export const createReferralCode = async (
  userId: string,
  userName: string
): Promise<{
  success: boolean;
  code?: string;
  error?: string;
}> => {
  try {
    // Check if user already has a code
    const existing = await getUserReferralCode(userId);
    if (existing) {
      return { success: true, code: existing.code };
    }

    let code = generateReferralCode(userId, userName);
    let attempts = 0;
    const maxAttempts = 10;

    // Ensure uniqueness
    while (attempts < maxAttempts) {
      const codeExists = await checkReferralCodeExists(code);
      if (!codeExists) break;
      
      code = generateReferralCode(userId, userName + Math.random());
      attempts++;
    }

    if (attempts >= maxAttempts) {
      return { success: false, error: 'Failed to generate unique code' };
    }

    // Save referral code
    const referralCode: Omit<ReferralCode, 'id'> = {
      code,
      userId,
      userName,
      createdAt: new Date(),
      usedCount: 0
    };

    await addDoc(collection(db, 'referral_codes'), referralCode);

    return { success: true, code };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to create referral code'
    };
  }
};

/**
 * Check if referral code exists
 */
const checkReferralCodeExists = async (code: string): Promise<boolean> => {
  try {
    const q = query(
      collection(db, 'referral_codes'),
      where('code', '==', code)
    );

    const querySnapshot = await getDocs(q);
    return !querySnapshot.empty;
  } catch (error) {
    return false;
  }
};

/**
 * Get user's referral code
 */
export const getUserReferralCode = async (userId: string): Promise<ReferralCode | null> => {
  try {
    const q = query(
      collection(db, 'referral_codes'),
      where('userId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return null;
    }

    const doc = querySnapshot.docs[0];
    return doc.data() as ReferralCode;
  } catch (error) {
    console.error('Error getting referral code:', error);
    return null;
  }
};

/**
 * Validate and apply referral code
 */
export const applyReferralCode = async (
  referralCode: string,
  newUserId: string,
  newUserName: string
): Promise<{
  success: boolean;
  referrerId?: string;
  error?: string;
}> => {
  try {
    // Find referral code
    const q = query(
      collection(db, 'referral_codes'),
      where('code', '==', referralCode.toUpperCase())
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return { success: false, error: 'Invalid referral code' };
    }

    const codeDoc = querySnapshot.docs[0];
    const code = codeDoc.data() as ReferralCode;

    // Check if code is still valid
    if (code.expiresAt && new Date() > code.expiresAt) {
      return { success: false, error: 'Referral code expired' };
    }

    if (code.maxUses && code.usedCount >= code.maxUses) {
      return { success: false, error: 'Referral code limit reached' };
    }

    // Can't refer yourself
    if (code.userId === newUserId) {
      return { success: false, error: 'Cannot use your own referral code' };
    }

    // Create referral record
    const referral: Omit<Referral, 'id'> = {
      referrerId: code.userId,
      referrerName: code.userName,
      referredUserId: newUserId,
      referredUserName: newUserName,
      referralCode: code.code,
      signupDate: new Date(),
      rewardStatus: 'pending',
      rewardAmount: 200 // KES 200 per successful referral
    };

    await addDoc(collection(db, 'referrals'), referral);

    // Update code usage
    await updateDoc(codeDoc.ref, {
      usedCount: increment(1)
    });

    // Award signup bonus to new user
    await awardReward(newUserId, 'signup_complete');

    console.log(`✅ Referral applied: ${code.code} by ${newUserName}`);

    return {
      success: true,
      referrerId: code.userId
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to apply referral code'
    };
  }
};

/**
 * Award reward to user
 */
export const awardReward = async (
  userId: string,
  actionId: string
): Promise<{
  success: boolean;
  points?: number;
  cashReward?: number;
  error?: string;
}> => {
  try {
    const action = REWARD_ACTIONS.find(a => a.id === actionId);
    if (!action) {
      return { success: false, error: 'Action not found' };
    }

    // Check if already completed
    if (!action.repeatable) {
      const existing = await getUserRewardByAction(userId, actionId);
      if (existing) {
        return { success: false, error: 'Reward already claimed' };
      }
    }

    // Check max completions
    if (action.maxCompletions) {
      const completions = await getUserActionCompletionCount(userId, actionId);
      if (completions >= action.maxCompletions) {
        return { success: false, error: 'Maximum completions reached' };
      }
    }

    // Create reward record
    const reward: Omit<UserReward, 'id'> = {
      userId,
      actionId,
      actionType: action.type,
      points: action.points,
      cashReward: action.cashReward,
      completedAt: new Date(),
      claimed: false
    };

    await addDoc(collection(db, 'user_rewards'), reward);

    // Update user points
    await updateUserDocument(userId, {
      rewardPoints: increment(action.points)
    });

    console.log(`✅ Reward awarded: ${action.name} to user ${userId}`);

    return {
      success: true,
      points: action.points,
      cashReward: action.cashReward
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to award reward'
    };
  }
};

/**
 * Get user reward by action
 */
const getUserRewardByAction = async (userId: string, actionId: string): Promise<UserReward | null> => {
  try {
    const q = query(
      collection(db, 'user_rewards'),
      where('userId', '==', userId),
      where('actionId', '==', actionId)
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return null;
    }

    return {
      id: querySnapshot.docs[0].id,
      ...querySnapshot.docs[0].data()
    } as UserReward;
  } catch (error) {
    return null;
  }
};

/**
 * Get action completion count
 */
const getUserActionCompletionCount = async (userId: string, actionId: string): Promise<number> => {
  try {
    const q = query(
      collection(db, 'user_rewards'),
      where('userId', '==', userId),
      where('actionId', '==', actionId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.size;
  } catch (error) {
    return 0;
  }
};

/**
 * Claim cash reward
 */
export const claimCashReward = async (
  userId: string,
  rewardId: string
): Promise<{
  success: boolean;
  amount?: number;
  error?: string;
}> => {
  try {
    const rewardDoc = await getDoc(doc(db, 'user_rewards', rewardId));
    
    if (!rewardDoc.exists()) {
      return { success: false, error: 'Reward not found' };
    }

    const reward = rewardDoc.data() as UserReward;

    if (reward.userId !== userId) {
      return { success: false, error: 'Unauthorized' };
    }

    if (reward.claimed) {
      return { success: false, error: 'Already claimed' };
    }

    if (!reward.cashReward || reward.cashReward <= 0) {
      return { success: false, error: 'No cash reward available' };
    }

    // Mark as claimed
    await updateDoc(rewardDoc.ref, {
      claimed: true,
      claimedAt: new Date()
    });

    // Add to user balance
    // (Implementation would update user wallet balance)

    return {
      success: true,
      amount: reward.cashReward
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to claim reward'
    };
  }
};

/**
 * Get user rewards summary
 */
export const getUserRewardsSummary = async (userId: string): Promise<RewardsSummary> => {
  try {
    // Get all user rewards
    const q = query(
      collection(db, 'user_rewards'),
      where('userId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    const rewards = querySnapshot.docs.map(doc => doc.data() as UserReward);

    const totalPoints = rewards.reduce((sum, r) => sum + r.points, 0);
    const totalCashEarned = rewards.reduce((sum, r) => sum + (r.cashReward || 0), 0);
    const totalCashClaimed = rewards.filter(r => r.claimed).reduce((sum, r) => sum + (r.cashReward || 0), 0);
    const pendingCash = totalCashEarned - totalCashClaimed;

    // Get referral count
    const referralsQuery = query(
      collection(db, 'referrals'),
      where('referrerId', '==', userId)
    );
    const referralsSnapshot = await getDocs(referralsQuery);
    const referralCount = referralsSnapshot.size;

    return {
      totalPoints,
      totalCashEarned,
      totalCashClaimed,
      pendingCash,
      referralCount,
      completedActions: rewards.length
    };

  } catch (error) {
    console.error('Error getting rewards summary:', error);
    return {
      totalPoints: 0,
      totalCashEarned: 0,
      totalCashClaimed: 0,
      pendingCash: 0,
      referralCount: 0,
      completedActions: 0
    };
  }
};

/**
 * Get user referrals
 */
export const getUserReferrals = async (userId: string): Promise<Referral[]> => {
  try {
    const q = query(
      collection(db, 'referrals'),
      where('referrerId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as Referral[];
  } catch (error) {
    console.error('Error getting referrals:', error);
    return [];
  }
};

/**
 * Complete referral (when referred user makes first deposit)
 */
export const completeReferral = async (referredUserId: string): Promise<void> => {
  try {
    // Find pending referral
    const q = query(
      collection(db, 'referrals'),
      where('referredUserId', '==', referredUserId),
      where('rewardStatus', '==', 'pending')
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) return;

    const referralDoc = querySnapshot.docs[0];
    const referral = referralDoc.data() as Referral;

    // Mark as earned
    await updateDoc(referralDoc.ref, {
      rewardStatus: 'earned',
      firstTransactionDate: new Date()
    });

    // Award referrer
    await awardReward(referral.referrerId, 'referral_success');

    console.log(`✅ Referral completed for ${referral.referrerName}`);

  } catch (error) {
    console.error('Error completing referral:', error);
  }
};
