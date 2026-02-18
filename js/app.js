/**
 * Main Application for Images Space
 */

class App {
    constructor() {
        this.currentPage = 'generate';
        this.selectedImages = [];
        this.currentResults = [];
        this.uploadedImage = null;

        // Book Visualizer presets
        this.presets = {
            visualType: 'metaphor',
            detailLevel: 'high-level',
            textInImage: 'arabic',
            audience: 'beginners',
            style: 'hand-drawn'  // Warm, approachable style for your book
        };

        // Style comparison mode
        this.styleMode = 'single';  // 'single' or 'compare'
        this.styleDistribution = {}; // { 'hand-drawn': 2, 'sketch': 2, ... }

        // Story Visualizer presets
        this.storyPresets = {
            visualType: 'flow',
            detailLevel: 'high-level',
            textInImage: 'arabic',
            audience: 'beginners',
            style: 'hand-drawn'
        };
        this.storyUploadedImage = null;
        this.storyResults = [];  // Array of batches, each containing parts
        this.storyParts = [];    // The AI-split story parts

        // Thumbnail Lab state
        this.thumblabImage = null;
        this.thumblabFacePhotos = [null, null, null];
        this.thumblabRefImage = null;
        this.thumblabBatches = [];
        this.thumblabNextBatchId = 1;
        this.thumblabStyleGuides = [];

        // Simple Generator results
        this.generatesResults = [];

        // Editing page state
        this.editingImage = null;
        this.editingResults = [];
        this.editingOriginalId = null;

        this.init();
    }

    async init() {
        console.log('%c🚀 Images Space Starting...', 'color: #6366f1; font-size: 16px; font-weight: bold');

        try {
            // Set up event listeners FIRST (so buttons work even if storage/API fails)
            this.setupNavigation();
            this.setupGeneratePage();
            this.setupStoryPage();
            this.setupThumbnailPage();
            this.setupGeneratesPage();
            this.setupEditingPage();
            this.setupThumbnailStylesPage();
            this.setupTemplatesPage();
            this.setupLibraryPage();
            this.setupEditorPage();
            this.setupSettingsPage();
            this.setupModal();
            this.setupImagePreviewModal();
            this.setupApiKeyModal();
            console.log('✅ Event listeners set up');

            // Initialize storage and API
            await storage.ready;
            console.log('✅ Storage ready');

            await api.init();
            const hasApiKey = !!api.getApiKey();
            console.log(`✅ API initialized | API Key: ${hasApiKey ? '🔑 Set' : '❌ Not set'}`);

            // Initialize editor
            editor = new ImageEditor('editor-canvas');
            console.log('✅ Editor initialized');

            // Load settings
            await this.loadSettings();
            console.log('✅ Settings loaded');

            // Show initial page
            this.showPage('generate');

            console.log('%c✨ Images Space Ready!', 'color: #22c55e; font-size: 14px; font-weight: bold');
            console.log('%c📖 Tip: Add your Gemini API key in Settings to start generating!', 'color: #f59e0b');
        } catch (error) {
            console.error('❌ Init error:', error);
            // Still show the page even if there's an error
            this.showPage('generate');
        }
    }

    // Navigation
    setupNavigation() {
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', () => {
                const page = item.dataset.page;
                this.showPage(page);
            });
        });
    }

    showPage(pageId) {
        // Update nav
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.page === pageId);
        });

        // Update pages
        document.querySelectorAll('.page').forEach(page => {
            page.classList.toggle('active', page.id === `page-${pageId}`);
        });

        this.currentPage = pageId;

        // Load page-specific content
        if (pageId === 'thumbnail-styles') this.loadThumbnailStyles();
        if (pageId === 'templates') this.loadTemplates();
        if (pageId === 'library') this.loadLibrary();
        if (pageId === 'story') this.updateStoryTotal();
        if (pageId === 'settings') this.loadSettingsInfo();
    }

    // Visualize Page (Book Visualizer)
    setupGeneratePage() {
        const uploadZone = document.getElementById('upload-zone');
        const imageInput = document.getElementById('image-input');
        const removeImage = document.getElementById('remove-image');
        const variationSlider = document.getElementById('variation-slider');
        const variationCount = document.getElementById('variation-count');
        const costEstimate = document.getElementById('cost-estimate');
        const btnGenerate = document.getElementById('btn-generate');

        // Setup preset button groups
        document.querySelectorAll('.preset-options').forEach(group => {
            const presetType = group.dataset.preset;

            group.querySelectorAll('.preset-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    // Deactivate siblings
                    group.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
                    // Activate clicked button
                    btn.classList.add('active');
                    // Update preset state
                    this.presets[presetType] = btn.dataset.value;
                    console.log(`🎨 Preset updated: ${presetType} = ${btn.dataset.value}`);
                });
            });
        });

        // Image upload
        if (uploadZone) {
            uploadZone.addEventListener('click', () => imageInput?.click());

            uploadZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadZone.classList.add('drag-over');
            });

            uploadZone.addEventListener('dragleave', () => {
                uploadZone.classList.remove('drag-over');
            });

            uploadZone.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadZone.classList.remove('drag-over');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('image/')) {
                    this.handleImageUpload(file);
                }
            });
        }

        imageInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.handleImageUpload(file);
        });

        removeImage?.addEventListener('click', () => {
            this.uploadedImage = null;
            document.getElementById('uploaded-preview').hidden = true;
            if (uploadZone) uploadZone.hidden = false;
            if (imageInput) imageInput.value = '';
        });

        // Variation slider
        variationSlider?.addEventListener('input', () => {
            const count = variationSlider.value;
            if (variationCount) variationCount.textContent = count;
            if (costEstimate) costEstimate.textContent = `~$${api.estimateCost(count)}`;
        });

        // Style mode toggle (Single vs Compare)
        document.querySelectorAll('.style-mode-toggle .mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.style-mode-toggle .mode-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.styleMode = btn.dataset.mode;

                const singleSelector = document.getElementById('single-style-selector');
                const comparePanel = document.getElementById('style-compare-panel');
                const variationsGroup = document.getElementById('variations-group');

                if (this.styleMode === 'compare') {
                    if (singleSelector) singleSelector.hidden = true;
                    if (comparePanel) comparePanel.hidden = false;
                    if (variationsGroup) variationsGroup.hidden = true;
                    console.log('🎨 Switched to Compare Styles mode');
                } else {
                    if (singleSelector) singleSelector.hidden = false;
                    if (comparePanel) comparePanel.hidden = true;
                    if (variationsGroup) variationsGroup.hidden = false;
                    console.log('🎨 Switched to Single Style mode');
                }
            });
        });

        // Style comparison counter buttons
        document.querySelectorAll('.style-compare-row').forEach(row => {
            const style = row.dataset.style;
            const valueEl = row.querySelector('.counter-value');

            row.querySelector('.counter-btn.plus')?.addEventListener('click', () => {
                const current = this.styleDistribution[style] || 0;
                if (current < 10) {  // Max 10 per style
                    this.styleDistribution[style] = current + 1;
                    if (valueEl) valueEl.textContent = this.styleDistribution[style];
                    row.classList.add('has-count');
                    this.updateCompareTotal();
                }
            });

            row.querySelector('.counter-btn.minus')?.addEventListener('click', () => {
                const current = this.styleDistribution[style] || 0;
                if (current > 0) {
                    this.styleDistribution[style] = current - 1;
                    if (valueEl) valueEl.textContent = this.styleDistribution[style] || 0;
                    if (this.styleDistribution[style] === 0) {
                        row.classList.remove('has-count');
                        delete this.styleDistribution[style];
                    }
                    this.updateCompareTotal();
                }
            });
        });

        // Visualize button
        btnGenerate?.addEventListener('click', () => this.generate());

        // Save/Export all buttons
        document.getElementById('btn-save-all')?.addEventListener('click', () => this.saveAllResults());
        document.getElementById('btn-export-all')?.addEventListener('click', () => this.exportAllResults());
    }

    updateCompareTotal() {
        const totalCount = Object.values(this.styleDistribution).reduce((sum, count) => sum + count, 0);
        const totalEl = document.getElementById('compare-total-count');
        const costEl = document.getElementById('compare-cost-estimate');
        if (totalEl) totalEl.textContent = totalCount;
        if (costEl) costEl.textContent = `~$${api.estimateCost(totalCount)}`;
    }

    getCompareTotal() {
        return Object.values(this.styleDistribution).reduce((sum, count) => sum + count, 0);
    }

    handleImageUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.uploadedImage = e.target.result;
            document.getElementById('preview-image').src = this.uploadedImage;
            document.getElementById('uploaded-preview').hidden = false;
            document.getElementById('upload-zone').hidden = true;
        };
        reader.readAsDataURL(file);
    }

    async generate() {
        // Get book text from the new textarea
        const bookText = document.getElementById('book-text')?.value.trim();
        const vizFocus = document.getElementById('viz-focus')?.value.trim();

        if (!bookText) {
            this.showToast('Please paste your book text', 'warning');
            console.log('⚠️ Visualization cancelled: No book text provided');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        // Determine count and styles based on mode
        let totalCount;
        let stylesToGenerate; // Array of { style, count }

        if (this.styleMode === 'compare') {
            totalCount = this.getCompareTotal();
            if (totalCount === 0) {
                this.showToast('Please select at least one style to compare', 'warning');
                console.log('⚠️ Visualization cancelled: No styles selected in compare mode');
                return;
            }
            stylesToGenerate = Object.entries(this.styleDistribution)
                .filter(([_, count]) => count > 0)
                .map(([style, count]) => ({ style, count }));
        } else {
            totalCount = parseInt(document.getElementById('variation-slider')?.value || 4);
            stylesToGenerate = [{ style: this.presets.style, count: totalCount }];
        }

        const btnGenerate = document.getElementById('btn-generate');
        const resultsGrid = document.getElementById('results-grid');
        const loadingState = document.getElementById('loading-state');
        const resultsActions = document.getElementById('results-actions');
        const progressFill = document.getElementById('progress-fill');

        console.log('%c💡 Starting Visualization...', 'color: #6366f1; font-weight: bold');
        console.log(`   📝 Book Text: "${bookText.substring(0, 80)}${bookText.length > 80 ? '...' : ''}"`);
        console.log(`   🎯 Focus: ${vizFocus || '(auto-detect)'}`);
        console.log(`   🎨 Mode: ${this.styleMode}`);
        if (this.styleMode === 'compare') {
            console.log(`   🎨 Styles to compare: ${stylesToGenerate.map(s => `${s.style}(${s.count})`).join(', ')}`);
        } else {
            console.log(`   📊 Presets:`, this.presets);
        }
        console.log(`   🔢 Total: ${totalCount}`);
        console.log(`   🖼️ Reference Image: ${this.uploadedImage ? 'Yes' : 'No'}`);

        // Show loading
        if (btnGenerate) btnGenerate.disabled = true;
        if (resultsGrid) resultsGrid.innerHTML = '';
        if (loadingState) loadingState.hidden = false;
        if (resultsActions) resultsActions.hidden = true;
        const loadingCount = document.getElementById('loading-count');
        if (loadingCount) loadingCount.textContent = totalCount;
        if (progressFill) progressFill.style.width = '0%';

        this.currentResults = [];
        let completedCount = 0;

        try {
            const startTime = Date.now();

            // Generate for each style (single style in normal mode, multiple in compare mode)
            for (const { style, count } of stylesToGenerate) {
                console.log(`   🎨 Generating ${count} images with style: ${style}`);

                // Build visualization options
                const options = {
                    bookText,
                    focus: vizFocus || null,
                    visualType: this.presets.visualType,
                    detailLevel: this.presets.detailLevel,
                    textInImage: this.presets.textInImage,
                    audience: this.presets.audience,
                    style: style,  // Use the current style from the loop
                    referenceImage: this.uploadedImage
                };

                const results = await api.generateVisualizationVariations(options, count, (current, _) => {
                    const overall = completedCount + current;
                    if (progressFill) {
                        progressFill.style.width = `${(overall / totalCount) * 100}%`;
                    }
                    console.log(`   ⏳ Progress: ${overall}/${totalCount}`);
                });

                const validResults = results.filter(r => !r.error);
                // Tag results with their style for display
                validResults.forEach(r => r.generatedStyle = style);
                this.currentResults.push(...validResults);
                completedCount += count;
            }

            const duration = ((Date.now() - startTime) / 1000).toFixed(1);

            if (this.currentResults.length === 0) {
                console.log('❌ Visualization failed: No valid results');
                if (resultsGrid) {
                    resultsGrid.innerHTML = `
                        <div class="empty-state">
                            <p>Visualization failed. Please try again.</p>
                        </div>
                    `;
                }
            } else {
                console.log(`%c✅ Generated ${this.currentResults.length} visualizations in ${duration}s`, 'color: #22c55e; font-weight: bold');
                if (resultsGrid) {
                    resultsGrid.innerHTML = '';
                    this.currentResults.forEach((result, index) => {
                        const card = this.createResultCard(result, index);
                        resultsGrid.appendChild(card);
                    });
                }
                if (resultsActions) resultsActions.hidden = false;

                // Save to history
                await storage.addToHistory({
                    prompt: bookText,
                    focus: vizFocus,
                    presets: { ...this.presets },
                    mode: this.styleMode,
                    styleDistribution: this.styleMode === 'compare' ? { ...this.styleDistribution } : null,
                    variations: totalCount,
                    referenceImage: this.uploadedImage,
                    results: this.currentResults.map(r => r.imageData)
                });
            }

            this.showToast(`Created ${this.currentResults.length} visualizations`, 'success');
        } catch (error) {
            console.error('❌ Visualization Error:', error);
            this.showToast(error.message, 'error');
            if (resultsGrid) {
                resultsGrid.innerHTML = `
                    <div class="empty-state">
                        <p>Error: ${error.message}</p>
                    </div>
                `;
            }
        } finally {
            // ALWAYS hide loading state and re-enable button
            if (loadingState) loadingState.hidden = true;
            if (btnGenerate) btnGenerate.disabled = false;
        }
    }

    createResultCard(result, index) {
        const card = document.createElement('div');
        card.className = 'result-card';

        // Show style badge in compare mode
        const styleBadge = result.generatedStyle && this.styleMode === 'compare'
            ? `<span class="result-style-badge">${result.generatedStyle}</span>`
            : '';

        card.innerHTML = `
            ${styleBadge}
            <img src="${api.toDataUrl(result.imageData, result.mimeType)}" alt="Generated image ${index + 1}">
            <div class="result-card-actions">
                <button class="btn-save" title="Save to Library">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
                <button class="btn-edit" title="Edit in Editor">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                </button>
                <button class="btn-download" title="Download">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                    </svg>
                </button>
            </div>
        `;

        const dataUrl = api.toDataUrl(result.imageData, result.mimeType);

        card.querySelector('.btn-save').addEventListener('click', (e) => {
            e.stopPropagation();
            this.saveImage(result, index);
        });

        card.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            this.editImage(dataUrl);
        });

        card.querySelector('.btn-download').addEventListener('click', (e) => {
            e.stopPropagation();
            exportManager.downloadImage(dataUrl, `generated_${index + 1}`);
        });

        // Click to open fullscreen preview
        card.addEventListener('click', () => {
            this.showImagePreview(dataUrl, result, index);
        });

        return card;
    }

    async saveImage(result, index) {
        const bookText = document.getElementById('book-text')?.value || '';
        const vizFocus = document.getElementById('viz-focus')?.value || '';
        await storage.saveImage({
            blob: null,
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            prompt: bookText,
            focus: vizFocus,
            style: this.presets.style,
            presets: { ...this.presets },
            referenceImage: this.uploadedImage
        });
        this.showToast('Image saved to Library', 'success');
    }

    editImage(dataUrl) {
        this.showPage('editor');
        setTimeout(() => {
            editor.loadImage(dataUrl);
            document.getElementById('canvas-placeholder').hidden = true;
        }, 100);
    }

    async saveAllResults() {
        const bookText = document.getElementById('book-text')?.value || '';
        const vizFocus = document.getElementById('viz-focus')?.value || '';
        for (const result of this.currentResults) {
            await storage.saveImage({
                dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                prompt: bookText,
                focus: vizFocus,
                style: this.presets.style,
                presets: { ...this.presets }
            });
        }
        this.showToast(`Saved ${this.currentResults.length} images`, 'success');
    }

    exportAllResults() {
        const images = this.currentResults.map((result, i) => ({
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            filename: `generated_${i + 1}`
        }));
        this.showExportModal(images);
    }

    // Story Page
    setupStoryPage() {
        const storyUploadZone = document.getElementById('story-upload-zone');
        const storyImageInput = document.getElementById('story-image-input');
        const storyRemoveImage = document.getElementById('story-remove-image');
        const storyPartsInput = document.getElementById('story-parts');
        const storyBatchesInput = document.getElementById('story-batches');
        const btnGenerateStory = document.getElementById('btn-generate-story');

        // Setup preset button groups for story
        document.querySelectorAll('.story-presets .preset-options').forEach(group => {
            const presetType = group.dataset.preset;

            group.querySelectorAll('.preset-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    // Deactivate siblings
                    group.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
                    // Activate clicked button
                    btn.classList.add('active');
                    // Update story preset state (strip 'story' prefix and lowercase first letter)
                    const key = presetType.replace('story', '');
                    const normalizedKey = key.charAt(0).toLowerCase() + key.slice(1);
                    this.storyPresets[normalizedKey] = btn.dataset.value;
                    console.log(`📖 Story preset updated: ${normalizedKey} = ${btn.dataset.value}`);
                });
            });
        });

        // Story image upload
        if (storyUploadZone) {
            storyUploadZone.addEventListener('click', () => storyImageInput?.click());

            storyUploadZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                storyUploadZone.classList.add('drag-over');
            });

            storyUploadZone.addEventListener('dragleave', () => {
                storyUploadZone.classList.remove('drag-over');
            });

            storyUploadZone.addEventListener('drop', (e) => {
                e.preventDefault();
                storyUploadZone.classList.remove('drag-over');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('image/')) {
                    this.handleStoryImageUpload(file);
                }
            });
        }

        storyImageInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.handleStoryImageUpload(file);
        });

        storyRemoveImage?.addEventListener('click', () => {
            this.storyUploadedImage = null;
            document.getElementById('story-uploaded-preview').hidden = true;
            if (storyUploadZone) storyUploadZone.hidden = false;
            if (storyImageInput) storyImageInput.value = '';
        });

        // Number picker buttons
        document.querySelectorAll('.number-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.target;
                const input = document.getElementById(targetId);
                if (!input) return;

                const min = parseInt(input.min) || 1;
                const max = parseInt(input.max) || 10;
                let value = parseInt(input.value) || min;

                if (btn.classList.contains('plus')) {
                    value = Math.min(value + 1, max);
                } else if (btn.classList.contains('minus')) {
                    value = Math.max(value - 1, min);
                }

                input.value = value;
                this.updateStoryTotal();
            });
        });

        // Input change listeners
        storyPartsInput?.addEventListener('change', () => this.updateStoryTotal());
        storyBatchesInput?.addEventListener('change', () => this.updateStoryTotal());

        // Generate Story button
        btnGenerateStory?.addEventListener('click', () => this.generateStory());

        // Save/Export all buttons
        document.getElementById('btn-save-all-story')?.addEventListener('click', () => this.saveAllStoryResults());
        document.getElementById('btn-export-all-story')?.addEventListener('click', () => this.exportAllStoryResults());
    }

    handleStoryImageUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.storyUploadedImage = e.target.result;
            document.getElementById('story-preview-image').src = this.storyUploadedImage;
            document.getElementById('story-uploaded-preview').hidden = false;
            document.getElementById('story-upload-zone').hidden = true;
        };
        reader.readAsDataURL(file);
    }

    updateStoryTotal() {
        const parts = parseInt(document.getElementById('story-parts')?.value) || 3;
        const batches = parseInt(document.getElementById('story-batches')?.value) || 1;
        const total = parts * batches;

        const totalEl = document.getElementById('story-total-images');
        const costEl = document.getElementById('story-cost-estimate');

        if (totalEl) totalEl.textContent = total;
        if (costEl) costEl.textContent = `~$${api.estimateCost(total)}`;
    }

    async generateStory() {
        const storyText = document.getElementById('story-text')?.value.trim();
        const storyFocus = document.getElementById('story-focus')?.value.trim();
        const numParts = parseInt(document.getElementById('story-parts')?.value) || 3;
        const numBatches = parseInt(document.getElementById('story-batches')?.value) || 1;

        if (!storyText) {
            this.showToast('Please paste your story text', 'warning');
            console.log('⚠️ Story generation cancelled: No text provided');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        const totalImages = numParts * numBatches;
        const btnGenerateStory = document.getElementById('btn-generate-story');
        const resultsContainer = document.getElementById('story-results-container');
        const loadingState = document.getElementById('story-loading-state');
        const loadingText = document.getElementById('story-loading-text');
        const resultsActions = document.getElementById('story-results-actions');
        const progressFill = document.getElementById('story-progress-fill');

        console.log('%c📖 Starting Story Generation...', 'color: #6366f1; font-weight: bold');
        console.log(`   📝 Text length: ${storyText.length} chars`);
        console.log(`   🎯 Focus: ${storyFocus || '(auto-detect)'}`);
        console.log(`   📊 Parts: ${numParts}, Batches: ${numBatches}, Total: ${totalImages}`);
        console.log(`   📊 Presets:`, this.storyPresets);

        // Show loading
        if (btnGenerateStory) btnGenerateStory.disabled = true;
        if (resultsContainer) resultsContainer.innerHTML = '';
        if (loadingState) loadingState.hidden = false;
        if (resultsActions) resultsActions.hidden = true;
        if (loadingText) loadingText.textContent = 'Analyzing story structure...';
        if (progressFill) progressFill.style.width = '0%';

        this.storyResults = [];
        this.storyParts = [];

        try {
            const startTime = Date.now();

            // Step 1: Use AI to split the story into parts
            if (loadingText) loadingText.textContent = `Splitting story into ${numParts} parts...`;
            console.log('   📑 Splitting story into parts...');

            this.storyParts = await api.splitStoryIntoParts(storyText, numParts, storyFocus);
            console.log(`   ✅ Story split into ${this.storyParts.length} parts:`, this.storyParts.map(p => p.title));

            if (progressFill) progressFill.style.width = '10%';

            // Step 2: Generate images for each batch
            let completedCount = 0;

            for (let batchIdx = 0; batchIdx < numBatches; batchIdx++) {
                console.log(`   🎨 Generating batch ${batchIdx + 1}/${numBatches}...`);
                if (loadingText) loadingText.textContent = `Generating batch ${batchIdx + 1}/${numBatches}...`;

                const batchResults = [];

                for (let partIdx = 0; partIdx < this.storyParts.length; partIdx++) {
                    const part = this.storyParts[partIdx];
                    console.log(`      🖼️ Part ${partIdx + 1}: ${part.title}`);
                    if (loadingText) loadingText.textContent = `Batch ${batchIdx + 1}: Part ${partIdx + 1}/${numParts}...`;

                    try {
                        // Build visualization options for this part
                        const options = {
                            bookText: part.content,
                            focus: part.title,
                            visualType: this.storyPresets.visualType,
                            detailLevel: this.storyPresets.detailLevel,
                            textInImage: this.storyPresets.textInImage,
                            audience: this.storyPresets.audience,
                            style: this.storyPresets.style,
                            referenceImage: this.storyUploadedImage,
                            // Story-specific context
                            storyContext: {
                                fullStory: storyText,
                                partNumber: partIdx + 1,
                                totalParts: numParts,
                                isFirstPart: partIdx === 0,
                                isLastPart: partIdx === numParts - 1
                            }
                        };

                        const result = await api.generateStoryVisualization(options);
                        result.partIndex = partIdx;
                        result.partTitle = part.title;
                        result.partContent = part.content;
                        batchResults.push(result);
                    } catch (error) {
                        console.error(`      ❌ Part ${partIdx + 1} failed:`, error);
                        batchResults.push({ error: error.message, partIndex: partIdx, partTitle: part.title });
                    }

                    completedCount++;
                    const progress = 10 + (completedCount / totalImages) * 90;
                    if (progressFill) progressFill.style.width = `${progress}%`;
                }

                this.storyResults.push({
                    batchIndex: batchIdx,
                    results: batchResults
                });
            }

            const duration = ((Date.now() - startTime) / 1000).toFixed(1);
            const validCount = this.storyResults.reduce((sum, batch) =>
                sum + batch.results.filter(r => !r.error).length, 0);

            console.log(`%c✅ Generated ${validCount}/${totalImages} story images in ${duration}s`, 'color: #22c55e; font-weight: bold');

            // Display results
            this.displayStoryResults();

            if (resultsActions) resultsActions.hidden = false;
            this.showToast(`Created ${validCount} story visualizations`, 'success');

            // Save to history
            await storage.addToHistory({
                type: 'story',
                storyText,
                focus: storyFocus,
                presets: { ...this.storyPresets },
                parts: numParts,
                batches: numBatches,
                storyParts: this.storyParts,
                referenceImage: this.storyUploadedImage,
                results: this.storyResults
            });

        } catch (error) {
            console.error('❌ Story Generation Error:', error);
            this.showToast(error.message, 'error');
            if (resultsContainer) {
                resultsContainer.innerHTML = `
                    <div class="empty-state">
                        <p>Error: ${error.message}</p>
                    </div>
                `;
            }
        } finally {
            if (loadingState) loadingState.hidden = true;
            if (btnGenerateStory) btnGenerateStory.disabled = false;
        }
    }

    displayStoryResults() {
        const container = document.getElementById('story-results-container');
        if (!container) return;

        container.innerHTML = '';

        this.storyResults.forEach((batch, batchIdx) => {
            const batchGroup = document.createElement('div');
            batchGroup.className = 'story-batch-group';

            // Batch header (only show if multiple batches)
            if (this.storyResults.length > 1) {
                batchGroup.innerHTML = `
                    <div class="story-batch-header">
                        <h3>Version ${batchIdx + 1}</h3>
                        <span class="story-batch-badge">${batch.results.filter(r => !r.error).length} images</span>
                    </div>
                `;
            }

            // Image grid (horizontal scroll)
            const imageGrid = document.createElement('div');
            imageGrid.className = 'story-image-grid';

            batch.results.forEach((result, partIdx) => {
                if (result.error) {
                    // Error placeholder
                    const errorCard = document.createElement('div');
                    errorCard.className = 'story-image-card error';
                    errorCard.innerHTML = `
                        <div class="story-image-number">${partIdx + 1}</div>
                        <div style="padding: 20px; text-align: center; color: var(--text-muted);">
                            <p>Failed</p>
                            <small>${result.error}</small>
                        </div>
                    `;
                    imageGrid.appendChild(errorCard);
                    return;
                }

                const card = this.createStoryImageCard(result, batchIdx, partIdx);
                imageGrid.appendChild(card);
            });

            batchGroup.appendChild(imageGrid);
            container.appendChild(batchGroup);
        });
    }

    createStoryImageCard(result, batchIdx, partIdx) {
        const card = document.createElement('div');
        card.className = 'story-image-card';

        const dataUrl = api.toDataUrl(result.imageData, result.mimeType);
        const partTitle = result.partTitle || `Part ${partIdx + 1}`;
        const partContent = result.partContent || '';

        card.innerHTML = `
            <div class="story-image-number">${partIdx + 1}</div>
            <div class="story-part-info">${partTitle}\n\n${partContent.substring(0, 150)}${partContent.length > 150 ? '...' : ''}</div>
            <img src="${dataUrl}" alt="Story part ${partIdx + 1}">
            <div class="story-image-card-actions">
                <button class="btn-save" title="Save to Library">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
                <button class="btn-edit" title="Edit">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                </button>
                <button class="btn-download" title="Download">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                    </svg>
                </button>
            </div>
        `;

        // Event listeners
        card.querySelector('.btn-save').addEventListener('click', (e) => {
            e.stopPropagation();
            this.saveStoryImage(result, batchIdx, partIdx);
        });

        card.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            this.editImage(dataUrl);
        });

        card.querySelector('.btn-download').addEventListener('click', (e) => {
            e.stopPropagation();
            exportManager.downloadImage(dataUrl, `story_batch${batchIdx + 1}_part${partIdx + 1}`);
        });

        // Click to preview
        card.addEventListener('click', () => {
            // Flatten all results for navigation
            const allResults = this.storyResults.flatMap(b => b.results.filter(r => !r.error));
            const flatIndex = this.storyResults.slice(0, batchIdx).reduce((sum, b) =>
                sum + b.results.filter(r => !r.error).length, 0) +
                this.storyResults[batchIdx].results.slice(0, partIdx + 1).filter(r => !r.error).length - 1;

            this.currentResults = allResults;
            this.showImagePreview(dataUrl, result, flatIndex);
        });

        return card;
    }

    async saveStoryImage(result, batchIdx, partIdx) {
        const storyText = document.getElementById('story-text')?.value || '';
        await storage.saveImage({
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            prompt: storyText,
            focus: result.partTitle,
            style: this.storyPresets.style,
            presets: { ...this.storyPresets },
            storyPart: {
                batchIndex: batchIdx,
                partIndex: partIdx,
                title: result.partTitle,
                content: result.partContent
            }
        });
        this.showToast('Image saved to Library', 'success');
    }

    async saveAllStoryResults() {
        const storyText = document.getElementById('story-text')?.value || '';
        let savedCount = 0;

        for (const batch of this.storyResults) {
            for (const result of batch.results) {
                if (result.error) continue;
                await storage.saveImage({
                    dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                    prompt: storyText,
                    focus: result.partTitle,
                    style: this.storyPresets.style,
                    presets: { ...this.storyPresets }
                });
                savedCount++;
            }
        }
        this.showToast(`Saved ${savedCount} images`, 'success');
    }

    exportAllStoryResults() {
        const images = [];
        this.storyResults.forEach((batch, batchIdx) => {
            batch.results.forEach((result, partIdx) => {
                if (result.error) return;
                images.push({
                    dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                    filename: `story_batch${batchIdx + 1}_part${partIdx + 1}`
                });
            });
        });
        this.showExportModal(images);
    }

    // Thumbnail Lab Page
    setupThumbnailPage() {
        // Draft upload
        const uploadZone = document.getElementById('thumblab-upload-zone');
        const imageInput = document.getElementById('thumblab-image-input');
        const removeImage = document.getElementById('thumblab-remove-image');

        if (uploadZone) {
            uploadZone.addEventListener('click', () => imageInput?.click());
            uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
            uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
            uploadZone.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadZone.classList.remove('drag-over');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('image/')) this.handleThumbLabUpload(file);
            });
        }
        imageInput?.addEventListener('change', (e) => {
            if (e.target.files[0]) this.handleThumbLabUpload(e.target.files[0]);
        });
        removeImage?.addEventListener('click', () => {
            this.thumblabImage = null;
            document.getElementById('thumblab-uploaded-preview').hidden = true;
            if (uploadZone) uploadZone.hidden = false;
            if (imageInput) imageInput.value = '';
            this.updateThumbLabGenerateButtons();
        });

        // Face photo uploads (3 slots)
        document.querySelectorAll('.face-upload').forEach(zone => {
            const input = zone.querySelector('.face-input');
            const slot = parseInt(input?.dataset.slot);
            zone.addEventListener('click', () => input?.click());
            zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
            zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
            zone.addEventListener('drop', (e) => {
                e.preventDefault();
                zone.classList.remove('drag-over');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('image/')) this.handleThumbLabFaceUpload(file, slot);
            });
            input?.addEventListener('change', (e) => {
                if (e.target.files[0]) this.handleThumbLabFaceUpload(e.target.files[0], slot);
            });
        });
        document.querySelectorAll('.face-remove').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const slot = parseInt(btn.dataset.slot);
                this.thumblabFacePhotos[slot] = null;
                const slotEl = document.getElementById(`thumblab-face-slot-${slot}`);
                if (slotEl) {
                    slotEl.querySelector('.face-preview').hidden = true;
                    slotEl.querySelector('.face-upload').hidden = false;
                    const input = slotEl.querySelector('.face-input');
                    if (input) input.value = '';
                }
            });
        });

        // Reference upload
        const refZone = document.getElementById('thumblab-ref-upload-zone');
        const refInput = document.getElementById('thumblab-ref-input');
        const refRemove = document.getElementById('thumblab-ref-remove');
        if (refZone) {
            refZone.addEventListener('click', () => refInput?.click());
            refZone.addEventListener('dragover', (e) => { e.preventDefault(); refZone.classList.add('drag-over'); });
            refZone.addEventListener('dragleave', () => refZone.classList.remove('drag-over'));
            refZone.addEventListener('drop', (e) => {
                e.preventDefault();
                refZone.classList.remove('drag-over');
                const file = e.dataTransfer.files[0];
                if (file && file.type.startsWith('image/')) this.handleThumbLabRefUpload(file);
            });
        }
        refInput?.addEventListener('change', (e) => {
            if (e.target.files[0]) this.handleThumbLabRefUpload(e.target.files[0]);
        });
        refRemove?.addEventListener('click', () => {
            this.thumblabRefImage = null;
            document.getElementById('thumblab-ref-preview').hidden = true;
            if (refZone) refZone.hidden = false;
            if (refInput) refInput.value = '';
        });

        // Add New Batch button
        document.getElementById('btn-add-batch')?.addEventListener('click', () => this.addThumbLabBatchConfig());

        // Delegated handlers for batch results (regenerate + delete)
        const batchesContainer = document.getElementById('thumblab-batches-container');
        if (batchesContainer) {
            batchesContainer.addEventListener('click', (e) => {
                const regenBtn = e.target.closest('.btn-batch-regenerate');
                const deleteBtn = e.target.closest('.btn-batch-delete');
                if (regenBtn) {
                    const batchId = parseInt(regenBtn.closest('.thumblab-batch').dataset.batchId);
                    this.regenerateThumbLabBatch(batchId);
                } else if (deleteBtn) {
                    const batchId = parseInt(deleteBtn.closest('.thumblab-batch').dataset.batchId);
                    this.deleteThumbLabBatch(batchId);
                }
            });
        }

        // Save Style Guide button
        document.getElementById('btn-save-style-guide')?.addEventListener('click', () => this.saveStyleGuide());

        // Save/Export all buttons
        document.getElementById('btn-save-all-thumblab')?.addEventListener('click', () => this.saveAllThumbLabResults());
        document.getElementById('btn-export-all-thumblab')?.addEventListener('click', () => this.exportAllThumbLabResults());

        // Load saved style guides
        this.loadStyleGuides();

        // Create the first batch config box
        this.addThumbLabBatchConfig();
    }

    // ---- Dynamic Batch Config Box ----

    addThumbLabBatchConfig() {
        const batch = {
            id: this.thumblabNextBatchId++,
            settings: {
                text: { keepOriginal: true, lockPosition: true, instructions: '' },
                photo: { keepOriginal: true, instructions: '' },
                background: { keepCurrent: true, bgPreset: null, instructions: '' },
                light: { keepCurrent: true, instructions: '' }
            },
            editingNotes: '',
            variationCount: 4,
            results: [],
            status: 'pending'
        };
        this.thumblabBatches.push(batch);

        const container = document.getElementById('thumblab-batch-configs');
        if (!container) return;

        const box = this.createBatchConfigBox(batch);
        batch.configEl = box;
        container.appendChild(box);

        // Scroll the new box into view
        setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    }

    createBatchConfigBox(batch) {
        const box = document.createElement('div');
        box.className = 'thumblab-batch-config';
        box.dataset.batchId = batch.id;

        box.innerHTML = `
            <div class="batch-config-header">
                <span class="batch-config-title">Batch ${batch.id}</span>
                <button class="btn-batch-config-delete" title="Remove batch">&#10005;</button>
            </div>
            <div class="thumblab-tabs">
                <button class="thumblab-tab active" data-tab="text">Text</button>
                <button class="thumblab-tab" data-tab="photo">Photo</button>
                <button class="thumblab-tab" data-tab="background">BG</button>
                <button class="thumblab-tab" data-tab="lighting">Light</button>
            </div>
            <div class="thumblab-tab-panel active" data-panel="text">
                <div class="toggle-row">
                    <span class="toggle-label">Keep Original</span>
                    <label class="toggle-switch">
                        <input type="checkbox" class="batch-toggle" data-section="text" data-key="keepOriginal" data-controls="text" checked>
                        <span class="toggle-slider"></span>
                    </label>
                </div>
                <div class="toggle-row">
                    <span class="toggle-label">Lock Position</span>
                    <label class="toggle-switch">
                        <input type="checkbox" class="batch-toggle" data-section="text" data-key="lockPosition" checked>
                        <span class="toggle-slider"></span>
                    </label>
                </div>
                <div class="tab-change-controls batch-controls-text" hidden>
                    <textarea class="batch-textarea" data-section="text" placeholder="Describe text changes: font style, size, color, effects..." rows="4"></textarea>
                </div>
            </div>
            <div class="thumblab-tab-panel" data-panel="photo">
                <div class="toggle-row">
                    <span class="toggle-label">Keep Original</span>
                    <label class="toggle-switch">
                        <input type="checkbox" class="batch-toggle" data-section="photo" data-key="keepOriginal" data-controls="photo" checked>
                        <span class="toggle-slider"></span>
                    </label>
                </div>
                <div class="tab-change-controls batch-controls-photo" hidden>
                    <textarea class="batch-textarea" data-section="photo" placeholder="Describe photo changes: face size, placement, crop, expression..." rows="4"></textarea>
                </div>
            </div>
            <div class="thumblab-tab-panel" data-panel="background">
                <div class="toggle-row">
                    <span class="toggle-label">Keep Current</span>
                    <label class="toggle-switch">
                        <input type="checkbox" class="batch-toggle" data-section="background" data-key="keepCurrent" data-controls="background" checked>
                        <span class="toggle-slider"></span>
                    </label>
                </div>
                <div class="tab-change-controls batch-controls-background" hidden>
                    <label class="preset-sublabel">Background Preset</label>
                    <div class="preset-options batch-bg-presets">
                        <button class="preset-btn" data-value="dark">Dark</button>
                        <button class="preset-btn" data-value="gradient">Gradient</button>
                        <button class="preset-btn" data-value="vibrant">Vibrant</button>
                        <button class="preset-btn" data-value="warm">Warm</button>
                        <button class="preset-btn" data-value="cool">Cool</button>
                        <button class="preset-btn" data-value="blur">Blur</button>
                    </div>
                    <textarea class="batch-textarea" data-section="background" placeholder="Describe background changes: colors, mood, style..." rows="3"></textarea>
                </div>
            </div>
            <div class="thumblab-tab-panel" data-panel="lighting">
                <div class="toggle-row">
                    <span class="toggle-label">Keep Current</span>
                    <label class="toggle-switch">
                        <input type="checkbox" class="batch-toggle" data-section="light" data-key="keepCurrent" data-controls="lighting" checked>
                        <span class="toggle-slider"></span>
                    </label>
                </div>
                <div class="tab-change-controls batch-controls-lighting" hidden>
                    <textarea class="batch-textarea" data-section="light" placeholder="Describe lighting changes: direction, shadows, contrast, color grade..." rows="4"></textarea>
                </div>
            </div>
            <div class="thumblab-bottom-controls">
                <div class="preset-group">
                    <label class="preset-label">
                        Variations: <span class="batch-variation-count">4</span>
                        <span class="cost-estimate batch-cost-estimate">~$0.54</span>
                    </label>
                    <input type="range" class="slider batch-variation-slider" min="1" max="10" value="4">
                </div>
                <button class="btn-generate batch-btn-generate" disabled>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <path d="M3 15l4-4a2 2 0 012.8 0L14 15" />
                        <path d="M14 13l1-1a2 2 0 012.8 0L21 15" />
                    </svg>
                    <span>Generate Batch ${batch.id}</span>
                </button>
            </div>
        `;

        // --- Wire up all events scoped to this box ---

        // Delete config box
        box.querySelector('.btn-batch-config-delete').addEventListener('click', () => {
            this.removeBatchConfig(batch.id);
        });

        // Tab switching (scoped)
        box.querySelectorAll('.thumblab-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                box.querySelectorAll('.thumblab-tab').forEach(t => t.classList.remove('active'));
                box.querySelectorAll('.thumblab-tab-panel').forEach(p => p.classList.remove('active'));
                tab.classList.add('active');
                const panel = box.querySelector(`.thumblab-tab-panel[data-panel="${tab.dataset.tab}"]`);
                if (panel) panel.classList.add('active');
            });
        });

        // Toggles (scoped)
        box.querySelectorAll('.batch-toggle').forEach(toggle => {
            toggle.addEventListener('change', () => {
                const section = toggle.dataset.section;
                const key = toggle.dataset.key;
                batch.settings[section][key] = toggle.checked;
                const controlsPanel = toggle.dataset.controls;
                if (controlsPanel) {
                    const controls = box.querySelector(`.batch-controls-${controlsPanel}`);
                    if (controls) controls.hidden = toggle.checked;
                }
            });
        });

        // Textareas (scoped)
        box.querySelectorAll('.batch-textarea').forEach(textarea => {
            textarea.addEventListener('input', () => {
                batch.settings[textarea.dataset.section].instructions = textarea.value;
            });
        });

        // BG preset buttons (scoped, toggle-off)
        box.querySelectorAll('.batch-bg-presets .preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.classList.contains('active')) {
                    btn.classList.remove('active');
                    batch.settings.background.bgPreset = null;
                } else {
                    box.querySelectorAll('.batch-bg-presets .preset-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    batch.settings.background.bgPreset = btn.dataset.value;
                }
            });
        });

        // Variation slider (scoped)
        const slider = box.querySelector('.batch-variation-slider');
        const countEl = box.querySelector('.batch-variation-count');
        const costEl = box.querySelector('.batch-cost-estimate');
        slider?.addEventListener('input', () => {
            batch.variationCount = parseInt(slider.value);
            if (countEl) countEl.textContent = slider.value;
            if (costEl) costEl.textContent = `~$${api.estimateCost(slider.value)}`;
        });

        // Generate button (scoped)
        const genBtn = box.querySelector('.batch-btn-generate');
        if (genBtn) {
            genBtn.disabled = !this.thumblabImage;
            genBtn.addEventListener('click', () => this.generateThumbLabBatch(batch.id));
        }

        return box;
    }

    removeBatchConfig(batchId) {
        // Don't remove if it's the only one
        if (this.thumblabBatches.length <= 1) {
            this.showToast('You need at least one batch', 'warning');
            return;
        }
        // Remove from state
        this.thumblabBatches = this.thumblabBatches.filter(b => b.id !== batchId);
        // Remove config box from DOM
        const box = document.querySelector(`.thumblab-batch-config[data-batch-id="${batchId}"]`);
        if (box) box.remove();
        // Remove results section from DOM
        const resultEl = document.querySelector(`.thumblab-batch[data-batch-id="${batchId}"]`);
        if (resultEl) resultEl.remove();
        // If no results left
        if (!document.querySelector('.thumblab-batch')) {
            const emptyState = document.getElementById('thumblab-empty-state');
            if (emptyState) emptyState.hidden = false;
            const resultsActions = document.getElementById('thumblab-results-actions');
            if (resultsActions) resultsActions.hidden = true;
        }
    }

    updateThumbLabGenerateButtons() {
        document.querySelectorAll('.batch-btn-generate').forEach(btn => {
            btn.disabled = !this.thumblabImage;
        });
    }

    handleThumbLabUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.thumblabImage = e.target.result;
            document.getElementById('thumblab-preview-image').src = this.thumblabImage;
            document.getElementById('thumblab-uploaded-preview').hidden = false;
            document.getElementById('thumblab-upload-zone').hidden = true;
            this.updateThumbLabGenerateButtons();
        };
        reader.readAsDataURL(file);
    }

    handleThumbLabFaceUpload(file, slot) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.thumblabFacePhotos[slot] = e.target.result;
            const slotEl = document.getElementById(`thumblab-face-slot-${slot}`);
            if (slotEl) {
                const preview = slotEl.querySelector('.face-preview');
                preview.querySelector('img').src = e.target.result;
                preview.hidden = false;
                slotEl.querySelector('.face-upload').hidden = true;
            }
        };
        reader.readAsDataURL(file);
    }

    handleThumbLabRefUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.thumblabRefImage = e.target.result;
            document.getElementById('thumblab-ref-image').src = this.thumblabRefImage;
            document.getElementById('thumblab-ref-preview').hidden = false;
            document.getElementById('thumblab-ref-upload-zone').hidden = true;
        };
        reader.readAsDataURL(file);
    }

    // ---- Batch Generation ----

    async generateThumbLabBatch(batchId) {
        const batch = this.thumblabBatches.find(b => b.id === batchId);
        if (!batch) return;

        if (!this.thumblabImage) {
            this.showToast('Please upload a draft thumbnail', 'warning');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        const editingNotes = document.getElementById('thumblab-editing-notes')?.value.trim() || '';
        batch.editingNotes = editingNotes;

        const configBox = batch.configEl || document.querySelector(`.thumblab-batch-config[data-batch-id="${batchId}"]`);
        const batchesContainer = document.getElementById('thumblab-batches-container');
        const loadingState = document.getElementById('thumblab-loading-state');
        const resultsActions = document.getElementById('thumblab-results-actions');
        const progressFill = document.getElementById('thumblab-progress-fill');
        const loadingCount = document.getElementById('thumblab-loading-count');
        const loadingTotal = document.getElementById('thumblab-loading-total');
        const genBtn = configBox?.querySelector('.batch-btn-generate');

        console.log('%c🖼️ Starting Thumbnail Lab Batch ' + batch.id + '...', 'color: #6366f1; font-weight: bold');
        console.log(`   🔢 Total: ${batch.variationCount}`);
        console.log(`   📊 Settings:`, batch.settings);

        batch.status = 'generating';
        if (configBox) configBox.classList.add('batch-generating');

        // Hide empty state
        const emptyState = document.getElementById('thumblab-empty-state');
        if (emptyState) emptyState.hidden = true;

        // Create or find results section
        let batchEl = document.querySelector(`.thumblab-batch[data-batch-id="${batchId}"]`);
        if (!batchEl) {
            batchEl = this.renderBatchSection(batch);
            if (batchesContainer) batchesContainer.appendChild(batchEl);
        }

        // Show loading
        if (genBtn) genBtn.disabled = true;
        if (loadingState) loadingState.hidden = false;
        if (loadingTotal) loadingTotal.textContent = batch.variationCount;
        if (loadingCount) loadingCount.textContent = '0';
        if (progressFill) progressFill.style.width = '0%';

        try {
            const startTime = Date.now();

            const options = {
                draftImage: this.thumblabImage,
                facePhotos: this.thumblabFacePhotos,
                referenceImage: this.thumblabRefImage || null,
                settings: batch.settings,
                editingNotes: batch.editingNotes
            };

            const results = await api.generateThumbnailLabVariations(options, batch.variationCount, (current, _) => {
                if (progressFill) progressFill.style.width = `${(current / batch.variationCount) * 100}%`;
                if (loadingCount) loadingCount.textContent = current;
            });

            batch.results = results.filter(r => !r.error);
            batch.status = 'done';
            if (configBox) { configBox.classList.remove('batch-generating'); configBox.classList.add('batch-done'); }
            const duration = ((Date.now() - startTime) / 1000).toFixed(1);

            // Update results section summary
            const summaryEl = batchEl.querySelector('.batch-summary');
            if (summaryEl) summaryEl.textContent = this.buildBatchSummary(batch.settings);

            const batchGrid = batchEl.querySelector('.results-grid');
            if (batch.results.length === 0) {
                batch.status = 'error';
                batchEl.classList.add('batch-error');
                if (configBox) { configBox.classList.remove('batch-done'); configBox.classList.add('batch-error'); }
                if (batchGrid) batchGrid.innerHTML = '<div class="empty-state"><p>Generation failed. Please try again.</p></div>';
            } else {
                console.log(`%c✅ Batch ${batch.id}: Generated ${batch.results.length} thumbnails in ${duration}s`, 'color: #22c55e; font-weight: bold');
                if (batchGrid) {
                    batchGrid.innerHTML = '';
                    batch.results.forEach((result, index) => {
                        const card = this.createThumbLabResultCard(result, index, batch);
                        batchGrid.appendChild(card);
                    });
                }

                if (resultsActions) resultsActions.hidden = false;

                const saveGuideBtn = document.getElementById('btn-save-style-guide');
                if (saveGuideBtn) saveGuideBtn.hidden = false;

                await storage.addToHistory({
                    type: 'thumblab',
                    batchId: batch.id,
                    settings: JSON.parse(JSON.stringify(batch.settings)),
                    variations: batch.variationCount,
                    results: batch.results.map(r => r.imageData)
                });
            }

            this.showToast(`Batch ${batch.id}: Created ${batch.results.length} thumbnails`, 'success');
        } catch (error) {
            console.error('❌ Thumbnail Lab Batch Error:', error);
            batch.status = 'error';
            batchEl.classList.add('batch-error');
            if (configBox) { configBox.classList.remove('batch-generating'); configBox.classList.add('batch-error'); }
            this.showToast(error.message, 'error');
            const batchGrid = batchEl.querySelector('.results-grid');
            if (batchGrid) batchGrid.innerHTML = `<div class="empty-state"><p>Error: ${error.message}</p></div>`;
        } finally {
            if (loadingState) loadingState.hidden = true;
            if (genBtn) genBtn.disabled = !this.thumblabImage;
        }
    }

    renderBatchSection(batch) {
        const section = document.createElement('div');
        section.className = 'thumblab-batch';
        section.dataset.batchId = batch.id;

        const summary = this.buildBatchSummary(batch.settings);

        section.innerHTML = `
            <div class="batch-header">
                <h3>Batch ${batch.id}</h3>
                <span class="batch-summary">${summary}</span>
                <div class="batch-actions">
                    <button class="btn-batch-regenerate" title="Re-generate">&#8635;</button>
                    <button class="btn-batch-delete" title="Delete results">&#10005;</button>
                </div>
            </div>
            <div class="results-grid thumblab-results-grid"></div>
        `;

        return section;
    }

    buildBatchSummary(settings) {
        const parts = [];
        if (settings.text) parts.push(`Text: ${settings.text.keepOriginal ? 'kept' : 'changed'}`);
        if (settings.photo) parts.push(`Photo: ${settings.photo.keepOriginal ? 'kept' : 'changed'}`);
        if (settings.background) {
            parts.push(settings.background.keepCurrent ? 'BG: kept' : `BG: ${settings.background.bgPreset || 'custom'}`);
        }
        if (settings.light) parts.push(`Light: ${settings.light.keepCurrent ? 'kept' : 'changed'}`);
        return parts.join(' | ');
    }

    async regenerateThumbLabBatch(batchId) {
        const batch = this.thumblabBatches.find(b => b.id === batchId);
        if (!batch) return;

        if (!this.thumblabImage) {
            this.showToast('Please upload a draft thumbnail', 'warning');
            return;
        }

        const batchEl = document.querySelector(`.thumblab-batch[data-batch-id="${batchId}"]`);
        if (!batchEl) return;

        const batchGrid = batchEl.querySelector('.results-grid');
        const loadingState = document.getElementById('thumblab-loading-state');
        const progressFill = document.getElementById('thumblab-progress-fill');
        const loadingCount = document.getElementById('thumblab-loading-count');
        const loadingTotal = document.getElementById('thumblab-loading-total');

        batchEl.classList.remove('batch-error');
        batch.status = 'generating';

        if (batchGrid) batchGrid.innerHTML = '';
        if (loadingState) loadingState.hidden = false;
        if (loadingTotal) loadingTotal.textContent = batch.variationCount;
        if (loadingCount) loadingCount.textContent = '0';
        if (progressFill) progressFill.style.width = '0%';

        try {
            const options = {
                draftImage: this.thumblabImage,
                facePhotos: this.thumblabFacePhotos,
                referenceImage: this.thumblabRefImage || null,
                settings: batch.settings,
                editingNotes: batch.editingNotes
            };

            const results = await api.generateThumbnailLabVariations(options, batch.variationCount, (current, _) => {
                if (progressFill) progressFill.style.width = `${(current / batch.variationCount) * 100}%`;
                if (loadingCount) loadingCount.textContent = current;
            });

            batch.results = results.filter(r => !r.error);
            batch.status = 'done';

            if (batch.results.length === 0) {
                batch.status = 'error';
                batchEl.classList.add('batch-error');
                if (batchGrid) batchGrid.innerHTML = '<div class="empty-state"><p>Generation failed. Please try again.</p></div>';
            } else {
                if (batchGrid) {
                    batchGrid.innerHTML = '';
                    batch.results.forEach((result, index) => {
                        const card = this.createThumbLabResultCard(result, index, batch);
                        batchGrid.appendChild(card);
                    });
                }
            }

            this.showToast(`Batch ${batch.id} re-generated: ${batch.results.length} thumbnails`, 'success');
        } catch (error) {
            console.error('❌ Regenerate Batch Error:', error);
            batch.status = 'error';
            batchEl.classList.add('batch-error');
            this.showToast(error.message, 'error');
            if (batchGrid) batchGrid.innerHTML = `<div class="empty-state"><p>Error: ${error.message}</p></div>`;
        } finally {
            if (loadingState) loadingState.hidden = true;
        }
    }

    deleteThumbLabBatch(batchId) {
        const batchEl = document.querySelector(`.thumblab-batch[data-batch-id="${batchId}"]`);
        if (batchEl) batchEl.remove();

        const batch = this.thumblabBatches.find(b => b.id === batchId);
        if (batch) batch.results = [];

        if (!document.querySelector('.thumblab-batch')) {
            const emptyState = document.getElementById('thumblab-empty-state');
            if (emptyState) emptyState.hidden = false;
            const resultsActions = document.getElementById('thumblab-results-actions');
            if (resultsActions) resultsActions.hidden = true;
        }

        this.showToast('Batch results deleted', 'success');
    }

    createThumbLabResultCard(result, index, batch) {
        const card = document.createElement('div');
        card.className = 'result-card';

        card.innerHTML = `
            <img src="${api.toDataUrl(result.imageData, result.mimeType)}" alt="Thumbnail ${index + 1}">
            <div class="result-card-actions">
                <button class="btn-save" title="Save to Library">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
                <button class="btn-edit" title="Edit in Editor">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                </button>
                <button class="btn-download" title="Download">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                    </svg>
                </button>
            </div>
        `;

        const dataUrl = api.toDataUrl(result.imageData, result.mimeType);

        card.querySelector('.btn-save').addEventListener('click', (e) => {
            e.stopPropagation();
            this.saveThumbLabImage(result, batch);
        });

        card.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            this.editImage(dataUrl);
        });

        card.querySelector('.btn-download').addEventListener('click', (e) => {
            e.stopPropagation();
            exportManager.downloadImage(dataUrl, `thumblab_b${batch.id}_${index + 1}`);
        });

        card.addEventListener('click', () => {
            this.currentResults = batch.results.filter(r => !r.error);
            this.showImagePreview(dataUrl, result, index);
        });

        return card;
    }

    async saveThumbLabImage(result, batch) {
        await storage.saveImage({
            blob: null,
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            prompt: 'Thumbnail Lab generation',
            style: 'thumbnail-lab',
            presets: JSON.parse(JSON.stringify(batch.settings))
        });
        this.showToast('Image saved to Library', 'success');
    }

    async saveAllThumbLabResults() {
        let totalSaved = 0;
        for (const batch of this.thumblabBatches) {
            const validResults = batch.results.filter(r => !r.error);
            for (const result of validResults) {
                await storage.saveImage({
                    dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                    prompt: `Thumbnail Lab - Batch ${batch.id}`,
                    style: 'thumbnail-lab',
                    presets: JSON.parse(JSON.stringify(batch.settings))
                });
                totalSaved++;
            }
        }
        this.showToast(`Saved ${totalSaved} images from ${this.thumblabBatches.length} batches`, 'success');
    }

    exportAllThumbLabResults() {
        const images = [];
        for (const batch of this.thumblabBatches) {
            const validResults = batch.results.filter(r => !r.error);
            validResults.forEach((result, i) => {
                images.push({
                    dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                    filename: `thumblab_b${batch.id}_${i + 1}`
                });
            });
        }
        this.showExportModal(images);
    }

    async saveStyleGuide() {
        const name = prompt('Name this Style Guide:');
        if (!name) return;

        const latestBatch = [...this.thumblabBatches].reverse().find(b => b.results.length > 0);
        const sampleImage = latestBatch?.results.find(r => !r.error);
        const guide = {
            name,
            presets: JSON.parse(JSON.stringify(latestBatch?.settings || this.thumblabBatches[0]?.settings || {})),
            basePrompt: document.getElementById('thumblab-editing-notes')?.value.trim() || '',
            sampleImageUrl: sampleImage ? api.toDataUrl(sampleImage.imageData, sampleImage.mimeType) : null,
            createdAt: new Date().toISOString()
        };

        await storage.saveStyle(guide);
        this.showToast(`Style Guide "${name}" saved!`, 'success');
        this.loadStyleGuides();
    }

    async loadStyleGuides() {
        const styles = await storage.getAllStyles();
        this.thumblabStyleGuides = styles || [];
        const list = document.getElementById('thumblab-style-guides-list');
        if (!list) return;

        if (this.thumblabStyleGuides.length === 0) {
            list.innerHTML = '<p class="empty-hint">No saved style guides yet</p>';
            return;
        }

        list.innerHTML = '';
        this.thumblabStyleGuides.forEach(guide => {
            const card = document.createElement('div');
            card.className = 'style-guide-card';

            const date = guide.createdAt ? new Date(guide.createdAt).toLocaleDateString() : '';
            const previewSrc = guide.sampleImageUrl || '';

            card.innerHTML = `
                ${previewSrc ? `<img class="guide-preview" src="${previewSrc}" alt="${guide.name}">` : '<div class="guide-preview"></div>'}
                <div class="guide-info">
                    <div class="guide-name">${guide.name || 'Untitled'}</div>
                    <div class="guide-date">${date}</div>
                </div>
                <div class="guide-actions">
                    <button class="btn-load-guide">Load</button>
                    <button class="btn-delete-guide">Del</button>
                </div>
            `;

            card.querySelector('.btn-load-guide').addEventListener('click', () => this.applyStyleGuide(guide));
            card.querySelector('.btn-delete-guide').addEventListener('click', () => this.deleteStyleGuide(guide.id));

            list.appendChild(card);
        });
    }

    applyStyleGuide(guide) {
        if (!guide.presets) return;

        // Create a new batch config with the guide's settings
        const batch = {
            id: this.thumblabNextBatchId++,
            settings: JSON.parse(JSON.stringify(guide.presets)),
            editingNotes: guide.basePrompt || '',
            variationCount: 4,
            results: [],
            status: 'pending'
        };
        this.thumblabBatches.push(batch);

        const container = document.getElementById('thumblab-batch-configs');
        if (!container) return;

        const box = this.createBatchConfigBox(batch);
        batch.configEl = box;
        container.appendChild(box);

        // Restore UI state in the new box
        const restoreMap = {
            text: { key: 'keepOriginal', controls: 'text' },
            photo: { key: 'keepOriginal', controls: 'photo' },
            background: { key: 'keepCurrent', controls: 'background' },
            light: { key: 'keepCurrent', controls: 'lighting' }
        };

        Object.entries(restoreMap).forEach(([section, { key, controls }]) => {
            const settings = batch.settings[section];
            if (!settings) return;
            const toggle = box.querySelector(`.batch-toggle[data-section="${section}"][data-key="${key}"]`);
            if (toggle) {
                toggle.checked = settings[key];
                const controlsEl = box.querySelector(`.batch-controls-${controls}`);
                if (controlsEl) controlsEl.hidden = settings[key];
            }
            const textarea = box.querySelector(`.batch-textarea[data-section="${section}"]`);
            if (textarea) textarea.value = settings.instructions || '';
        });

        // Restore lock position
        const lockToggle = box.querySelector('.batch-toggle[data-section="text"][data-key="lockPosition"]');
        if (lockToggle && batch.settings.text) lockToggle.checked = batch.settings.text.lockPosition !== false;

        // Restore BG preset
        box.querySelectorAll('.batch-bg-presets .preset-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === batch.settings.background?.bgPreset);
        });

        // Restore editing notes
        if (guide.basePrompt) {
            const notesEl = document.getElementById('thumblab-editing-notes');
            if (notesEl) notesEl.value = guide.basePrompt;
        }

        setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
        this.showToast(`Style Guide "${guide.name}" loaded as Batch ${batch.id}!`, 'success');
    }

    async deleteStyleGuide(id) {
        await storage.deleteStyle(id);
        this.showToast('Style Guide deleted', 'success');
        this.loadStyleGuides();
    }

    // Simple Generates Page
    setupGeneratesPage() {
        const variationSlider = document.getElementById('generates-variation-slider');
        const variationCount = document.getElementById('generates-variation-count');
        const costEstimate = document.getElementById('generates-cost-estimate');
        const btnGenerate = document.getElementById('btn-generates');

        // Variation slider
        variationSlider?.addEventListener('input', () => {
            const count = variationSlider.value;
            if (variationCount) variationCount.textContent = count;
            if (costEstimate) costEstimate.textContent = `~$${api.estimateCost(count)}`;
        });

        // Generate button
        btnGenerate?.addEventListener('click', () => this.generateSimple());

        // Save/Export all buttons
        document.getElementById('btn-save-all-generates')?.addEventListener('click', () => this.saveAllGeneratesResults());
        document.getElementById('btn-export-all-generates')?.addEventListener('click', () => this.exportAllGeneratesResults());
    }

    async generateSimple() {
        const prompt = document.getElementById('generates-prompt')?.value.trim();

        if (!prompt) {
            this.showToast('Please enter a prompt', 'warning');
            console.log('⚠️ Generation cancelled: No prompt provided');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        const count = parseInt(document.getElementById('generates-variation-slider')?.value || 4);

        const btnGenerate = document.getElementById('btn-generates');
        const resultsGrid = document.getElementById('generates-results-grid');
        const loadingState = document.getElementById('generates-loading-state');
        const resultsActions = document.getElementById('generates-results-actions');
        const progressFill = document.getElementById('generates-progress-fill');
        const loadingCount = document.getElementById('generates-loading-count');

        console.log('%c🎨 Starting Simple Generation...', 'color: #6366f1; font-weight: bold');
        console.log(`   📝 Prompt: "${prompt.substring(0, 80)}${prompt.length > 80 ? '...' : ''}"`);
        console.log(`   🔢 Variations: ${count}`);

        // Show loading
        if (btnGenerate) btnGenerate.disabled = true;
        if (resultsGrid) resultsGrid.innerHTML = '';
        if (loadingState) loadingState.hidden = false;
        if (resultsActions) resultsActions.hidden = true;
        if (loadingCount) loadingCount.textContent = count;
        if (progressFill) progressFill.style.width = '0%';

        this.generatesResults = [];

        try {
            const startTime = Date.now();

            // Generate images using the simple generateImage method
            const results = await api.generateVariations({ prompt, style: 'auto' }, count, (current, total) => {
                if (progressFill) {
                    progressFill.style.width = `${(current / total) * 100}%`;
                }
                console.log(`   ⏳ Progress: ${current}/${total}`);
            });

            this.generatesResults = results.filter(r => !r.error);

            const duration = ((Date.now() - startTime) / 1000).toFixed(1);

            if (this.generatesResults.length === 0) {
                console.log('❌ Generation failed: No valid results');
                if (resultsGrid) {
                    resultsGrid.innerHTML = `
                        <div class="empty-state">
                            <p>Generation failed. Please try again.</p>
                        </div>
                    `;
                }
            } else {
                console.log(`%c✅ Generated ${this.generatesResults.length} images in ${duration}s`, 'color: #22c55e; font-weight: bold');
                if (resultsGrid) {
                    resultsGrid.innerHTML = '';
                    this.generatesResults.forEach((result, index) => {
                        const card = this.createGeneratesResultCard(result, index);
                        resultsGrid.appendChild(card);
                    });
                }
                if (resultsActions) resultsActions.hidden = false;

                // Save to history
                await storage.addToHistory({
                    type: 'generates',
                    prompt,
                    variations: count,
                    results: this.generatesResults.map(r => r.imageData)
                });
            }

            this.showToast(`Generated ${this.generatesResults.length} images`, 'success');
        } catch (error) {
            console.error('❌ Generation Error:', error);
            this.showToast(error.message, 'error');
            if (resultsGrid) {
                resultsGrid.innerHTML = `
                    <div class="empty-state">
                        <p>Error: ${error.message}</p>
                    </div>
                `;
            }
        } finally {
            if (loadingState) loadingState.hidden = true;
            if (btnGenerate) btnGenerate.disabled = false;
        }
    }

    createGeneratesResultCard(result, index) {
        const card = document.createElement('div');
        card.className = 'result-card';

        card.innerHTML = `
            <img src="${api.toDataUrl(result.imageData, result.mimeType)}" alt="Generated image ${index + 1}">
            <div class="result-card-actions">
                <button class="btn-save" title="Save to Library">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
                <button class="btn-edit" title="Edit in Editor">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                </button>
                <button class="btn-download" title="Download">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                    </svg>
                </button>
            </div>
        `;

        const dataUrl = api.toDataUrl(result.imageData, result.mimeType);

        card.querySelector('.btn-save').addEventListener('click', (e) => {
            e.stopPropagation();
            this.saveGeneratesImage(result, index);
        });

        card.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            this.editImage(dataUrl);
        });

        card.querySelector('.btn-download').addEventListener('click', (e) => {
            e.stopPropagation();
            exportManager.downloadImage(dataUrl, `generated_simple_${index + 1}`);
        });

        // Click to open fullscreen preview
        card.addEventListener('click', () => {
            this.currentResults = this.generatesResults;
            this.showImagePreview(dataUrl, result, index);
        });

        return card;
    }

    async saveGeneratesImage(result, index) {
        const prompt = document.getElementById('generates-prompt')?.value || '';
        await storage.saveImage({
            blob: null,
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            prompt: prompt,
            style: 'simple-generate'
        });
        this.showToast('Image saved to Library', 'success');
    }

    async saveAllGeneratesResults() {
        const prompt = document.getElementById('generates-prompt')?.value || '';
        for (const result of this.generatesResults) {
            await storage.saveImage({
                dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                prompt: prompt,
                style: 'simple-generate'
            });
        }
        this.showToast(`Saved ${this.generatesResults.length} images`, 'success');
    }

    exportAllGeneratesResults() {
        const images = this.generatesResults.map((result, i) => ({
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            filename: `generated_simple_${i + 1}`
        }));
        this.showExportModal(images);
    }

    // ==================== Editing Page ====================
    setupEditingPage() {
        const uploadZone = document.getElementById('editing-upload-zone');
        const imageInput = document.getElementById('editing-image-input');
        const removeImage = document.getElementById('editing-remove-image');
        const variationSlider = document.getElementById('editing-variation-slider');
        const variationCount = document.getElementById('editing-variation-count');
        const costEstimate = document.getElementById('editing-cost-estimate');
        const btnGenerate = document.getElementById('btn-editing-generate');

        // Upload zone click
        uploadZone?.addEventListener('click', () => imageInput?.click());

        // File input change
        imageInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.handleEditingUpload(file);
        });

        // Drag & drop
        uploadZone?.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadZone.classList.add('drag-over');
        });
        uploadZone?.addEventListener('dragleave', () => {
            uploadZone.classList.remove('drag-over');
        });
        uploadZone?.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadZone.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file && file.type.startsWith('image/')) {
                this.handleEditingUpload(file);
            }
        });

        // Remove image
        removeImage?.addEventListener('click', () => {
            this.editingImage = null;
            document.getElementById('editing-uploaded-preview').hidden = true;
            document.getElementById('editing-upload-zone').hidden = false;
            if (btnGenerate) btnGenerate.disabled = true;
        });

        // Variation slider
        variationSlider?.addEventListener('input', () => {
            const count = variationSlider.value;
            if (variationCount) variationCount.textContent = count;
            if (costEstimate) costEstimate.textContent = `~$${api.estimateCost(count)}`;
        });

        // Reference image upload
        const refUploadZone = document.getElementById('editing-ref-upload-zone');
        const refImageInput = document.getElementById('editing-ref-image-input');
        const refRemove = document.getElementById('editing-ref-remove');

        refUploadZone?.addEventListener('click', () => refImageInput?.click());

        refImageInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.handleEditingRefUpload(file);
        });

        refUploadZone?.addEventListener('dragover', (e) => {
            e.preventDefault();
            refUploadZone.classList.add('drag-over');
        });
        refUploadZone?.addEventListener('dragleave', () => {
            refUploadZone.classList.remove('drag-over');
        });
        refUploadZone?.addEventListener('drop', (e) => {
            e.preventDefault();
            refUploadZone.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file && file.type.startsWith('image/')) {
                this.handleEditingRefUpload(file);
            }
        });

        refRemove?.addEventListener('click', () => {
            this.editingRefImage = null;
            document.getElementById('editing-ref-preview').hidden = true;
            document.getElementById('editing-ref-upload-zone').hidden = false;
        });

        // Generate button
        btnGenerate?.addEventListener('click', () => this.generateEditing());

        // Save/Export all buttons
        document.getElementById('btn-save-all-editing')?.addEventListener('click', () => this.saveAllEditingResults());
        document.getElementById('btn-export-all-editing')?.addEventListener('click', () => this.exportAllEditingResults());
    }

    handleEditingUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.editingImage = e.target.result;
            document.getElementById('editing-preview-image').src = this.editingImage;
            document.getElementById('editing-uploaded-preview').hidden = false;
            document.getElementById('editing-upload-zone').hidden = true;
            const btnGenerate = document.getElementById('btn-editing-generate');
            if (btnGenerate) btnGenerate.disabled = false;
        };
        reader.readAsDataURL(file);
    }

    handleEditingRefUpload(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            this.editingRefImage = e.target.result;
            document.getElementById('editing-ref-preview-image').src = this.editingRefImage;
            document.getElementById('editing-ref-preview').hidden = false;
            document.getElementById('editing-ref-upload-zone').hidden = true;
        };
        reader.readAsDataURL(file);
    }

    async generateEditing() {
        if (!this.editingImage) {
            this.showToast('Please upload an image to edit', 'warning');
            return;
        }

        const prompt = document.getElementById('editing-prompt')?.value.trim();
        if (!prompt) {
            this.showToast('Please describe your edit', 'warning');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        const count = parseInt(document.getElementById('editing-variation-slider')?.value || 3);

        const btnGenerate = document.getElementById('btn-editing-generate');
        const resultsGrid = document.getElementById('editing-results-grid');
        const loadingState = document.getElementById('editing-loading-state');
        const resultsActions = document.getElementById('editing-results-actions');
        const progressFill = document.getElementById('editing-progress-fill');
        const loadingCount = document.getElementById('editing-loading-count');
        const loadingTotal = document.getElementById('editing-loading-total');

        console.log('%c✏️ Starting Image Editing...', 'color: #6366f1; font-weight: bold');
        console.log(`   📝 Prompt: "${prompt.substring(0, 80)}${prompt.length > 80 ? '...' : ''}"`);
        console.log(`   🔢 Variations: ${count}`);

        // Show loading
        if (btnGenerate) btnGenerate.disabled = true;
        if (resultsGrid) resultsGrid.innerHTML = '';
        if (loadingState) loadingState.hidden = false;
        if (resultsActions) resultsActions.hidden = true;
        if (loadingCount) loadingCount.textContent = '0';
        if (loadingTotal) loadingTotal.textContent = count;
        if (progressFill) progressFill.style.width = '0%';

        this.editingResults = [];

        try {
            const startTime = Date.now();
            const imageBase64 = api.fromDataUrl(this.editingImage);
            const refBase64 = this.editingRefImage ? api.fromDataUrl(this.editingRefImage) : null;

            const results = await api.editImageVariations(imageBase64, prompt, count, (current, total) => {
                if (progressFill) progressFill.style.width = `${(current / total) * 100}%`;
                if (loadingCount) loadingCount.textContent = current;
                console.log(`   ⏳ Progress: ${current}/${total}`);
            }, refBase64);

            this.editingResults = results.filter(r => !r.error);

            const duration = ((Date.now() - startTime) / 1000).toFixed(1);

            if (this.editingResults.length === 0) {
                console.log('❌ Editing failed: No valid results');
                if (resultsGrid) {
                    resultsGrid.innerHTML = `
                        <div class="empty-state">
                            <p>Editing failed. Please try again.</p>
                        </div>
                    `;
                }
            } else {
                console.log(`%c✅ Edited ${this.editingResults.length} images in ${duration}s`, 'color: #22c55e; font-weight: bold');

                // Auto-save the original image so we can always find it later
                this.editingOriginalId = await storage.saveImage({
                    dataUrl: this.editingImage,
                    prompt: prompt,
                    style: 'editing-original',
                    isOriginal: true
                });
                console.log(`   📌 Original saved with ID: ${this.editingOriginalId}`);

                if (resultsGrid) {
                    resultsGrid.innerHTML = '';
                    this.editingResults.forEach((result, index) => {
                        const card = this.createEditingResultCard(result, index);
                        resultsGrid.appendChild(card);
                    });
                }
                if (resultsActions) resultsActions.hidden = false;

                await storage.addToHistory({
                    type: 'editing',
                    prompt,
                    variations: count,
                    results: this.editingResults.map(r => r.imageData)
                });
            }

            this.showToast(`Edited ${this.editingResults.length} images`, 'success');
        } catch (error) {
            console.error('❌ Editing Error:', error);
            this.showToast(error.message, 'error');
            if (resultsGrid) {
                resultsGrid.innerHTML = `
                    <div class="empty-state">
                        <p>Error: ${error.message}</p>
                    </div>
                `;
            }
        } finally {
            if (loadingState) loadingState.hidden = true;
            if (btnGenerate) btnGenerate.disabled = !this.editingImage;
        }
    }

    createEditingResultCard(result, index) {
        const card = document.createElement('div');
        card.className = 'result-card';

        card.innerHTML = `
            <img src="${api.toDataUrl(result.imageData, result.mimeType)}" alt="Edited image ${index + 1}">
            <div class="result-card-actions">
                <button class="btn-save" title="Save to Library">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                </button>
                <button class="btn-edit" title="Edit in Editor">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                </button>
                <button class="btn-download" title="Download">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                    </svg>
                </button>
                <button class="btn-style" title="Save Style Analysis">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <path d="M12 2a10 10 0 0 1 0 20"/>
                    </svg>
                </button>
            </div>
        `;

        const dataUrl = api.toDataUrl(result.imageData, result.mimeType);

        card.querySelector('.btn-save').addEventListener('click', (e) => {
            e.stopPropagation();
            this.saveEditingImage(result, index);
        });

        card.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            this.editImage(dataUrl);
        });

        card.querySelector('.btn-download').addEventListener('click', (e) => {
            e.stopPropagation();
            exportManager.downloadImage(dataUrl, `edited_${index + 1}`);
        });

        card.querySelector('.btn-style').addEventListener('click', (e) => {
            e.stopPropagation();
            this.analyzeAndSaveEditingStyle(result, index);
        });

        card.addEventListener('click', () => {
            this.currentResults = this.editingResults;
            this.showImagePreview(dataUrl, result, index);
        });

        return card;
    }

    async saveEditingImage(result, index) {
        const prompt = document.getElementById('editing-prompt')?.value || '';
        await storage.saveImage({
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            prompt: prompt,
            style: 'image-editing',
            originalId: this.editingOriginalId || null
        });
        this.showToast('Image saved to Library', 'success');
    }

    async saveAllEditingResults() {
        const prompt = document.getElementById('editing-prompt')?.value || '';
        for (const result of this.editingResults) {
            await storage.saveImage({
                dataUrl: api.toDataUrl(result.imageData, result.mimeType),
                prompt: prompt,
                style: 'image-editing',
                originalId: this.editingOriginalId || null
            });
        }
        this.showToast(`Saved ${this.editingResults.length} images`, 'success');
    }

    exportAllEditingResults() {
        const images = this.editingResults.map((result, i) => ({
            dataUrl: api.toDataUrl(result.imageData, result.mimeType),
            filename: `edited_${i + 1}`
        }));
        this.showExportModal(images);
    }

    async analyzeAndSaveEditingStyle(result, index) {
        if (!this.editingImage) {
            this.showToast('Original image not found', 'error');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        this.showToast('Analyzing style differences...', 'info');

        try {
            const originalBase64 = api.fromDataUrl(this.editingImage);
            const editedBase64 = result.imageData;

            console.log('%c🎨 Analyzing editing style...', 'color: #6366f1; font-weight: bold');

            const analysis = await api.analyzeStyleDifference(originalBase64, editedBase64);

            await storage.saveStyle({
                originalImage: this.editingImage,
                editedImage: api.toDataUrl(result.imageData, result.mimeType),
                analysis: analysis,
                name: `Style from Edit #${index + 1}`
            });

            console.log('%c✅ Style analysis saved!', 'color: #22c55e; font-weight: bold');
            this.showToast('Style analysis saved! View in Thumb Styles page.', 'success');
        } catch (error) {
            console.error('❌ Style analysis failed:', error);
            this.showToast(`Style analysis failed: ${error.message}`, 'error');
        }
    }

    // ==================== Thumbnail Styles Page ====================
    setupThumbnailStylesPage() {
        // Dynamic page - no static event listeners needed
    }

    async loadThumbnailStyles() {
        const grid = document.getElementById('thumb-styles-grid');
        if (!grid) return;

        const styles = await storage.getAllStyles();

        // Sort newest first
        styles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (styles.length === 0) {
            grid.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 2a10 10 0 0 1 0 20" />
                    </svg>
                    <p>No saved styles yet</p>
                    <span class="empty-hint">Use "Save Style" on thumbnail results to analyze and save editing styles</span>
                </div>
            `;
            return;
        }

        grid.innerHTML = styles.map(style => `
            <div class="thumb-style-card" data-style-id="${style.id}">
                <div class="thumb-style-images">
                    <div class="thumb-style-image">
                        <span class="thumb-style-label">Original</span>
                        <img src="${style.originalImage}" alt="Original">
                    </div>
                    <div class="thumb-style-image">
                        <span class="thumb-style-label">Edited</span>
                        <img src="${style.editedImage}" alt="Edited">
                    </div>
                </div>
                <div class="thumb-style-analysis">
                    <pre>${style.analysis}</pre>
                </div>
                <div class="thumb-style-actions">
                    <button class="btn-copy" title="Copy analysis to clipboard">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="9" y="9" width="13" height="13" rx="2"/>
                            <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
                        </svg>
                        Copy
                    </button>
                    <button class="btn-delete" title="Delete style">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                        </svg>
                        Delete
                    </button>
                </div>
            </div>
        `).join('');

        // Attach event listeners
        grid.querySelectorAll('.thumb-style-card').forEach(card => {
            const styleId = parseInt(card.dataset.styleId);
            const style = styles.find(s => s.id === styleId);

            card.querySelector('.btn-copy').addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(style.analysis);
                    this.showToast('Analysis copied to clipboard', 'success');
                } catch {
                    // Fallback for non-HTTPS
                    const textarea = document.createElement('textarea');
                    textarea.value = style.analysis;
                    document.body.appendChild(textarea);
                    textarea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textarea);
                    this.showToast('Analysis copied to clipboard', 'success');
                }
            });

            card.querySelector('.btn-delete').addEventListener('click', async () => {
                await storage.deleteStyle(styleId);
                this.showToast('Style deleted', 'success');
                this.loadThumbnailStyles();
            });
        });
    }

    async analyzeAndSaveThumbnailStyle(result, index) {
        if (!this.thumblabImage) {
            this.showToast('Original thumbnail not found', 'error');
            return;
        }

        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        this.showToast('Analyzing style differences...', 'info');

        try {
            const originalBase64 = api.fromDataUrl(this.thumblabImage);
            const editedBase64 = result.imageData;

            console.log('%c🎨 Analyzing thumbnail style...', 'color: #6366f1; font-weight: bold');

            const analysis = await api.analyzeStyleDifference(originalBase64, editedBase64);

            await storage.saveStyle({
                originalImage: this.thumblabImage,
                editedImage: api.toDataUrl(result.imageData, result.mimeType),
                analysis: analysis,
                name: `Style from Thumbnail #${index + 1}`
            });

            console.log('%c✅ Style analysis saved!', 'color: #22c55e; font-weight: bold');
            this.showToast('Style analysis saved! View in Thumb Styles page.', 'success');
        } catch (error) {
            console.error('❌ Style analysis failed:', error);
            this.showToast(`Style analysis failed: ${error.message}`, 'error');
        }
    }

    // Templates Page
    setupTemplatesPage() {
        document.querySelectorAll('.templates-categories .category').forEach(cat => {
            cat.addEventListener('click', () => {
                document.querySelectorAll('.category').forEach(c => c.classList.remove('active'));
                cat.classList.add('active');
                this.loadTemplates(cat.dataset.category);
            });
        });
    }

    loadTemplates(category = 'all') {
        const templates = getTemplatesByCategory(category);
        const grid = document.getElementById('templates-grid');

        grid.innerHTML = templates.map(template => `
            <div class="template-card" data-template-id="${template.id}">
                <h3>${template.icon} ${template.name}</h3>
                <p>${template.description}</p>
                <code>${template.prompt}</code>
            </div>
        `).join('');

        grid.querySelectorAll('.template-card').forEach(card => {
            card.addEventListener('click', () => {
                const templateId = card.dataset.templateId;
                this.useTemplate(templateId);
            });
        });
    }

    useTemplate(templateId) {
        const template = getTemplateById(templateId);
        if (!template) return;

        // Prompt user for placeholder values
        const values = {};
        for (const placeholder of template.placeholders) {
            const value = prompt(`Enter value for "${placeholder}":`);
            if (value === null) return; // Cancelled
            values[placeholder] = value;
        }

        const filledPrompt = fillTemplate(template, values);
        const bookTextEl = document.getElementById('book-text');
        if (bookTextEl) {
            bookTextEl.value = filledPrompt;
        }
        this.showPage('generate');
        this.showToast('Template applied', 'success');
    }

    // Library Page
    setupLibraryPage() {
        const searchInput = document.getElementById('library-search');
        const sortSelect = document.getElementById('library-sort');
        const exportBtn = document.getElementById('btn-export-selected');

        searchInput?.addEventListener('input', () => this.loadLibrary());
        sortSelect?.addEventListener('change', () => this.loadLibrary());
        exportBtn?.addEventListener('click', () => this.exportSelectedLibraryImages());
    }

    async loadLibrary() {
        const sortBy = document.getElementById('library-sort')?.value || 'newest';
        const searchQuery = document.getElementById('library-search')?.value || '';
        const grid = document.getElementById('library-grid');

        let images = searchQuery
            ? await storage.searchImages(searchQuery)
            : await storage.getAllImages(sortBy);

        if (images.length === 0) {
            grid.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                    </svg>
                    <p>No saved images yet</p>
                </div>
            `;
            return;
        }

        grid.innerHTML = images.map(img => `
            <div class="library-card" data-image-id="${img.id}">
                <img src="${img.dataUrl}" alt="Saved image">
                <div class="library-card-checkbox" data-id="${img.id}"></div>
                <button class="library-card-favorite ${img.favorite ? 'active' : ''}" data-id="${img.id}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="${img.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                    </svg>
                </button>
                <button class="library-card-analyze" data-id="${img.id}" title="Analyze Style">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <path d="M12 2a10 10 0 0 1 0 20"/>
                    </svg>
                </button>
            </div>
        `).join('');

        // Add event listeners
        grid.querySelectorAll('.library-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (!e.target.closest('.library-card-checkbox') && !e.target.closest('.library-card-favorite') && !e.target.closest('.library-card-analyze')) {
                    const imageId = parseInt(card.dataset.imageId);
                    const image = images.find(i => i.id === imageId);
                    if (image) this.editImage(image.dataUrl);
                }
            });
        });

        grid.querySelectorAll('.library-card-checkbox').forEach(checkbox => {
            checkbox.addEventListener('click', (e) => {
                e.stopPropagation();
                checkbox.classList.toggle('checked');
            });
        });

        grid.querySelectorAll('.library-card-favorite').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const imageId = parseInt(btn.dataset.id);
                const isFavorite = await storage.toggleFavorite(imageId);
                btn.classList.toggle('active', isFavorite);
                btn.querySelector('svg').setAttribute('fill', isFavorite ? 'currentColor' : 'none');
            });
        });

        grid.querySelectorAll('.library-card-analyze').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const imageId = parseInt(btn.dataset.id);
                const image = images.find(i => i.id === imageId);
                if (image) this.analyzeLibraryImage(image);
            });
        });
    }

    async analyzeLibraryImage(image) {
        if (!api.getApiKey()) {
            this.showPage('settings');
            return;
        }

        this.showToast('Analyzing image style...', 'info');

        try {
            console.log('%c🎨 Analyzing library image style...', 'color: #6366f1; font-weight: bold');

            let analysis;
            let originalImage = image.dataUrl;
            let editedImage = image.dataUrl;

            // If this image has an original, use comparison analysis
            if (image.originalId) {
                const original = await storage.get('images', image.originalId);
                if (original) {
                    console.log(`   📌 Found original image #${image.originalId}, using comparison analysis`);
                    originalImage = original.dataUrl;
                    editedImage = image.dataUrl;
                    const originalBase64 = api.fromDataUrl(original.dataUrl);
                    const editedBase64 = api.fromDataUrl(image.dataUrl);
                    analysis = await api.analyzeStyleDifference(originalBase64, editedBase64);
                }
            }

            // Fallback: single-image analysis if no original found
            if (!analysis) {
                const imageBase64 = api.fromDataUrl(image.dataUrl);
                analysis = await api.analyzeImageStyle(imageBase64);
            }

            await storage.saveStyle({
                originalImage: originalImage,
                editedImage: editedImage,
                analysis: analysis,
                name: `Style from Library #${image.id}`
            });

            console.log('%c✅ Style analysis saved!', 'color: #22c55e; font-weight: bold');
            this.showToast('Style analysis saved! View in Thumb Styles page.', 'success');
        } catch (error) {
            console.error('❌ Style analysis failed:', error);
            this.showToast(`Style analysis failed: ${error.message}`, 'error');
        }
    }

    async exportSelectedLibraryImages() {
        const selected = document.querySelectorAll('.library-card-checkbox.checked');
        if (selected.length === 0) {
            this.showToast('No images selected', 'warning');
            return;
        }

        const images = [];
        for (const checkbox of selected) {
            const imageId = parseInt(checkbox.dataset.id);
            const image = await storage.get('images', imageId);
            if (image) {
                images.push({
                    dataUrl: image.dataUrl,
                    filename: `library_${imageId}`
                });
            }
        }

        this.showExportModal(images);
    }

    // Editor Page
    setupEditorPage() {
        // Tool selection
        document.querySelectorAll('.editor-toolbar .tool[data-tool]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tool[data-tool]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                editor.setTool(btn.dataset.tool);
            });
        });

        // Color and size
        document.getElementById('brush-color')?.addEventListener('input', (e) => {
            editor.setColor(e.target.value);
        });

        document.getElementById('brush-size')?.addEventListener('input', (e) => {
            editor.setSize(e.target.value);
        });

        // Actions
        document.getElementById('btn-undo')?.addEventListener('click', () => editor.undo());
        document.getElementById('btn-redo')?.addEventListener('click', () => editor.redo());
        document.getElementById('btn-clear')?.addEventListener('click', () => editor.clear());

        // Load image button
        document.getElementById('btn-load-editor-image')?.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.onchange = (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        editor.loadImage(ev.target.result);
                        document.getElementById('canvas-placeholder').hidden = true;
                    };
                    reader.readAsDataURL(file);
                }
            };
            input.click();
        });

        // Save/Export/Regenerate
        document.getElementById('btn-save-edit')?.addEventListener('click', async () => {
            const dataUrl = editor.getDataUrl();
            await storage.saveImage({
                dataUrl,
                prompt: 'Edited image',
                style: 'edited'
            });
            this.showToast('Image saved', 'success');
        });

        document.getElementById('btn-export-edit')?.addEventListener('click', () => {
            const dataUrl = editor.getDataUrl();
            exportManager.downloadImage(dataUrl, exportManager.generateFilename('edited'));
        });

        document.getElementById('btn-regenerate')?.addEventListener('click', async () => {
            const prompt = window.prompt('Enter regeneration prompt:');
            if (!prompt) return;

            if (!api.getApiKey()) {
                this.showPage('settings');
                return;
            }

            this.showToast('Regenerating...', 'success');

            try {
                const editedImage = editor.getDataUrl();
                const result = await api.editImage(
                    api.fromDataUrl(editedImage),
                    prompt
                );

                editor.loadImage(api.toDataUrl(result.imageData, result.mimeType));
                this.showToast('Image regenerated', 'success');
            } catch (error) {
                this.showToast(error.message, 'error');
            }
        });
    }

    // Settings Page
    setupSettingsPage() {
        // API Key
        const apiKeyInput = document.getElementById('api-key');
        const toggleApiKey = document.getElementById('toggle-api-key');

        apiKeyInput?.addEventListener('change', () => {
            api.setApiKey(apiKeyInput.value);
            this.showToast('API key saved', 'success');
        });

        toggleApiKey?.addEventListener('click', () => {
            apiKeyInput.type = apiKeyInput.type === 'password' ? 'text' : 'password';
        });

        // Default settings
        document.getElementById('default-variations')?.addEventListener('change', (e) => {
            storage.setSetting('defaultVariations', e.target.value);
        });

        document.getElementById('default-resolution')?.addEventListener('change', (e) => {
            storage.setSetting('defaultResolution', e.target.value);
        });

        // Theme
        document.getElementById('theme-select')?.addEventListener('change', (e) => {
            this.setTheme(e.target.value);
            storage.setSetting('theme', e.target.value);
        });

        // Clear data
        document.getElementById('btn-clear-data')?.addEventListener('click', async () => {
            if (confirm('Are you sure you want to delete all saved images and history? This cannot be undone.')) {
                await storage.clearAllData();
                this.showToast('All data cleared', 'success');
                this.loadLibrary();
            }
        });
    }

    async loadSettings() {
        const settings = await storage.getAllSettings();

        // Load API key
        if (settings.apiKey) {
            const apiKeyInput = document.getElementById('api-key');
            if (apiKeyInput) apiKeyInput.value = settings.apiKey;
        }

        // Load defaults
        if (settings.defaultVariations) {
            const slider = document.getElementById('variation-slider');
            const count = document.getElementById('variation-count');
            if (slider) {
                slider.value = settings.defaultVariations;
                count.textContent = settings.defaultVariations;
            }
            const select = document.getElementById('default-variations');
            if (select) select.value = settings.defaultVariations;
        }

        if (settings.defaultResolution) {
            const select = document.getElementById('default-resolution');
            if (select) select.value = settings.defaultResolution;
        }

        // Load theme
        if (settings.theme) {
            this.setTheme(settings.theme);
            const select = document.getElementById('theme-select');
            if (select) select.value = settings.theme;
        }
    }

    async loadSettingsInfo() {
        const usage = await storage.getStorageUsage();
        const storageUsed = document.getElementById('storage-used');
        const storageFill = document.getElementById('storage-fill');

        if (storageUsed) {
            const mb = (usage.usage / (1024 * 1024)).toFixed(2);
            storageUsed.textContent = `${mb} MB`;
        }

        if (storageFill) {
            storageFill.style.width = `${Math.min(usage.usagePercent, 100)}%`;
        }
    }

    setTheme(theme) {
        if (theme === 'system') {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
        } else {
            document.documentElement.setAttribute('data-theme', theme);
        }
    }

    // Export Modal
    setupModal() {
        const modal = document.getElementById('export-modal');
        const closeBtn = document.getElementById('modal-close');
        const cancelBtn = document.getElementById('btn-cancel-export');
        const confirmBtn = document.getElementById('btn-confirm-export');

        closeBtn?.addEventListener('click', () => this.hideExportModal());
        cancelBtn?.addEventListener('click', () => this.hideExportModal());

        modal?.addEventListener('click', (e) => {
            if (e.target === modal) this.hideExportModal();
        });

        confirmBtn?.addEventListener('click', () => this.confirmExport());
    }

    // Image Preview Modal
    setupImagePreviewModal() {
        const modal = document.getElementById('image-preview-modal');
        const closeBtn = document.getElementById('preview-close');
        const backdrop = modal?.querySelector('.image-preview-backdrop');
        const saveBtn = document.getElementById('preview-save');
        const editBtn = document.getElementById('preview-edit');
        const downloadBtn = document.getElementById('preview-download');

        closeBtn?.addEventListener('click', () => this.hideImagePreview());
        backdrop?.addEventListener('click', () => this.hideImagePreview());

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal?.hidden) {
                this.hideImagePreview();
            }
        });

        saveBtn?.addEventListener('click', () => {
            if (this.previewData) {
                this.saveImage(this.previewData.result, this.previewData.index);
                this.showToast('Image saved to Library', 'success');
            }
        });

        editBtn?.addEventListener('click', () => {
            if (this.previewData) {
                this.hideImagePreview();
                this.editImage(this.previewData.dataUrl);
            }
        });

        downloadBtn?.addEventListener('click', () => {
            if (this.previewData) {
                exportManager.downloadImage(this.previewData.dataUrl, `generated_${this.previewData.index + 1}`);
            }
        });

        // Navigation buttons
        const prevBtn = document.getElementById('preview-prev');
        const nextBtn = document.getElementById('preview-next');

        prevBtn?.addEventListener('click', () => this.navigatePreview(-1));
        nextBtn?.addEventListener('click', () => this.navigatePreview(1));

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (modal?.hidden) return;

            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                this.navigatePreview(-1);
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                this.navigatePreview(1);
            }
        });
    }

    showImagePreview(dataUrl, result, index) {
        const modal = document.getElementById('image-preview-modal');
        const img = document.getElementById('preview-modal-image');

        this.previewData = { dataUrl, result, index };
        img.src = dataUrl;
        modal.hidden = false;

        // Update counter and nav buttons
        this.updatePreviewNavigation();

        // Prevent body scroll
        document.body.style.overflow = 'hidden';
    }

    navigatePreview(direction) {
        if (!this.previewData || this.currentResults.length === 0) return;

        const newIndex = this.previewData.index + direction;

        // Check bounds
        if (newIndex < 0 || newIndex >= this.currentResults.length) return;

        // Get new image data
        const newResult = this.currentResults[newIndex];
        const newDataUrl = api.toDataUrl(newResult.imageData, newResult.mimeType);

        // Update preview
        const img = document.getElementById('preview-modal-image');
        img.src = newDataUrl;

        this.previewData = {
            dataUrl: newDataUrl,
            result: newResult,
            index: newIndex
        };

        // Update navigation state
        this.updatePreviewNavigation();
    }

    updatePreviewNavigation() {
        const counter = document.getElementById('preview-counter');
        const prevBtn = document.getElementById('preview-prev');
        const nextBtn = document.getElementById('preview-next');

        if (!this.previewData) return;

        const total = this.currentResults.length;
        const current = this.previewData.index + 1;

        // Update counter
        if (counter) {
            counter.textContent = `${current} / ${total}`;
        }

        // Update button states
        if (prevBtn) {
            prevBtn.disabled = this.previewData.index === 0;
        }
        if (nextBtn) {
            nextBtn.disabled = this.previewData.index >= total - 1;
        }
    }

    hideImagePreview() {
        const modal = document.getElementById('image-preview-modal');
        modal.hidden = true;
        this.previewData = null;

        // Restore body scroll
        document.body.style.overflow = '';
    }

    showExportModal(images) {
        this.exportImages = images;
        const modal = document.getElementById('export-modal');
        const preview = document.getElementById('export-preview');

        preview.innerHTML = images.slice(0, 8).map(img => `
            <img src="${img.dataUrl}" alt="Export preview">
        `).join('');

        if (images.length > 8) {
            preview.innerHTML += `<div class="more-count">+${images.length - 8} more</div>`;
        }

        modal.hidden = false;
    }

    hideExportModal() {
        document.getElementById('export-modal').hidden = true;
        this.exportImages = null;
    }

    async confirmExport() {
        if (!this.exportImages) return;

        const format = document.getElementById('export-format').value;
        const resolution = document.getElementById('export-resolution').value;

        this.showToast('Exporting...', 'success');
        this.hideExportModal();

        await exportManager.batchExport(this.exportImages, { format, resolution }, (current, total) => {
            // Could show progress here
        });

        this.showToast('Export complete', 'success');
    }

    // API Key Missing Modal
    showApiKeyModal() {
        const modal = document.getElementById('api-key-modal');
        if (modal) modal.hidden = false;
    }

    hideApiKeyModal() {
        const modal = document.getElementById('api-key-modal');
        if (modal) modal.hidden = true;
    }

    setupApiKeyModal() {
        const modal = document.getElementById('api-key-modal');
        const closeBtn = document.getElementById('api-key-modal-close');
        const goSettingsBtn = document.getElementById('api-key-go-settings');

        closeBtn?.addEventListener('click', () => this.hideApiKeyModal());
        goSettingsBtn?.addEventListener('click', () => {
            this.hideApiKeyModal();
            this.showPage('settings');
        });

        // Close on backdrop click
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) this.hideApiKeyModal();
        });

        // Close on Escape
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal && !modal.hidden) {
                this.hideApiKeyModal();
            }
        });
    }

    // Toast notifications
    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const icons = {
            success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
            error: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
            warning: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
        };

        toast.innerHTML = `
            <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${icons[type] || icons.success}
            </svg>
            <span class="toast-message">${message}</span>
        `;

        container.appendChild(toast);

        // Auto remove
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(-20px)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
