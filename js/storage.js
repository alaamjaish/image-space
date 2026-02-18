/**
 * IndexedDB Storage System for Images Space
 */

const DB_NAME = 'ImagesSpaceDB';
const DB_VERSION = 1;

const STORES = {
    IMAGES: 'images',
    STYLES: 'styles',
    SETTINGS: 'settings',
    HISTORY: 'history'
};

class StorageManager {
    constructor() {
        this.db = null;
        this.fallbackStorage = {}; // Fallback if IndexedDB fails
        this.ready = this.init();
    }

    async init() {
        return new Promise((resolve) => {
            try {
                const request = indexedDB.open(DB_NAME, DB_VERSION);

                request.onerror = () => {
                    console.error('Failed to open database, using fallback:', request.error);
                    resolve(null);
                };

                request.onsuccess = () => {
                    this.db = request.result;
                    resolve(this.db);
                };

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;

                    if (!db.objectStoreNames.contains(STORES.IMAGES)) {
                        const imagesStore = db.createObjectStore(STORES.IMAGES, { keyPath: 'id', autoIncrement: true });
                        imagesStore.createIndex('createdAt', 'createdAt', { unique: false });
                        imagesStore.createIndex('favorite', 'favorite', { unique: false });
                        imagesStore.createIndex('prompt', 'prompt', { unique: false });
                    }

                    if (!db.objectStoreNames.contains(STORES.STYLES)) {
                        const stylesStore = db.createObjectStore(STORES.STYLES, { keyPath: 'id', autoIncrement: true });
                        stylesStore.createIndex('name', 'name', { unique: false });
                        stylesStore.createIndex('createdAt', 'createdAt', { unique: false });
                    }

                    if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
                        db.createObjectStore(STORES.SETTINGS, { keyPath: 'key' });
                    }

                    if (!db.objectStoreNames.contains(STORES.HISTORY)) {
                        const historyStore = db.createObjectStore(STORES.HISTORY, { keyPath: 'id', autoIncrement: true });
                        historyStore.createIndex('createdAt', 'createdAt', { unique: false });
                    }
                };
            } catch (e) {
                console.error('IndexedDB error:', e);
                resolve(null);
            }
        });
    }

    // Generic CRUD operations with localStorage fallback
    async add(storeName, data) {
        await this.ready;
        if (!this.db) {
            // localStorage fallback
            const items = JSON.parse(localStorage.getItem(storeName) || '[]');
            const newItem = { ...data, id: Date.now(), createdAt: Date.now() };
            items.push(newItem);
            localStorage.setItem(storeName, JSON.stringify(items));
            return newItem.id;
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.add({ ...data, createdAt: Date.now() });
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async get(storeName, id) {
        await this.ready;
        if (!this.db) {
            const items = JSON.parse(localStorage.getItem(storeName) || '[]');
            return items.find(item => item.id === id || item.key === id);
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAll(storeName, indexName = null, query = null) {
        await this.ready;
        if (!this.db) {
            return JSON.parse(localStorage.getItem(storeName) || '[]');
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readonly');
            const store = transaction.objectStore(storeName);
            const target = indexName ? store.index(indexName) : store;
            const request = query ? target.getAll(query) : target.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async update(storeName, data) {
        await this.ready;
        if (!this.db) {
            const items = JSON.parse(localStorage.getItem(storeName) || '[]');
            const index = items.findIndex(item => item.id === data.id || item.key === data.key);
            if (index >= 0) items[index] = { ...data, updatedAt: Date.now() };
            localStorage.setItem(storeName, JSON.stringify(items));
            return data.id;
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put({ ...data, updatedAt: Date.now() });
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async delete(storeName, id) {
        await this.ready;
        if (!this.db) {
            const items = JSON.parse(localStorage.getItem(storeName) || '[]');
            const filtered = items.filter(item => item.id !== id && item.key !== id);
            localStorage.setItem(storeName, JSON.stringify(filtered));
            return;
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async clear(storeName) {
        await this.ready;
        if (!this.db) {
            localStorage.removeItem(storeName);
            return;
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    // Image-specific operations
    async saveImage(imageData) {
        return this.add(STORES.IMAGES, {
            blob: imageData.blob,
            dataUrl: imageData.dataUrl,
            prompt: imageData.prompt,
            style: imageData.style,
            referenceImage: imageData.referenceImage || null,
            favorite: false,
            tags: imageData.tags || [],
            isOriginal: imageData.isOriginal || false,
            originalId: imageData.originalId || null
        });
    }

    async getAllImages(sortBy = 'newest') {
        const images = await this.getAll(STORES.IMAGES);

        switch (sortBy) {
            case 'oldest':
                return images.sort((a, b) => a.createdAt - b.createdAt);
            case 'favorites':
                return images.filter(img => img.favorite).sort((a, b) => b.createdAt - a.createdAt);
            case 'originals':
                return images.filter(img => img.isOriginal).sort((a, b) => b.createdAt - a.createdAt);
            case 'edited':
                return images.filter(img => img.originalId).sort((a, b) => b.createdAt - a.createdAt);
            case 'newest':
            default:
                return images.sort((a, b) => b.createdAt - a.createdAt);
        }
    }

    async toggleFavorite(imageId) {
        const image = await this.get(STORES.IMAGES, imageId);
        if (image) {
            image.favorite = !image.favorite;
            await this.update(STORES.IMAGES, image);
            return image.favorite;
        }
        return false;
    }

    async searchImages(query) {
        const images = await this.getAll(STORES.IMAGES);
        const lowerQuery = query.toLowerCase();
        return images.filter(img =>
            img.prompt?.toLowerCase().includes(lowerQuery) ||
            img.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
        );
    }

    // Thumbnail Style operations
    async saveStyle(styleData) {
        return this.add(STORES.STYLES, {
            name: styleData.name || 'Thumbnail Style',
            originalImage: styleData.originalImage,
            editedImage: styleData.editedImage,
            analysis: styleData.analysis,
            presets: styleData.presets || null,
            basePrompt: styleData.basePrompt || '',
            sampleImageUrl: styleData.sampleImageUrl || null,
            createdAt: styleData.createdAt || new Date().toISOString()
        });
    }

    async getAllStyles() {
        return this.getAll(STORES.STYLES);
    }

    async deleteStyle(id) {
        return this.delete(STORES.STYLES, id);
    }

    // Settings operations
    async getSetting(key) {
        await this.ready;
        if (!this.db) {
            return localStorage.getItem(`setting_${key}`);
        }
        const result = await this.get(STORES.SETTINGS, key);
        return result?.value;
    }

    async setSetting(key, value) {
        await this.ready;
        if (!this.db) {
            localStorage.setItem(`setting_${key}`, value);
            return key;
        }
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(STORES.SETTINGS, 'readwrite');
            const store = transaction.objectStore(STORES.SETTINGS);
            const request = store.put({ key, value, updatedAt: Date.now() });
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAllSettings() {
        await this.ready;
        if (!this.db) {
            // Get all settings from localStorage
            const settings = {};
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key.startsWith('setting_')) {
                    settings[key.replace('setting_', '')] = localStorage.getItem(key);
                }
            }
            return settings;
        }
        const items = await this.getAll(STORES.SETTINGS);
        return items.reduce((acc, item) => {
            acc[item.key] = item.value;
            return acc;
        }, {});
    }

    // History operations
    async addToHistory(historyData) {
        return this.add(STORES.HISTORY, {
            prompt: historyData.prompt,
            style: historyData.style,
            variations: historyData.variations,
            referenceImage: historyData.referenceImage || null,
            results: historyData.results || []
        });
    }

    async getHistory(limit = 50) {
        const history = await this.getAll(STORES.HISTORY);
        return history
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, limit);
    }

    // Storage info
    async getStorageUsage() {
        if (navigator.storage && navigator.storage.estimate) {
            const estimate = await navigator.storage.estimate();
            return {
                usage: estimate.usage || 0,
                quota: estimate.quota || 0,
                usagePercent: ((estimate.usage / estimate.quota) * 100).toFixed(2)
            };
        }
        return { usage: 0, quota: 0, usagePercent: 0 };
    }

    // Clear all data
    async clearAllData() {
        await this.clear(STORES.IMAGES);
        await this.clear(STORES.STYLES);
        await this.clear(STORES.HISTORY);
        // Keep settings
    }
}

// Export singleton instance
const storage = new StorageManager();
