/**
 * @file Logic for the "Analyze Manuscript" view.
 */

import { getApiKey } from './state.js';
import { setupAnalysis, generateOneSection } from './api.js';
import { showGlobalError, clearGlobalError, showMainLoadingIndicator, updateMainLoadingText } from './ui.js';
import { getSelectedModelForTask } from './models.js';

const analysisSetupForm = document.getElementById('analysis-setup-form');
const customPromptsContainer = document.getElementById('custom-prompts-container');
const addCustomPromptBtn = document.getElementById('add-custom-prompt-btn');
const analysisListUl = document.getElementById('analysis-list');
const contentDisplayArea = document.getElementById('content-display-area');
const selectPromptMessage = document.getElementById('select-prompt-message');
const newAnalysisButton = document.getElementById('new-analysis-button');
const currentAnalyzedFileDisplay = document.getElementById('current-analyzed-file-display');
const fileInput = document.getElementById('file');
const fileNameDisplayContainer = document.getElementById('file-name-display-container');
const fileNameDisplay = document.getElementById('file-name-display');
const configCard = document.getElementById('config-card');
const analysisNavContainer = document.getElementById('analysis-nav-container');

let currentBatchId = null;
let clientSideResults = {};
let originalUploadedFileName = "";

function handleFileSelect(file) {
    if (!file) return;
    if (fileInput) {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;
    }
    if (fileNameDisplay) fileNameDisplay.textContent = file.name;
    if (fileNameDisplayContainer) fileNameDisplayContainer.style.display = 'flex';
    if (configCard) {
        configCard.style.opacity = '1';
        configCard.style.pointerEvents = 'auto';
    }
}

export function saveAnalysisResults() {
    if (currentBatchId && clientSideResults[currentBatchId] && clientSideResults[currentBatchId].length > 0) {
        const completedResultsToSave = clientSideResults[currentBatchId].filter(section => {
            const link = analysisListUl ? analysisListUl.querySelector(`.analysis-link[data-section-id='${section.actualId || section.id}']`) : null;
            return link ? !link.classList.contains('pending') : true;
        });
        if (completedResultsToSave.length > 0) {
            sessionStorage.setItem('savedAnalysisResults', JSON.stringify(completedResultsToSave));
        }
    }
}

export function restoreAnalysisResults() {
    const savedResultsJson = sessionStorage.getItem('savedAnalysisResults');
    if (!savedResultsJson) return;

    try {
        const savedResults = JSON.parse(savedResultsJson);
        if (Array.isArray(savedResults) && savedResults.length > 0) {
            if(analysisListUl) analysisListUl.innerHTML = '';
            if(contentDisplayArea) contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.remove());
            if(selectPromptMessage) selectPromptMessage.style.display = 'none';

            const firstResult = savedResults[0];
            currentBatchId = `restored_${firstResult.original_filename ? firstResult.original_filename.replace(/[^a-zA-Z0-9]/g, '_') : Date.now()}`;
            clientSideResults[currentBatchId] = [...savedResults];
            originalUploadedFileName = firstResult.original_filename || "Restored Manuscript";

            if(currentAnalyzedFileDisplay) {
                const nameDisplay = currentAnalyzedFileDisplay.querySelector('.file-name-display');
                if(nameDisplay) nameDisplay.textContent = originalUploadedFileName;
                currentAnalyzedFileDisplay.style.display = 'flex';
            }
            if(fileNameDisplay && fileNameDisplayContainer) {
                fileNameDisplay.textContent = originalUploadedFileName;
                fileNameDisplayContainer.style.display = 'flex';
            }

            let firstLinkToActivate = null;
            savedResults.forEach((sectionData) => {
                sectionData.actualId = sectionData.id;
                const link = displaySectionInSidebar(sectionData, false);
                if (!sectionData.has_error && !firstLinkToActivate) {
                    firstLinkToActivate = link;
                }
            });

            if (firstLinkToActivate) {
                firstLinkToActivate.click();
            } else if (savedResults.length > 0 && analysisListUl.firstChild) {
                const firstLinkOverall = analysisListUl.querySelector('.analysis-link');
                if(firstLinkOverall) firstLinkOverall.click();
            }

            if(analysisNavContainer) analysisNavContainer.style.display = 'block';
            if(newAnalysisButton) newAnalysisButton.style.display = 'inline-block';
            if(configCard) {
                configCard.style.display = 'block';
                configCard.style.opacity = '1';
                configCard.style.pointerEvents = 'auto';
                if(fileInput) {
                    fileInput.disabled = true;
                }
                const startAnalysisBtn = document.getElementById('start-analysis-button');
                if(startAnalysisBtn) startAnalysisBtn.textContent = 'Generate Additional Analyses';
            }
            if(selectPromptMessage && selectPromptMessage.querySelector('p')) {
                selectPromptMessage.style.display = 'block';
                selectPromptMessage.querySelector('p').textContent = 'Restored previous analysis. Select a section or start a new analysis.';
            }
            document.body.classList.add('results-view');
            document.body.classList.remove('initial-view');
        }
    } catch (e) {
        console.error("Error parsing or restoring analysis results from sessionStorage:", e);
        sessionStorage.removeItem('savedAnalysisResults');
    }
}

function displaySectionInSidebar(section, isPending = false) { 
    const li = document.createElement('li');
    const sectionId = section.actualId || section.id || `pending-${Math.random().toString(36).substr(2, 9)}`;
    section.actualId = sectionId; 

    li.innerHTML = `
        <a href="#" class="analysis-link ${isPending ? 'pending' : (section.has_error ? 'error' : '')}" data-section-id="${sectionId}">
            ${section.title}
            <span class="status-indicator">${isPending ? ' (Generating...)' : (section.has_error ? ' (Error)' : ' (Completed)')}</span>
        </a>`;
    if(analysisListUl) analysisListUl.appendChild(li);
    
    const linkElement = li.querySelector('a');
    if(linkElement) {
        linkElement.addEventListener('click', (e) => {
            e.preventDefault();
            const resultsForBatch = clientSideResults[currentBatchId] || [];
            const storedSectionData = resultsForBatch.find(s => s.id === section.actualId);

            if (storedSectionData && storedSectionData.content && !linkElement.classList.contains('pending')) {
                document.querySelectorAll('#analysis-list .analysis-link.active').forEach(active => active.classList.remove('active'));
                e.currentTarget.classList.add('active');
                showSectionContent(storedSectionData.id, storedSectionData.title, storedSectionData.content, storedSectionData.has_error);
            }
        });
    }
    return linkElement;
}

function updateSidebarSectionStatus(originalSectionConfig, newServerData) {
    if(!analysisListUl) return;
    let linkToUpdate = analysisListUl.querySelector(`.analysis-link[data-section-id='${originalSectionConfig.actualId}']`);
    
    if (linkToUpdate) {
        if (originalSectionConfig.id === 'custom_analysis' && newServerData.id) {
            linkToUpdate.dataset.sectionId = newServerData.id;
            originalSectionConfig.actualId = newServerData.id;
        }
        linkToUpdate.classList.remove('pending');
        const statusIndicator = linkToUpdate.querySelector('.status-indicator');
        if (newServerData.has_error) {
            linkToUpdate.classList.add('error');
            if (statusIndicator) statusIndicator.textContent = ' (Error)';
        } else {
            linkToUpdate.classList.remove('error');
            if (statusIndicator) statusIndicator.textContent = ' (Completed)';
        }
    }
}

function showSectionContent(sectionId, title, content, hasError = false) {
    if(!contentDisplayArea || !selectPromptMessage) return;
    contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.style.display = 'none');
    selectPromptMessage.style.display = 'none';
    clearGlobalError();

    let container = document.getElementById(`content-${sectionId}`);
    if (!container) {
        container = document.createElement('div');
        container.id = `content-${sectionId}`;
        container.className = 'analysis-content-container card';
        container.innerHTML = `
            <div class="content-header">
                <h2 class="card-title"></h2>
                <div>
                    <a href="#" class="button button-download" download style="display:none; margin-right: var(--spacing-sm);">Download</a>
                    <button class="button button-secondary add-analysis-to-context-btn" style="display:none; margin-right: var(--spacing-sm);">⊕ Add to Context</button>
                    <button type="button" class="fullscreen-text-btn" data-target-dynamic="true" data-editable-fullscreen="true" title="View Full Screen">
                        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"></path></svg>
                    </button>
                </div>
            </div>
            <div class="output-content-wrapper">
                <textarea class="output-text form-textarea" readonly></textarea>
            </div>`;
        contentDisplayArea.insertBefore(container, contentDisplayArea.firstChild); 
    }
    
    const titleEl = container.querySelector('.card-title');
    if(titleEl) titleEl.textContent = title;
    const outputTextEl = container.querySelector('.output-text');
    if(outputTextEl) {
        outputTextEl.value = content;
        outputTextEl.readOnly = hasError;
    }
    
    const downloadButton = container.querySelector('.button-download');
    if(downloadButton) {
        if (!hasError && currentBatchId) {
            downloadButton.href = `/download/${currentBatchId}/${sectionId}`;
            downloadButton.setAttribute('download', `${sectionId.replace(/[^a-z0-9_]/gi, '_').toLowerCase()}.txt`);
            downloadButton.style.display = 'inline-flex';
        } else {
            downloadButton.style.display = 'none';
        }
    }
    const addAnalysisToContextBtnEl = container.querySelector('.add-analysis-to-context-btn');
    if (addAnalysisToContextBtnEl) {
        if (!hasError) {
            addAnalysisToContextBtnEl.style.display = 'inline-flex';
            addAnalysisToContextBtnEl.dataset.sectionId = sectionId;
            addAnalysisToContextBtnEl.dataset.sectionTitle = title;
        } else {
            addAnalysisToContextBtnEl.style.display = 'none';
        }
    }
    container.style.display = 'flex';
}

async function processAnalysisConfigs(configsToProcess) {
    if (!currentBatchId) {
        showGlobalError("Error: No active analysis batch. Please start over.");
        showMainLoadingIndicator(false);
        return;
    }

    configsToProcess.forEach(secConfig => displaySectionInSidebar(secConfig, true));
    
    showMainLoadingIndicator(true, `Generating ${configsToProcess.length} analyses in parallel...`);

    const analysisPromises = configsToProcess.map(async (sectionConfig) => {
        const payload = {
            api_key: getApiKey(),
            section_id: sectionConfig.id,
            model_name: getSelectedModelForTask('analysisModelSelector')
        };
        if (sectionConfig.type === 'custom') {
            payload.custom_prompt_text = sectionConfig.custom_prompt_text;
            payload.custom_prompt_title = sectionConfig.custom_prompt_title;
        }

        try {
            const serverSectionData = await generateOneSection(payload);
            serverSectionData.modelUsed = payload.model_name;
            serverSectionData.original_filename = originalUploadedFileName;
            updateSidebarSectionStatus(sectionConfig, serverSectionData);
            if (!clientSideResults[currentBatchId]) clientSideResults[currentBatchId] = [];
            clientSideResults[currentBatchId].push(serverSectionData);
            return serverSectionData;
        } catch (error) {
            console.error('Error generating section:', sectionConfig.title, error);
            const errorData = {
                id: sectionConfig.actualId,
                title: sectionConfig.title,
                content: `Network error or server issue. Check the console for details.`,
                has_error: true
            };
            updateSidebarSectionStatus(sectionConfig, errorData);
            if (!clientSideResults[currentBatchId]) clientSideResults[currentBatchId] = [];
            clientSideResults[currentBatchId].push(errorData);
            return errorData; // Return error data so Promise.all doesn't reject immediately
        }
    });

    const results = await Promise.all(analysisPromises);

    // After all promises have settled, find the first successful result to display
    const firstSectionDataToShow = results.find(r => r && !r.has_error);

    if (firstSectionDataToShow) {
        const linkToActivate = analysisListUl ? analysisListUl.querySelector(`.analysis-link[data-section-id='${firstSectionDataToShow.id}']`) : null;
        if (linkToActivate && !analysisListUl.querySelector('.analysis-link.active')) {
            linkToActivate.classList.add('active');
            showSectionContent(firstSectionDataToShow.id, firstSectionDataToShow.title, firstSectionDataToShow.content, firstSectionDataToShow.has_error);
        }
    } else if (results.length > 0) { // If all failed, show the first one
        const firstResultAny = results[0];
        if (firstResultAny) {
            const linkToActivate = analysisListUl ? analysisListUl.querySelector(`.analysis-link[data-section-id='${firstResultAny.id}']`) : null;
            if (linkToActivate && !analysisListUl.querySelector('.analysis-link.active')) {
                linkToActivate.classList.add('active');
                showSectionContent(firstResultAny.id, firstResultAny.title, firstResultAny.content, firstResultAny.has_error);
            }
        }
    }

    showMainLoadingIndicator(true, 'All selected analyses complete!');
    setTimeout(() => showMainLoadingIndicator(false), 1500);
    if(newAnalysisButton) newAnalysisButton.style.display = 'inline-block';
    if(selectPromptMessage?.querySelector('p')) selectPromptMessage.querySelector('p').textContent = 'Analyses complete. Select a section or add more.';

    saveAnalysisResults();

    if (currentBatchId && originalUploadedFileName) {
        if(fileInput) {
            fileInput.disabled = true;
        }
        const startAnalysisButton = document.getElementById('start-analysis-button');
        if(startAnalysisButton) startAnalysisButton.textContent = 'Generate Additional Analyses';
    }
}

function addCustomPromptFieldGroup() {
    if (!customPromptsContainer) return;

    const groupId = `custom-prompt-group-${Date.now()}`;
    const groupDiv = document.createElement('div');
    groupDiv.className = 'custom-prompt-group form-group';
    groupDiv.id = groupId;
    groupDiv.style.border = '1px solid var(--border-secondary)';
    groupDiv.style.padding = 'var(--spacing-sm)';
    groupDiv.style.borderRadius = 'var(--border-radius-sm)';
    groupDiv.style.marginBottom = 'var(--spacing-md)';

    groupDiv.innerHTML = `
        <label class="form-label">Custom Title:</label>
        <input type="text" class="custom-prompt-title-dynamic form-input" placeholder="Title for this custom analysis" style="margin-bottom: var(--spacing-xs);">
        <label class="form-label">Custom Prompt:</label>
        <textarea class="custom-prompt-text-dynamic form-textarea" rows="3" placeholder="Your detailed custom prompt..." style="margin-bottom: var(--spacing-xs);"></textarea>
        <button type="button" class="button button-secondary button-danger remove-custom-analysis-btn" style="font-size: 0.8rem; padding: var(--spacing-xxs) var(--spacing-xs); width: auto;">Remove This Custom Analysis</button>
    `;
    
    groupDiv.querySelector('.remove-custom-analysis-btn').onclick = function() {
        groupDiv.remove();
    };

    customPromptsContainer.appendChild(groupDiv);
}

document.body.addEventListener('click', function(event) {
        if (event.target.classList.contains('add-analysis-to-context-btn')) {
            const sectionId = event.target.dataset.sectionId;
            const sectionTitle = event.target.dataset.sectionTitle;
            const resultsForBatch = clientSideResults[currentBatchId] || [];
            const sectionData = resultsForBatch.find(s => s.id === sectionId);
            if (sectionData && sectionData.content) {
                const event = new CustomEvent('add-to-context', {
                    detail: {
                        name: `Analysis: ${sectionTitle}`,
                        content: sectionData.content
                    }
                });
                document.dispatchEvent(event);
            }
        }
    });
export function initializeAnalysisView() {
    if (analysisSetupForm) {
        analysisSetupForm.addEventListener('submit', async function(event) {
            event.preventDefault();
            clearGlobalError();

            if (!getApiKey()) {
                showGlobalError('Please enter your API Key to start.');
                return;
            }

            const isAddingMore = currentBatchId && originalUploadedFileName;
            let selectedAnalysisConfigs = [];
            const ANALYSIS_SECTIONS_MASTER_LIST_DATA = JSON.parse(document.getElementById('analysis-master-list-data').textContent || '[]');

            // Logic for adding more analyses to an existing batch
            if (isAddingMore) {
                const existingResultsForBatch = clientSideResults[currentBatchId] || [];
                const selectedCheckboxes = Array.from(analysisSetupForm.querySelectorAll('input[name="analysis_types[]"]:checked'));

                selectedCheckboxes.forEach(cb => {
                    const predefinedConfig = ANALYSIS_SECTIONS_MASTER_LIST_DATA.find(item => item.id === cb.value);
                    if (predefinedConfig) {
                        const alreadyCompleted = existingResultsForBatch.some(res => res.id === predefinedConfig.id && !res.has_error);
                        if (!alreadyCompleted) {
                            selectedAnalysisConfigs.push({
                                type: 'predefined',
                                id: predefinedConfig.id,
                                title: predefinedConfig.title,
                                actualId: predefinedConfig.id
                            });
                        }
                    }
                });

                if (customPromptsContainer) {
                    customPromptsContainer.querySelectorAll('.custom-prompt-group').forEach(group => {
                        const titleInput = group.querySelector('.custom-prompt-title-dynamic');
                        const textInput = group.querySelector('.custom-prompt-text-dynamic');
                        if (titleInput && textInput && textInput.value.trim()) {
                             selectedAnalysisConfigs.push({
                                type: 'custom',
                                id: 'custom_analysis',
                                title: titleInput.value.trim() || "Custom Analysis",
                                custom_prompt_text: textInput.value.trim(),
                                custom_prompt_title: titleInput.value.trim() || "Custom Analysis",
                                actualId: `custom-pending-${Math.random().toString(36).substr(2, 9)}`
                            });
                        }
                    });
                }

                if (selectedAnalysisConfigs.length === 0) {
                    showGlobalError("Please select new analysis types or add new custom prompts to generate.");
                    return;
                }
                
                showMainLoadingIndicator(true, 'Preparing additional analyses...');
                if(selectPromptMessage?.querySelector('p')) {
                    selectPromptMessage.style.display = 'block';
                    selectPromptMessage.querySelector('p').textContent = 'Processing additional sections...';
                }
                processAnalysisConfigs(selectedAnalysisConfigs);

            } else { // Logic for a new analysis run
                const formData = new FormData(analysisSetupForm);
                const uploadedFile = formData.get('file');
                if (!uploadedFile || !uploadedFile.name) {
                    showGlobalError("Please select a manuscript file to upload.");
                    return;
                }
                
                sessionStorage.removeItem('savedAnalysisResults');
                if(analysisListUl) analysisListUl.innerHTML = '';
                if(contentDisplayArea) contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.remove());
                clientSideResults = {};

                const selectedCheckboxes = Array.from(analysisSetupForm.querySelectorAll('input[name="analysis_types[]"]:checked'));
                selectedAnalysisConfigs = selectedCheckboxes
                    .map(cb => {
                        const foundMasterItem = ANALYSIS_SECTIONS_MASTER_LIST_DATA.find(item => item && item.id === cb.value);
                        return foundMasterItem ? { type: 'predefined', id: foundMasterItem.id, title: foundMasterItem.title, actualId: foundMasterItem.id } : null;
                    })
                    .filter(config => config !== null);

                if (customPromptsContainer) {
                    customPromptsContainer.querySelectorAll('.custom-prompt-group').forEach(group => {
                        const titleInput = group.querySelector('.custom-prompt-title-dynamic');
                        const textInput = group.querySelector('.custom-prompt-text-dynamic');
                        if (titleInput && textInput && textInput.value.trim()) {
                            selectedAnalysisConfigs.push({
                                type: 'custom',
                                id: 'custom_analysis',
                                title: titleInput.value.trim() || "Custom Analysis",
                                custom_prompt_text: textInput.value.trim(),
                                custom_prompt_title: titleInput.value.trim() || "Custom Analysis",
                                actualId: `custom-pending-${Math.random().toString(36).substr(2, 9)}`
                            });
                        }
                    });
                }

                if (selectedAnalysisConfigs.length === 0) {
                    showGlobalError("Please select at least one analysis type or provide a custom prompt.");
                    return;
                }

                showMainLoadingIndicator(true, 'Uploading file and preparing analysis...');
                if(configCard) configCard.style.display = 'none';
                if(analysisNavContainer) analysisNavContainer.style.display = 'block';
                if(analysisListUl) analysisListUl.innerHTML = '';
                if(contentDisplayArea) contentDisplayArea.querySelectorAll('.analysis-content-container').forEach(el => el.remove());
                if(selectPromptMessage?.querySelector('p')) {
                    selectPromptMessage.style.display = 'block';
                    selectPromptMessage.querySelector('p').textContent = 'Processing sections...';
                }
                document.body.classList.add('results-view');
                document.body.classList.remove('initial-view');

                try {
                    const setupData = await setupAnalysis(formData);
                    currentBatchId = setupData.batch_id;
                    originalUploadedFileName = setupData.original_filename;
                    clientSideResults[currentBatchId] = [];

                    if(currentAnalyzedFileDisplay) {
                        const nameDisplay = currentAnalyzedFileDisplay.querySelector('.file-name-display');
                        if(nameDisplay) nameDisplay.textContent = originalUploadedFileName;
                        currentAnalyzedFileDisplay.style.display = 'flex';
                    }
                    
                    // Disable file input after successful upload and setup
                    if(fileInput) fileInput.disabled = true;

                    processAnalysisConfigs(selectedAnalysisConfigs);
                } catch (error) {
                    console.error('Error in analysis setup:', error);
                    showGlobalError(error.message || "An unexpected error occurred during analysis setup.");
                    showMainLoadingIndicator(false);
                }
            }
        });
    }

    if (addCustomPromptBtn) {
        addCustomPromptBtn.addEventListener('click', addCustomPromptFieldGroup);
    }

    const dropZone = document.getElementById('analysis-file-drop-zone');
    if (dropZone && fileInput) {
        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('drag-over');
        });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-over');
            if (e.dataTransfer.files.length > 0) {
                const file = e.dataTransfer.files[0];
                if (file.type === "text/plain" || file.type === "text/markdown") {
                    handleFileSelect(file);
                } else {
                    alert("Please drop a .txt or .md file.");
                }
            }
        });

        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleFileSelect(e.target.files[0]);
            }
        });
    }
}