/**
 * Simple Local Database (No external dependencies)
 * Uses native IndexedDB API for offline storage
 */

class SimpleLocalDB {
  private dbName = 'PhantomPayDB';
  private version = 1;
  private db: IDBDatabase | null = null;

  /**
   * Initialize database
   */
  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        console.log('✅ Simple local database initialized');
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Create stores
        if (!db.objectStoreNames.contains('users')) {
          db.createObjectStore('users', { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains('transactions')) {
          const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
          txStore.createIndex('uid', 'uid', { unique: false });
        }
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
      };
    });
  }

  /**
   * Get data from store
   */
  async get(storeName: string, key: string): Promise<any> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(key);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save data to store
   */
  async set(storeName: string, data: any): Promise<void> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(data);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all items from store
   */
  async getAll(storeName: string): Promise<any[]> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete item from store
   */
  async delete(storeName: string, key: string): Promise<void> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(key);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all data from store
   */
  async clear(storeName: string): Promise<void> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save user data
   */
  async saveUser(uid: string, userData: any): Promise<void> {
    await this.set('users', {
      uid,
      ...userData,
      lastSync: Date.now()
    });
  }

  /**
   * Get user data
   */
  async getUser(uid: string): Promise<any> {
    return await this.get('users', uid);
  }

  /**
   * Save transaction
   */
  async saveTransaction(transaction: any): Promise<void> {
    await this.set('transactions', {
      ...transaction,
      lastSync: Date.now()
    });
  }

  /**
   * Get all transactions
   */
  async getAllTransactions(): Promise<any[]> {
    return await this.getAll('transactions');
  }

  /**
   * Cache data
   */
  async setCache(key: string, value: any, ttl: number = 300000): Promise<void> {
    await this.set('cache', {
      key,
      value,
      expires: Date.now() + ttl
    });
  }

  /**
   * Get cached data
   */
  async getCache(key: string): Promise<any> {
    const cached = await this.get('cache', key);
    
    if (!cached) return null;
    
    // Check if expired
    if (cached.expires < Date.now()) {
      await this.delete('cache', key);
      return null;
    }
    
    return cached.value;
  }

  /**
   * Clear all data
   */
  async clearAll(): Promise<void> {
    await this.clear('users');
    await this.clear('transactions');
    await this.clear('cache');
    console.log('✅ All local data cleared');
  }
}

// Export singleton
export const simpleDB = new SimpleLocalDB();

// Auto-initialize
simpleDB.init().catch(console.error);

export default simpleDB;
