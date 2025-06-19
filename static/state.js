/**
 * @file Manages application state using localStorage and sessionStorage.
 */

// --- Constants for Storage Keys ---
export const API_KEY_STORAGE_KEY = 'geminiApiKey';
export const ACTIVE_CONTEXT_IDS_STORAGE_KEY = 'activeContextIds';
export const ACTIVE_STYLE_PROFILE_KEY = 'activeStyleProfile';

// Task-specific model choice storage keys
export const TASK_MODEL_STORY_KEY = 'taskSpecificModel_Story';
export const TASK_MODEL_ANALYSIS_KEY = 'taskSpecificModel_Analysis';
export const TASK_MODEL_EDIT_KEY = 'taskSpecificModel_Edit';
export const TASK_MODEL_CHAT_KEY = 'taskSpecificModel_Chat';
export const TASK_MODEL_FLOWCHART_KEY = 'taskSpecificModel_Flowchart';

// Constants for contextual editor sessionStorage
export const SAVED_ORIGINAL_CHAPTER_KEY = 'savedOriginalChapter';
export const SAVED_EDITED_CHAPTER_KEY = 'savedEditedChapter';
export const SAVED_EDITING_INSTRUCTION_KEY = 'savedEditingInstruction';

// Constants for "Generate New Story" persistence
export const SAVED_STORY_PROMPT_KEY = 'savedStoryPromptInput';
export const SAVED_STORY_TYPE_KEY = 'savedStoryType';
export const SAVED_GENERATED_STORY_OUTPUT_KEY = 'savedGeneratedStoryOutput';

// Constant for Analysis Sections persistence
export const SAVED_ANALYSIS_RESULTS_KEY = 'savedAnalysisResults';

// --- Model Definitions ---
export const AVAILABLE_TEXT_MODELS = [
    { id: "gemini-2.5-flash-lite-preview-06-17", name: "Gemini 2.5 Flash-Lite (Fast & Efficient)" },
    { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash (Default & Balanced)" },
    { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro (Most Intelligent)" }
];
export const DEFAULT_TEXT_MODEL_ID = "gemini-2.5-flash";

export const taskSelectorIds = ['storyModelSelector', 'analysisModelSelector', 'editModelSelector', 'chatModelSelector', 'flowchartModelSelector'];
export const taskModelStorageKeys = {
    'storyModelSelector': TASK_MODEL_STORY_KEY,
    'analysisModelSelector': TASK_MODEL_ANALYSIS_KEY,
    'editModelSelector': TASK_MODEL_EDIT_KEY,
    'chatModelSelector': TASK_MODEL_CHAT_KEY,
    'flowchartModelSelector': TASK_MODEL_FLOWCHART_KEY
};

// --- API Key Management ---
export function getApiKey() {
    return localStorage.getItem(API_KEY_STORAGE_KEY);
}

export function saveApiKey(key) {
    localStorage.setItem(API_KEY_STORAGE_KEY, key);
}

export function clearApiKey() {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
}

// --- Active Context Management ---
export function getActiveContextIds() {
    try {
        const idsJson = localStorage.getItem(ACTIVE_CONTEXT_IDS_STORAGE_KEY);
        return idsJson ? JSON.parse(idsJson) : [];
    } catch (e) {
        console.error("Error parsing active context IDs from localStorage:", e);
        return [];
    }
}

export function saveActiveContextIds(ids) {
    try {
        localStorage.setItem(ACTIVE_CONTEXT_IDS_STORAGE_KEY, JSON.stringify(ids));
    } catch (e) {
        console.error("Error saving active context IDs to localStorage:", e);
    }
}

// --- Task-specific Model Management ---
export function getTaskModel(taskKey) {
    return localStorage.getItem(taskKey);
}

export function saveTaskModel(taskKey, modelId) {
    localStorage.setItem(taskKey, modelId);
}

// --- Active Style Profile Management ---
export function getActiveStyleProfile() {
    try {
        const profileJson = sessionStorage.getItem(ACTIVE_STYLE_PROFILE_KEY);
        return profileJson ? JSON.parse(profileJson) : null;
    } catch (e) {
        console.error("Error parsing active style profile from sessionStorage:", e);
        return null;
    }
}

export function saveActiveStyleProfile(profile) {
    try {
        sessionStorage.setItem(ACTIVE_STYLE_PROFILE_KEY, JSON.stringify(profile));
    } catch (e) {
        console.error("Error saving active style profile to sessionStorage:", e);
    }
}

export function clearActiveStyleProfile() {
    sessionStorage.removeItem(ACTIVE_STYLE_PROFILE_KEY);
}

// --- Getters for Active UI Elements ---

/**
 * Finds all active (checked) context items from the context sidebar.
 * @returns {Array<Object>} An array of objects, each with id, name, and type.
 */
export function getActiveContextItems() {
    const activeItems = [];
    const checkedCheckboxes = document.querySelectorAll('#context-items-list .context-item-checkbox:checked');
    checkedCheckboxes.forEach(checkbox => {
        const itemElement = checkbox.closest('.context-item');
        if (itemElement) {
            activeItems.push({
                id: itemElement.dataset.itemId,
                name: itemElement.querySelector('.item-name').textContent,
                type: 'context'
            });
        }
    });
    return activeItems;
}

/**
 * Finds all active (checked) chapter items from the chapter sidebar.
 * @returns {Array<Object>} An array of objects, each with id, name, and type.
 */
export function getActiveChapterItems() {
    const activeItems = [];
    const checkedCheckboxes = document.querySelectorAll('#chapter-items-list .context-item-checkbox:checked');
    checkedCheckboxes.forEach(checkbox => {
        const itemElement = checkbox.closest('.context-item');
        if (itemElement) {
            activeItems.push({
                id: itemElement.dataset.itemId,
                name: itemElement.querySelector('.item-name').textContent,
                type: 'chapter'
            });
        }
    });
    return activeItems;
}