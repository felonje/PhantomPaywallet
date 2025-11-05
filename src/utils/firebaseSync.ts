/**
 * Firebase Sync Service
 * Syncs local database with Firebase Firestore
 */

import { db } from '../config/firebase';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, onSnapshot } from 'firebase/firestore';
import { localDB } from './localDatabase';
import toast from 'react-hot-toast';

export class FirebaseSyncService {
  private syncInterval: NodeJS.Timeout | null = null;
  private isOnline: boolean = navigator.onLine;
  private isSyncing: boolean = false;

  constructor() {
    // Listen for online/offline events
    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());
  }

  /**
   * Handle online event
   */
  private handleOnline(): void {
    this.isOnline = true;
    console.log('🌐 Back online - starting sync...');
    toast.success('Back online! Syncing data...');
    this.syncPendingOperations();
  }

  /**
   * Handle offline event
   */
  private handleOffline(): void {
    this.isOnline = false;
    console.log('📵 Offline mode - changes will sync when online');
    toast('Offline mode activated', { icon: '📵' });
  }

  /**
   * Start automatic sync
   */
  startAutoSync(intervalMinutes: number = 5): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setInterval(() => {
      if (this.isOnline && !this.isSyncing) {
        this.syncPendingOperations();
      }
    }, intervalMinutes * 60 * 1000);

    console.log(`✅ Auto-sync started (every ${intervalMinutes} minutes)`);
  }

  /**
   * Stop automatic sync
   */
  stopAutoSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
      console.log('🛑 Auto-sync stopped');
    }
  }

  /**
   * Sync pending operations from local to Firebase
   */
  async syncPendingOperations(): Promise<void> {
    if (!this.isOnline || this.isSyncing) {
      return;
    }

    this.isSyncing = true;

    try {
      const pendingOps = await localDB.getPendingSyncOperations();
      
      if (pendingOps.length === 0) {
        this.isSyncing = false;
        return;
      }

      console.log(`🔄 Syncing ${pendingOps.length} pending operations...`);

      for (const operation of pendingOps) {
        try {
          await this.executeSyncOperation(operation);
          await localDB.removeSyncOperation(operation.id);
        } catch (error) {
          console.error('❌ Sync operation failed:', operation, error);
          await localDB.updateSyncAttempt(operation.id, (error as Error).message);
          
          // Stop retrying after 5 attempts
          if (operation.attempts >= 5) {
            await localDB.removeSyncOperation(operation.id);
            toast.error(`Failed to sync ${operation.collection} after 5 attempts`);
          }
        }
      }

      console.log('✅ Sync completed');
      toast.success('Data synced successfully');
    } catch (error) {
      console.error('❌ Sync process failed:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Execute a single sync operation
   */
  private async executeSyncOperation(operation: any): Promise<void> {
    const { collection: collectionName, operation: op, data } = operation;

    switch (op) {
      case 'create':
        await setDoc(doc(db, collectionName, data.id), data);
        break;
      case 'update':
        await updateDoc(doc(db, collectionName, data.id), data);
        break;
      case 'delete':
        await deleteDoc(doc(db, collectionName, data.id));
        break;
    }
  }

  /**
   * Sync user data from Firebase to local
   */
  async syncUserData(uid: string): Promise<void> {
    try {
      const userDoc = await getDoc(doc(db, 'users', uid));
      if (userDoc.exists()) {
        await localDB.saveUser(uid, userDoc.data());
      }
    } catch (error) {
      console.error('❌ Failed to sync user data:', error);
      throw error;
    }
  }

  /**
   * Sync transactions from Firebase to local
   */
  async syncTransactions(uid: string): Promise<void> {
    try {
      const q = query(collection(db, 'transactions'), where('uid', '==', uid));
      const snapshot = await getDocs(q);
      
      for (const doc of snapshot.docs) {
        await localDB.saveTransaction({ id: doc.id, ...doc.data() });
      }
      
      console.log(`✅ Synced ${snapshot.size} transactions`);
    } catch (error) {
      console.error('❌ Failed to sync transactions:', error);
      throw error;
    }
  }

  /**
   * Sync business profile from Firebase to local
   */
  async syncBusinessProfile(businessId: string): Promise<void> {
    try {
      const profileDoc = await getDoc(doc(db, 'businessProfiles', businessId));
      if (profileDoc.exists()) {
        await localDB.saveBusinessProfile(businessId, profileDoc.data());
      }
    } catch (error) {
      console.error('❌ Failed to sync business profile:', error);
      throw error;
    }
  }

  /**
   * Sync invoices from Firebase to local
   */
  async syncInvoices(businessId: string): Promise<void> {
    try {
      const q = query(collection(db, 'businessInvoices'), where('businessId', '==', businessId));
      const snapshot = await getDocs(q);
      
      for (const doc of snapshot.docs) {
        await localDB.saveInvoice({ id: doc.id, ...doc.data() });
      }
      
      console.log(`✅ Synced ${snapshot.size} invoices`);
    } catch (error) {
      console.error('❌ Failed to sync invoices:', error);
      throw error;
    }
  }

  /**
   * Sync savings accounts from Firebase to local
   */
  async syncSavingsAccounts(uid: string): Promise<void> {
    try {
      const q = query(collection(db, 'savingsAccounts'), where('uid', '==', uid));
      const snapshot = await getDocs(q);
      
      for (const doc of snapshot.docs) {
        await localDB.saveSavingsAccount({ id: doc.id, ...doc.data() });
      }
      
      console.log(`✅ Synced ${snapshot.size} savings accounts`);
    } catch (error) {
      console.error('❌ Failed to sync savings accounts:', error);
      throw error;
    }
  }

  /**
   * Sync loans from Firebase to local
   */
  async syncLoans(uid: string): Promise<void> {
    try {
      const q = query(collection(db, 'loans'), where('uid', '==', uid));
      const snapshot = await getDocs(q);
      
      for (const doc of snapshot.docs) {
        await localDB.saveLoan({ id: doc.id, ...doc.data() });
      }
      
      console.log(`✅ Synced ${snapshot.size} loans`);
    } catch (error) {
      console.error('❌ Failed to sync loans:', error);
      throw error;
    }
  }

  /**
   * Full sync for a user (all data)
   */
  async fullSync(uid: string, businessId?: string): Promise<void> {
    if (!this.isOnline) {
      toast.error('Cannot sync while offline');
      return;
    }

    try {
      console.log('🔄 Starting full sync...');
      toast.loading('Syncing data...', { id: 'full-sync' });

      await this.syncUserData(uid);
      await this.syncTransactions(uid);
      await this.syncSavingsAccounts(uid);
      await this.syncLoans(uid);

      if (businessId) {
        await this.syncBusinessProfile(businessId);
        await this.syncInvoices(businessId);
      }

      await this.syncPendingOperations();

      toast.success('All data synced!', { id: 'full-sync' });
      console.log('✅ Full sync completed');
    } catch (error) {
      console.error('❌ Full sync failed:', error);
      toast.error('Sync failed. Please try again.', { id: 'full-sync' });
      throw error;
    }
  }

  /**
   * Setup real-time listeners for live sync
   */
  setupRealtimeSync(uid: string, businessId?: string): () => void {
    const unsubscribers: (() => void)[] = [];

    // User data listener
    const userUnsub = onSnapshot(doc(db, 'users', uid), (doc) => {
      if (doc.exists()) {
        localDB.saveUser(uid, doc.data());
      }
    });
    unsubscribers.push(userUnsub);

    // Transactions listener
    const txQuery = query(collection(db, 'transactions'), where('uid', '==', uid));
    const txUnsub = onSnapshot(txQuery, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added' || change.type === 'modified') {
          localDB.saveTransaction({ id: change.doc.id, ...change.doc.data() });
        }
      });
    });
    unsubscribers.push(txUnsub);

    // Business profile listener (if applicable)
    if (businessId) {
      const bizUnsub = onSnapshot(doc(db, 'businessProfiles', businessId), (doc) => {
        if (doc.exists()) {
          localDB.saveBusinessProfile(businessId, doc.data());
        }
      });
      unsubscribers.push(bizUnsub);
    }

    console.log('✅ Real-time sync enabled');

    // Return cleanup function
    return () => {
      unsubscribers.forEach(unsub => unsub());
      console.log('🛑 Real-time sync disabled');
    };
  }

  /**
   * Get sync status
   */
  async getSyncStatus(): Promise<any> {
    const stats = await localDB.getStats();
    const pendingOps = await localDB.getPendingSyncOperations();

    return {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      localRecords: stats,
      pendingSync: pendingOps.length,
      lastSync: new Date().toISOString(),
    };
  }

  /**
   * Force sync now
   */
  async forceSyncNow(): Promise<void> {
    if (!this.isOnline) {
      toast.error('Cannot sync while offline');
      return;
    }

    await this.syncPendingOperations();
    toast.success('Sync completed!');
  }
}

// Singleton instance
export const firebaseSync = new FirebaseSyncService();

export default firebaseSync;
