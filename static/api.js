/**
 * @file Centralized API calls for the application.
 */
import { showLoginPromptModal } from './ui.js';

async function fetchApi(url, options) {
    const fetchOptions = {
        ...options,
        credentials: 'include' // Ensure cookies are sent with every request
    };

    try {
        const response = await fetch(url, fetchOptions);
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: `Server error: ${response.status}` }));
            if (response.status === 401 || errorData.error === 'Authentication required.') {
                showLoginPromptModal();
                // We throw a specific error to stop further processing in the calling function
                throw new Error('AUTH_REQUIRED');
            }
            throw new Error(errorData.error);
        }
        return await response.json();
    } catch (error) {
        // If it's our specific auth error, we don't want to log it as a generic failure.
        if (error.message === 'AUTH_REQUIRED') {
            console.log('Authentication required. Login prompt shown.');
            throw error; // Re-throw to stop the promise chain
        }
        console.error(`API call to ${url} failed:`, error);
        throw error;
    }
}

export function clearAnalysisSession() {
    return fetchApi('/clear_analysis_session', { method: 'POST' });
}

export function setupAnalysis(formData) {
    return fetchApi('/setup_analysis', { method: 'POST', body: formData });
}

export function generateOneSection(payload) {
    return fetchApi('/generate_one_section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

import { getActiveStyleProfile } from './state.js';

export function generateStoryContent(payload) {
    const activeStyle = getActiveStyleProfile();
    if (activeStyle) {
        payload.style_profile = activeStyle;
    }
    return fetchApi('/generate_story_content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function generateStoryReview(payload) {
    return fetchApi('/generate_story_review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function generateImages(payload) {
    return fetchApi('/generate_images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function addContextSnippet(name, content) {
    return fetchApi('/api/context/add_snippet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, content })
    });
}

export function getContextItemContent(itemId) {
    return fetchApi(`/api/context/item/${itemId}/content`);
}

export function updateContextItemContent(itemId, content) {
    return fetchApi(`/api/context/item/${itemId}/update_content`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
    });
}

export function getContextItems() {
    return fetchApi('/api/context/items');
}

export function renameContextItem(itemId, newName) {
    return fetchApi(`/api/context/item/${itemId}/rename`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newName })
    });
}

export function deleteContextItem(itemId) {
    return fetchApi(`/api/context/item/${itemId}`, { method: 'DELETE' });
}

export function uploadContextFile(formData) {
    return fetchApi('/api/context/upload_file', {
        method: 'POST',
        body: formData
    });
}

export function contextualEditChapter(payload) {
    const activeStyle = getActiveStyleProfile();
    if (activeStyle) {
        payload.style_profile = activeStyle;
    }
    return fetchApi('/contextual_edit_chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function generateEditRationale(payload) {
    return fetchApi('/generate_edit_rationale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function getChapterItemContent(itemId) {
    return fetchApi(`/api/chapters/item/${itemId}/content`);
}

export function updateChapterItemContent(itemId, content) {
    return fetchApi(`/api/chapters/item/${itemId}/update_content`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
    });
}

export function getChapterItems() {
    return fetchApi('/api/chapters/items');
}

export function renameChapterItem(itemId, newName) {
    return fetchApi(`/api/chapters/item/${itemId}/rename`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newName })
    });
}

export function deleteChapterItem(itemId) {
    return fetchApi(`/api/chapters/item/${itemId}`, { method: 'DELETE' });
}

export function deleteAllChapters() {
    return fetchApi('/api/chapters/delete_all', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });
}

export function addChapter(name, content) {
    return fetchApi('/api/chapters/add_chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, content })
    });
}

export function chatWithDocument(payload) {
    const activeStyle = getActiveStyleProfile();
    if (activeStyle) {
        payload.style_profile = activeStyle;
    }
    return fetchApi('/chat_with_document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export async function getChapterContentFile(contentPath) {
     try {
        const response = await fetch(`/api/chapter_content_files/${contentPath}`);
        if (!response.ok) {
            throw new Error(`Failed to fetch chapter content: ${contentPath}`);
        }
        return await response.text();
    } catch (error) {
        console.error(`API call to /api/chapter_content_files/${contentPath} failed:`, error);
        throw error;
    }
}

export function generateChapterSummary(payload) {
    return fetchApi('/api/generate_chapter_summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function aiSplitBook(payload) {
    return fetchApi('/api/ai_split_book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function reorderChapters(ordered_ids) {
    return fetchApi('/api/chapters/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ordered_ids })
    });
}

export function generatePlaylist(payload) {
    return fetchApi('/api/generate_playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
}

export function logout() {
    return fetchApi('/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });
}

