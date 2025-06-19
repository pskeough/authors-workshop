/**
 * @file Manages session state using sessionStorage.
 */

import {
    SAVED_ORIGINAL_CHAPTER_KEY,
    SAVED_EDITED_CHAPTER_KEY,
    SAVED_EDITING_INSTRUCTION_KEY,
    SAVED_STORY_PROMPT_KEY,
    SAVED_STORY_TYPE_KEY,
    SAVED_GENERATED_STORY_OUTPUT_KEY,
    SAVED_ANALYSIS_RESULTS_KEY
} from './state.js';

import {
    originalChapterDisplay,
    editedChapterDisplay,
    chapterEditingPromptInput,
    storyPromptInput,
    genSnapshotRadio,
    genFirstChapterRadio,
    genCustomCheckbox,
    generatedStoryDisplay,
    viewEditGeneratedStoryView,
    editExistingStoryView,
    analysisListUl
} from './dom.js';

export function saveContextualEditorContent() {
    if (originalChapterDisplay && editedChapterDisplay && chapterEditingPromptInput) {
        sessionStorage.setItem(SAVED_ORIGINAL_CHAPTER_KEY, originalChapterDisplay.value);
        sessionStorage.setItem(SAVED_EDITED_CHAPTER_KEY, editedChapterDisplay.innerHTML); // Storing HTML
        sessionStorage.setItem(SAVED_EDITING_INSTRUCTION_KEY, chapterEditingPromptInput.value);
        console.log('Contextual editor content saved to sessionStorage.');
    }
}

export function restoreContextualEditorContent() {
    if (originalChapterDisplay && editedChapterDisplay && chapterEditingPromptInput) {
        const savedOriginal = sessionStorage.getItem(SAVED_ORIGINAL_CHAPTER_KEY);
        if (savedOriginal !== null) originalChapterDisplay.value = savedOriginal;

        const savedEdited = sessionStorage.getItem(SAVED_EDITED_CHAPTER_KEY);
        if (savedEdited !== null) editedChapterDisplay.innerHTML = savedEdited; // Restoring HTML

        const savedInstruction = sessionStorage.getItem(SAVED_EDITING_INSTRUCTION_KEY);
        if (savedInstruction !== null) chapterEditingPromptInput.value = savedInstruction;
        console.log('Contextual editor content restored from sessionStorage.');
    }
}

export function saveGenerateStoryState() {
    if (storyPromptInput) {
        sessionStorage.setItem(SAVED_STORY_PROMPT_KEY, storyPromptInput.value);
    }

    let selectedStoryType = '';
    if (genSnapshotRadio && genSnapshotRadio.checked) {
        selectedStoryType = 'snapshot';
    } else if (genFirstChapterRadio && genFirstChapterRadio.checked) {
        selectedStoryType = 'first_chapter';
    } else if (genCustomCheckbox && genCustomCheckbox.checked) {
        selectedStoryType = 'custom';
    }
    sessionStorage.setItem(SAVED_STORY_TYPE_KEY, selectedStoryType);

    if (generatedStoryDisplay && viewEditGeneratedStoryView.style.display !== 'none') { // Only save if view is active or was just left
        sessionStorage.setItem(SAVED_GENERATED_STORY_OUTPUT_KEY, generatedStoryDisplay.innerHTML);
    }
    console.log('Generate Story state saved to sessionStorage.');
}

export function restoreGenerateStoryState() {
    const savedPrompt = sessionStorage.getItem(SAVED_STORY_PROMPT_KEY);
    if (storyPromptInput && savedPrompt !== null) {
        storyPromptInput.value = savedPrompt;
    }

    const savedStoryType = sessionStorage.getItem(SAVED_STORY_TYPE_KEY);
    if (savedStoryType) {
        if (savedStoryType === 'snapshot' && genSnapshotRadio) genSnapshotRadio.checked = true;
        else if (savedStoryType === 'first_chapter' && genFirstChapterRadio) genFirstChapterRadio.checked = true;
        else if (savedStoryType === 'custom' && genCustomCheckbox) genCustomCheckbox.checked = true;
    }

    const savedGeneratedOutput = sessionStorage.getItem(SAVED_GENERATED_STORY_OUTPUT_KEY);
    if (generatedStoryDisplay && savedGeneratedOutput !== null) {
        generatedStoryDisplay.innerHTML = savedGeneratedOutput; // Use innerHTML for div
    }
    console.log('Generate Story state restored from sessionStorage.');
}

export function saveAnalysisResults(currentBatchId, clientSideResults) {
    if (editExistingStoryView && editExistingStoryView.style.display !== 'none') {
        if (currentBatchId && clientSideResults[currentBatchId] && clientSideResults[currentBatchId].length > 0) {
            // Filter out any pending sections before saving, as they are not complete.
            const completedResultsToSave = clientSideResults[currentBatchId].filter(section => {
                const link = analysisListUl ? analysisListUl.querySelector(`.analysis-link[data-section-id='${section.actualId || section.id}']`) : null;
                return link ? !link.classList.contains('pending') : true; // If link not found, assume it's not pending (or handle as error)
            });
            if (completedResultsToSave.length > 0) {
                sessionStorage.setItem(SAVED_ANALYSIS_RESULTS_KEY, JSON.stringify(completedResultsToSave));
                console.log('Completed analysis results saved to sessionStorage.');
            }
        }
    }
}