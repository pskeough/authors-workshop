/**
 * @file Main entry point for the application's JavaScript.
 */

import { getApiKey, saveApiKey, clearApiKey, getTaskModel, saveTaskModel, DEFAULT_TEXT_MODEL_ID, AVAILABLE_TEXT_MODELS, taskSelectorIds } from './state.js';
import { showView, showGlobalError, clearGlobalError, resetToInitialState } from './ui.js';
import { populateModelDropdown, initializeTaskModelSelectorsForView } from './models.js';
import { initializeAnalysisView } from './analysis.js';
import { initializeStoryGenerator } from './storyGenerator.js';
import { initializeContextualEditor } from './contextualEditor.js';
import { initializeChatView } from './chat.js';
import { initializeChapterManager } from './chapterManager.js';
import { initializeContextManager } from './contextManager.js';
import { getChapterContentFile, getContextItemContent, logout } from './api.js';
import { initializeBookSplitter } from './bookSplitter.js';
import { initializeStyleAnalysis } from './styleManager.js';
import { initializeCharacterDeepDive } from './characterDeepDive.js';
import { initializePlaylistGenerator } from './playlistGenerator.js';


document.addEventListener('DOMContentLoaded', function() {
    const apiKeyModal = document.getElementById('api-key-modal');
    const apiKeyInput = document.getElementById('gemini-api-key-input');
    const saveApiKeyButton = document.getElementById('save-api-key-button');
    const apiKeyError = document.getElementById('api-key-error');
    const manageApiKeyGlobalBtn = document.getElementById('manage-api-key-global-btn');
    const manageApiKeyModal = document.getElementById('manage-api-key-modal');
    const closeManageApiKeyModalBtn = document.getElementById('close-manage-api-key-modal-btn');
    const manageApiKeyInput = document.getElementById('manage-gemini-api-key-input');
    const toggleManageApiKeyVisibilityBtn = document.getElementById('toggle-manage-api-key-visibility-btn');
    const manageApiKeyFeedback = document.getElementById('manage-api-key-feedback');
    const updateApiKeyBtn = document.getElementById('update-api-key-btn');
    const clearApiKeyBtn = document.getElementById('clear-api-key-btn');
    const initialChoiceView = document.getElementById('initial-choice-view');
    const goToGenerateStoryViewButton = document.getElementById('go-to-generate-story-view-button');
    const goToEditExistingViewButton = document.getElementById('go-to-edit-existing-view-button');
    const goToContextualEditorViewButton = document.getElementById('go-to-contextual-editor-view-button');
    const goToChatWithDocumentViewButton = document.getElementById('go-to-chat-with-document-view-button');
    const goToViewChaptersSectionButton = document.getElementById('go-to-view-chapters-section-button');
    const goToToolkitViewButton = document.getElementById('go-to-toolkit-view-button');
    const analyzeVoiceGlobalBtn = document.getElementById('analyze-voice-global-btn');
    const backToInitialChoiceFromGenerateButton = document.getElementById('back-to-initial-choice-from-generate-button');
    const backToInitialChoiceFromEditButton = document.getElementById('back-to-initial-choice-from-edit-button');
    const backToInitialChoiceFromViewEditButton = document.getElementById('back-to-initial-choice-from-view-edit-button');
    const backToInitialChoiceFromContextualEditorButton = document.getElementById('back-to-initial-choice-from-contextual-editor-button');
    const backToInitialChoiceFromChatButton = document.getElementById('back-to-initial-choice-from-chat-button');
    const backToInitialChoiceFromViewChaptersButton = document.getElementById('back-to-initial-choice-from-view-chapters-button');
    const backToInitialChoiceFromToolkitButton = document.getElementById('back-to-initial-choice-from-toolkit-button');
    let currentApiKey = null;

    function handleSaveApiKey() {
        const key = apiKeyInput.value.trim();
        if (key) {
            saveApiKey(key);
            currentApiKey = key;
            if(apiKeyError) apiKeyError.style.display = 'none';
            if(apiKeyModal) apiKeyModal.classList.remove('visible');
            if(manageApiKeyModal) manageApiKeyModal.classList.remove('visible');
            showView(initialChoiceView);
        } else {
            if(apiKeyError) {
                apiKeyError.textContent = 'API Key cannot be empty.';
                apiKeyError.style.display = 'block';
            }
        }
    }

    function initializeApp() {
        currentApiKey = getApiKey();
        if (!currentApiKey) {
            if(apiKeyModal) apiKeyModal.classList.add('visible');
            showView(null);
        } else {
            if(apiKeyModal) apiKeyModal.classList.remove('visible');
            showView(initialChoiceView);
        }
        initializeAllModules();
    }

    function initializeAllModules() {
        initializeAnalysisView();
        initializeStoryGenerator();
        initializeContextualEditor();
        initializeChatView();
        initializeChapterManager();
        initializeContextManager();
        initializeBookSplitter();
        initializeModelSelectors();
        initializeNavigation();
        initializeApiKeyManagement();
        initializeGlobalDragAndDrop();
        initializePlaylistGenerator();
        initializeStyleAnalysis();
        initializeAccountMenu();
        initializeToolkit();
        initializeCharacterDeepDive();
        initializeCollapsibleHeaders();
        initializeSignupBanner();
    }

    function initializeToolkit() {
        const goToFlowchartToolButton = document.getElementById('go-to-flowchart-tool-button');
        const flowchartModal = document.getElementById('flowchart-generation-modal');

        if (goToFlowchartToolButton) {
            goToFlowchartToolButton.addEventListener('click', () => {
                if (flowchartModal) {
                    flowchartModal.classList.add('visible');
                }
            });
        }
    }

    function initializeAccountMenu() {
        const accountBtn = document.getElementById('account-btn');
        const accountDropdown = document.getElementById('account-dropdown');
        const manageApiKeyDropdownBtn = document.getElementById('manage-api-key-dropdown-btn');
        const logoutForm = document.getElementById('logout-form');

        if (accountBtn) {
            accountBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                accountDropdown.style.display = accountDropdown.style.display === 'none' ? 'block' : 'none';
            });
        }

        if (manageApiKeyDropdownBtn) {
            manageApiKeyDropdownBtn.addEventListener('click', (event) => {
                event.preventDefault();
                if (manageApiKeyModal) {
                    manageApiKeyInput.value = getApiKey() || '';
                    manageApiKeyFeedback.textContent = '';
                    manageApiKeyInput.type = 'password';
                    toggleManageApiKeyVisibilityBtn.textContent = 'Show Key';
                    manageApiKeyModal.classList.add('visible');
                    accountDropdown.style.display = 'none';
                }
            });
        }
        
        if (logoutForm) {
            logoutForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                try {
                    await logout();
                    window.location.href = '/';
                } catch (error) {
                    if (error.message !== 'AUTH_REQUIRED') {
                        console.error('Logout failed:', error);
                        alert('Logout failed. Please try again.');
                    }
                }
            });
        }

        window.addEventListener('click', (event) => {
            if (accountDropdown && accountBtn && !accountBtn.contains(event.target) && !accountDropdown.contains(event.target)) {
                accountDropdown.style.display = 'none';
            }
        });
    }

    function initializeModelSelectors() {
        taskSelectorIds.forEach(id => {
            const selector = document.getElementById(id);
            if (selector) {
                populateModelDropdown(selector, AVAILABLE_TEXT_MODELS, getTaskModel(id) || DEFAULT_TEXT_MODEL_ID);
                selector.addEventListener('change', (event) => {
                    saveTaskModel(id, event.target.value);
                });
            }
        });
    }


    function initializeNavigation() {
        if (goToGenerateStoryViewButton) goToGenerateStoryViewButton.addEventListener('click', () => showView(document.getElementById('generate-story-view')));
        if (goToEditExistingViewButton) goToEditExistingViewButton.addEventListener('click', () => showView(document.getElementById('edit-existing-story-view')));
        if (goToContextualEditorViewButton) goToContextualEditorViewButton.addEventListener('click', () => showView(document.getElementById('contextual-chapter-editor-view')));
        if (goToChatWithDocumentViewButton) goToChatWithDocumentViewButton.addEventListener('click', () => showView(document.getElementById('chat-with-document-view')));
        if (goToViewChaptersSectionButton) goToViewChaptersSectionButton.addEventListener('click', () => showView(document.getElementById('view-chapters-section-view')));
        if (goToToolkitViewButton) goToToolkitViewButton.addEventListener('click', () => showView(document.getElementById('toolkit-view')));
        if (analyzeVoiceGlobalBtn) analyzeVoiceGlobalBtn.addEventListener('click', () => {
            const modal = document.getElementById('style-analysis-modal');
            if (modal) modal.classList.add('visible');
        });
        if (backToInitialChoiceFromGenerateButton) backToInitialChoiceFromGenerateButton.addEventListener('click', () => showView(initialChoiceView));
        if (backToInitialChoiceFromEditButton) backToInitialChoiceFromEditButton.addEventListener('click', () => resetToInitialState());
        if (backToInitialChoiceFromViewEditButton) backToInitialChoiceFromViewEditButton.addEventListener('click', () => showView(initialChoiceView));
        if (backToInitialChoiceFromContextualEditorButton) backToInitialChoiceFromContextualEditorButton.addEventListener('click', () => showView(initialChoiceView));
        if (backToInitialChoiceFromChatButton) backToInitialChoiceFromChatButton.addEventListener('click', () => showView(initialChoiceView));
        if (backToInitialChoiceFromViewChaptersButton) backToInitialChoiceFromViewChaptersButton.addEventListener('click', () => showView(initialChoiceView));
        if (backToInitialChoiceFromToolkitButton) backToInitialChoiceFromToolkitButton.addEventListener('click', () => showView(initialChoiceView));
    }

    function initializeApiKeyManagement() {
        if (saveApiKeyButton) saveApiKeyButton.addEventListener('click', handleSaveApiKey);
        if (apiKeyInput) apiKeyInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleSaveApiKey(); });


        if (closeManageApiKeyModalBtn) closeManageApiKeyModalBtn.addEventListener('click', () => manageApiKeyModal.classList.remove('visible'));
        if (manageApiKeyModal) manageApiKeyModal.addEventListener('click', (e) => { if (e.target === manageApiKeyModal) manageApiKeyModal.classList.remove('visible'); });

        if (toggleManageApiKeyVisibilityBtn) {
            toggleManageApiKeyVisibilityBtn.addEventListener('click', () => {
                if (manageApiKeyInput.type === 'password') {
                    manageApiKeyInput.type = 'text';
                    toggleManageApiKeyVisibilityBtn.textContent = 'Hide Key';
                } else {
                    manageApiKeyInput.type = 'password';
                    toggleManageApiKeyVisibilityBtn.textContent = 'Show Key';
                }
            });
        }
        
        if (updateApiKeyBtn) {
            updateApiKeyBtn.addEventListener('click', () => {
                const newKey = manageApiKeyInput.value.trim();
                if (newKey) {
                    saveApiKey(newKey);
                    currentApiKey = newKey;
                    manageApiKeyFeedback.textContent = 'API Key updated successfully!';
                    manageApiKeyFeedback.className = 'feedback-text success';
                } else {
                    manageApiKeyFeedback.textContent = 'API Key cannot be empty.';
                    manageApiKeyFeedback.className = 'feedback-text error';
                }
            });
        }

        if (clearApiKeyBtn) {
            clearApiKeyBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to clear your API Key?')) {
                    clearApiKey();
                    currentApiKey = null;
                    manageApiKeyInput.value = '';
                    manageApiKeyFeedback.textContent = 'API Key cleared.';
                    manageApiKeyFeedback.className = 'feedback-text success';
                    if(apiKeyModal) apiKeyModal.classList.add('visible');
                    showView(null);
                }
            });
        }
    }

    initializeApp();
});

function initializeSignupBanner() {
    const signupBanner = document.getElementById('signup-notification-banner');
    const dismissButton = document.getElementById('dismiss-signup-banner');
    const isAuthenticated = document.body.dataset.isAuthenticated === 'true';

    if (!signupBanner || !dismissButton) {
        return;
    }

    const isDismissed = sessionStorage.getItem('signupBannerDismissed');

    if (isAuthenticated === false && !isDismissed) {
        signupBanner.style.display = 'flex';
        signupBanner.style.justifyContent = 'space-between';
        signupBanner.style.alignItems = 'center';
    }

    dismissButton.addEventListener('click', () => {
        signupBanner.style.display = 'none';
        sessionStorage.setItem('signupBannerDismissed', 'true');
    });
}

function initializeCollapsibleHeaders() {
    document.body.addEventListener('click', function(event) {
        const header = event.target.closest('.collapsible-header');
        if (header) {
            const content = header.nextElementSibling;
            const arrow = header.querySelector('.toggle-arrow');

            if (content) {
                const isCollapsed = content.style.display === 'none';
                content.style.display = isCollapsed ? '' : 'none';
                if (arrow) {
                    arrow.textContent = isCollapsed ? '▼' : '▶';
                }
            }
        }
    });
}

function initializeGlobalDragAndDrop() {
    const dropZones = document.querySelectorAll('.file-drop-zone, .form-textarea');
    dropZones.forEach(zone => {
        zone.addEventListener('dragover', (event) => {
            event.preventDefault();
            zone.classList.add('drag-over');
        });
        zone.addEventListener('dragleave', (event) => {
            event.preventDefault();
            zone.classList.remove('drag-over');
        });
        zone.addEventListener('drop', async (event) => {
            event.preventDefault();
            zone.classList.remove('drag-over');
            const targetTextareaId = zone.dataset.targetTextarea;
            const targetTextarea = targetTextareaId ? document.getElementById(targetTextareaId) : zone;
            const jsonData = event.dataTransfer.getData('application/json');
            if (jsonData) {
                const data = JSON.parse(jsonData);
                let content = '';
                try {
                    if (data.type === 'chapter') {
                        content = await getChapterContentFile(data.content_path);
                    } else if (data.type === 'context') {
                        const contextDetails = await getContextItemContent(data.id);
                        content = contextDetails.content;
                    }
                    if (targetTextarea && targetTextarea.tagName === 'TEXTAREA') {
                        targetTextarea.value = content;
                    }
                } catch (error) {
                    console.error('Error handling dropped content:', error);
                    alert('Failed to load content for the dropped item.');
                }
            } else if (event.dataTransfer.files.length > 0) {
                const file = event.dataTransfer.files[0];
                if (targetTextarea && targetTextarea.tagName === 'TEXTAREA') {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        targetTextarea.value = e.target.result;
                    };
                    reader.readAsText(file);
                }
            }
        });
    });
}


