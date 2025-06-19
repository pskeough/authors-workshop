/**
 * @file Modal management functions.
 */

let sourceTextareaForModal = null; // To hold reference to the original textarea

export function showEditableFullScreenModal(sourceElement, title) {
    const modal = document.getElementById('editable-text-fullscreen-modal');
    const modalTextarea = document.getElementById('modal-editable-textarea');
    const modalTitle = document.getElementById('modal-editable-title');
    const saveBtn = document.getElementById('modal-save-and-close-btn');

    if (!modal || !modalTextarea || !modalTitle || !saveBtn) {
        console.error("Editable modal elements not found!");
        return;
    }

    sourceTextareaForModal = sourceElement;
    modalTextarea.value = sourceTextareaForModal.value;
    modalTitle.textContent = title || "Edit Content";
    modal.style.display = 'flex';
    
    const saveAndCloseHandler = () => {
        sourceTextareaForModal.value = modalTextarea.value;
        modal.style.display = 'none';
        saveBtn.removeEventListener('click', saveAndCloseHandler);
    };

    // A new handler is created each time, so we need to make sure the old one is removed.
    saveBtn.onclick = saveAndCloseHandler;
}