// Profile Management Utilities for Dynamic User Settings
import { db, storage } from '../config/firebase';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import toast from 'react-hot-toast';

export interface UserProfile {
  uid: string;
  personalInfo: {
    fullName: string;
    email: string;
    phoneNumber: string;
    dateOfBirth: string;
    address: string;
    idNumber: string;
    profilePicture?: string;
  };
  preferences: {
    language: string;
    currency: string;
    darkMode: boolean;
    showBalance: boolean;
    notifications: NotificationPreferences;
  };
  security: {
    twoFactorEnabled: boolean;
    biometricEnabled: boolean;
    pinEnabled: boolean;
    lastPasswordChange: Date;
  };
  withdrawalMethods: WithdrawalMethod[];
  kycStatus: KYCStatus;
}

export interface WithdrawalMethod {
  id: string;
  type: 'mobile' | 'bank' | 'card';
  name: string;
  details: Record<string, unknown>;
  isDefault: boolean;
  verified: boolean;
  createdAt: Date;
  lastUsed?: Date;
}

export interface NotificationPreferences {
  email: {
    transactions: boolean;
    promotions: boolean;
    security: boolean;
    weeklyReports: boolean;
  };
  push: {
    transactions: boolean;
    promotions: boolean;
    security: boolean;
    achievements: boolean;
  };
  sms: {
    transactions: boolean;
    security: boolean;
  };
}

export interface KYCStatus {
  status: 'pending' | 'verified' | 'rejected' | 'not_submitted';
  submittedAt?: Date;
  verifiedAt?: Date;
  documents: {
    idFront?: string;
    idBack?: string;
    selfie?: string;
    proofOfAddress?: string;
  };
  rejectionReason?: string;
}

// Profile validation functions
export const validatePersonalInfo = (info: UserProfile['personalInfo']): string[] => {
  const errors: string[] = [];

  if (!info.fullName || info.fullName.length < 2) {
    errors.push('Full name must be at least 2 characters');
  }

  if (!info.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.email)) {
    errors.push('Valid email address is required');
  }

  if (!info.phoneNumber || !/^\+?[\d\s-()]+$/.test(info.phoneNumber)) {
    errors.push('Valid phone number is required');
  }

  if (info.dateOfBirth) {
    const birthDate = new Date(info.dateOfBirth);
    const age = (Date.now() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (age < 18) {
      errors.push('Must be at least 18 years old');
    }
  }

  return errors;
};

export const validateWithdrawalMethod = (method: Omit<WithdrawalMethod, 'id' | 'createdAt' | 'lastUsed'>): string[] => {
  const errors: string[] = [];

  if (!method.name || method.name.length < 2) {
    errors.push('Method name is required');
  }

  switch (method.type) {
    case 'mobile':
      if (!method.details.phoneNumber || !/^\+?[\d\s-()]+$/.test(method.details.phoneNumber)) {
        errors.push('Valid phone number is required for mobile money');
      }
      if (!method.details.provider) {
        errors.push('Mobile money provider is required');
      }
      break;
    case 'bank':
      if (!method.details.bankName) {
        errors.push('Bank name is required');
      }
      if (!method.details.accountNumber || method.details.accountNumber.length < 5) {
        errors.push('Valid account number is required');
      }
      if (!method.details.accountHolderName) {
        errors.push('Account holder name is required');
      }
      break;
    case 'card':
      if (!method.details.cardNumber || method.details.cardNumber.length < 13) {
        errors.push('Valid card number is required');
      }
      if (!method.details.cardHolderName) {
        errors.push('Card holder name is required');
      }
      if (!method.details.expiryDate) {
        errors.push('Card expiry date is required');
      }
      break;
  }

  return errors;
};

// Profile update functions
export const updateUserProfile = async (uid: string, updates: Partial<UserProfile>): Promise<void> => {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, updates);
    toast.success('Profile updated successfully');
  } catch (error) {
    console.error('Error updating user profile:', error);
    toast.error('Failed to update profile');
    throw error;
  }
};

export const addWithdrawalMethod = async (uid: string, method: Omit<WithdrawalMethod, 'id' | 'createdAt' | 'lastUsed'>): Promise<string> => {
  try {
    const methodId = `method_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newMethod: WithdrawalMethod = {
      ...method,
      id: methodId,
      createdAt: new Date(),
    };

    const userRef = doc(db, 'users', uid);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    const withdrawalMethods = userData?.withdrawalMethods || [];
    
    await updateDoc(userRef, {
      withdrawalMethods: [...withdrawalMethods, newMethod]
    });
    
    toast.success('Withdrawal method added successfully');
    return methodId;
  } catch (error) {
    console.error('Error adding withdrawal method:', error);
    toast.error('Failed to add withdrawal method');
    throw error;
  }
};

export const removeWithdrawalMethod = async (uid: string, methodId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', uid);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    const withdrawalMethods = userData?.withdrawalMethods || [];
    
    const filteredMethods = withdrawalMethods.filter((m: WithdrawalMethod) => m.id !== methodId);
    
    await updateDoc(userRef, {
      withdrawalMethods: filteredMethods
    });
    
    toast.success('Withdrawal method removed');
  } catch (error) {
    console.error('Error removing withdrawal method:', error);
    toast.error('Failed to remove withdrawal method');
    throw error;
  }
};

export const setDefaultWithdrawalMethod = async (uid: string, methodId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', uid);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    const withdrawalMethods = userData?.withdrawalMethods || [];
    
    const updatedMethods = withdrawalMethods.map((m: WithdrawalMethod) => ({
      ...m,
      isDefault: m.id === methodId
    }));
    
    await updateDoc(userRef, {
      withdrawalMethods: updatedMethods
    });
    
    toast.success('Default withdrawal method updated');
  } catch (error) {
    console.error('Error setting default withdrawal method:', error);
    toast.error('Failed to set default method');
    throw error;
  }
};

// KYC management functions
export const submitKYCDocument = async (uid: string, documentType: keyof KYCStatus['documents'], file: File): Promise<void> => {
  try {
    // Upload file to Firebase Storage
    const storageRef = ref(storage, `kyc_documents/${uid}/${documentType}_${Date.now()}`);
    await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(storageRef);
    
    // Update user's KYC status in Firestore
    const userRef = doc(db, 'users', uid);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    const kycStatus = userData?.kycStatus || { status: 'pending', documents: {} };
    
    kycStatus.documents[documentType] = downloadURL;
    kycStatus.status = 'pending';
    kycStatus.submittedAt = new Date();
    
    await updateDoc(userRef, { kycStatus });
    
    toast.success('KYC document submitted successfully');
  } catch (error) {
    console.error('Error submitting KYC document:', error);
    toast.error('Failed to submit KYC document');
    throw error;
  }
};

export const getKYCStatus = async (uid: string): Promise<KYCStatus> => {
  try {
    const userRef = doc(db, 'users', uid);
    const userDoc = await getDoc(userRef);
    const userData = userDoc.data();
    
    return userData?.kycStatus || {
      status: 'not_submitted',
      documents: {}
    };
  } catch (error) {
    console.error('Error fetching KYC status:', error);
    return {
      status: 'not_submitted',
      documents: {}
    };
  }
};

// Notification preferences management
export const updateNotificationPreferences = async (uid: string, preferences: Partial<NotificationPreferences>): Promise<void> => {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      'preferences.notifications': preferences
    });
    toast.success('Notification preferences updated');
  } catch (error) {
    console.error('Error updating notification preferences:', error);
    toast.error('Failed to update preferences');
    throw error;
  }
};

// Security settings management
export const updateSecuritySettings = async (uid: string, security: Partial<UserProfile['security']>): Promise<void> => {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, { security });
    toast.success('Security settings updated');
  } catch (error) {
    console.error('Error updating security settings:', error);
    toast.error('Failed to update security settings');
    throw error;
  }
};

// Profile picture management
export const uploadProfilePicture = async (uid: string, file: File): Promise<string> => {
  try {
    // Upload to Firebase Storage
    const storageRef = ref(storage, `profile_pictures/${uid}_${Date.now()}`);
    await uploadBytes(storageRef, file);
    const imageUrl = await getDownloadURL(storageRef);
    
    // Update user profile with new image URL
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      'personalInfo.profilePicture': imageUrl
    });
    
    toast.success('Profile picture uploaded successfully');
    return imageUrl;
  } catch (error) {
    console.error('Error uploading profile picture:', error);
    toast.error('Failed to upload profile picture');
    throw error;
  }
};

export const deleteProfilePicture = async (uid: string, imageUrl: string): Promise<void> => {
  try {
    // Delete from Firebase Storage
    if (imageUrl) {
      const storageRef = ref(storage, imageUrl);
      await deleteObject(storageRef);
    }
    
    // Remove from user profile
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      'personalInfo.profilePicture': null
    });
    
    toast.success('Profile picture deleted');
  } catch (error) {
    console.error('Error deleting profile picture:', error);
    toast.error('Failed to delete profile picture');
    throw error;
  }
};

// Export default profile template
export const getDefaultProfile = (uid: string, email: string): UserProfile => {
  return {
    uid,
    personalInfo: {
      fullName: '',
      email,
      phoneNumber: '',
      dateOfBirth: '',
      address: '',
      idNumber: '',
    },
    preferences: {
      language: 'en',
      currency: 'KES',
      darkMode: false,
      showBalance: true,
      notifications: {
        email: {
          transactions: true,
          promotions: false,
          security: true,
          weeklyReports: true,
        },
        push: {
          transactions: true,
          promotions: false,
          security: true,
          achievements: true,
        },
        sms: {
          transactions: false,
          security: true,
        },
      },
    },
    security: {
      twoFactorEnabled: false,
      biometricEnabled: false,
      pinEnabled: false,
      lastPasswordChange: new Date(),
    },
    withdrawalMethods: [],
    kycStatus: {
      status: 'not_submitted',
      documents: {},
    },
  };
};

