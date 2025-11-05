/**
 * Local Database with Firebase Sync
 * Uses IndexedDB for offline storage and syncs with Firebase
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';

// Database Schema
interface PhantomPayDB extends DBSchema {
  users: {
    key: string;
    value: {
      uid: string;
      email: string;
      displayName: string;
      walletBalance: number;
      premiumTier: string;
      accountType: string;
      lastSync: number;
      data: any;
    };
    indexes: { 'by-email': string };
  };
  transactions: {
    key: string;
    value: {
      id: string;
      uid: string;
      type: string;
      amount: number;
      timestamp: number;
      status: string;
      synced: boolean;
      data: any;
    };
    indexes: { 'by-uid': string; 'by-synced': boolean };
  };
  businessProfiles: {
    key: string;
    value: {
      businessId: string;
      uid: string;
      businessName: string;
      lastSync: number;
      synced: boolean;
      data: any;
    };
    indexes: { 'by-uid': string };
  };
  invoices: {
    key: string;
    value: {
      id: string;
      businessId: string;
      invoiceNumber: string;
      total: number;
      status: string;
      lastSync: number;
      synced: boolean;
      data: any;
    };
    indexes: { 'by-businessId': string; 'by-status': string };
  };
  savingsAccounts: {
    key: string;
    value: {
      id: string;
      uid: string;
      principal: number;
      status: string;
      lastSync: number;
      synced: boolean;
      data: any;
    };
    indexes: { 'by-uid': string };
  };
  loans: {
    key: string;
    value: {
      id: string;
      uid: string;
      amount: number;
      status: string;
      lastSync: number;
      synced: boolean;
      data: any;
    };
    indexes: { 'by-uid': string };
  };
  syncQueue: {
    key: string;
    value: {
      id: string;
      collection: string;
      operation: 'create' | 'update' | 'delete';
      data: any;
      timestamp: number;
      attempts: number;
      error?: string;
    };
    indexes: { 'by-timestamp': number };
  };
}

class LocalDatabase {
  private db: IDBPDatabase<PhantomPayDB> | null = null;
  private readonly DB_NAME = 'PhantomPayDB';
  private readonly DB_VERSION = 1;

  /**
   * Initialize the database
   */
  async init(): Promise<void> {
    try {
      this.db = await openDB<PhantomPayDB>(this.DB_NAME, this.DB_VERSION, {
        upgrade(db) {
          // Users store
          if (!db.objectStoreNames.contains('users')) {
            const userStore = db.createObjectStore('users', { keyPath: 'uid' });
            userStore.createIndex('by-email', 'email');
          }

          // Transactions store
          if (!db.objectStoreNames.contains('transactions')) {
            const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
            txStore.createIndex('by-uid', 'uid');
            txStore.createIndex('by-synced', 'synced');
          }

          // Business profiles store
          if (!db.objectStoreNames.contains('businessProfiles')) {
            const bizStore = db.createObjectStore('businessProfiles', { keyPath: 'businessId' });
            bizStore.createIndex('by-uid', 'uid');
          }

          // Invoices store
          if (!db.objectStoreNames.contains('invoices')) {
            const invStore = db.createObjectStore('invoices', { keyPath: 'id' });
            invStore.createIndex('by-businessId', 'businessId');
            invStore.createIndex('by-status', 'status');
          }

          // Savings accounts store
          if (!db.objectStoreNames.contains('savingsAccounts')) {
            const savStore = db.createObjectStore('savingsAccounts', { keyPath: 'id' });
            savStore.createIndex('by-uid', 'uid');
          }

          // Loans store
          if (!db.objectStoreNames.contains('loans')) {
            const loanStore = db.createObjectStore('loans', { keyPath: 'id' });
            loanStore.createIndex('by-uid', 'uid');
          }

          // Sync queue store
          if (!db.objectStoreNames.contains('syncQueue')) {
            const queueStore = db.createObjectStore('syncQueue', { keyPath: 'id' });
            queueStore.createIndex('by-timestamp', 'timestamp');
          }
        },
      });

      console.log('✅ Local database initialized');
    } catch (error) {
      console.error('❌ Failed to initialize local database:', error);
      throw error;
    }
  }

  /**
   * Ensure database is initialized
   */
  private async ensureDB(): Promise<IDBPDatabase<PhantomPayDB>> {
    if (!this.db) {
      await this.init();
    }
    return this.db!;
  }

  // ==================== USER OPERATIONS ====================

  /**
   * Save user to local database
   */
  async saveUser(uid: string, userData: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('users', {
      uid,
      email: userData.email || '',
      displayName: userData.displayName || '',
      walletBalance: userData.walletBalance || 0,
      premiumTier: userData.premiumTier || 'basic',
      accountType: userData.accountType || 'personal',
      lastSync: Date.now(),
      data: userData,
    });
  }

  /**
   * Get user from local database
   */
  async getUser(uid: string): Promise<any | null> {
    const db = await this.ensureDB();
    const user = await db.get('users', uid);
    return user?.data || null;
  }

  /**
   * Delete user from local database
   */
  async deleteUser(uid: string): Promise<void> {
    const db = await this.ensureDB();
    await db.delete('users', uid);
  }

  // ==================== TRANSACTION OPERATIONS ====================

  /**
   * Save transaction to local database
   */
  async saveTransaction(transaction: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('transactions', {
      id: transaction.id,
      uid: transaction.uid,
      type: transaction.type,
      amount: transaction.amount,
      timestamp: transaction.timestamp?.getTime() || Date.now(),
      status: transaction.status,
      synced: true,
      data: transaction,
    });
  }

  /**
   * Get all transactions for a user
   */
  async getUserTransactions(uid: string): Promise<any[]> {
    const db = await this.ensureDB();
    const transactions = await db.getAllFromIndex('transactions', 'by-uid', uid);
    return transactions.map(tx => tx.data);
  }

  /**
   * Get unsynced transactions
   */
  async getUnsyncedTransactions(): Promise<any[]> {
    const db = await this.ensureDB();
    const transactions = await db.getAllFromIndex('transactions', 'by-synced', false);
    return transactions.map(tx => tx.data);
  }

  // ==================== BUSINESS OPERATIONS ====================

  /**
   * Save business profile
   */
  async saveBusinessProfile(businessId: string, profileData: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('businessProfiles', {
      businessId,
      uid: profileData.uid || '',
      businessName: profileData.businessName || '',
      lastSync: Date.now(),
      synced: true,
      data: profileData,
    });
  }

  /**
   * Get business profile
   */
  async getBusinessProfile(businessId: string): Promise<any | null> {
    const db = await this.ensureDB();
    const profile = await db.get('businessProfiles', businessId);
    return profile?.data || null;
  }

  // ==================== INVOICE OPERATIONS ====================

  /**
   * Save invoice
   */
  async saveInvoice(invoice: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('invoices', {
      id: invoice.id,
      businessId: invoice.businessId,
      invoiceNumber: invoice.invoiceNumber,
      total: invoice.total,
      status: invoice.status,
      lastSync: Date.now(),
      synced: true,
      data: invoice,
    });
  }

  /**
   * Get invoices for a business
   */
  async getBusinessInvoices(businessId: string): Promise<any[]> {
    const db = await this.ensureDB();
    const invoices = await db.getAllFromIndex('invoices', 'by-businessId', businessId);
    return invoices.map(inv => inv.data);
  }

  /**
   * Get invoices by status
   */
  async getInvoicesByStatus(status: string): Promise<any[]> {
    const db = await this.ensureDB();
    const invoices = await db.getAllFromIndex('invoices', 'by-status', status);
    return invoices.map(inv => inv.data);
  }

  // ==================== SAVINGS OPERATIONS ====================

  /**
   * Save savings account
   */
  async saveSavingsAccount(account: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('savingsAccounts', {
      id: account.id,
      uid: account.uid,
      principal: account.principal,
      status: account.status,
      lastSync: Date.now(),
      synced: true,
      data: account,
    });
  }

  /**
   * Get user savings accounts
   */
  async getUserSavingsAccounts(uid: string): Promise<any[]> {
    const db = await this.ensureDB();
    const accounts = await db.getAllFromIndex('savingsAccounts', 'by-uid', uid);
    return accounts.map(acc => acc.data);
  }

  // ==================== LOAN OPERATIONS ====================

  /**
   * Save loan
   */
  async saveLoan(loan: any): Promise<void> {
    const db = await this.ensureDB();
    await db.put('loans', {
      id: loan.id,
      uid: loan.uid,
      amount: loan.amount,
      status: loan.status,
      lastSync: Date.now(),
      synced: true,
      data: loan,
    });
  }

  /**
   * Get user loans
   */
  async getUserLoans(uid: string): Promise<any[]> {
    const db = await this.ensureDB();
    const loans = await db.getAllFromIndex('loans', 'by-uid', uid);
    return loans.map(loan => loan.data);
  }

  // ==================== SYNC QUEUE OPERATIONS ====================

  /**
   * Add operation to sync queue
   */
  async addToSyncQueue(
    collection: string,
    operation: 'create' | 'update' | 'delete',
    data: any
  ): Promise<void> {
    const db = await this.ensureDB();
    const id = `${collection}_${operation}_${Date.now()}_${Math.random()}`;
    await db.put('syncQueue', {
      id,
      collection,
      operation,
      data,
      timestamp: Date.now(),
      attempts: 0,
    });
  }

  /**
   * Get all pending sync operations
   */
  async getPendingSyncOperations(): Promise<any[]> {
    const db = await this.ensureDB();
    return await db.getAll('syncQueue');
  }

  /**
   * Remove sync operation
   */
  async removeSyncOperation(id: string): Promise<void> {
    const db = await this.ensureDB();
    await db.delete('syncQueue', id);
  }

  /**
   * Update sync operation attempt count
   */
  async updateSyncAttempt(id: string, error?: string): Promise<void> {
    const db = await this.ensureDB();
    const operation = await db.get('syncQueue', id);
    if (operation) {
      operation.attempts++;
      if (error) {
        operation.error = error;
      }
      await db.put('syncQueue', operation);
    }
  }

  // ==================== UTILITY OPERATIONS ====================

  /**
   * Clear all data (for logout)
   */
  async clearAll(): Promise<void> {
    const db = await this.ensureDB();
    const stores = ['users', 'transactions', 'businessProfiles', 'invoices', 'savingsAccounts', 'loans', 'syncQueue'];
    
    for (const store of stores) {
      await db.clear(store as any);
    }
    
    console.log('✅ Local database cleared');
  }

  /**
   * Get database statistics
   */
  async getStats(): Promise<any> {
    const db = await this.ensureDB();
    
    return {
      users: await db.count('users'),
      transactions: await db.count('transactions'),
      businessProfiles: await db.count('businessProfiles'),
      invoices: await db.count('invoices'),
      savingsAccounts: await db.count('savingsAccounts'),
      loans: await db.count('loans'),
      pendingSync: await db.count('syncQueue'),
    };
  }

  /**
   * Check if data is stale (needs refresh from Firebase)
   */
  isStale(lastSync: number, maxAgeMinutes: number = 5): boolean {
    const now = Date.now();
    const maxAge = maxAgeMinutes * 60 * 1000;
    return (now - lastSync) > maxAge;
  }
}

// Singleton instance
export const localDB = new LocalDatabase();

// Initialize on import
localDB.init().catch(console.error);

export default localDB;
