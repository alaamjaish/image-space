/**
 * Gemini API Integration for Images Space
 * Uses Nano Banana Pro (gemini-3-pro-image-preview) model
 */

// Gemini 3 Pro Image (Nano Banana Pro)
const API_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image-preview:generateContent';

class GeminiAPI {
    constructor() {
        this.apiKey = null;
    }

    async init() {
        this.apiKey = await storage.getSetting('apiKey');
    }

    setApiKey(key) {
        this.apiKey = key;
        storage.setSetting('apiKey', key);
    }

    getApiKey() {
        return this.apiKey;
    }

    /**
     * Generate images based on prompt and optional reference image
     * @param {Object} options - Generation options
     * @param {string} options.prompt - The text prompt
     * @param {string} options.style - Style modifier (auto, minimalist, hand-drawn, etc.)
     * @param {string} [options.referenceImage] - Base64 reference image
     * @param {number} [options.resolution] - Output resolution (1024, 2048, 4096)
     * @returns {Promise<{imageData: string, mimeType: string}>} Generated image
     */
    async generateImage(options) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const { prompt, style, referenceImage, resolution = 2048 } = options;

        // Build the enhanced prompt with style
        let enhancedPrompt = this.buildPrompt(prompt, style);

        // Build request body
        const requestBody = {
            contents: [{
                parts: this.buildParts(enhancedPrompt, referenceImage)
            }],
            generationConfig: {
                responseModalities: ['TEXT', 'IMAGE']
            }
        };

        try {
            const response = await fetch(`${API_ENDPOINT}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            return this.extractImage(data);
        } catch (error) {
            console.error('Generation error:', error);
            throw error;
        }
    }

    /**
     * Generate multiple image variations in parallel
     * @param {Object} options - Generation options
     * @param {number} count - Number of variations
     * @param {Function} onProgress - Progress callback (current, total)
     * @returns {Promise<Array>} Array of generated images
     */
    async generateVariations(options, count, onProgress = null) {
        const results = [];
        const promises = [];

        for (let i = 0; i < count; i++) {
            const promise = this.generateImage(options)
                .then(result => {
                    results.push(result);
                    if (onProgress) {
                        onProgress(results.length, count);
                    }
                    return result;
                })
                .catch(error => {
                    console.error(`Variation ${i + 1} failed:`, error);
                    return { error: error.message };
                });

            promises.push(promise);
        }

        await Promise.all(promises);
        return results;
    }

    /**
     * Edit an existing image based on prompt
     * @param {string} imageBase64 - Base64 encoded image
     * @param {string} editPrompt - Edit instructions
     * @param {string} [maskBase64] - Optional mask for inpainting
     * @returns {Promise<{imageData: string, mimeType: string}>}
     */
    async editImage(imageBase64, editPrompt, maskBase64 = null, refBase64 = null) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const parts = [
            {
                inlineData: {
                    mimeType: 'image/png',
                    data: imageBase64
                }
            }
        ];

        if (refBase64) {
            parts.push({
                inlineData: {
                    mimeType: 'image/png',
                    data: refBase64
                }
            });
            parts.push({
                text: `Edit this image (first image). Use the second image as a reference. Edit instructions: ${editPrompt}`
            });
        } else {
            parts.push({
                text: `Edit this image: ${editPrompt}`
            });
        }

        if (maskBase64) {
            parts.splice(1, 0, {
                inlineData: {
                    mimeType: 'image/png',
                    data: maskBase64
                }
            });
        }

        const requestBody = {
            contents: [{
                parts
            }],
            generationConfig: {
                responseModalities: ['TEXT', 'IMAGE']
            }
        };

        const response = await fetch(`${API_ENDPOINT}?key=${this.apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || `API request failed: ${response.status}`);
        }

        const data = await response.json();
        return this.extractImage(data);
    }

    /**
     * Generate multiple edited image variations
     * @param {string} imageBase64 - Base64 encoded image
     * @param {string} editPrompt - Edit instructions
     * @param {number} count - Number of variations
     * @param {Function} onProgress - Progress callback (current, total)
     * @returns {Promise<Array>} Array of edited images
     */
    async editImageVariations(imageBase64, editPrompt, count, onProgress = null, refBase64 = null) {
        const results = [];
        const promises = [];

        for (let i = 0; i < count; i++) {
            const promise = this.editImage(imageBase64, editPrompt, null, refBase64)
                .then(result => {
                    results.push(result);
                    if (onProgress) {
                        onProgress(results.length, count);
                    }
                    return result;
                })
                .catch(error => {
                    console.error(`Edit variation ${i + 1} failed:`, error);
                    return { error: error.message };
                });

            promises.push(promise);
        }

        await Promise.all(promises);
        return results;
    }

    /**
     * Build enhanced prompt with style modifiers (legacy)
     */
    buildPrompt(basePrompt, style) {
        const styleModifiers = {
            'auto': '',
            'minimalist': 'minimalist style, clean design, simple shapes, limited color palette, modern tech aesthetic, ',
            'hand-drawn': 'hand-drawn illustration style, warm and personal, sketch-like, artistic, ',
            'isometric': 'isometric 3D style, geometric, clean angles, technical illustration, ',
            'flat': 'flat design style, bold colors, no shadows, vector-like, modern UI style, ',
            'diagram': 'technical diagram style, clean lines, labeled components, educational illustration, ',
            'infographic': 'infographic style, data visualization, clear hierarchy, modern and professional, '
        };

        const modifier = styleModifiers[style] || styleModifiers['auto'];
        return `${modifier}${basePrompt}`;
    }

    /**
     * Build a smart visualizer prompt from book text and presets
     * This is the core of the Book Visualizer functionality
     * @param {Object} options - Visualization options
     * @param {string} options.bookText - The book content to visualize
     * @param {string} options.focus - What concept to focus on (optional)
     * @param {string} options.visualType - concept|flow|metaphor|icons|infographic
     * @param {string} options.detailLevel - high-level|standard|detailed
     * @param {string} options.textInImage - none|minimal|arabic
     * @param {string} options.audience - beginners|general|technical
     * @param {string} options.style - minimalist|hand-drawn|isometric|flat|gradient
     * @returns {string} The complete prompt for the AI
     */
    buildVisualizerPrompt(options) {
        const {
            bookText,
            focus,
            visualType = 'concept',
            detailLevel = 'standard',
            textInImage = 'minimal',
            audience = 'general',
            style = 'minimalist'
        } = options;

        // Visual type descriptions
        const visualTypeMap = {
            'concept': 'a concept diagram that shows the relationships and components of the main idea',
            'flow': 'a process flow diagram showing the step-by-step sequence',
            'metaphor': 'a visual metaphor that makes the abstract concept tangible and relatable',
            'icons': 'a set of clean icons representing the key concepts',
            'infographic': 'an infographic that presents the information in a visually engaging way'
        };

        // Detail level descriptions
        const detailMap = {
            'high-level': 'Keep it simple and high-level, showing only the main concept without details',
            'standard': 'Show the main concept with some supporting details',
            'detailed': 'Include comprehensive details, sub-components, and relationships'
        };

        // Text in image descriptions
        const textMap = {
            'none': 'Do NOT include any text labels in the image. Use only visual elements.',
            'minimal': 'Include minimal text labels in English where absolutely necessary for clarity.',
            'arabic': 'Include Arabic text labels (عربي) for key concepts. Make sure text is readable and properly rendered.'
        };

        // Audience descriptions
        const audienceMap = {
            'beginners': 'This is for complete beginners - make it extremely simple and welcoming',
            'general': 'This is for a general audience - balance simplicity with substance',
            'technical': 'This is for a technical audience - you can include technical details'
        };

        // Style descriptions - Hand-drawn/warm styles first (author's preferred aesthetic)
        const styleMap = {
            // Warm, hand-drawn styles (recommended for approachable tech books)
            'hand-drawn': 'warm hand-drawn illustration style with slightly imperfect charming lines, friendly and approachable feel, as if sketched by a caring teacher explaining to a friend',
            'sketch': 'pencil sketch style with soft graphite strokes, loose confident lines, subtle shading, feels like notes drawn in a personal journal',
            'doodle': 'playful doodle style with fun spontaneous lines, simple shapes, casual and inviting like margin notes in a favorite book',
            'notebook': 'notebook paper style with blue lines visible, handwritten feel, ballpoint pen aesthetic, warm and personal like study notes',
            'whiteboard': 'whiteboard marker style with bold strokes, dry-erase aesthetic, colorful markers, feels like a live explanation session',
            'pen-ink': 'elegant pen and ink illustration style with confident black linework, subtle cross-hatching for depth, timeless and refined',
            'chalk': 'CHALKBOARD STYLE: Must include a realistic wooden frame border around the entire image (like a real classroom chalkboard with wooden edges). Dark green or dark gray chalkboard background with subtle chalk dust texture. All illustrations drawn in chalk style with white chalk for main elements and colored chalk (blue, yellow, green, orange, pink) for highlights and categories. Hand-drawn chalk lines, slightly imperfect and authentic. Educational classroom aesthetic. The wooden frame is ESSENTIAL - it should look like a real mounted chalkboard with visible wood grain texture.',
            // Clean, modern styles
            'minimalist': 'minimalist and clean with lots of whitespace, simple geometric shapes, limited color palette (2-3 colors)',
            'flat': 'flat design with bold colors, no shadows, modern vector-style graphics',
            'isometric': 'isometric 3D perspective, clean geometric shapes, technical but accessible',
            'gradient': 'modern gradient style with smooth color transitions, contemporary tech aesthetic'
        };

        // Build the focus/concept part
        const conceptPart = focus 
            ? `Focus specifically on: "${focus}"`
            : 'Identify and visualize the main concept or idea from this text';

        // Construct the full prompt
        const prompt = `You are a Book Visualizer. Your job is to transform written book content into clear, meaningful visual explanations.

CONTEXT:
This is content from an educational book about technology and AI. The author needs visuals that explain concepts clearly to readers.

BOOK TEXT TO VISUALIZE:
"""
${bookText}
"""

VISUALIZATION TASK:
${conceptPart}

Create ${visualTypeMap[visualType]}.

SPECIFICATIONS:
- Detail Level: ${detailMap[detailLevel]}
- Text: ${textMap[textInImage]}
- Audience: ${audienceMap[audience]}
- Visual Style: ${styleMap[style]}

IMPORTANT GUIDELINES:
1. The visual should immediately communicate the core concept
2. Use visual hierarchy to guide the viewer's eye
3. Keep the design professional and modern
4. Ensure the visual can stand alone and be understood without the original text
5. If the text contains a metaphor (like "البريد السريع" / fast mail), visualize that metaphor directly

Generate a single, cohesive visual that captures the essence of this content.`;

        return prompt;
    }

    /**
     * Generate a visualization from book content
     * @param {Object} options - Visualization options from the UI
     * @returns {Promise<{imageData: string, mimeType: string}>}
     */
    async generateVisualization(options) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const { referenceImage, ...presets } = options;
        
        // Build the smart prompt
        const prompt = this.buildVisualizerPrompt(presets);

        // Build request body
        const requestBody = {
            contents: [{
                parts: this.buildParts(prompt, referenceImage)
            }],
            generationConfig: {
                responseModalities: ['TEXT', 'IMAGE']
            }
        };

        try {
            const response = await fetch(`${API_ENDPOINT}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            return this.extractImage(data);
        } catch (error) {
            console.error('Visualization error:', error);
            throw error;
        }
    }

    /**
     * Generate multiple visualization variations
     * @param {Object} options - Visualization options
     * @param {number} count - Number of variations
     * @param {Function} onProgress - Progress callback
     * @returns {Promise<Array>} Array of generated visualizations
     */
    async generateVisualizationVariations(options, count, onProgress = null) {
        const results = [];
        const promises = [];

        for (let i = 0; i < count; i++) {
            const promise = this.generateVisualization(options)
                .then(result => {
                    results.push(result);
                    if (onProgress) {
                        onProgress(results.length, count);
                    }
                    return result;
                })
                .catch(error => {
                    console.error(`Visualization ${i + 1} failed:`, error);
                    return { error: error.message };
                });

            promises.push(promise);
        }

        await Promise.all(promises);
        return results;
    }

    /**
     * Split a story text into logical parts using AI
     * @param {string} storyText - The full story text to split
     * @param {number} numParts - Number of parts to split into
     * @param {string} focus - Optional focus/theme
     * @returns {Promise<Array<{title: string, content: string}>>} Array of story parts
     */
    async splitStoryIntoParts(storyText, numParts, focus = null) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const prompt = `You are a Story Analyzer. Your task is to split the following text into exactly ${numParts} logical parts that can each be visualized as a separate image in a visual story sequence.

${focus ? `STORY THEME/FOCUS: ${focus}` : ''}

TEXT TO SPLIT:
"""
${storyText}
"""

REQUIREMENTS:
1. Split the text into exactly ${numParts} parts
2. Each part should represent a distinct step, phase, or concept in the narrative
3. Each part should be self-contained enough to be visualized as a single image
4. Maintain the chronological/logical flow of the original text
5. Give each part a short, descriptive title (in the same language as the text)

RESPOND WITH ONLY A JSON ARRAY in this exact format (no markdown, no explanation, just the JSON):
[
  {"title": "Title for part 1", "content": "The actual text content for this part..."},
  {"title": "Title for part 2", "content": "The actual text content for this part..."}
]

IMPORTANT: Return ONLY the JSON array, nothing else. No markdown code blocks, no explanation.`;

        // Use text-only API for this
        const textEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

        try {
            const response = await fetch(`${textEndpoint}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{ text: prompt }]
                    }],
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: 4096
                    }
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();

            // Extract text response
            const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!textResponse) {
                throw new Error('No response from story analysis');
            }

            // Parse JSON from response (handle potential markdown code blocks)
            let jsonStr = textResponse.trim();
            if (jsonStr.startsWith('```json')) {
                jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '');
            } else if (jsonStr.startsWith('```')) {
                jsonStr = jsonStr.replace(/^```\s*/, '').replace(/\s*```$/, '');
            }

            const parts = JSON.parse(jsonStr);

            if (!Array.isArray(parts) || parts.length === 0) {
                throw new Error('Invalid story split response');
            }

            return parts;
        } catch (error) {
            console.error('Story split error:', error);
            // Fallback: simple text split
            return this.fallbackSplitStory(storyText, numParts);
        }
    }

    /**
     * Fallback method to split story when AI fails
     */
    fallbackSplitStory(storyText, numParts) {
        // Split by paragraphs first
        const paragraphs = storyText.split(/\n\n+/).filter(p => p.trim());

        if (paragraphs.length <= numParts) {
            // If we have fewer paragraphs than needed parts, use what we have
            return paragraphs.map((p, i) => ({
                title: `Part ${i + 1}`,
                content: p.trim()
            }));
        }

        // Group paragraphs into the requested number of parts
        const parts = [];
        const paragraphsPerPart = Math.ceil(paragraphs.length / numParts);

        for (let i = 0; i < numParts; i++) {
            const start = i * paragraphsPerPart;
            const end = Math.min(start + paragraphsPerPart, paragraphs.length);
            const content = paragraphs.slice(start, end).join('\n\n');

            parts.push({
                title: `Part ${i + 1}`,
                content: content.trim()
            });
        }

        return parts;
    }

    /**
     * Generate a visualization for a story part with context
     * @param {Object} options - Visualization options including story context
     * @returns {Promise<{imageData: string, mimeType: string}>}
     */
    async generateStoryVisualization(options) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const { storyContext, referenceImage, ...presets } = options;

        // Build the story-aware prompt
        const prompt = this.buildStoryPartPrompt(presets, storyContext);

        // Build request body
        const requestBody = {
            contents: [{
                parts: this.buildParts(prompt, referenceImage)
            }],
            generationConfig: {
                responseModalities: ['TEXT', 'IMAGE']
            }
        };

        try {
            const response = await fetch(`${API_ENDPOINT}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            return this.extractImage(data);
        } catch (error) {
            console.error('Story visualization error:', error);
            throw error;
        }
    }

    /**
     * Build a prompt for a story part visualization
     */
    buildStoryPartPrompt(options, storyContext = null) {
        const {
            bookText,
            focus,
            visualType = 'flow',
            detailLevel = 'standard',
            textInImage = 'minimal',
            audience = 'general',
            style = 'hand-drawn'
        } = options;

        // Visual type descriptions
        const visualTypeMap = {
            'concept': 'a concept diagram that shows the relationships and components of this part',
            'flow': 'a process flow illustration showing this step in the sequence',
            'metaphor': 'a visual metaphor that makes this concept tangible and relatable',
            'icons': 'a set of clean icons representing the key concepts in this part',
            'infographic': 'an infographic panel that presents this information visually'
        };

        // Style descriptions (same as visualizer)
        const styleMap = {
            'hand-drawn': 'warm hand-drawn illustration style with slightly imperfect charming lines, friendly and approachable feel',
            'sketch': 'pencil sketch style with soft graphite strokes, loose confident lines, subtle shading',
            'doodle': 'playful doodle style with fun spontaneous lines, simple shapes, casual and inviting',
            'notebook': 'notebook paper style with blue lines visible, handwritten feel, ballpoint pen aesthetic',
            'whiteboard': 'whiteboard marker style with bold strokes, dry-erase aesthetic, colorful markers',
            'pen-ink': 'elegant pen and ink illustration style with confident black linework, subtle cross-hatching',
            'chalk': 'CHALKBOARD STYLE: Must include a realistic wooden frame border around the entire image. Dark green chalkboard background with chalk dust texture. All illustrations in chalk style with white and colored chalk.',
            'minimalist': 'minimalist and clean with lots of whitespace, simple geometric shapes, limited color palette',
            'flat': 'flat design with bold colors, no shadows, modern vector-style graphics',
            'isometric': 'isometric 3D perspective, clean geometric shapes, technical but accessible'
        };

        // Detail and text settings
        const detailMap = {
            'high-level': 'Keep it simple, showing only the main concept',
            'standard': 'Show the main concept with supporting details',
            'detailed': 'Include comprehensive details and relationships'
        };

        const textMap = {
            'none': 'Do NOT include any text labels in the image.',
            'minimal': 'Include minimal text labels where necessary.',
            'arabic': 'Include Arabic text labels (عربي) for key concepts.'
        };

        // Build context-aware prompt
        let contextInfo = '';
        if (storyContext) {
            const { partNumber, totalParts, isFirstPart, isLastPart } = storyContext;
            contextInfo = `
STORY SEQUENCE CONTEXT:
- This is part ${partNumber} of ${totalParts} in a visual story sequence
- ${isFirstPart ? 'This is the OPENING scene - set the stage and introduce the concept' : ''}
- ${isLastPart ? 'This is the CONCLUDING scene - show the resolution or final state' : ''}
- ${!isFirstPart && !isLastPart ? 'This is a MIDDLE scene - continue the narrative flow' : ''}
- Maintain visual consistency with other parts in the sequence
- Use visual cues to show progression (arrows, numbers, flow indicators)`;
        }

        const prompt = `You are a Story Visualizer creating part of a visual narrative sequence.

CONTENT TO VISUALIZE:
"""
${bookText}
"""

VISUALIZATION FOCUS: ${focus || 'Main concept from this section'}
${contextInfo}

CREATE: ${visualTypeMap[visualType]}

SPECIFICATIONS:
- Detail: ${detailMap[detailLevel]}
- Text: ${textMap[textInImage]}
- Style: ${styleMap[style]}

IMPORTANT FOR STORY SEQUENCES:
1. Create a clear, focused visual for THIS specific part
2. The image should tell this portion of the story at a glance
3. Include subtle visual indicators of sequence (like part numbers or flow arrows)
4. Maintain consistency in style and visual language
5. Make sure this image connects visually to the overall narrative

Generate a single, compelling visual for this story segment.`;

        return prompt;
    }

    /**
     * Build request parts array
     */
    buildParts(prompt, referenceImage) {
        const parts = [];

        if (referenceImage) {
            // Extract base64 data from data URL if needed
            const base64Data = referenceImage.includes(',')
                ? referenceImage.split(',')[1]
                : referenceImage;

            parts.push({
                inlineData: {
                    mimeType: 'image/png',
                    data: base64Data
                }
            });
            parts.push({
                text: `Using this reference image as inspiration, create: ${prompt}`
            });
        } else {
            parts.push({
                text: `Create an image: ${prompt}`
            });
        }

        return parts;
    }

    /**
     * Extract image data from API response
     */
    extractImage(response) {
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error('No image generated');
        }

        const candidate = response.candidates[0];
        if (!candidate.content || !candidate.content.parts) {
            throw new Error('Invalid response format');
        }

        // Find the image part in the response
        for (const part of candidate.content.parts) {
            if (part.inlineData) {
                return {
                    imageData: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'image/png'
                };
            }
        }

        throw new Error('No image in response');
    }

    /**
     * Convert base64 image to data URL
     */
    toDataUrl(imageData, mimeType = 'image/png') {
        return `data:${mimeType};base64,${imageData}`;
    }

    /**
     * Convert data URL to base64
     */
    fromDataUrl(dataUrl) {
        return dataUrl.split(',')[1];
    }

    /**
     * Estimate cost for generation
     * @param {number} count - Number of variations
     * @param {number} resolution - Resolution (1024, 2048, 4096)
     * @returns {number} Estimated cost in USD
     */
    estimateCost(count, resolution = 2048) {
        const pricePerImage = resolution >= 4096 ? 0.24 : 0.134;
        return (count * pricePerImage).toFixed(2);
    }

    /**
     * Build a prompt for Thumbnail Lab based on toggle states and instructions
     * @param {Object} options - Settings, editing notes, and image flags
     * @returns {string} The complete prompt
     */
    buildThumbnailLabPrompt(options) {
        const {
            settings = {},
            editingNotes = '',
            hasFacePhotos = false,
            hasReference = false
        } = options;

        const { text = {}, photo = {}, background = {}, light = {} } = settings;

        // Build TEXT section
        let textSection;
        if (text.keepOriginal) {
            textSection = `TEXT: Keep ALL text exactly as it appears in the draft - same content, same font style, same color, same effects.`;
            if (text.lockPosition) {
                textSection += ` Keep text in the EXACT same position.`;
            }
        } else {
            textSection = `TEXT: Modify the text based on these instructions:\n${text.instructions || 'Improve text design for maximum impact.'}`;
            if (text.lockPosition) {
                textSection += `\nIMPORTANT: Keep text in the SAME position as the draft, only change its style/appearance.`;
            }
        }
        textSection += `\n- CRITICAL: Text MUST be readable at 168x94 pixels (YouTube search result size).`;
        textSection += `\n- If Arabic text exists, maintain proper RTL rendering.`;

        // Build PHOTO section
        let photoSection;
        if (photo.keepOriginal) {
            photoSection = `PHOTO/PEOPLE: Keep all people, faces, and photo elements exactly as they appear in the draft. Maintain identity, size, placement, and crop.`;
        } else {
            photoSection = `PHOTO/PEOPLE: Modify photo elements based on these instructions:\n${photo.instructions || 'Improve photo composition.'}`;
        }
        if (hasFacePhotos) {
            photoSection += `\nFACE PHOTOS PROVIDED: Separate face photos are included. Integrate these faces naturally into the thumbnail composition.`;
        }

        // Build BACKGROUND section
        let bgSection;
        if (background.keepCurrent) {
            bgSection = `BACKGROUND: Keep the current background exactly as it is in the draft.`;
        } else {
            const bgPresetDescriptions = {
                'dark': 'dark/moody background with deep blacks and subtle accent colors',
                'gradient': 'smooth gradient background transitioning between complementary colors',
                'vibrant': 'vibrant, saturated, eye-catching background with bold colors',
                'warm': 'warm-toned background with reds, oranges, golden tones',
                'cool': 'cool-toned background with blues, teals, cyan tones',
                'blur': 'heavily blurred background creating depth/bokeh effect'
            };
            const presetDesc = background.bgPreset ? `Background style: ${bgPresetDescriptions[background.bgPreset] || background.bgPreset}.` : '';
            bgSection = `BACKGROUND: Change the background.\n${presetDesc}\n${background.instructions || ''}`.trim();
        }

        // Build LIGHTING section
        let lightSection;
        if (light.keepCurrent) {
            lightSection = `LIGHTING: Keep the current lighting, shadows, contrast, and color grading exactly as they are.`;
        } else {
            lightSection = `LIGHTING: Modify the lighting based on these instructions:\n${light.instructions || 'Improve lighting for thumbnail impact.'}`;
        }

        const refSection = hasReference
            ? `STYLE REFERENCE: A reference thumbnail is provided. Match its overall aesthetic, color treatment, and layout style as closely as possible.`
            : '';

        const notesSection = editingNotes
            ? `EDITING NOTES: ${editingNotes}`
            : '';

        const prompt = `You are a YouTube Thumbnail Designer. Create a professional, click-worthy YouTube thumbnail based on the provided draft image.

${notesSection}

${textSection}

${photoSection}

${bgSection}

${lightSection}

${refSection}

YOUTUBE THUMBNAIL BEST PRACTICES:
1. Output MUST be 16:9 aspect ratio (1280x720 or equivalent)
2. Maximum visual impact - this needs to compete with millions of other thumbnails
3. Clear focal point that draws the eye immediately
4. High contrast between text and background for readability
5. Emotional expression on faces (if present) should be exaggerated
6. Avoid small details that disappear at thumbnail size
7. Use the full frame - no wasted space

Transform the provided draft into a polished, professional YouTube thumbnail following ALL specifications above.`;

        return prompt;
    }

    /**
     * Generate a thumbnail lab variation
     * @param {Object} options - Generation options with images, settings, and editing notes
     * @returns {Promise<{imageData: string, mimeType: string}>}
     */
    async generateThumbnailLab(options) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const { draftImage, facePhotos = [], referenceImage, settings, editingNotes } = options;

        const prompt = this.buildThumbnailLabPrompt({
            settings,
            editingNotes,
            hasFacePhotos: facePhotos.filter(Boolean).length > 0,
            hasReference: !!referenceImage
        });

        const parts = [];

        // Add draft image
        const draftBase64 = draftImage.includes(',') ? draftImage.split(',')[1] : draftImage;
        parts.push({
            inlineData: { mimeType: 'image/png', data: draftBase64 }
        });

        // Add face photos
        for (const face of facePhotos) {
            if (face) {
                const faceBase64 = face.includes(',') ? face.split(',')[1] : face;
                parts.push({
                    inlineData: { mimeType: 'image/png', data: faceBase64 }
                });
            }
        }

        // Add reference image
        if (referenceImage) {
            const refBase64 = referenceImage.includes(',') ? referenceImage.split(',')[1] : referenceImage;
            parts.push({
                inlineData: { mimeType: 'image/png', data: refBase64 }
            });
        }

        // Add the prompt
        parts.push({ text: prompt });

        const requestBody = {
            contents: [{ parts }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        };

        try {
            const response = await fetch(`${API_ENDPOINT}?key=${this.apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            return this.extractImage(data);
        } catch (error) {
            console.error('Thumbnail Lab generation error:', error);
            throw error;
        }
    }

    /**
     * Generate multiple thumbnail lab variations
     * @param {Object} options - Generation options
     * @param {number} count - Number of variations
     * @param {Function} onProgress - Progress callback (current, total)
     * @returns {Promise<Array>} Array of generated thumbnails
     */
    async generateThumbnailLabVariations(options, count, onProgress = null) {
        const results = [];
        const promises = [];

        for (let i = 0; i < count; i++) {
            const promise = this.generateThumbnailLab(options)
                .then(result => {
                    results.push(result);
                    if (onProgress) {
                        onProgress(results.length, count);
                    }
                    return result;
                })
                .catch(error => {
                    console.error(`Thumbnail Lab variation ${i + 1} failed:`, error);
                    return { error: error.message };
                });

            promises.push(promise);
        }

        await Promise.all(promises);
        return results;
    }
    /**
     * Analyze style differences between original and edited thumbnail
     * Uses Gemini 2.0 Flash (cheap text model) with dual image input
     * @param {string} originalBase64 - Base64 of original thumbnail
     * @param {string} editedBase64 - Base64 of edited thumbnail
     * @returns {Promise<string>} Bullet-point style analysis text
     */
    async analyzeStyleDifference(originalBase64, editedBase64) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const textEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent';

        const prompt = `You are a Visual Style Analyst. Compare these two thumbnail images.

IMAGE 1: The original thumbnail (before editing)
IMAGE 2: The edited/enhanced thumbnail (after editing)

Do TWO things:

## PART 1: What Changed
Analyze the visual differences between them. Focus ONLY on visual style elements (NOT layout, positioning, or where text is placed). Cover:

- **Color Palette**: What colors changed? Saturation, contrast, warmth/coolness shifts
- **Text Style**: Text color, text effects (shadow, glow, outline), font weight/style
- **Background**: What happened to the background? Color, gradient, texture, effects
- **Icons/Graphics**: How did icons or graphic elements change? Style, color, detail level
- **Lighting**: Light direction, intensity, shadows, glow effects
- **Visual Effects**: Any filters, grain, blur, vignette, color grading applied
- **Overall Mood**: The visual/emotional feel of the new style

## PART 2: Style Recipe (Copy-Paste Ready)
Now write a REUSABLE STYLE GUIDE that someone can copy and paste as instructions for generating future thumbnails in this exact same style. Write it as direct instructions like:

"To replicate this style:
- Colors: [exact instructions about the color palette to use]
- Text color: [what color the text should be and any effects on it]
- Text style: [bold, shadow, glow, outline - whatever was applied]
- Background: [exactly what the background should look like]
- Icons: [how icons should be styled - color, detail, effects]
- Lighting: [what kind of lighting to apply]
- Effects: [any filters or post-processing to apply]
- Overall feel: [the mood/vibe to aim for]"

Make the Style Recipe specific enough that someone can paste it as a prompt and get the same visual result. Use plain, actionable language.`;

        const parts = [
            {
                inlineData: {
                    mimeType: 'image/png',
                    data: originalBase64
                }
            },
            {
                inlineData: {
                    mimeType: 'image/png',
                    data: editedBase64
                }
            },
            { text: prompt }
        ];

        try {
            const response = await fetch(`${textEndpoint}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: parts
                    }],
                    generationConfig: {
                        temperature: 0.5,
                        maxOutputTokens: 2048
                    }
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;

            if (!textResponse) {
                throw new Error('No analysis returned from style comparison');
            }

            return textResponse;
        } catch (error) {
            console.error('Style analysis error:', error);
            throw error;
        }
    }

    /**
     * Analyze a single image's visual style and extract a reusable style recipe
     * @param {string} imageBase64 - Base64 encoded image
     * @returns {Promise<string>} Style analysis and recipe text
     */
    async analyzeImageStyle(imageBase64) {
        if (!this.apiKey) {
            throw new Error('API key not set. Please add your Gemini API key in Settings.');
        }

        const textEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent';

        const prompt = `You are a Visual Style Analyst. Analyze this image's visual style in detail.

## PART 1: Style Breakdown
Describe the visual style of this image. Focus ONLY on visual style elements (NOT layout or positioning). Cover:

- **Color Palette**: What colors are used? Warmth/coolness, saturation, contrast
- **Text Style**: Text color, effects (shadow, glow, outline), font weight/style
- **Background**: What does the background look like? Color, gradient, texture, effects
- **Icons/Graphics**: How are icons or graphic elements styled? Color, detail level, effects
- **Lighting**: Light direction, intensity, shadows, glow effects
- **Visual Effects**: Any filters, grain, blur, vignette, color grading
- **Overall Mood**: The visual/emotional feel

## PART 2: Style Recipe (Copy-Paste Ready)
Write a REUSABLE STYLE GUIDE that someone can copy and paste as instructions for generating future images in this exact same style:

"To replicate this style:
- Colors: [exact instructions about the color palette to use]
- Text color: [what color the text should be and any effects on it]
- Text style: [bold, shadow, glow, outline - whatever is present]
- Background: [exactly what the background should look like]
- Icons: [how icons should be styled - color, detail, effects]
- Lighting: [what kind of lighting to apply]
- Effects: [any filters or post-processing to apply]
- Overall feel: [the mood/vibe to aim for]"

Make the Style Recipe specific enough that someone can paste it as a prompt and get the same visual result.`;

        const parts = [
            {
                inlineData: {
                    mimeType: 'image/png',
                    data: imageBase64
                }
            },
            { text: prompt }
        ];

        try {
            const response = await fetch(`${textEndpoint}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: parts
                    }],
                    generationConfig: {
                        temperature: 0.5,
                        maxOutputTokens: 2048
                    }
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || `API request failed: ${response.status}`);
            }

            const data = await response.json();
            const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;

            if (!textResponse) {
                throw new Error('No analysis returned from style analysis');
            }

            return textResponse;
        } catch (error) {
            console.error('Style analysis error:', error);
            throw error;
        }
    }
}

// Export singleton instance
const api = new GeminiAPI();
