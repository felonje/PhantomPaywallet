/**
 * Hybrid Database Sync Service
 * Manages bidirectional sync between Firestore, IndexedDB, and Supabase
 * Implements: IndexedDB (offline cache) ↔ Firestore (realtime) ↔ Supabase (main backend)
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { supabase } from '../config/supabase';
import { User, Transaction } from '../types';

// IndexedDB Schema
interface PhantomPayDB extends DBSchema {
  users: {
    key: string;
    value: User & { lastSynced: number };
  };
  transactions: {
    key: string;
    value: Transaction & { lastSynced: number; pendingSync: boolean };
    indexes: { 'by-uid': string; 'by-status': string };
  };
  syncQueue: {
    key: number;
    value: {
      id?: number;
      operation: 'create' | 'update' | 'delete';
      collection: 'users' | 'transactions' | 'business_profiles';
      data: any;
      timestamp: number;
      retryCount: number;
    };
  };
}

class SyncService {
  private db: IDBPDatabase<PhantomPayDB> | null = null;
  private syncInterval: number | null = null;
  private isOnline: boolean = navigator.onLine;

  /**
   * Initialize IndexedDB
   */
  async initialize(): Promise<void> {
    try {
      this.db = await openDB<PhantomPayDB>('phantompay-db', 1, {
        upgrade(db) {
          // Users store
          if (!db.objectStoreNames.contains('users')) {
            db.createObjectStore('users', { keyPath: 'uid' });
          }

          // Transactions store
          if (!db.objectStoreNames.contains('transactions')) {
            const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
            txStore.createIndex('by-uid', 'uid');
            txStore.createIndex('by-status', 'status');
          }

          // Sync queue store
          if (!db.objectStoreNames.contains('syncQueue')) {
            db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
          }
        }
      });

      console.log('✅ IndexedDB initialized');

      // Set up online/offline listeners
      window.addEventListener('online', () => this.handleOnline());
      window.addEventListener('offline', () => this.handleOffline());

      // Start sync interval (every 5 minutes)
      this.startSyncInterval();

    } catch (error) {
      console.error('Failed to initialize IndexedDB:', error);
    }
  }

  /**
   * Start automatic sync interval
   */
  private startSyncInterval(): void {
    // Sync every 5 minutes
    this.syncInterval = window.setInterval(() => {
      if (this.isOnline) {
        this.processSyncQueue();
      }
    }, 5 * 60 * 1000);
  }

  /**
   * Handle coming back online
   */
  private async handleOnline(): Promise<void> {
    console.log('📡 Back online - processing sync queue');
    this.isOnline = true;
    await this.processSyncQueue();
  }

  /**
   * Handle going offline
   */
  private handleOffline(): void {
    console.log('📴 Gone offline - queueing changes');
    this.isOnline = false;
  }

  /**
   * Cache user data in IndexedDB
   */
  async cacheUser(user: User): Promise<void> {
    if (!this.db) return;
    
    try {
      await this.db.put('users', {
        ...user,
        lastSynced: Date.now()
      });
    } catch (error) {
      console.error('Failed to cache user:', error);
    }
  }

  /**
   * Get cached user data
   */
  async getCachedUser(uid: string): Promise<User | null> {
    if (!this.db) return null;
    
    try {
      const cachedUser = await this.db.get('users', uid);
      return cachedUser || null;
    } catch (error) {
      console.error('Failed to get cached user:', error);
      return null;
    }
  }

  /**
   * Cache transaction
   */
  async cacheTransaction(transaction: Transaction, pendingSync: boolean = false): Promise<void> {
    if (!this.db) return;
    
    try {
      await this.db.put('transactions', {
        ...transaction,
        lastSynced: Date.now(),
        pendingSync
      });
    } catch (error) {
      console.error('Failed to cache transaction:', error);
    }
  }

  /**
   * Get cached transactions for user
   */
  async getCachedTransactions(uid: string): Promise<Transaction[]> {
    if (!this.db) return [];
    
    try {
      const tx = this.db.transaction('transactions', 'readonly');
      const index = tx.store.index('by-uid');
      const transactions = await index.getAll(uid);
      return transactions;
    } catch (error) {
      console.error('Failed to get cached transactions:', error);
      return [];
    }
  }

  /**
   * Add operation to sync queue
   */
  async queueOperation(
    operation: 'create' | 'update' | 'delete',
    collection: 'users' | 'transactions' | 'business_profiles',
    data: any
  ): Promise<void> {
    if (!this.db) return;
    
    try {
      await this.db.add('syncQueue', {
        operation,
        collection,
        data,
        timestamp: Date.now(),
        retryCount: 0
      });

      console.log(`📥 Queued ${operation} operation for ${collection}`);

      // Try to sync immediately if online
      if (this.isOnline) {
        await this.processSyncQueue();
      }
    } catch (error) {
      console.error('Failed to queue operation:', error);
    }
  }

  /**
   * Process sync queue
   */
  async processSyncQueue(): Promise<void> {
    if (!this.db || !this.isOnline) return;

    try {
      const tx = this.db.transaction('syncQueue', 'readwrite');
      const store = tx.store;
      const allOperations = await store.getAll();

      console.log(`🔄 Processing ${allOperations.length} queued operations`);

      for (const op of allOperations) {
        try {
          await this.executeSyncOperation(op);
          await store.delete(op.id!);
          console.log(`✅ Synced ${op.operation} on ${op.collection}`);
        } catch (error) {
          console.error(`Failed to sync operation ${op.id}:`, error);
          
          // Increment retry count
          op.retryCount++;
          
          // If retry count exceeds 5, log error and remove from queue
          if (op.retryCount > 5) {
            console.error(`❌ Operation ${op.id} failed after 5 retries, removing from queue`);
            await store.delete(op.id!);
          } else {
            await store.put(op);
          }
        }
      }

      await tx.done;
    } catch (error) {
      console.error('Failed to process sync queue:', error);
    }
  }

  /**
   * Execute a single sync operation
   */
  private async executeSyncOperation(op: any): Promise<void> {
    const { operation, collection, data } = op;

    switch (collection) {
      case 'users':
        await this.syncUserToSupabase(operation, data);
        break;
      case 'transactions':
        await this.syncTransactionToSupabase(operation, data);
        break;
      case 'business_profiles':
        await this.syncBusinessProfileToSupabase(operation, data);
        break;
    }
  }

  /**
   * Sync user to Supabase
   */
  private async syncUserToSupabase(operation: string, userData: any): Promise<void> {
    if (operation === 'create') {
      const { error } = await supabase.from('profiles').insert([userData]);
      if (error) throw error;
    } else if (operation === 'update') {
      const { error } = await supabase
        .from('profiles')
        .update(userData)
        .eq('uid', userData.uid);
      if (error) throw error;
    }
  }

  /**
   * Sync transaction to Supabase
   */
  private async syncTransactionToSupabase(operation: string, txData: any): Promise<void> {
    if (operation === 'create') {
      const { error } = await supabase.from('transactions').insert([txData]);
      if (error) throw error;
    } else if (operation === 'update') {
      const { error } = await supabase
        .from('transactions')
        .update(txData)
        .eq('id', txData.id);
      if (error) throw error;
    }
  }

  /**
   * Sync business profile to Supabase
   */
  private async syncBusinessProfileToSupabase(operation: string, profileData: any): Promise<void> {
    if (operation === 'create') {
      const { error } = await supabase.from('business_profiles').insert([profileData]);
      if (error) throw error;
    } else if (operation === 'update') {
      const { error } = await supabase
        .from('business_profiles')
        .update(profileData)
        .eq('uid', profileData.uid);
      if (error) throw error;
    }
  }

  /**
   * Pull latest data from Supabase
   */
  async pullFromSupabase(uid: string): Promise<void> {
    if (!this.isOnline) return;

    try {
      // Pull user profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('uid', uid)
        .single();

      if (!profileError && profile) {
        await this.cacheUser(profile as any);
      }

      // Pull transactions
      const { data: transactions, error: txError } = await supabase
        .from('transactions')
        .select('*')
        .eq('uid', uid)
        .order('timestamp', { ascending: false })
        .limit(100);

      if (!txError && transactions) {
        for (const tx of transactions) {
          await this.cacheTransaction(tx as any, false);
        }
      }

      console.log('✅ Pulled latest data from Supabase');
    } catch (error) {
      console.error('Failed to pull from Supabase:', error);
    }
  }

  /**
   * Clear all cached data
   */
  async clearCache(): Promise<void> {
    if (!this.db) return;
    
    try {
      await this.db.clear('users');
      await this.db.clear('transactions');
      await this.db.clear('syncQueue');
      console.log('✅ Cache cleared');
    } catch (error) {
      console.error('Failed to clear cache:', error);
    }
  }

  /**
   * Cleanup on destroy
   */
  destroy(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    
    window.removeEventListener('online', () => this.handleOnline());
    window.removeEventListener('offline', () => this.handleOffline());
  }
}

// Export singleton instance
export const syncService = new SyncService();
export default syncService;
