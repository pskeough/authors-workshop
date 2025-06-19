/**
 * @file Logic for the book splitting modal in the "Your Chapters" view.
 */

import { aiSplitBook, addChapter } from './api.js';
import { renderChaptersForSection, renderChapterItems } from './chapterManager.js';
import { getApiKey } from './state.js';

// DOM Elements
const bookSplittingModal = document.getElementById('book-splitting-modal');
const openModalButton = document.getElementById('upload-and-split-book-btn');
const closeModalButton = document.getElementById('close-book-splitting-modal-btn');
const fileInput = document.getElementById('book-file-for-splitting-input');
const dropZone = document.getElementById('book-splitting-file-drop-zone');
const fileNameDisplay = document.getElementById('book-splitting-file-name-display');
const fileNameContainer = document.getElementById('book-splitting-file-name-display-container');
const processButton = document.getElementById('process-book-splitting-button');
const loadingIndicator = document.getElementById('book-splitting-loading-indicator');
const feedbackContainer = document.getElementById('book-splitting-feedback');
const progressBarContainer = document.getElementById('book-splitting-progress-bar-container');
const progressBar = document.getElementById('book-splitting-progress-bar');

function openModal() {
    if (bookSplittingModal) {
        bookSplittingModal.classList.add('visible');
        document.body.classList.add('modal-open'); // Disable background scroll
        trapFocus(bookSplittingModal);
    }
}

function closeModal() {
    if (bookSplittingModal) {
        bookSplittingModal.classList.remove('visible');
        document.body.classList.remove('modal-open'); // Re-enable background scroll
    }
    resetModalState();
}

// Focus trapping function
function trapFocus(element) {
    const focusableEls = element.querySelectorAll('a[href]:not([disabled]), button:not([disabled]), textarea:not([disabled]), input[type="text"]:not([disabled]), input[type="radio"]:not([disabled]), input[type="checkbox"]:not([disabled]), select:not([disabled])');
    const firstFocusableEl = focusableEls[0];
    const lastFocusableEl = focusableEls[focusableEls.length - 1];
    const KEYCODE_TAB = 9;

    element.addEventListener('keydown', function(e) {
        const isTabPressed = (e.key === 'Tab' || e.keyCode === KEYCODE_TAB);

        if (!isTabPressed) {
            return;
        }

        if (e.shiftKey) /* shift + tab */ {
            if (document.activeElement === firstFocusableEl) {
                lastFocusableEl.focus();
                e.preventDefault();
            }
        } else /* tab */ {
            if (document.activeElement === lastFocusableEl) {
                firstFocusableEl.focus();
                e.preventDefault();
            }
        }
    });
}

function resetModalState() {
    fileInput.value = '';
    fileNameDisplay.textContent = '';
    fileNameContainer.style.display = 'none';
    processButton.disabled = true;
    feedbackContainer.textContent = '';
    loadingIndicator.style.display = 'none';
    progressBarContainer.style.display = 'none';
    progressBar.style.width = '0%';
}

function handleFileSelect(file) {
    if (file && (file.type === "text/plain" || file.name.endsWith('.md'))) {
        fileNameDisplay.textContent = file.name;
        fileNameContainer.style.display = 'block';
        processButton.disabled = false;
        feedbackContainer.textContent = '';
    } else {
        feedbackContainer.textContent = 'Please select a valid .txt or .md file.';
        feedbackContainer.className = 'feedback-text error';
        processButton.disabled = true;
    }
}

async function handleProcessBook() {
    const file = fileInput.files[0];
    const apiKey = getApiKey();

    if (!file) {
        feedbackContainer.textContent = 'No file selected.';
        return;
    }
    if (!apiKey) {
        feedbackContainer.textContent = 'API Key not found. Please set it in "Manage API Key".';
        return;
    }

    loadingIndicator.style.display = 'flex';
    processButton.disabled = true;
    feedbackContainer.textContent = 'Reading file...';
    feedbackContainer.className = 'feedback-text info';

    const reader = new FileReader();
    reader.readAsText(file);

    reader.onerror = () => {
        feedbackContainer.textContent = 'Error reading file.';
        feedbackContainer.className = 'feedback-text error';
        loadingIndicator.style.display = 'none';
        processButton.disabled = false;
    };

    reader.onload = async () => {
        const bookContent = reader.result;

        // Ask user for confirmation before deleting old chapters
        if (confirm("Do you want to delete all existing chapters before splitting this new book? This is recommended to avoid duplicates.")) {
            try {
                const { deleteAllChapters } = await import('./api.js');
                await deleteAllChapters();
                feedbackContainer.textContent = 'Old chapters cleared. Now splitting the new book...';
                feedbackContainer.className = 'feedback-text info';
                // Refresh views to show they are cleared before new ones are added
                await renderChaptersForSection();
                renderChapterItems();
            } catch (error) {
                feedbackContainer.textContent = `Error deleting old chapters: ${error.message}`;
                feedbackContainer.className = 'feedback-text error';
                loadingIndicator.style.display = 'none';
                processButton.disabled = false;
                return; // Stop if deletion fails
            }
        }


        try {
            feedbackContainer.textContent = 'Asking AI to identify and create chapters... (This may take a moment)';
            
            const result = await aiSplitBook({
                api_key: apiKey,
                book_content: bookContent
            });

            feedbackContainer.textContent = result.message || 'Book processed successfully!';
            feedbackContainer.className = 'feedback-text success';

            // Refresh the chapter views
            await renderChaptersForSection();
            const chapterSidebar = document.getElementById('chapter-sidebar');
            if (chapterSidebar && chapterSidebar.classList.contains('open')) {
                renderChapterItems();
            }

            setTimeout(closeModal, 2000);

        } catch (error) {
            feedbackContainer.textContent = `Error: ${error.message}`;
            feedbackContainer.className = 'feedback-text error';
            processButton.disabled = false;
        } finally {
            loadingIndicator.style.display = 'none';
        }
    };
}

export function initializeBookSplitter() {
    if (!bookSplittingModal) return;

    openModalButton.addEventListener('click', openModal);
    closeModalButton.addEventListener('click', closeModal);
    bookSplittingModal.addEventListener('click', (e) => {
        if (e.target === bookSplittingModal) {
            closeModal();
        }
    });

    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleFileSelect(e.target.files[0]);
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) {
            fileInput.files = e.dataTransfer.files;
            handleFileSelect(e.dataTransfer.files[0]);
        }
    });

    processButton.addEventListener('click', handleProcessBook);
}