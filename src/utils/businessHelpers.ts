/**
 * Business Helper Functions
 * Database queries and business account operations
 */

import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  query, 
  collection, 
  where, 
  getDocs,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { BusinessProfile, BusinessAccount } from '../types/business';
import { User } from '../types';
import { generateBusinessId } from './businessUtils';
import { generateVirtualAccountNumber, generatePhantomID } from './virtualAccount';

/**
 * Create business profile for user
 */
export const createBusinessProfile = async (
  uid: string,
  businessData: Partial<BusinessProfile>
): Promise<BusinessProfile> => {
  try {
    const businessId = generateBusinessId();
    const virtualAccountNumber = generateVirtualAccountNumber(uid, 'business');
    
    const businessProfile: BusinessProfile = {
      businessId,
      businessName: businessData.businessName || '',
      businessEmail: businessData.businessEmail || '',
      businessPhone: businessData.businessPhone || '',
      businessCategory: businessData.businessCategory || 'other',
      verified: false,
      kycStatus: 'pending',
      registrationNumber: businessData.registrationNumber,
      taxIdNumber: businessData.taxIdNumber,
      businessAddress: businessData.businessAddress,
      description: businessData.description,
      website: businessData.website,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Store business profile in user document
    await updateDoc(doc(db, 'users', uid), {
      businessProfile,
      businessId,
      virtualAccountNumber,
      updatedAt: serverTimestamp()
    });

    console.log(`✅ Business profile created: ${businessId} for ${businessProfile.businessName}`);

    return businessProfile;
  } catch (error) {
    console.error('Error creating business profile:', error);
    throw error;
  }
};

/**
 * Get user by Business ID
 */
export const getUserByBusinessId = async (businessId: string): Promise<User | null> => {
  try {
    const q = query(
      collection(db, 'users'),
      where('businessId', '==', businessId)
    );
    
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return null;
    }

    const userDoc = querySnapshot.docs[0];
    return { uid: userDoc.id, ...userDoc.data() } as User;
  } catch (error) {
    console.error('Error getting user by business ID:', error);
    return null;
  }
};

/**
 * Get business profile
 */
export const getBusinessProfile = async (uid: string): Promise<BusinessProfile | null> => {
  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    
    if (!userDoc.exists()) {
      return null;
    }

    const userData = userDoc.data();
    return userData.businessProfile || null;
  } catch (error) {
    console.error('Error getting business profile:', error);
    return null;
  }
};

/**
 * Update business profile
 */
export const updateBusinessProfile = async (
  uid: string,
  updates: Partial<BusinessProfile>
): Promise<void> => {
  try {
    await updateDoc(doc(db, 'users', uid), {
      businessProfile: updates,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error updating business profile:', error);
    throw error;
  }
};

/**
 * Search businesses by name or ID
 */
export const searchBusinesses = async (searchTerm: string): Promise<User[]> => {
  try {
    // Search by business ID
    if (searchTerm.startsWith('PH')) {
      const user = await getUserByBusinessId(searchTerm);
      return user ? [user] : [];
    }

    // Search by business name (requires Firestore composite index)
    const q = query(
      collection(db, 'users'),
      where('accountType', '==', 'business'),
      where('businessProfile.businessName', '>=', searchTerm),
      where('businessProfile.businessName', '<=', searchTerm + '\uf8ff')
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      uid: doc.id,
      ...doc.data()
    })) as User[];
  } catch (error) {
    console.error('Error searching businesses:', error);
    return [];
  }
};

/**
 * Get verified businesses (for marketplace/directory)
 */
export const getVerifiedBusinesses = async (limit: number = 50): Promise<User[]> => {
  try {
    const q = query(
      collection(db, 'users'),
      where('accountType', '==', 'business'),
      where('businessProfile.verified', '==', true)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs
      .slice(0, limit)
      .map(doc => ({
        uid: doc.id,
        ...doc.data()
      })) as User[];
  } catch (error) {
    console.error('Error getting verified businesses:', error);
    return [];
  }
};

/**
 * Verify business account (admin function)
 */
export const verifyBusiness = async (
  uid: string,
  verified: boolean,
  reason?: string
): Promise<void> => {
  try {
    await updateDoc(doc(db, 'users', uid), {
      'businessProfile.verified': verified,
      'businessProfile.kycStatus': verified ? 'verified' : 'rejected',
      'businessProfile.updatedAt': serverTimestamp()
    });

    console.log(`✅ Business ${uid} verification status: ${verified}`);
  } catch (error) {
    console.error('Error verifying business:', error);
    throw error;
  }
};

/**
 * Check if business ID is available
 */
export const isBusinessIdAvailable = async (businessId: string): Promise<boolean> => {
  try {
    const user = await getUserByBusinessId(businessId);
    return user === null;
  } catch (error) {
    console.error('Error checking business ID availability:', error);
    return false;
  }
};

/**
 * Generate unique business ID with availability check
 */
export const generateUniqueBusinessId = async (): Promise<string> => {
  let businessId = generateBusinessId();
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    const isAvailable = await isBusinessIdAvailable(businessId);
    if (isAvailable) {
      return businessId;
    }
    businessId = generateBusinessId();
    attempts++;
  }

  throw new Error('Failed to generate unique business ID');
};
