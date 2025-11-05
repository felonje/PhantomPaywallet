/**
 * Merchant Marketplace
 * Discover and transact with verified businesses
 */

import { collection, query, where, getDocs, doc, getDoc, addDoc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getUserByBusinessId } from './businessHelpers';

export type MerchantCategory = 
  | 'retail' 
  | 'food' 
  | 'services' 
  | 'entertainment'
  | 'health' 
  | 'education'
  | 'transport'
  | 'technology'
  | 'fashion'
  | 'other';

export interface Merchant {
  id: string;
  businessId: string;
  businessName: string;
  category: MerchantCategory;
  description: string;
  logo?: string;
  coverImage?: string;
  rating: number;
  reviewCount: number;
  verified: boolean;
  location?: {
    address: string;
    city: string;
    coordinates?: { lat: number; lng: number };
  };
  contact?: {
    phone?: string;
    email?: string;
    website?: string;
    social?: {
      facebook?: string;
      twitter?: string;
      instagram?: string;
    };
  };
  offerings: MerchantOffering[];
  acceptsPhantomPay: boolean;
  qrCodeAvailable: boolean;
  paymentLinkAvailable: boolean;
  featured: boolean;
  totalTransactions: number;
  totalRevenue: number;
  joinedAt: Date;
}

export interface MerchantOffering {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  image?: string;
  category: string;
  available: boolean;
  discount?: {
    percentage: number;
    validUntil: Date;
  };
}

export interface MerchantReview {
  id: string;
  merchantId: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  comment: string;
  transactionId?: string;
  timestamp: Date;
  helpful: number;
}

export interface MarketplaceFilter {
  category?: MerchantCategory;
  verified?: boolean;
  minRating?: number;
  location?: string;
  searchTerm?: string;
  featured?: boolean;
}

/**
 * Get merchants from marketplace
 */
export const getMerchants = async (
  filter?: MarketplaceFilter,
  limit: number = 20
): Promise<Merchant[]> => {
  try {
    let q = query(collection(db, 'merchants'));

    // Apply filters
    if (filter?.category) {
      q = query(q, where('category', '==', filter.category));
    }

    if (filter?.verified !== undefined) {
      q = query(q, where('verified', '==', filter.verified));
    }

    if (filter?.featured) {
      q = query(q, where('featured', '==', true));
    }

    const querySnapshot = await getDocs(q);
    let merchants = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as Merchant[];

    // Client-side filtering
    if (filter?.minRating) {
      merchants = merchants.filter(m => m.rating >= filter.minRating!);
    }

    if (filter?.searchTerm) {
      const searchLower = filter.searchTerm.toLowerCase();
      merchants = merchants.filter(m => 
        m.businessName.toLowerCase().includes(searchLower) ||
        m.description.toLowerCase().includes(searchLower)
      );
    }

    if (filter?.location) {
      merchants = merchants.filter(m => 
        m.location?.city.toLowerCase() === filter.location?.toLowerCase()
      );
    }

    return merchants.slice(0, limit);
  } catch (error) {
    console.error('Error getting merchants:', error);
    return [];
  }
};

/**
 * Get merchant by ID
 */
export const getMerchant = async (merchantId: string): Promise<Merchant | null> => {
  try {
    const merchantDoc = await getDoc(doc(db, 'merchants', merchantId));
    
    if (!merchantDoc.exists()) {
      return null;
    }

    return {
      id: merchantDoc.id,
      ...merchantDoc.data()
    } as Merchant;
  } catch (error) {
    console.error('Error getting merchant:', error);
    return null;
  }
};

/**
 * Get merchant by business ID
 */
export const getMerchantByBusinessId = async (businessId: string): Promise<Merchant | null> => {
  try {
    const q = query(
      collection(db, 'merchants'),
      where('businessId', '==', businessId)
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return null;
    }

    const doc = querySnapshot.docs[0];
    return {
      id: doc.id,
      ...doc.data()
    } as Merchant;
  } catch (error) {
    console.error('Error getting merchant:', error);
    return null;
  }
};

/**
 * Get featured merchants
 */
export const getFeaturedMerchants = async (limit: number = 10): Promise<Merchant[]> => {
  return getMerchants({ featured: true }, limit);
};

/**
 * Get merchants by category
 */
export const getMerchantsByCategory = async (
  category: MerchantCategory,
  limit: number = 20
): Promise<Merchant[]> => {
  return getMerchants({ category }, limit);
};

/**
 * Get top-rated merchants
 */
export const getTopRatedMerchants = async (limit: number = 10): Promise<Merchant[]> => {
  const merchants = await getMerchants({ minRating: 4 }, 100);
  return merchants
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit);
};

/**
 * Get nearby merchants
 */
export const getNearbyMerchants = async (
  userLocation: { lat: number; lng: number },
  radiusKm: number = 10
): Promise<Merchant[]> => {
  // Implementation would use geolocation queries
  // For now, return all merchants
  return getMerchants({}, 20);
};

/**
 * Search merchants
 */
export const searchMerchants = async (searchTerm: string): Promise<Merchant[]> => {
  return getMerchants({ searchTerm }, 50);
};

/**
 * Get merchant reviews
 */
export const getMerchantReviews = async (merchantId: string): Promise<MerchantReview[]> => {
  try {
    const q = query(
      collection(db, 'merchant_reviews'),
      where('merchantId', '==', merchantId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as MerchantReview[];
  } catch (error) {
    console.error('Error getting reviews:', error);
    return [];
  }
};

/**
 * Add merchant review
 */
export const addMerchantReview = async (
  merchantId: string,
  userId: string,
  userName: string,
  rating: number,
  comment: string,
  transactionId?: string
): Promise<{
  success: boolean;
  reviewId?: string;
  error?: string;
}> => {
  try {
    if (rating < 1 || rating > 5) {
      return { success: false, error: 'Rating must be between 1 and 5' };
    }

    // Check if user already reviewed
    const existingReviews = await getMerchantReviews(merchantId);
    const alreadyReviewed = existingReviews.some(r => r.userId === userId);

    if (alreadyReviewed) {
      return { success: false, error: 'You have already reviewed this merchant' };
    }

    // Add review
    const review: Omit<MerchantReview, 'id'> = {
      merchantId,
      userId,
      userName,
      rating,
      comment,
      transactionId,
      timestamp: new Date(),
      helpful: 0
    };

    const docRef = await addDoc(collection(db, 'merchant_reviews'), review);

    // Update merchant rating
    await updateMerchantRating(merchantId);

    return {
      success: true,
      reviewId: docRef.id
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to add review'
    };
  }
};

/**
 * Update merchant rating
 */
const updateMerchantRating = async (merchantId: string): Promise<void> => {
  try {
    const reviews = await getMerchantReviews(merchantId);
    
    if (reviews.length === 0) return;

    const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
    const avgRating = totalRating / reviews.length;

    await updateDoc(doc(db, 'merchants', merchantId), {
      rating: Math.round(avgRating * 10) / 10, // Round to 1 decimal
      reviewCount: reviews.length
    });

  } catch (error) {
    console.error('Error updating merchant rating:', error);
  }
};

/**
 * Mark review as helpful
 */
export const markReviewHelpful = async (reviewId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'merchant_reviews', reviewId), {
      helpful: increment(1)
    });
  } catch (error) {
    console.error('Error marking review helpful:', error);
  }
};

/**
 * Get merchant offerings
 */
export const getMerchantOfferings = async (merchantId: string): Promise<MerchantOffering[]> => {
  try {
    const merchant = await getMerchant(merchantId);
    return merchant?.offerings || [];
  } catch (error) {
    console.error('Error getting offerings:', error);
    return [];
  }
};

/**
 * Get deals and discounts
 */
export const getMerchantDeals = async (): Promise<Array<{
  merchant: Merchant;
  offering: MerchantOffering;
}>> => {
  try {
    const merchants = await getMerchants({}, 100);
    const deals: Array<{ merchant: Merchant; offering: MerchantOffering }> = [];

    for (const merchant of merchants) {
      const discountedOfferings = merchant.offerings.filter(o => o.discount);
      
      for (const offering of discountedOfferings) {
        if (offering.discount && new Date(offering.discount.validUntil) > new Date()) {
          deals.push({ merchant, offering });
        }
      }
    }

    return deals.sort((a, b) => 
      (b.offering.discount?.percentage || 0) - (a.offering.discount?.percentage || 0)
    );

  } catch (error) {
    console.error('Error getting deals:', error);
    return [];
  }
};

/**
 * Record marketplace transaction
 */
export const recordMarketplaceTransaction = async (
  merchantId: string,
  amount: number,
  transactionId: string
): Promise<void> => {
  try {
    await updateDoc(doc(db, 'merchants', merchantId), {
      totalTransactions: increment(1),
      totalRevenue: increment(amount)
    });
  } catch (error) {
    console.error('Error recording transaction:', error);
  }
};

/**
 * Get marketplace categories with counts
 */
export const getMarketplaceCategories = async (): Promise<Array<{
  category: MerchantCategory;
  count: number;
  icon: string;
}>> => {
  const categories: Array<{ category: MerchantCategory; count: number; icon: string }> = [
    { category: 'retail', count: 0, icon: '🛍️' },
    { category: 'food', count: 0, icon: '🍔' },
    { category: 'services', count: 0, icon: '🔧' },
    { category: 'entertainment', count: 0, icon: '🎬' },
    { category: 'health', count: 0, icon: '⚕️' },
    { category: 'education', count: 0, icon: '📚' },
    { category: 'transport', count: 0, icon: '🚗' },
    { category: 'technology', count: 0, icon: '💻' },
    { category: 'fashion', count: 0, icon: '👗' },
    { category: 'other', count: 0, icon: '📦' }
  ];

  // Count merchants per category
  for (const cat of categories) {
    const merchants = await getMerchantsByCategory(cat.category, 1000);
    cat.count = merchants.length;
  }

  return categories.filter(c => c.count > 0);
};

/**
 * Get recommended merchants for user
 */
export const getRecommendedMerchants = async (userId: string): Promise<Merchant[]> => {
  // Implementation would use ML/collaborative filtering
  // For now, return top-rated merchants
  return getTopRatedMerchants(10);
};

/**
 * Register business as merchant
 */
export const registerMerchant = async (
  businessId: string,
  merchantData: Partial<Merchant>
): Promise<{
  success: boolean;
  merchantId?: string;
  error?: string;
}> => {
  try {
    // Check if already registered
    const existing = await getMerchantByBusinessId(businessId);
    if (existing) {
      return { success: false, error: 'Business already registered as merchant' };
    }

    // Get business details
    const business = await getUserByBusinessId(businessId);
    if (!business) {
      return { success: false, error: 'Business not found' };
    }

    const merchant: Omit<Merchant, 'id'> = {
      businessId,
      businessName: business.businessProfile?.businessName || '',
      category: merchantData.category || 'other',
      description: merchantData.description || '',
      logo: merchantData.logo,
      coverImage: merchantData.coverImage,
      rating: 0,
      reviewCount: 0,
      verified: business.businessProfile?.verified || false,
      location: merchantData.location,
      contact: merchantData.contact,
      offerings: merchantData.offerings || [],
      acceptsPhantomPay: true,
      qrCodeAvailable: true,
      paymentLinkAvailable: true,
      featured: false,
      totalTransactions: 0,
      totalRevenue: 0,
      joinedAt: new Date()
    };

    const docRef = await addDoc(collection(db, 'merchants'), merchant);

    console.log(`✅ Merchant registered: ${merchant.businessName}`);

    return {
      success: true,
      merchantId: docRef.id
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Registration failed'
    };
  }
};
