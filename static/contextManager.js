/**
 * @file Manages context snippet functionality.
 */

import { getActiveContextIds, saveActiveContextIds } from './state.js';
import { getContextItems, renameContextItem, deleteContextItem, getContextItemContent, updateContextItemContent, uploadContextFile, addContextSnippet } from './api.js';
import { toggleSidebar } from './ui.js';

// DOM Elements
const manageContextGlobalBtn = document.getElementById('manage-context-global-btn');
const contextSidebar = document.getElementById('context-sidebar');
const closeContextSidebarBtn = document.getElementById('close-context-sidebar-btn');
const contextSidebarBackdrop = document.getElementById('context-sidebar-backdrop');
const contextItemsListUl = document.getElementById('context-items-list');
const noContextItemsMessage = document.getElementById('no-context-items-message');
const contextFileUploadInput = document.getElementById('context-file-upload-input');
const contextUploadFilenameDisplay = document.getElementById('context-upload-filename');
const submitContextFileUploadBtn = document.getElementById('submit-context-file-upload-btn');
const contextUploadFeedback = document.getElementById('context-upload-feedback');
const createTextSnippetBtn = document.getElementById('create-text-snippet-btn');
const manualSnippetFormContainer = document.getElementById('manual-snippet-form-container');
const manualSnippetNameInput = document.getElementById('manual-snippet-name-input');
const manualSnippetContentTextarea = document.getElementById('manual-snippet-content-textarea');
const saveManualSnippetBtn = document.getElementById('save-manual-snippet-btn');
const cancelManualSnippetBtn = document.getElementById('cancel-manual-snippet-btn');
const manualSnippetError = document.getElementById('manual-snippet-error');
const contextFileDropZone = document.getElementById('context-file-drop-zone');

function showContextEditorModal(itemId, itemName, content) {
    const modal = document.getElementById('editable-context-fullscreen-modal');
    const titleEl = document.getElementById('editable-context-modal-title');
    const textarea = document.getElementById('modal-editable-context-textarea');
    const saveBtn = document.getElementById('modal-context-save-and-close-btn');
    const cancelBtn = document.getElementById('modal-context-cancel-btn');
    const errorEl = document.getElementById('modal-context-error');

    if (!modal || !titleEl || !textarea || !saveBtn || !cancelBtn || !errorEl) return;

    titleEl.textContent = `Editing: ${itemName}`;
    textarea.value = content;
    errorEl.style.display = 'none';
    modal.classList.add('visible');

    const closeEditor = () => {
        modal.classList.remove('visible');
        saveBtn.onclick = null;
        cancelBtn.onclick = null;
    };

    cancelBtn.onclick = closeEditor;

    saveBtn.onclick = async () => {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        errorEl.style.display = 'none';

        try {
            await updateContextItemContent(itemId, textarea.value);
            closeEditor();
            renderContextItems();
        } catch (error) {
            errorEl.textContent = `Error: ${error.message}`;
            errorEl.style.display = 'block';
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save & Close';
        }
    };
}

async function renderContextItems() {
    if (!contextItemsListUl || !noContextItemsMessage) return;

    try {
        const items = await getContextItems();
        const activeIds = getActiveContextIds();
        contextItemsListUl.innerHTML = '';

        if (items.length === 0) {
            noContextItemsMessage.style.display = 'block';
            contextItemsListUl.style.display = 'none';
            return;
        }
        
        noContextItemsMessage.style.display = 'none';
        contextItemsListUl.style.display = 'block';

        items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        items.forEach(item => {
            const li = document.createElement('li');
            li.className = 'context-item-li card';
            li.dataset.itemId = item.id;
            li.draggable = true;
            li.addEventListener('dragstart', (event) => {
                const context = {
                    id: item.id,
                    type: 'context'
                };
                event.dataTransfer.setData('application/json', JSON.stringify(context));
                event.dataTransfer.effectAllowed = 'copy';
            });

            const originalFilenameDisplay = item.type === 'file' && item.original_filename ? ` (File: ${item.original_filename})` : '';

            li.innerHTML = `
                <div class="context-item-details">
                    <span class="context-item-name">${item.name}</span>
                    <span class="context-item-meta">
                        <span class="type">Type: ${item.type}${originalFilenameDisplay}</span> | <span>Saved: ${new Date(item.timestamp).toLocaleString()}</span>
                    </span>
                </div>
                <div class="context-item-actions">
                    <label class="context-item-include-label">
                        <input type="checkbox" class="include-context-checkbox" ${activeIds.includes(item.id) ? 'checked' : ''}>
                        Include in Prompt
                    </label>
                    <button class="button button-secondary edit-context-btn">Edit</button>
                    <button class="button button-secondary rename-context-btn">Rename</button>
                    <button class="button button-danger delete-context-btn">Delete</button>
                </div>
            `;
            contextItemsListUl.appendChild(li);

            li.querySelector('.edit-context-btn').addEventListener('click', async () => {
                try {
                    const data = await getContextItemContent(item.id);
                    showContextEditorModal(item.id, item.name, data.content);
                } catch (error) {
                    alert(`Could not open editor: ${error.message}`);
                }
            });

            li.querySelector('.rename-context-btn').addEventListener('click', async () => {
                const newName = prompt("Enter new name for the context item:", item.name);
                if (newName && newName.trim() && newName.trim() !== item.name) {
                    try {
                        await renameContextItem(item.id, newName.trim());
                        renderContextItems();
                    } catch (error) {
                        alert(`Failed to rename item: ${error.message}`);
                    }
                }
            });

            li.querySelector('.delete-context-btn').addEventListener('click', async () => {
                if (confirm(`Are you sure you want to delete the context item "${item.name}"?`)) {
                    try {
                        await deleteContextItem(item.id);
                        let activeIds = getActiveContextIds();
                        activeIds = activeIds.filter(id => id !== item.id);
                        saveActiveContextIds(activeIds);
                        renderContextItems();
                    } catch (error) {
                        alert(`Failed to delete item: ${error.message}`);
                    }
                }
            });

            li.querySelector('.include-context-checkbox').addEventListener('change', (e) => {
                let activeIds = getActiveContextIds();
                if (e.target.checked) {
                    if (!activeIds.includes(item.id)) activeIds.push(item.id);
                } else {
                    activeIds = activeIds.filter(id => id !== item.id);
                }
                saveActiveContextIds(activeIds);
            });
        });

    } catch (error) {
        noContextItemsMessage.textContent = "Error loading context items.";
        noContextItemsMessage.style.display = 'block';
        contextItemsListUl.style.display = 'none';
    }
}

function toggleContextManagementModal(show) {
    if (!contextSidebar || !contextSidebarBackdrop) return;
    if (show) {
        renderContextItems();
        toggleSidebar(contextSidebar);
    } else {
        toggleSidebar(null); // This will close all sidebars
    }
}

export async function getActiveContextItemsDetails() {
    const activeIds = getActiveContextIds();
    if (activeIds.length === 0) {
        return [];
    }
    try {
        const allItems = await getContextItems();
        const activeItems = allItems.filter(item => activeIds.includes(item.id));
        return activeItems;
    } catch (error) {
        console.error("Failed to get active context item details:", error);
        return [];
    }
}

export function initializeContextManager() {
    if (manageContextGlobalBtn) manageContextGlobalBtn.addEventListener('click', () => toggleContextManagementModal(true));
    if (closeContextSidebarBtn) closeContextSidebarBtn.addEventListener('click', () => toggleContextManagementModal(false));
    if (contextSidebarBackdrop) contextSidebarBackdrop.addEventListener('click', () => toggleContextManagementModal(false));

    if (contextFileDropZone) {
        contextFileDropZone.addEventListener('click', () => contextFileUploadInput.click());
        contextFileDropZone.addEventListener('dragover', (event) => {
            event.preventDefault();
            contextFileDropZone.classList.add('drag-over');
        });
        contextFileDropZone.addEventListener('dragleave', (event) => {
            event.preventDefault();
            contextFileDropZone.classList.remove('drag-over');
        });
        contextFileDropZone.addEventListener('drop', (event) => {
            event.preventDefault();
            contextFileDropZone.classList.remove('drag-over');
            if (event.dataTransfer.files.length > 0) {
                contextFileUploadInput.files = event.dataTransfer.files;
                const file = event.dataTransfer.files[0];
                if (contextUploadFilenameDisplay) contextUploadFilenameDisplay.textContent = `Selected: ${file.name}`;
                if (submitContextFileUploadBtn) submitContextFileUploadBtn.style.display = 'inline-block';
                if (contextUploadFeedback) contextUploadFeedback.textContent = '';
            }
        });
    }

    if (contextFileUploadInput) {
        contextFileUploadInput.addEventListener('change', function(event) {
            if (event.target.files.length > 0) {
                const file = event.target.files[0];
                if (contextUploadFilenameDisplay) contextUploadFilenameDisplay.textContent = `Selected: ${file.name}`;
                if (submitContextFileUploadBtn) submitContextFileUploadBtn.style.display = 'inline-block';
                if (contextUploadFeedback) contextUploadFeedback.textContent = '';
            }
        });
    }

    if (submitContextFileUploadBtn) {
        submitContextFileUploadBtn.addEventListener('click', async () => {
            const file = contextFileUploadInput.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('contextFile', file);
            submitContextFileUploadBtn.disabled = true;
            try {
                await uploadContextFile(formData);
                renderContextItems();
                contextFileUploadInput.value = null;
                if(contextUploadFilenameDisplay) contextUploadFilenameDisplay.textContent = '';
                submitContextFileUploadBtn.style.display = 'none';
            } catch (error) {
                if(contextUploadFeedback) contextUploadFeedback.textContent = `Error: ${error.message}`;
            } finally {
                submitContextFileUploadBtn.disabled = false;
            }
        });
    }

    if (createTextSnippetBtn) {
        createTextSnippetBtn.addEventListener('click', () => {
            manualSnippetFormContainer.style.display = 'block';
        });
    }

    if (cancelManualSnippetBtn) {
        cancelManualSnippetBtn.addEventListener('click', () => {
            manualSnippetFormContainer.style.display = 'none';
        });
    }

    if (saveManualSnippetBtn) {
        saveManualSnippetBtn.addEventListener('click', async () => {
            const name = manualSnippetNameInput.value.trim();
            const content = manualSnippetContentTextarea.value.trim();
            if (!name || !content) {
                manualSnippetError.textContent = 'Name and content are required.';
                manualSnippetError.style.display = 'block';
                return;
            }
            manualSnippetError.style.display = 'none';
            saveManualSnippetBtn.disabled = true;
            try {
                await addContextSnippet(name, content);
                manualSnippetFormContainer.style.display = 'none';
                manualSnippetNameInput.value = '';
                manualSnippetContentTextarea.value = '';
                renderContextItems();
            } catch (error) {
                manualSnippetError.textContent = `Error: ${error.message}`;
                manualSnippetError.style.display = 'block';
            } finally {
                saveManualSnippetBtn.disabled = false;
            }
        });
    }
document.addEventListener('add-to-context', async (event) => {
        const { name, content } = event.detail;
        if (!name || !content) {
            alert('Could not add to context: Name or content was empty.');
            return;
        }

        try {
            await addContextSnippet(name, content);
            alert(`'${name}' added to context.`);
            if (contextSidebar && contextSidebar.classList.contains('visible')) {
                renderContextItems();
            }
        } catch (error) {
            console.error('Failed to add to context:', error);
            alert(`Error adding to context: ${error.message}`);
        }
    });
}