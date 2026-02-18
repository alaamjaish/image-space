/**
 * Export System for Images Space
 * Handles downloading and batch exporting images
 */

class ExportManager {
    constructor() {
        this.supportedFormats = ['png', 'jpeg', 'webp'];
        this.resolutions = {
            '1024': { width: 1024, height: 1024, label: '1K' },
            '2048': { width: 2048, height: 2048, label: '2K' },
            '4096': { width: 4096, height: 4096, label: '4K' }
        };
    }

    /**
     * Download a single image
     * @param {string} dataUrl - Image data URL or base64
     * @param {string} filename - Download filename
     * @param {string} format - Image format (png, jpeg, webp)
     */
    async downloadImage(dataUrl, filename = 'image', format = 'png') {
        // Ensure proper data URL format
        if (!dataUrl.startsWith('data:')) {
            dataUrl = `data:image/${format};base64,${dataUrl}`;
        }

        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `${filename}.${format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    /**
     * Convert image to different format
     * @param {string} dataUrl - Source image data URL
     * @param {string} targetFormat - Target format (png, jpeg, webp)
     * @param {number} quality - Quality for jpeg/webp (0-1)
     * @returns {Promise<string>} Converted image data URL
     */
    async convertFormat(dataUrl, targetFormat = 'png', quality = 0.92) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');

                // Fill white background for JPEG (no transparency)
                if (targetFormat === 'jpeg') {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }

                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL(`image/${targetFormat}`, quality));
            };
            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = dataUrl;
        });
    }

    /**
     * Resize image to target resolution
     * @param {string} dataUrl - Source image data URL
     * @param {number} targetWidth - Target width
     * @param {number} targetHeight - Target height (optional, maintains aspect ratio if omitted)
     * @returns {Promise<string>} Resized image data URL
     */
    async resizeImage(dataUrl, targetWidth, targetHeight = null) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                let width = targetWidth;
                let height = targetHeight;

                // Maintain aspect ratio if height not specified
                if (!height) {
                    const ratio = img.width / img.height;
                    height = Math.round(width / ratio);
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');

                // Use high-quality scaling
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';

                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = dataUrl;
        });
    }

    /**
     * Export multiple images as a batch
     * @param {Array} images - Array of {dataUrl, filename} objects
     * @param {Object} options - Export options
     * @param {string} options.format - Target format
     * @param {string} options.resolution - Target resolution key
     * @param {Function} onProgress - Progress callback (current, total)
     */
    async batchExport(images, options = {}, onProgress = null) {
        const { format = 'png', resolution = '2048' } = options;
        const resConfig = this.resolutions[resolution];

        for (let i = 0; i < images.length; i++) {
            const image = images[i];

            try {
                // Resize if needed
                let processedUrl = image.dataUrl;
                if (resConfig) {
                    processedUrl = await this.resizeImage(processedUrl, resConfig.width);
                }

                // Convert format if needed
                if (format !== 'png') {
                    processedUrl = await this.convertFormat(processedUrl, format);
                }

                // Download
                const filename = image.filename || `image_${i + 1}`;
                await this.downloadImage(processedUrl, filename, format);

                // Add small delay between downloads to prevent browser blocking
                await new Promise(r => setTimeout(r, 300));

                if (onProgress) {
                    onProgress(i + 1, images.length);
                }
            } catch (error) {
                console.error(`Failed to export image ${i + 1}:`, error);
            }
        }
    }

    /**
     * Create a ZIP file with multiple images (requires JSZip library)
     * Falls back to sequential downloads if JSZip not available
     */
    async exportAsZip(images, options = {}) {
        // Check if JSZip is available
        if (typeof JSZip === 'undefined') {
            console.warn('JSZip not available, falling back to sequential downloads');
            return this.batchExport(images, options);
        }

        const { format = 'png', resolution = '2048', zipName = 'images' } = options;
        const zip = new JSZip();
        const resConfig = this.resolutions[resolution];

        for (let i = 0; i < images.length; i++) {
            const image = images[i];

            try {
                let processedUrl = image.dataUrl;
                if (resConfig) {
                    processedUrl = await this.resizeImage(processedUrl, resConfig.width);
                }
                if (format !== 'png') {
                    processedUrl = await this.convertFormat(processedUrl, format);
                }

                // Extract base64 data
                const base64Data = processedUrl.split(',')[1];
                const filename = `${image.filename || `image_${i + 1}`}.${format}`;

                zip.file(filename, base64Data, { base64: true });
            } catch (error) {
                console.error(`Failed to add image ${i + 1} to ZIP:`, error);
            }
        }

        // Generate and download ZIP
        const blob = await zip.generateAsync({ type: 'blob' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${zipName}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    }

    /**
     * Get image dimensions from data URL
     */
    async getImageDimensions(dataUrl) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve({ width: img.width, height: img.height });
            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = dataUrl;
        });
    }

    /**
     * Generate filename with timestamp
     */
    generateFilename(prefix = 'image') {
        const now = new Date();
        const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
        return `${prefix}_${timestamp}`;
    }

    /**
     * Copy image to clipboard
     */
    async copyToClipboard(dataUrl) {
        try {
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            await navigator.clipboard.write([
                new ClipboardItem({ [blob.type]: blob })
            ]);
            return true;
        } catch (error) {
            console.error('Failed to copy to clipboard:', error);
            return false;
        }
    }

    /**
     * Share image using Web Share API
     */
    async shareImage(dataUrl, title = 'Generated Image') {
        if (!navigator.share) {
            throw new Error('Web Share API not supported');
        }

        const response = await fetch(dataUrl);
        const blob = await response.blob();
        const file = new File([blob], 'image.png', { type: blob.type });

        await navigator.share({
            title,
            files: [file]
        });
    }
}

// Export singleton instance
const exportManager = new ExportManager();
