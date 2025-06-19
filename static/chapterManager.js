/**
 * @file Manages chapter-related functionality.
 */

import { getApiKey } from './state.js';
import { getChapterItems, renameChapterItem, deleteChapterItem, deleteAllChapters, addChapter, getChapterContentFile, generateChapterSummary, reorderChapters, updateChapterItemContent } from './api.js';
import { showView, toggleSidebar } from './ui.js';

// DOM Elements
const manageChaptersGlobalBtn = document.getElementById('manage-chapters-global-btn');
const chapterSidebar = document.getElementById('chapter-sidebar');
const closeChapterSidebarBtn = document.getElementById('close-chapter-sidebar-btn');
const chapterSidebarBackdrop = document.getElementById('chapter-sidebar-backdrop');
const chapterItemsListUl = document.getElementById('chapter-items-list');
const noChapterItemsMessage = document.getElementById('no-chapter-items-message');
const deleteAllChaptersSidebarBtn = document.getElementById('delete-all-chapters-sidebar-btn');
const viewChaptersSectionView = document.getElementById('view-chapters-section-view');
const chaptersListContainer = document.getElementById('chapters-list-container');
const noChaptersMessageSection = document.getElementById('no-chapters-in-section-message');
const deleteAllChaptersSectionBtn = document.getElementById('delete-all-chapters-section-btn');
const triggerUploadNewChapterBtn = document.getElementById('trigger-upload-new-chapter-btn');
const uploadNewChapterInput = document.getElementById('upload-new-chapter-input');
const uploadChapterFeedback = document.getElementById('upload-chapter-feedback');
const chapterEditorModal = document.getElementById('chapter-editor-fullscreen-modal');
const chapterEditorModalTitle = document.getElementById('chapter-editor-modal-title');
const modalChapterContentTextarea = document.getElementById('modal-chapter-content-textarea');
const closeChapterEditorModalBtn = document.getElementById('close-chapter-editor-modal-btn');
const modalChapterSaveBtn = document.getElementById('modal-chapter-save-btn');
const modalChapterCancelChangesBtn = document.getElementById('modal-chapter-cancel-changes-btn');
const chapterEditorModalError = document.getElementById('chapter-editor-modal-error');

let currentEditingChapterId = null;

function createChapterCardElement(chapter) {
    const card = document.createElement('div');
    card.className = 'chapter-card card sub-panel';
    card.dataset.chapterId = chapter.id;
    card.draggable = true;

    card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center;">
            <h3 class="chapter-title card-title" style="font-size: 1.2rem; margin-bottom: var(--spacing-xs);">${chapter.name || "Untitled Chapter"}</h3>
            <div class="chapter-card-selection" style="display: flex; align-items: center; gap: var(--spacing-xs);">
                <label for="select-chapter-${chapter.id}" class="visually-hidden">Select Chapter</label>
                <input type="checkbox" id="select-chapter-${chapter.id}" class="select-chapter-checkbox" data-chapter-id="${chapter.id}">
            </div>
        </div>
        <div class="chapter-summary-embed card" style="display:none; margin-top: var(--spacing-sm); padding: var(--spacing-sm); background-color: var(--bg-tertiary);">
            <h4 style="font-size: 1rem; margin-bottom: var(--spacing-xs);">Summary</h4>
            <p class="summary-text" style="font-size: 0.85rem;">Summary will appear here...</p>
        </div>
        <div class="chapter-actions" style="margin-top: var(--spacing-md); display: flex; gap: var(--spacing-sm); justify-content: flex-end; padding-top: var(--spacing-md); border-top: 1px solid var(--border-primary);">
            <button class="button button-secondary view-summary-btn" data-chapter-id="${chapter.id}" data-content-path="${chapter.content_path}">Toggle Summary</button>
            <button class="button button-primary edit-chapter-btn" data-chapter-id="${chapter.id}" data-content-path="${chapter.content_path}">Edit Chapter</button>
        </div>
    `;
    return card;
}


export async function renderChaptersForSection() {
    if (!chaptersListContainer || !noChaptersMessageSection) return;

    chaptersListContainer.innerHTML = '<div class="spinner" style="margin: var(--spacing-xl) auto; width: 40px; height: 40px; border-top-color: var(--loader-color);"></div>';
    noChaptersMessageSection.style.display = 'none';

    try {
        const chapters = await getChapterItems();
        chaptersListContainer.innerHTML = '';

        if (chapters && chapters.length > 0) {
            chapters.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
            chapters.forEach((chapter, index) => {
                const chapterCard = createChapterCardElement(chapter);
                chapterCard.classList.add('fade-in');
                chapterCard.style.animationDelay = `${index * 50}ms`; // Stagger the animation
                chaptersListContainer.appendChild(chapterCard);
            });
        } else {
            noChaptersMessageSection.style.display = 'block';
        }
    } catch (error) {
        chaptersListContainer.innerHTML = '<p style="color: var(--error-primary); text-align: center; padding: var(--spacing-lg);">Error loading chapters.</p>';
    }
}

async function openChapterEditor(chapterId, chapterName, contentPath) {
    if (!chapterEditorModal || !chapterEditorModalTitle || !modalChapterContentTextarea) return;
    currentEditingChapterId = chapterId;
    if(chapterEditorModalError) chapterEditorModalError.style.display = 'none';

    chapterEditorModalTitle.textContent = `Editing: ${chapterName}`;
    modalChapterContentTextarea.value = "Loading chapter content...";
    modalChapterSaveBtn.disabled = true;
    chapterEditorModal.classList.add('visible');

    try {
        const content = await getChapterContentFile(contentPath);
        modalChapterContentTextarea.value = content;
        modalChapterSaveBtn.disabled = false;
    } catch (error) {
        modalChapterContentTextarea.value = `Failed to load chapter content: ${error.message}`;
        if(chapterEditorModalError) {
            chapterEditorModalError.textContent = `Error loading chapter: ${error.message}`;
            chapterEditorModalError.style.display = 'block';
        }
    }
}

function closeChapterEditor() {
    if (chapterEditorModal) chapterEditorModal.classList.remove('visible');
    currentEditingChapterId = null;
    modalChapterContentTextarea.value = "";
    if(chapterEditorModalError) chapterEditorModalError.style.display = 'none';
}

async function toggleChapterSummary(chapterCard, chapterId, contentPath) {
    const summaryEmbed = chapterCard.querySelector('.chapter-summary-embed');
    const summaryTextP = summaryEmbed ? summaryEmbed.querySelector('.summary-text') : null;
    if (!summaryEmbed || !summaryTextP) return;

    const isVisible = summaryEmbed.style.display === 'block';
    if (isVisible) {
        summaryEmbed.style.display = 'none';
    } else {
        summaryEmbed.style.display = 'block';
        if (summaryTextP.textContent === 'Summary will appear here...' || summaryTextP.dataset.loaded !== chapterId) {
            summaryTextP.textContent = 'Loading AI summary...';
            summaryTextP.dataset.loaded = chapterId;

            try {
                const apiKey = getApiKey();
                if (!apiKey) throw new Error("API Key not found.");
                const result = await generateChapterSummary({
                    api_key: apiKey,
                    content_path: contentPath,
                    model_name: 'gemini-2.5-flash' // Or get from selector
                });
                summaryTextP.innerHTML = result.summary_text ? result.summary_text.replace(/\n/g, '<br>') : "AI did not provide a summary.";
            } catch (error) {
                summaryTextP.textContent = `Error: ${error.message}`;
            }
        }
    }
}

async function updateChapterOrderOnServer(orderedIds) {
    try {
        await reorderChapters(orderedIds);
        renderChaptersForSection();
        if (chapterSidebar.classList.contains('open')) {
            renderChapterItems();
        }
    } catch (error) {
        alert(`Error reordering chapters: ${error.message}`);
        renderChaptersForSection();
    }
}

export function initializeChapterManager() {
    if (manageChaptersGlobalBtn) {
        manageChaptersGlobalBtn.addEventListener('click', () => {
            renderChapterItems();
            toggleSidebar(chapterSidebar);
        });
    }
    if (closeChapterSidebarBtn) closeChapterSidebarBtn.addEventListener('click', () => {
        chapterSidebar.classList.remove('open');
        chapterSidebarBackdrop.classList.remove('visible');
    });
    if (chapterSidebarBackdrop) chapterSidebarBackdrop.addEventListener('click', () => {
        chapterSidebar.classList.remove('open');
        chapterSidebarBackdrop.classList.remove('visible');
    });

    if (deleteAllChaptersSidebarBtn) deleteAllChaptersSidebarBtn.addEventListener('click', async () => {
        if (!confirm("Are you sure you want to delete ALL chapters?")) return;
        try {
            await deleteAllChapters();
            await refreshChapterViews();
        } catch (error) {
            alert(`Error: ${error.message}`);
        }
    });
    if (deleteAllChaptersSectionBtn) deleteAllChaptersSectionBtn.addEventListener('click', async () => {
        if (!confirm("Are you sure you want to delete ALL chapters?")) return;
        try {
            await deleteAllChapters();
            await refreshChapterViews();
        } catch (error) {
            alert(`Error: ${error.message}`);
        }
    });

    if (triggerUploadNewChapterBtn) triggerUploadNewChapterBtn.addEventListener('click', () => uploadNewChapterInput.click());
    if (uploadNewChapterInput) uploadNewChapterInput.addEventListener('change', async (event) => {
        if (event.target.files.length > 0) {
            const file = event.target.files[0];
            const fileName = file.name.replace(/\.(txt|md)$/i, '');
            const chapterName = prompt("Enter a name for this new chapter:", fileName);
            if (chapterName && chapterName.trim()) {
                const reader = new FileReader();
                reader.onload = async (e) => {
                    try {
                        await addChapter(chapterName.trim(), e.target.result);
                        await refreshChapterViews();
                    } catch (error) {
                        alert(`Error uploading chapter: ${error.message}`);
                    }
                };
                reader.readAsText(file);
            }
            uploadNewChapterInput.value = '';
        }
    });

    if (chaptersListContainer) {
        chaptersListContainer.addEventListener('click', (event) => {
            const editButton = event.target.closest('.edit-chapter-btn');
            if (editButton) {
                const { chapterId, contentPath } = editButton.dataset;
                const chapterName = editButton.closest('.chapter-card')?.querySelector('.chapter-title')?.textContent || "Chapter";
                if (chapterId && contentPath) openChapterEditor(chapterId, chapterName, contentPath);
            }
            const summaryButton = event.target.closest('.view-summary-btn');
            if (summaryButton) {
                const { chapterId, contentPath } = summaryButton.dataset;
                const chapterCard = summaryButton.closest('.chapter-card');
                if (chapterCard && chapterId && contentPath) toggleChapterSummary(chapterCard, chapterId, contentPath);
            }
        });

        chaptersListContainer.addEventListener('dblclick', (event) => {
            const titleElement = event.target.closest('.chapter-title');
            if (titleElement) {
                const chapterCard = titleElement.closest('.chapter-card');
                if (chapterCard && chapterCard.dataset.chapterId) {
                    // Inline editing logic can be added here
                }
            }
        });

        // Drag and Drop
        let draggedChapterCard = null;
        chaptersListContainer.addEventListener('dragstart', (event) => {
            if (event.target.classList.contains('chapter-card')) {
                draggedChapterCard = event.target;
                const chapterId = draggedChapterCard.dataset.chapterId;
                const contentPath = draggedChapterCard.querySelector('.edit-chapter-btn').dataset.contentPath;
                const chapter = {
                    id: chapterId,
                    type: 'chapter',
                    content_path: contentPath
                };
                event.dataTransfer.setData('application/json', JSON.stringify(chapter));
                event.dataTransfer.effectAllowed = 'copy';
                setTimeout(() => draggedChapterCard.classList.add('dragging'), 0);
            }
        });
        chaptersListContainer.addEventListener('dragend', () => {
            if (draggedChapterCard) draggedChapterCard.classList.remove('dragging');
        });
        chaptersListContainer.addEventListener('dragover', (event) => {
            event.preventDefault();
            const afterElement = getDragAfterElement(chaptersListContainer, event.clientY);
            const dragging = document.querySelector('.dragging');
            if (afterElement == null) {
                chaptersListContainer.appendChild(dragging);
            } else {
                chaptersListContainer.insertBefore(dragging, afterElement);
            }
        });
        chaptersListContainer.addEventListener('drop', async () => {
            const newOrderedIds = [...chaptersListContainer.querySelectorAll('.chapter-card')].map(card => card.dataset.chapterId);
            await updateChapterOrderOnServer(newOrderedIds);
        });
    }

    if (chapterItemsListUl) {
        chapterItemsListUl.addEventListener('click', async (event) => {
            const editButton = event.target.closest('.edit-chapter-btn');
            if (editButton) {
                const { chapterId, contentPath } = editButton.dataset;
                const chapterName = editButton.closest('.chapter-item-li')?.querySelector('.context-item-name')?.textContent || "Chapter";
                if (chapterId && contentPath) {
                    openChapterEditor(chapterId, chapterName, contentPath);
                }
            }

            const renameButton = event.target.closest('.rename-chapter-btn');
            if (renameButton) {
                const chapterId = renameButton.dataset.chapterId;
                const currentName = renameButton.closest('.chapter-item-li')?.querySelector('.context-item-name')?.textContent || "";
                const newName = prompt("Enter new name for the chapter:", currentName);
                if (newName && newName.trim() !== "") {
                    try {
                        await renameChapterItem(chapterId, newName.trim());
                        await refreshChapterViews();
                    } catch (error) {
                        alert(`Error renaming chapter: ${error.message}`);
                    }
                }
            }

            const deleteButton = event.target.closest('.delete-chapter-btn');
            if (deleteButton) {
                const chapterId = deleteButton.dataset.chapterId;
                if (confirm("Are you sure you want to delete this chapter?")) {
                    try {
                        await deleteChapterItem(chapterId);
                        await refreshChapterViews();
                    } catch (error) {
                        alert(`Error deleting chapter: ${error.message}`);
                    }
                }
            }
        });
    }

    if (closeChapterEditorModalBtn) closeChapterEditorModalBtn.addEventListener('click', closeChapterEditor);
    if (modalChapterCancelChangesBtn) modalChapterCancelChangesBtn.addEventListener('click', closeChapterEditor);
    if (modalChapterSaveBtn) modalChapterSaveBtn.addEventListener('click', async () => {
        if (!currentEditingChapterId) return;
        const updatedContent = modalChapterContentTextarea.value;
        try {
            await updateChapterItemContent(currentEditingChapterId, updatedContent);
            closeChapterEditor();
            await refreshChapterViews();
        } catch (error) {
            if(chapterEditorModalError) chapterEditorModalError.textContent = `Error saving: ${error.message}`;
        }
    });
}

function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.chapter-card:not(.dragging)')];
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

export async function renderChapterItems() {
    if (!chapterItemsListUl || !noChapterItemsMessage) return;
    try {
        const items = await getChapterItems();
        chapterItemsListUl.innerHTML = '';
        if (items.length === 0) {
            noChapterItemsMessage.style.display = 'block';
            return;
        }
        noChapterItemsMessage.style.display = 'none';
        items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        items.forEach(item => {
            const li = document.createElement('li');
            li.className = 'context-item-li chapter-item-li card';
            li.dataset.itemId = item.id;
            li.draggable = true;
            li.addEventListener('dragstart', (event) => {
                const chapter = {
                    id: item.id,
                    type: 'chapter',
                    content_path: item.content_path
                };
                event.dataTransfer.setData('application/json', JSON.stringify(chapter));
                event.dataTransfer.effectAllowed = 'copy';
            });
            li.innerHTML = `
                <div class="context-item-details">
                    <span class="context-item-name">${item.name}</span>
                    <span class="context-item-meta">Saved: ${new Date(item.timestamp).toLocaleString()}</span>
                </div>
                <div class="context-item-actions">
                    <button class="button button-secondary edit-chapter-btn" data-chapter-id="${item.id}" data-content-path="${item.content_path}">Edit</button>
                    <button class="button button-secondary rename-chapter-btn" data-chapter-id="${item.id}">Rename</button>
                    <button class="button button-danger delete-chapter-btn" data-chapter-id="${item.id}">Delete</button>
                </div>`;
            chapterItemsListUl.appendChild(li);
        });
    } catch (error) {
        noChapterItemsMessage.textContent = "Error loading chapter items.";
    }
}

export async function refreshChapterViews() {
    await renderChaptersForSection();
    await renderChapterItems();
}

export function getActiveChapterIds() {
    if (!chaptersListContainer) return [];
    const selectedCheckboxes = chaptersListContainer.querySelectorAll('.select-chapter-checkbox:checked');
    return Array.from(selectedCheckboxes).map(cb => cb.dataset.chapterId);
}

export async function getActiveChapterItemsDetails() {
    const activeIds = getActiveChapterIds();
    if (activeIds.length === 0) {
        return [];
    }
    try {
        const allItems = await getChapterItems();
        const activeItems = allItems.filter(item => activeIds.includes(item.id));
        return activeItems;
    } catch (error) {
        console.error("Failed to get active chapter item details:", error);
        return [];
    }
}