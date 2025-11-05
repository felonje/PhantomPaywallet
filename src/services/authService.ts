import { 
  auth,
  db,
  googleProvider,
  storage
} from '../config/firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  sendEmailVerification,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  PhoneAuthProvider,
  signInWithEmailLink,
  sendSignInLinkToEmail,
  User
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { getDeviceFingerprint } from '../utils/deviceUtils';

export interface UserProfile {
  uid: string;
  email?: string;
  phoneNumber?: string;
  displayName?: string;
  photoURL?: string;
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  accountType: 'personal' | 'business';
  kycStatus: 'none' | 'pending' | 'verified';
  kycTier: 1 | 2 | 3;
  premiumTier: 'basic' | 'plus' | 'vip';
  deviceInfo?: any;
  metadata?: Record<string, any>;
}

class AuthService {
  private recaptchaVerifier: RecaptchaVerifier | null = null;

  /**
   * Initialize authentication service
   */
  constructor() {
    // Set up persistent auth state observer
    auth.onAuthStateChanged(async (user) => {
      if (user) {
        await this.updateUserLastLogin(user.uid);
      }
    });
  }

  /**
   * Sign up with email and password
   */
  async signUpWithEmail(
    email: string,
    password: string,
    accountType: 'personal' | 'business' = 'personal'
  ): Promise<UserProfile> {
    try {
      const deviceInfo = await getDeviceFingerprint();
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      
      // Create user profile
      const profile: UserProfile = {
        uid: user.uid,
        email: user.email || undefined,
        phoneNumber: user.phoneNumber || undefined,
        displayName: user.displayName || undefined,
        photoURL: user.photoURL || undefined,
        createdAt: Timestamp.now(),
        lastLoginAt: Timestamp.now(),
        accountType,
        kycStatus: 'none',
        kycTier: 1,
        premiumTier: 'basic',
        deviceInfo
      };

      // Save to Firestore
      await setDoc(doc(db, 'users', user.uid), profile);
      
      // Send email verification
      await sendEmailVerification(user);

      return profile;
    } catch (error: any) {
      console.error('Error in signUpWithEmail:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Sign in with email and password
   */
  async signInWithEmail(email: string, password: string): Promise<UserProfile> {
    try {
      const { user } = await signInWithEmailAndPassword(auth, email, password);
      return await this.getUserProfile(user.uid);
    } catch (error: any) {
      console.error('Error in signInWithEmail:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Sign in with Google
   */
  async signInWithGoogle(): Promise<UserProfile> {
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      
      // Check if user profile exists
      const profile = await this.getUserProfile(user.uid);
      if (!profile) {
        // Create new profile for first-time Google sign-in
        return await this.createUserProfile(user);
      }
      
      return profile;
    } catch (error: any) {
      console.error('Error in signInWithGoogle:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Sign in with phone number
   */
  async signInWithPhone(
    phoneNumber: string,
    recaptchaContainer: HTMLDivElement
  ): Promise<() => Promise<UserProfile>> {
    try {
      // Initialize RecaptchaVerifier if not exists
      if (!this.recaptchaVerifier) {
        this.recaptchaVerifier = new RecaptchaVerifier(
          auth,
          recaptchaContainer,
          {
            size: 'normal',
            callback: () => {
              console.log('Captcha resolved');
            },
            'expired-callback': () => {
              console.log('Captcha expired');
            }
          }
        );
      }

      // Start phone number verification
      const confirmationResult = await signInWithPhoneNumber(
        auth,
        phoneNumber,
        this.recaptchaVerifier
      );

      // Return function to complete sign in with OTP
      return async (otp: string) => {
        const { user } = await confirmationResult.confirm(otp);
        
        // Check if user profile exists
        const profile = await this.getUserProfile(user.uid);
        if (!profile) {
          // Create new profile for first-time phone sign-in
          return await this.createUserProfile(user);
        }
        
        return profile;
      };
    } catch (error: any) {
      console.error('Error in signInWithPhone:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Sign in with email link (passwordless)
   */
  async sendSignInLink(email: string): Promise<void> {
    try {
      const actionCodeSettings = {
        url: window.location.origin + '/auth/email-link',
        handleCodeInApp: true
      };

      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      localStorage.setItem('emailForSignIn', email);
    } catch (error: any) {
      console.error('Error in sendSignInLink:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Complete email link sign in
   */
  async completeEmailLinkSignIn(email: string, link: string): Promise<UserProfile> {
    try {
      const { user } = await signInWithEmailLink(auth, email, link);
      
      // Check if user profile exists
      const profile = await this.getUserProfile(user.uid);
      if (!profile) {
        // Create new profile for first-time email link sign-in
        return await this.createUserProfile(user);
      }
      
      return profile;
    } catch (error: any) {
      console.error('Error in completeEmailLinkSignIn:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Sign out
   */
  async signOut(): Promise<void> {
    try {
      await signOut(auth);
    } catch (error: any) {
      console.error('Error in signOut:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Reset password
   */
  async resetPassword(email: string): Promise<void> {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error: any) {
      console.error('Error in resetPassword:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(
    uid: string,
    updates: Partial<UserProfile>
  ): Promise<void> {
    try {
      const userRef = doc(db, 'users', uid);
      await updateDoc(userRef, {
        ...updates,
        updatedAt: Timestamp.now()
      });

      // Update Firebase Auth profile if display name or photo changed
      if (auth.currentUser) {
        const authUpdates: {
          displayName?: string;
          photoURL?: string;
        } = {};

        if (updates.displayName) {
          authUpdates.displayName = updates.displayName;
        }
        if (updates.photoURL) {
          authUpdates.photoURL = updates.photoURL;
        }

        if (Object.keys(authUpdates).length > 0) {
          await updateProfile(auth.currentUser, authUpdates);
        }
      }
    } catch (error: any) {
      console.error('Error in updateUserProfile:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Upload profile picture
   */
  async uploadProfilePicture(uid: string, file: File): Promise<string> {
    try {
      const storageRef = ref(storage, `profile_pictures/${uid}`);
      await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(storageRef);
      
      // Update profile with new photo URL
      await this.updateUserProfile(uid, { photoURL: downloadURL });
      
      return downloadURL;
    } catch (error: any) {
      console.error('Error in uploadProfilePicture:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Get user profile
   */
  async getUserProfile(uid: string): Promise<UserProfile> {
    try {
      const userDoc = await getDoc(doc(db, 'users', uid));
      if (!userDoc.exists()) {
        throw new Error('User profile not found');
      }
      return userDoc.data() as UserProfile;
    } catch (error: any) {
      console.error('Error in getUserProfile:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Create user profile
   */
  private async createUserProfile(user: User): Promise<UserProfile> {
    try {
      const deviceInfo = await getDeviceFingerprint();
      
      const profile: UserProfile = {
        uid: user.uid,
        email: user.email || undefined,
        phoneNumber: user.phoneNumber || undefined,
        displayName: user.displayName || undefined,
        photoURL: user.photoURL || undefined,
        createdAt: Timestamp.now(),
        lastLoginAt: Timestamp.now(),
        accountType: 'personal',
        kycStatus: 'none',
        kycTier: 1,
        premiumTier: 'basic',
        deviceInfo
      };

      await setDoc(doc(db, 'users', user.uid), profile);
      return profile;
    } catch (error: any) {
      console.error('Error in createUserProfile:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Update user's last login
   */
  private async updateUserLastLogin(uid: string): Promise<void> {
    try {
      const deviceInfo = await getDeviceFingerprint();
      await updateDoc(doc(db, 'users', uid), {
        lastLoginAt: Timestamp.now(),
        deviceInfo
      });
    } catch (error) {
      console.error('Error updating last login:', error);
    }
  }
}

export const authService = new AuthService();