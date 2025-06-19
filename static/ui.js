/**
 * @file UI helper functions for the application.
 */

import { saveContextualEditorContent, restoreContextualEditorContent } from './contextualEditor.js';
import { saveGenerateStoryState, restoreGenerateStoryState } from './storyGenerator.js';
import { saveAnalysisResults, restoreAnalysisResults } from './analysis.js';
import { initializeTaskModelSelectorsForView } from './models.js';

export function showLoginPromptModal() {
    const modal = document.getElementById('login-prompt-modal');
    if (modal) {
        modal.style.display = 'flex';
    }
    const closeBtn = document.getElementById('close-login-prompt-modal-btn');
    if(closeBtn) {
        closeBtn.addEventListener('click', () => {
            if (modal) {
                modal.style.display = 'none';
            }
        });
    }
}

// DOM Elements (assuming they are globally available or passed as arguments)
const initialChoiceView = document.getElementById('initial-choice-view');
const generateStoryView = document.getElementById('generate-story-view');
const viewEditGeneratedStoryView = document.getElementById('view-edit-generated-story-view');
const editExistingStoryView = document.getElementById('edit-existing-story-view');
const contextualChapterEditorView = document.getElementById('contextual-chapter-editor-view');
const chatWithDocumentView = document.getElementById('chat-with-document-view');
const viewChaptersSectionView = document.getElementById('view-chapters-section-view');
const toolkitView = document.getElementById('toolkit-view');
const characterDeepDiveView = document.getElementById('character-deep-dive-view');
const appHeader = document.querySelector('.app-header');
const configCard = document.getElementById('config-card');
const selectPromptMessage = document.getElementById('select-prompt-message');


export function showView(viewToShow) {
    const allViews = [initialChoiceView, generateStoryView, viewEditGeneratedStoryView, editExistingStoryView, contextualChapterEditorView, chatWithDocumentView, viewChaptersSectionView, toolkitView, characterDeepDiveView];

    if (contextualChapterEditorView && contextualChapterEditorView.style.display !== 'none' && (!viewToShow || viewToShow.id !== 'contextual-chapter-editor-view')) {
        saveContextualEditorContent();
    }
    if (generateStoryView && generateStoryView.style.display !== 'none' && (!viewToShow || viewToShow.id !== 'generate-story-view')) {
        saveGenerateStoryState();
    }
    if (viewEditGeneratedStoryView && viewEditGeneratedStoryView.style.display !== 'none' && (!viewToShow || viewToShow.id !== 'view-edit-generated-story-view')) {
        saveGenerateStoryState(); 
    }
    if (editExistingStoryView && editExistingStoryView.style.display !== 'none' && (!viewToShow || viewToShow.id !== 'edit-existing-story-view')) {
        saveAnalysisResults();
    }

    allViews.forEach(view => {
        if (view) view.style.display = 'none';
    });

    if (viewToShow) {
        console.log(`[showView] Attempting to show: ${viewToShow.id}`);
        viewToShow.style.display = (viewToShow.id === 'edit-existing-story-view') ? 'grid' : 'block';
        const allViewClasses = ['initial-view', 'results-view', 'initial-choice-active', 'generate-story-active', 'contextual-editor-active', 'chat-active', 'view-chapters-active', 'toolkit-active', 'character-deep-dive-active'];
        document.body.classList.remove(...allViewClasses);
        console.log('[showView] Cleared all view-related body classes.');

        if (viewToShow.id === 'initial-choice-view') {
            document.body.classList.add('initial-view', 'initial-choice-active');
            console.log('[showView] Applied classes: initial-view, initial-choice-active');
        } else if (viewToShow.id === 'character-deep-dive-view') {
            document.body.classList.add('character-deep-dive-active');
            console.log('[showView] Applied class: character-deep-dive-active');
        } else if (viewToShow.id === 'edit-existing-story-view') {
            document.body.classList.add('results-view');
            if (localStorage.getItem('geminiApiKey') && configCard && selectPromptMessage && selectPromptMessage.querySelector('p')) {
                configCard.style.opacity = '1';
                configCard.style.pointerEvents = 'auto';
                selectPromptMessage.querySelector('p').textContent = 'Upload a file and select analysis types to begin.';
            }
            restoreAnalysisResults();
        } else if (viewToShow.id === 'generate-story-view' || viewToShow.id === 'view-edit-generated-story-view') {
            document.body.classList.add('generate-story-active');
            console.log('[showView] Applied class: generate-story-active');
            restoreGenerateStoryState();
        } else if (viewToShow.id === 'contextual-chapter-editor-view') {
            document.body.classList.add('contextual-editor-active');
            console.log('[showView] Applied class: contextual-editor-active');
            restoreContextualEditorContent();
        } else if (viewToShow.id === 'chat-with-document-view') {
            document.body.classList.add('chat-active');
            console.log('[showView] Applied class: chat-active');
        } else if (viewToShow.id === 'view-chapters-section-view') {
            document.body.classList.add('view-chapters-active');
            console.log('[showView] Applied class: view-chapters-active');
        } else if (viewToShow.id === 'toolkit-view') {
           document.body.classList.add('toolkit-active');
           console.log('[showView] Applied class: toolkit-active');
        }
        
        if (viewToShow.id !== 'initial-choice-view' && initialChoiceView) {
            initialChoiceView.style.display = 'none';
        }

        initializeTaskModelSelectorsForView(viewToShow.id);
    } else { 
        if (appHeader) appHeader.style.display = 'block';
        const allViewClasses = ['results-view', 'initial-choice-active', 'generate-story-active', 'contextual-editor-active', 'chat-active', 'view-chapters-active', 'toolkit-active'];
        document.body.classList.remove(...allViewClasses);
        document.body.classList.add('initial-view');
    }
}

const chapterSidebar = document.getElementById('chapter-sidebar');
const contextSidebar = document.getElementById('context-sidebar');
const chapterSidebarBackdrop = document.getElementById('chapter-sidebar-backdrop');
const contextSidebarBackdrop = document.getElementById('context-sidebar-backdrop');

export function toggleSidebar(sidebarToOpen) {
    const isChapter = sidebarToOpen && sidebarToOpen.id === 'chapter-sidebar';
    const isContext = sidebarToOpen && sidebarToOpen.id === 'context-sidebar';

    // Close chapter sidebar if we are not opening it
    if (chapterSidebar && chapterSidebar.classList.contains('open') && !isChapter) {
        chapterSidebar.classList.remove('open');
        if (chapterSidebarBackdrop) chapterSidebarBackdrop.classList.remove('visible');
    }

    // Close context sidebar if we are not opening it
    if (contextSidebar && contextSidebar.classList.contains('open') && !isContext) {
        contextSidebar.classList.remove('open');
        if (contextSidebarBackdrop) contextSidebarBackdrop.classList.remove('visible');
    }

    // Open the requested sidebar if it's not already open
    if (sidebarToOpen && !sidebarToOpen.classList.contains('open')) {
        sidebarToOpen.classList.add('open');
        if (isChapter && chapterSidebarBackdrop) {
            chapterSidebarBackdrop.classList.add('visible');
        } else if (isContext && contextSidebarBackdrop) {
            contextSidebarBackdrop.classList.add('visible');
        }
    }
}

export function showGlobalError(message) {
    const globalErrorContainer = document.getElementById('global-error-container');
    const globalErrorContent = document.getElementById('global-error-content');
    const selectPromptMessage = document.getElementById('select-prompt-message');
    const contentDisplayArea = document.getElementById('content-display-area');

    if(globalErrorContent) globalErrorContent.textContent = message;
    if(globalErrorContainer) globalErrorContainer.style.display = 'block';
    if(selectPromptMessage) selectPromptMessage.style.display = 'none'; 
    if(contentDisplayArea) contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.remove());
}

export function clearGlobalError() { 
    const globalErrorContainer = document.getElementById('global-error-container');
    const globalErrorContent = document.getElementById('global-error-content');
    if(globalErrorContainer) globalErrorContainer.style.display = 'none';
    if(globalErrorContent) globalErrorContent.textContent = '';
}

export function updateMainLoadingText(text) { 
    const mainLoadingText = document.getElementById('main-loading-text');
    if(mainLoadingText) mainLoadingText.textContent = text;
}

export function showMainLoadingIndicator(visible, text = "Processing...") { 
    const mainLoadingIndicator = document.getElementById('main-loading-indicator');
    if (mainLoadingIndicator) {
        if (visible) {
            updateMainLoadingText(text);
            mainLoadingIndicator.style.display = 'flex';
        } else {
            mainLoadingIndicator.style.display = 'none';
        }
    }
}

export function showTemporaryConfirmation(buttonElement, message = "Action Complete!") {
    const originalText = buttonElement.textContent;
    buttonElement.textContent = message;
    buttonElement.disabled = true;
    setTimeout(() => {
        buttonElement.textContent = originalText;
        buttonElement.disabled = false;
    }, 2000);
}

export function convertMarkdownToHTML(text) {
    if (typeof text !== 'string') {
        return '';
    }

    let html = text;

    html = html.replace(/^###### (.*$)/gim, '<h6>$1</h6>');
    html = html.replace(/^##### (.*$)/gim, '<h5>$1</h5>');
    html = html.replace(/^#### (.*$)/gim, '<h4>$1</h4>');
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.*?)_/g, '<em>$1</em>');
    html = html.replace(/~~(.*?)~~/g, '<del>$1</del>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/```([\s\S]*?)```/g, (match, p1) => {
        const escapedCode = p1.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
        return '<pre><code>' + escapedCode + '</code></pre>';
    });
    // Unordered lists
    html = html.replace(/((?:^\s*[*+-]\s+.*\n?)+)/gm, (match) => {
        const items = match.trim().split('\n').map(item => {
            return `<li>${item.replace(/^\s*[*+-]\s+/, '').trim()}</li>`;
        }).join('\n');
        return `<ul>\n${items}\n</ul>`;
    });

    // Ordered lists
    html = html.replace(/((?:^\s*\d+\.\s+.*\n?)+)/gm, (match) => {
        const items = match.trim().split('\n').map(item => {
            return `<li>${item.replace(/^\s*\d+\.\s+/, '').trim()}</li>`;
        }).join('\n');
        return `<ol>\n${items}\n</ol>`;
    });
    const paragraphs = html.split(/\n\s*\n/);
    html = paragraphs.map(p => {
        if (p.startsWith('<ul>') || p.startsWith('<ol>') || p.startsWith('<pre>') || p.startsWith('<h1>') || p.startsWith('<h2>') || p.startsWith('<h3>') || p.startsWith('<h4>') || p.startsWith('<h5>') || p.startsWith('<h6>')) {
            return p;
        }
        if (p.trim() === '') return '';
        return `<p>${p.replace(/\n/g, '<br>')}</p>`;
    }).join('');

    return html;
}

export function resetToInitialState(showApiKeyModalIfNeeded = false) {
    const configCard = document.getElementById('config-card');
    const analysisNavContainer = document.getElementById('analysis-nav-container');
    const newAnalysisButton = document.getElementById('new-analysis-button');
    const currentAnalyzedFileDisplay = document.getElementById('current-analyzed-file-display');
    const analysisListUl = document.getElementById('analysis-list');
    const contentDisplayArea = document.getElementById('content-display-area');
    const selectPromptMessage = document.getElementById('select-prompt-message');
    const analysisSetupForm = document.getElementById('analysis-setup-form');
    const fileNameDisplay = document.getElementById('file-name-display');
    const fileNameDisplayContainer = document.getElementById('file-name-display-container');
    const fileInput = document.getElementById('file');
    const customPromptsContainer = document.getElementById('custom-prompts-container');
    const generateStoryFormCollapsibleContent = document.getElementById('generate-story-form-collapsible-content');
    const generateStoryViewToggleArrow = document.querySelector('#generate-story-view-toggle-header .toggle-arrow');
    const generateStoryForm = document.getElementById('generate-story-form');
    const generatedStoryDisplay = document.getElementById('generated-story-display');
    const generationLoadingIndicator = document.getElementById('generation-loading-indicator');
    const generationErrorContainer = document.getElementById('generation-error-container');
    const apiKeyModal = document.getElementById('api-key-modal');

    if(configCard) configCard.style.display = 'block';
    if(analysisNavContainer) analysisNavContainer.style.display = 'none';
    if(newAnalysisButton) newAnalysisButton.style.display = 'none';
    if(currentAnalyzedFileDisplay) currentAnalyzedFileDisplay.style.display = 'none';
    
    if(analysisListUl) analysisListUl.innerHTML = '';
    if(contentDisplayArea) contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.remove());
    
    if(selectPromptMessage && selectPromptMessage.querySelector('p')) {
        selectPromptMessage.style.display = 'block';
    }
    
    if (analysisSetupForm) analysisSetupForm.reset();
    if (fileNameDisplay) fileNameDisplay.textContent = '';
    if (fileNameDisplayContainer) fileNameDisplayContainer.style.display = 'none';
    
    if(fileInput) {
        fileInput.disabled = false;
        const fileLabel = document.querySelector('.file-input-label');
        if(fileLabel) {
            fileLabel.style.opacity = '1';
            fileLabel.style.cursor = 'pointer';
        }
    }
    const startAnalysisButton = document.getElementById('start-analysis-button');
    if(startAnalysisButton) startAnalysisButton.textContent = 'Generate Analyses';

    if(customPromptsContainer) customPromptsContainer.innerHTML = '';

    clearGlobalError();
    showMainLoadingIndicator(false);
    
    if (generateStoryFormCollapsibleContent) generateStoryFormCollapsibleContent.style.display = 'block';
    if (generateStoryViewToggleArrow) generateStoryViewToggleArrow.textContent = '▼';

    if(generateStoryForm) generateStoryForm.reset();
    if(generatedStoryDisplay) generatedStoryDisplay.innerHTML = '';
    if(generationLoadingIndicator) generationLoadingIndicator.style.display = 'none';
    if(generationErrorContainer) generationErrorContainer.style.display = 'none';

    fetch('/clear_analysis_session', { method: 'POST' })
        .then(response => response.json())
        .then(data => console.log('Analysis session cleared on server:', data.message))
        .catch(error => console.error('Error clearing server analysis session:', error));

    showView(document.getElementById('initial-choice-view'));
}