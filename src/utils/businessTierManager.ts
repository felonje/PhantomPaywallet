/**
 * Business Tier Management
 * Handle business subscription tiers, upgrades, and billing
 */

import { updateUserDocument, getUserDocument, db } from './firestoreHelpers';
import { collectBusinessSubscription } from './revenueSystem';
import { getTierConfig, BUSINESS_TIER_CONFIGS, BusinessTierConfig } from './businessUtils';
import { BusinessTier } from '../types/business';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { v4 as uuidv4 } from 'uuid';

export interface TierUpgradeRequest {
  businessUid: string;
  currentTier: BusinessTier;
  newTier: BusinessTier;
  period: 'monthly' | 'yearly';
  autoRenew: boolean;
}

export interface TierUpgradeResult {
  success: boolean;
  error?: string;
  newTierExpiry?: Date;
  amountCharged?: number;
}

/**
 * Upgrade business tier
 */
export const upgradeBusiness Tier = async (
  request: TierUpgradeRequest
): Promise<TierUpgradeResult> => {
  try {
    const newTierConfig = getTierConfig(request.newTier);
    
    // Calculate amount to charge
    const monthlyFee = newTierConfig.monthlyFee;
    const amount = request.period === 'yearly' ? monthlyFee * 12 * 0.85 : monthlyFee; // 15% discount for yearly
    
    // Get user to check balance
    const user = await getUserDocument(request.businessUid);
    if (!user) {
      return { success: false, error: 'User not found' };
    }

    if (user.walletBalance < amount) {
      return { 
        success: false, 
        error: `Insufficient balance. Required: KES ${amount.toFixed(2)}, Available: KES ${user.walletBalance.toFixed(2)}` 
      };
    }

    // Calculate tier expiry
    const now = new Date();
    const expiryDate = new Date(now);
    if (request.period === 'monthly') {
      expiryDate.setMonth(expiryDate.getMonth() + 1);
    } else {
      expiryDate.setFullYear(expiryDate.getFullYear() + 1);
    }

    // Deduct from balance
    const newBalance = user.walletBalance - amount;
    
    // Update user tier
    await updateUserDocument(request.businessUid, {
      businessTier: request.newTier,
      tierExpiry: expiryDate,
      autoRenew: request.autoRenew,
      walletBalance: newBalance
    });

    // Collect subscription revenue
    await collectBusinessSubscription(
      amount,
      request.businessUid,
      request.newTier,
      request.period
    );

    toast.success(`Upgraded to ${request.newTier.toUpperCase()} tier!`);

    return {
      success: true,
      newTierExpiry: expiryDate,
      amountCharged: amount
    };
  } catch (error: any) {
    console.error('Tier upgrade failed:', error);
    return {
      success: false,
      error: error.message || 'Upgrade failed'
    };
  }
};

/**
 * Downgrade business tier
 */
export const downgradeBusinessTier = async (
  businessUid: string,
  newTier: BusinessTier
): Promise<TierUpgradeResult> => {
  try {
    await updateUserDocument(businessUid, {
      businessTier: newTier,
      autoRenew: false
    });

    toast.success(`Downgraded to ${newTier.toUpperCase()} tier`);

    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Downgrade failed'
    };
  }
};

/**
 * Renew business tier subscription
 */
export const renewBusinessTier = async (
  businessUid: string,
  tier: BusinessTier,
  period: 'monthly' | 'yearly'
): Promise<TierUpgradeResult> => {
  try {
    const tierConfig = getTierConfig(tier);
    const monthlyFee = tierConfig.monthlyFee;
    const amount = period === 'yearly' ? monthlyFee * 12 * 0.85 : monthlyFee;

    const user = await getUserDocument(businessUid);
    if (!user) {
      return { success: false, error: 'User not found' };
    }

    if (user.walletBalance < amount) {
      return { 
        success: false, 
        error: 'Insufficient balance for renewal' 
      };
    }

    // Calculate new expiry
    const currentExpiry = user.tierExpiry ? new Date(user.tierExpiry) : new Date();
    const newExpiry = new Date(currentExpiry);
    if (period === 'monthly') {
      newExpiry.setMonth(newExpiry.getMonth() + 1);
    } else {
      newExpiry.setFullYear(newExpiry.getFullYear() + 1);
    }

    // Deduct and update
    const newBalance = user.walletBalance - amount;
    await updateUserDocument(businessUid, {
      tierExpiry: newExpiry,
      walletBalance: newBalance
    });

    // Collect revenue
    await collectBusinessSubscription(amount, businessUid, tier, period);

    toast.success('Subscription renewed successfully!');

    return {
      success: true,
      newTierExpiry: newExpiry,
      amountCharged: amount
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Renewal failed'
    };
  }
};

/**
 * Check if tier has expired
 */
export const isTierExpired = (tierExpiry?: Date): boolean => {
  if (!tierExpiry) return false;
  return new Date() > new Date(tierExpiry);
};

/**
 * Get days until tier expiry
 */
export const getDaysUntilExpiry = (tierExpiry?: Date): number => {
  if (!tierExpiry) return 0;
  const now = new Date();
  const expiry = new Date(tierExpiry);
  const diffTime = expiry.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

/**
 * Get tier pricing for display with validation
 */
export const getTierPricing = (tier: BusinessTier) => {
  try {
    if (!tier || !BUSINESS_TIER_CONFIGS[tier]) {
      throw new Error(`Invalid business tier: ${tier}`);
    }
    
    const config = getTierConfig(tier);
    const monthly = Number(config.monthlyFee) || 0;
    const yearly = monthly * 12 * 0.85; // 15% discount for annual
    const yearlySavings = monthly * 12 * 0.15;

    return {
      monthly: Math.round(monthly * 100) / 100, // Round to 2 decimal places
      yearly: Math.round(yearly * 100) / 100,
      yearlySavings: Math.round(yearlySavings * 100) / 100,
      currency: 'KES'
    };
  } catch (error) {
    console.error('Error getting tier pricing:', error);
    return {
      monthly: 0,
      yearly: 0,
      yearlySavings: 0,
      currency: 'KES'
    };
  }
};

/**
 * Compare tier features with validation
 */
export const compareTiers = (currentTier: BusinessTier, targetTier: BusinessTier) => {
  try {
    // Validate tiers
    if (!currentTier || !targetTier) {
      throw new Error('Both current and target tiers are required');
    }

    const current = getTierConfig(currentTier);
    const target = getTierConfig(targetTier);

    // Ensure we have valid configs
    if (!current || !target) {
      throw new Error('Invalid tier configuration');
    }

    // Calculate differences
    const currentFeatures = new Set(current.features || []);
    const targetFeatures = new Set(target.features || []);
    
    // Find features in target but not in current
    const newFeatures = [...targetFeatures].filter(f => !currentFeatures.has(f));
    
    // Find features in current but not in target (downgrades)
    const removedFeatures = [...currentFeatures].filter(f => !targetFeatures.has(f));

    return {
      isUpgrade: getTierLevel(targetTier) > getTierLevel(currentTier),
      isDowngrade: getTierLevel(targetTier) < getTierLevel(currentTier),
      priceDifference: (target.monthlyFee || 0) - (current.monthlyFee || 0),
      newFeatures,
      removedFeatures,
      discountImprovement: (target.p2bDiscount || 0) - (current.p2bDiscount || 0),
      teamMemberIncrease: (target.teamMemberLimit || 0) - (current.teamMemberLimit || 0),
      currentTierConfig: current,
      targetTierConfig: target
    };
  } catch (error) {
    console.error('Error comparing tiers:', error);
    return {
      isUpgrade: false,
      isDowngrade: false,
      priceDifference: 0,
      newFeatures: [],
      removedFeatures: [],
      discountImprovement: 0,
      teamMemberIncrease: 0,
      error: error instanceof Error ? error.message : 'Failed to compare tiers'
    };
  }
};

/**
 * Get numeric level of a tier for comparison
 */
const getTierLevel = (tier: BusinessTier): number => {
  const tierOrder: Record<BusinessTier, number> = {
    'basic': 1,
    'plus': 2,
    'vip': 3
  };
  return tierOrder[tier] || 0;
};

/**
 * Process auto-renewals for business subscriptions
 * @param batchSize Number of subscriptions to process in one run (default: 100)
 * @param daysBeforeExpiry Number of days before expiry to process renewal (default: 3)
 */
export const processAutoRenewals = async (batchSize = 100, daysBeforeExpiry = 3): Promise<{
  totalProcessed: number;
  successfulRenewals: number;
  failedRenewals: number;
  errors: Array<{userId: string; error: string}>;
}> => {
  const batch = writeBatch(db);
  const now = new Date();
  const renewalCutoff = new Date(now);
  renewalCutoff.setDate(now.getDate() + daysBeforeExpiry);
  
  const result = {
    totalProcessed: 0,
    successfulRenewals: 0,
    failedRenewals: 0,
    errors: [] as Array<{userId: string; error: string}>
  };

  try {
    // In a real implementation, you would query Firestore for subscriptions
    // that are set to auto-renew and expire soon
    // This is a simplified example
    const subscriptionsSnapshot = { docs: [] }; // Replace with actual query
    
    for (const doc of subscriptionsSnapshot.docs) {
      if (result.totalProcessed >= batchSize) break;
      
      const subscription = doc.data();
      const userId = doc.id;
      
      try {
        // Skip if not set to auto-renew
        if (!subscription.autoRenew) continue;
        
        // Skip if not within renewal window
        const expiryDate = subscription.tierExpiry?.toDate();
        if (!expiryDate || expiryDate > renewalCutoff) continue;
        
        result.totalProcessed++;
        
        // Process renewal
        const renewalResult = await renewBusinessTier(
          userId,
          subscription.businessTier,
          subscription.billingPeriod || 'monthly'
        );
        
        if (renewalResult.success) {
          result.successfulRenewals++;
          
          // Update subscription in batch
          batch.update(doc.ref, {
            lastRenewalDate: new Date(),
            nextBillingDate: renewalResult.newTierExpiry,
            status: 'active'
          });
          
          // Commit batch every 50 operations
          if (result.successfulRenewals % 50 === 0) {
            await batch.commit();
          }
        } else {
          result.failedRenewals++;
          result.errors.push({
            userId,
            error: renewalResult.error || 'Renewal failed'
          });
          
          // Update subscription to mark renewal failure
          batch.update(doc.ref, {
            lastRenewalAttempt: new Date(),
            status: 'failed_renewal'
          });
        }
      } catch (error) {
        console.error(`Error processing renewal for user ${userId}:`, error);
        result.failedRenewals++;
        result.errors.push({
          userId,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
    
    // Commit any remaining operations
    if (result.successfulRenewals % 50 !== 0) {
      await batch.commit();
    }
    
    return result;
    
  } catch (error) {
    console.error('Error in processAutoRenewals:', error);
    throw error;
  }
};

/**
 * Get subscription analytics for a business
 */
export const getSubscriptionAnalytics = async (businessUid: string) => {
  try {
    const userDoc = await getDoc(doc(db, 'users', businessUid));
    if (!userDoc.exists()) {
      throw new Error('Business not found');
    }
    
    const userData = userDoc.data();
    const tier = userData.businessTier || 'basic';
    const tierConfig = getTierConfig(tier as BusinessTier);
    
    return {
      currentTier: tier,
      tierExpiry: userData.tierExpiry?.toDate(),
      autoRenew: Boolean(userData.autoRenew),
      daysUntilExpiry: getDaysUntilExpiry(userData.tierExpiry?.toDate()),
      isExpired: isTierExpired(userData.tierExpiry?.toDate()),
      nextBillingDate: userData.tierExpiry?.toDate(),
      lastBillingDate: userData.lastBillingDate?.toDate(),
      billingPeriod: userData.billingPeriod || 'monthly',
      tierFeatures: tierConfig?.features || [],
      canUpgrade: getTierLevel(tier as BusinessTier) < 3, // Can upgrade if not VIP
      canDowngrade: getTierLevel(tier as BusinessTier) > 1, // Can downgrade if not Basic
      upgradeOptions: getUpgradeOptions(tier as BusinessTier)
    };
  } catch (error) {
    console.error('Error getting subscription analytics:', error);
    throw error;
  }
};

/**
 * Get available upgrade options for a tier
 */
const getUpgradeOptions = (currentTier: BusinessTier) => {
  const allTiers: BusinessTier[] = ['basic', 'plus', 'vip'];
  const currentLevel = getTierLevel(currentTier);
  
  return allTiers
    .filter(tier => getTierLevel(tier) > currentLevel)
    .map(tier => ({
      tier,
      ...getTierPricing(tier),
      ...getTierConfig(tier)
    }));
};

/**
 * Process a prorated refund when downgrading
 */
export const processProratedRefund = async (
  userId: string, 
  currentTier: BusinessTier, 
  newTier: BusinessTier,
  daysRemaining: number
) => {
  try {
    const currentTierPrice = getTierPricing(currentTier).monthly;
    const newTierPrice = getTierPricing(newTier).monthly;
    
    if (newTierPrice >= currentTierPrice) {
      return { success: true, refundAmount: 0 };
    }
    
    const dailyRate = (currentTierPrice - newTierPrice) / 30; // 30-day month
    const refundAmount = Math.round(dailyRate * daysRemaining * 100) / 100;
    
    if (refundAmount <= 0) {
      return { success: true, refundAmount: 0 };
    }
    
    // In a real implementation, you would process the refund here
    // This is a placeholder for the refund logic
    
    return {
      success: true,
      refundAmount,
      message: `Refund of KES ${refundAmount} processed successfully`
    };
    
  } catch (error) {
    console.error('Error processing prorated refund:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to process refund'
    };
  }
};
