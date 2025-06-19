/**
 * @file Logic for the "Contextual Chapter Editor" view.
 */

import { getApiKey, SAVED_ORIGINAL_CHAPTER_KEY, SAVED_EDITED_CHAPTER_KEY, SAVED_EDITING_INSTRUCTION_KEY } from './state.js';
import { contextualEditChapter, generateEditRationale, addContextSnippet, addChapter } from './api.js';
import { showTemporaryConfirmation, convertMarkdownToHTML } from './ui.js';
import { getSelectedModelForTask } from './models.js';
import { getActiveContextItemsDetails } from './contextManager.js';
import { refreshChapterViews } from './chapterManager.js';

// DOM Elements
const chapterUploadInput = document.getElementById('chapter-upload-input');
const originalChapterDisplay = document.getElementById('original-chapter-display');
const chapterEditingPromptInput = document.getElementById('chapter-editing-prompt-input');
const generateChapterEditBtn = document.getElementById('generate-chapter-edit-btn');
const editedChapterDisplay = document.getElementById('edited-chapter-display');
const downloadEditedChapterBtn = document.getElementById('download-edited-chapter-btn');
const addEditedChapterToContextBtn = document.getElementById('add-edited-chapter-to-context-btn');
const contextualEditLoadingIndicator = document.getElementById('contextual-edit-loading-indicator');
const contextualEditErrorContainer = document.getElementById('contextual-edit-error-container');
const toggleEditRationaleChk = document.getElementById('toggle-edit-rationale-chk');
const editRationaleContainer = document.getElementById('edit-rationale-container');
const editRationaleDisplay = document.getElementById('edit-rationale-display');
const rationaleLoadingIndicator = document.getElementById('rationale-loading-indicator');
const rationaleErrorContainer = document.getElementById('rationale-error-container');
const addEditedChapterToLibraryBtn = document.getElementById('add-edited-chapter-to-library-btn');
const percentageKeptSlider = document.getElementById('percentage-kept-slider');
const percentageKeptValue = document.getElementById('percentage-kept-value');

export function saveContextualEditorContent() {
    if (originalChapterDisplay && editedChapterDisplay && chapterEditingPromptInput) {
        sessionStorage.setItem(SAVED_ORIGINAL_CHAPTER_KEY, originalChapterDisplay.value);
        sessionStorage.setItem(SAVED_EDITED_CHAPTER_KEY, editedChapterDisplay.innerHTML);
        sessionStorage.setItem(SAVED_EDITING_INSTRUCTION_KEY, chapterEditingPromptInput.value);
    }
}

function setupComparisonModal() {
    const comparisonModal = document.getElementById('comparison-fullscreen-modal');
    const openBtn = document.getElementById('view-fullscreen-comparison-btn');
    const closeBtn = document.getElementById('close-comparison-modal-btn');
    const originalTextContainer = document.getElementById('comparison-original-text');
    const editedTextContainer = document.getElementById('comparison-edited-text');
    const rationaleTextContainer = document.getElementById('comparison-rationale-text');

    if (!comparisonModal || !openBtn || !closeBtn || !originalTextContainer || !editedTextContainer || !rationaleTextContainer) {
        return;
    }

    openBtn.addEventListener('click', () => {
        originalTextContainer.textContent = originalChapterDisplay.value;
        editedTextContainer.textContent = editedChapterDisplay.innerText;
        rationaleTextContainer.textContent = editRationaleDisplay.innerText;
        comparisonModal.classList.add('visible');
    });

    closeBtn.addEventListener('click', () => {
        comparisonModal.classList.remove('visible');
    });

    const rationaleHeader = rationaleTextContainer.previousElementSibling;
    if (rationaleHeader && rationaleHeader.classList.contains('collapsible-header')) {
        rationaleHeader.addEventListener('click', () => {
            const content = rationaleTextContainer;
            const arrow = rationaleHeader.querySelector('.toggle-arrow');
            if (content.style.display === 'none') {
                content.style.display = 'block';
                arrow.textContent = '▼';
            } else {
                content.style.display = 'none';
                arrow.textContent = '▶';
            }
        });
    }
}

export function restoreContextualEditorContent() {
    if (originalChapterDisplay && editedChapterDisplay && chapterEditingPromptInput) {
        const savedOriginal = sessionStorage.getItem(SAVED_ORIGINAL_CHAPTER_KEY);
        if (savedOriginal !== null) originalChapterDisplay.value = savedOriginal;

        const savedEdited = sessionStorage.getItem(SAVED_EDITED_CHAPTER_KEY);
        if (savedEdited !== null) editedChapterDisplay.innerHTML = savedEdited;

        const savedInstruction = sessionStorage.getItem(SAVED_EDITING_INSTRUCTION_KEY);
        if (savedInstruction !== null) chapterEditingPromptInput.value = savedInstruction;
    }
}

async function fetchAndDisplayEditRationale(originalText, editedText, instruction, selectedContextItems, percentageKept) {
    if (!editedChapterDisplay || !editRationaleDisplay) return;
    if (editedText.trim() === '') return;
    if (editRationaleDisplay.innerHTML.trim() !== '') return;

    const apiKey = getApiKey();
    if (!apiKey) return;

    if (rationaleLoadingIndicator) rationaleLoadingIndicator.style.display = 'flex';
    if (editRationaleDisplay) editRationaleDisplay.innerHTML = '';
    if (rationaleErrorContainer) rationaleErrorContainer.style.display = 'none';
    if (editRationaleContainer) editRationaleContainer.style.display = 'block';

    try {
        const result = await generateEditRationale({
            api_key: apiKey,
            original_chapter_text: originalText,
            edited_chapter_text: editedText,
            editing_instruction: instruction,
            selected_context_items: selectedContextItems,
            percentage_kept: percentageKept,
            model_name: getSelectedModelForTask('editModelSelector')
        });
        if(editRationaleDisplay) editRationaleDisplay.innerHTML = convertMarkdownToHTML(result.rationale_text || 'No rationale provided by the AI.');
    } catch (error) {
        if(rationaleErrorContainer) {
            rationaleErrorContainer.textContent = `Error: ${error.message}`;
            rationaleErrorContainer.style.display = 'block';
        }
    } finally {
        if(rationaleLoadingIndicator) rationaleLoadingIndicator.style.display = 'none';
    }
}

async function handleGenerateChapterEdit() {
    const apiKey = getApiKey();
    if (!apiKey) {
        if(contextualEditErrorContainer) {
            contextualEditErrorContainer.textContent = "API Key is missing. Please save your API Key first.";
            contextualEditErrorContainer.style.display = 'block';
        }
        return;
    }

    const chapterText = originalChapterDisplay ? originalChapterDisplay.value.trim() : "";
    const editingInstruction = chapterEditingPromptInput ? chapterEditingPromptInput.value.trim() : "";
    const percentageKept = percentageKeptSlider ? percentageKeptSlider.value : "75";

    if (!chapterText || !editingInstruction) {
        if(contextualEditErrorContainer) {
            contextualEditErrorContainer.textContent = "Original chapter text and editing instruction are required.";
            contextualEditErrorContainer.style.display = 'block';
        }
        return;
    }

    if(contextualEditErrorContainer) contextualEditErrorContainer.style.display = 'none';
    if(contextualEditLoadingIndicator) contextualEditLoadingIndicator.style.display = 'flex';
    if(generateChapterEditBtn) generateChapterEditBtn.disabled = true;

    // This part needs access to context data, which should be handled by contextManager.js
    const selectedContextItemsForPayload = await getActiveContextItemsDetails();

    try {
        const result = await contextualEditChapter({
            api_key: apiKey,
            chapter_text: chapterText,
            editing_instruction: editingInstruction,
            selected_items: selectedContextItemsForPayload, // Ensure backend expects 'selected_items'
            percentage_kept: percentageKept,
            model_name: getSelectedModelForTask('editModelSelector')
        });

        if(editedChapterDisplay) editedChapterDisplay.innerHTML = convertMarkdownToHTML(result.edited_text || "");

        if (editRationaleDisplay) editRationaleDisplay.innerHTML = '';
        if (rationaleErrorContainer) rationaleErrorContainer.style.display = 'none';

        if (toggleEditRationaleChk && toggleEditRationaleChk.checked) {
            await fetchAndDisplayEditRationale(chapterText, result.edited_text, editingInstruction, selectedContextItemsForPayload, percentageKept);
        }
    } catch (error) {
        if(contextualEditErrorContainer) {
            contextualEditErrorContainer.textContent = `Error: ${error.message}`;
            contextualEditErrorContainer.style.display = 'block';
        }
    } finally {
        if(contextualEditLoadingIndicator) contextualEditLoadingIndicator.style.display = 'none';
        if(generateChapterEditBtn) generateChapterEditBtn.disabled = false;
    }
}

export function initializeContextualEditor() {
    if (chapterUploadInput) {
        chapterUploadInput.addEventListener('change', function(event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    if(originalChapterDisplay) originalChapterDisplay.value = e.target.result;
                };
                reader.readAsText(file);
            }
        });
    }

    if (generateChapterEditBtn) {
        generateChapterEditBtn.addEventListener('click', handleGenerateChapterEdit);
    }

    if (downloadEditedChapterBtn) {
        downloadEditedChapterBtn.addEventListener('click', () => {
            const textToDownload = editedChapterDisplay ? editedChapterDisplay.innerText : "";
            if (!textToDownload.trim()) {
                alert("Nothing to download from edited chapter.");
                return;
            }
            const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'edited_chapter.txt';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    if (addEditedChapterToContextBtn) {
        addEditedChapterToContextBtn.addEventListener('click', function() {
            const content = editedChapterDisplay ? editedChapterDisplay.innerText.trim() : "";
            if (!content) {
                alert("No edited chapter content to add to context.");
                return;
            }
            const uploadedFileName = chapterUploadInput && chapterUploadInput.files[0] ? chapterUploadInput.files[0].name : "Edited Chapter";
            const defaultName = `Edited: ${uploadedFileName}`;
            const name = prompt("Enter a name for this edited chapter snippet:", defaultName);
            if (name && name.trim()) {
                addContextSnippet(name.trim(), content)
                    .then(() => showTemporaryConfirmation(addEditedChapterToContextBtn, "Added to Context!"))
                    .catch(error => alert(`Failed to add snippet: ${error.message}`));
            }
        });
    }

    if (toggleEditRationaleChk && editRationaleContainer && editedChapterDisplay && editRationaleDisplay) {
        toggleEditRationaleChk.addEventListener('change', async function() {
            if (this.checked) {
                editRationaleContainer.style.display = 'block';
                if (editedChapterDisplay.innerHTML.trim() !== '' && editRationaleDisplay.innerHTML.trim() === '') {
                    // Refetch rationale
                    const originalText = originalChapterDisplay.value;
                    const editedText = editedChapterDisplay.innerText;
                    const instruction = chapterEditingPromptInput.value;
                    const percentageKept = percentageKeptSlider.value;
                    const selectedContextItems = await getActiveContextItemsDetails();
                    fetchAndDisplayEditRationale(originalText, editedText, instruction, selectedContextItems, percentageKept);
                }
            } else {
                editRationaleContainer.style.display = 'none';
            }
        });
    }

    if (percentageKeptSlider && percentageKeptValue) {
        percentageKeptSlider.addEventListener('input', () => {
            percentageKeptValue.textContent = `${percentageKeptSlider.value}%`;
        });
    }

    if (addEditedChapterToLibraryBtn) {
        addEditedChapterToLibraryBtn.addEventListener('click', async () => {
            const content = editedChapterDisplay ? editedChapterDisplay.innerText.trim() : "";
            if (!content) {
                alert("No edited chapter content to save.");
                return;
            }
            const name = prompt("Enter a name for this chapter:", "New Edited Chapter");
            if (name && name.trim()) {
                try {
                    await addChapter(name.trim(), content);
                    showTemporaryConfirmation(addEditedChapterToLibraryBtn, "Saved to Library!");
                    await refreshChapterViews();
                } catch (error) {
                    alert(`Failed to save chapter: ${error.message}`);
                }
            }
        });
    }

    setupComparisonModal();
}