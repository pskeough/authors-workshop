/**
 * @file Manages the logic for the Author Style Analysis feature.
 * This includes handling the UI, making API calls, and displaying results.
 */

import { getApiKey } from './state.js';

import { getActiveStyleProfile, saveActiveStyleProfile, clearActiveStyleProfile } from './state.js';

function renderStyleProfile(profile, container) {
    if (!container || !profile.authorStyleProfile) {
        container.innerHTML = `<p class="error-text">Failed to render style profile. The received data format is incorrect.</p>`;
        return;
    }

    // Make the container fill the space and be scrollable
    const outputPane = document.getElementById('style-analysis-output-pane');
    if (outputPane) {
        outputPane.style.flexGrow = '1';
        outputPane.style.display = 'flex';
        outputPane.style.flexDirection = 'column';
        outputPane.style.overflow = 'hidden';
    }
    
    // Ensure the results container itself is a flex column and grows
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.flexGrow = '1'; // Take up available space in the pane

    container.classList.add('has-results');
    container.innerHTML = ''; // Clear placeholder/loader

    const data = profile.authorStyleProfile;
    const isCurrentlyActive = JSON.stringify(getActiveStyleProfile()) === JSON.stringify(profile);

    const actionToolbar = `
        <div class="style-profile-toolbar">
            <div class="toggle-switch">
                <input type="checkbox" id="use-style-toggle" class="toggle-switch-checkbox" ${isCurrentlyActive ? 'checked' : ''}>
                <label for="use-style-toggle" class="toggle-switch-label">
                    <span class="toggle-switch-inner"></span>
                    <span class="toggle-switch-switch"></span>
                </label>
                <span class="toggle-label-text">Use this Style ("Style Lock")</span>
            </div>
            <button id="download-style-profile-btn" class="button button-secondary">Download Profile</button>
        </div>
    `;

    const summaryHtml = data.holisticStylisticSummary
        ? `<div class="style-summary-content card sub-panel">${data.holisticStylisticSummary.replace(/\n/g, '<br>')}</div>`
        : '<p>No summary available.</p>';

    const excerptsHtml = data.representativeExcerpts && data.representativeExcerpts.length > 0
        ? `<div class="card sub-panel">${data.representativeExcerpts.map(excerpt => `<blockquote class="excerpt-quote">${excerpt}</blockquote>`).join('')}</div>`
        : '<p>No excerpts available.</p>';

    const metricsHtml = data.detailedMetrics
        ? `<div class="card sub-panel"><pre style="white-space: pre-wrap; word-wrap: break-word; font-size: 0.85rem;">${JSON.stringify(data.detailedMetrics, null, 2)}</pre></div>`
        : '<p>No metrics available.</p>';

    const finalHtml = `
        <div class="style-profile-header" style="flex-shrink: 0; padding: var(--spacing-md); border-bottom: 1px solid var(--border-secondary);">
            <h3 class="pane-title">Author Style Profile</h3>
            <p class="info-text">Analysis generated on ${data.metadata.analysisDate} using engine v${data.metadata.engineVersion}.</p>
            ${actionToolbar}
        </div>
        <div class="style-profile-content-scrollable" style="flex-grow: 1; overflow-y: auto; padding: var(--spacing-md);">
            <h4 class="card-title">Holistic Stylistic Summary</h4>
            ${summaryHtml}
            <br>
            <h4 class="card-title">Representative Excerpts</h4>
            ${excerptsHtml}
            <br>
            <h4 class="card-title">Detailed Metrics</h4>
            ${metricsHtml}
        </div>
    `;

    container.innerHTML = finalHtml;

    // Add event listeners for the new elements
    const useStyleToggle = document.getElementById('use-style-toggle');
    if (useStyleToggle) {
        useStyleToggle.addEventListener('change', (event) => {
            if (event.target.checked) {
                saveActiveStyleProfile(profile);
                updateStyleLockIndicator(true);
            } else {
                clearActiveStyleProfile();
                updateStyleLockIndicator(false);
            }
        });
    }

    const downloadBtn = document.getElementById('download-style-profile-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(profile, null, 2));
            const downloadAnchorNode = document.createElement('a');
            downloadAnchorNode.setAttribute("href", dataStr);
            downloadAnchorNode.setAttribute("download", "author_style_profile.json");
            document.body.appendChild(downloadAnchorNode);
            downloadAnchorNode.click();
            downloadAnchorNode.remove();
        });
    }
}

/**
 * Initializes the event listeners and logic for the style analysis view.
 */
export function initializeStyleAnalysis() {
    const modal = document.getElementById('style-analysis-modal');
    const closeModalBtn = document.getElementById('close-style-analysis-modal-btn');
    const startBtn = document.getElementById('start-style-analysis-btn');
    const textInput = document.getElementById('style-analysis-input');
    const resultsContainer = document.getElementById('style-analysis-results-container');
    const outputPane = document.getElementById('style-analysis-output-pane');
    const fileInput = document.getElementById('style-analysis-file-input');
    const dropZone = document.getElementById('style-analysis-file-drop-zone');

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => modal.classList.remove('visible'));
    }
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('visible');
            }
        });
    }

    if (dropZone) {
        dropZone.addEventListener('click', () => fileInput.click());
    }

    if (fileInput) {
        fileInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    textInput.value = e.target.result;
                };
                reader.readAsText(file);
            }
        });
    }

    if (startBtn) {
        startBtn.addEventListener('click', async () => {
            const textToAnalyze = textInput.value;
            const apiKey = getApiKey();

            if (!apiKey) {
                alert('API Key is not set. Please set it in the "Manage API Key" section.');
                return;
            }
            if (!textToAnalyze.trim()) {
                alert('Please paste some text into the analysis input box.');
                return;
            }

            const mainLayout = document.querySelector('.style-analysis-main-layout');
            if (mainLayout) mainLayout.style.gridTemplateColumns = '1fr';

            const inputPane = document.querySelector('.style-analysis-input-pane');
            if (inputPane) inputPane.style.display = 'none';
            if (outputPane) {
                outputPane.style.display = 'flex';
                outputPane.style.flexDirection = 'column';
            }

            resultsContainer.classList.remove('has-results');
            resultsContainer.innerHTML = `<div class="loading-banner" style="display: flex;">
                                            <div class="spinner"></div>
                                            <p class="loading-text">Performing multi-pass analysis... This may take a moment.</p>
                                          </div>`;
            
            try {
                const response = await fetch('/analyze_style', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        api_key: apiKey,
                        text_content: textToAnalyze,
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
                }

                const styleProfile = await response.json();
                renderStyleProfile(styleProfile, resultsContainer);
                
                // Check if a "Start New" button already exists to prevent duplicates
                let newAnalysisBtn = document.getElementById('start-new-analysis-btn');
                if (!newAnalysisBtn) {
                    newAnalysisBtn = document.createElement('button');
                    newAnalysisBtn.textContent = 'Start New Analysis';
                    newAnalysisBtn.id = 'start-new-analysis-btn';
                    newAnalysisBtn.className = 'button button-secondary';
                    
                    // Insert the button into the modal content, but outside the results container
                    const modalContent = document.querySelector('#style-analysis-modal .modal-content');
                    if(modalContent) {
                            modalContent.appendChild(newAnalysisBtn);
                    }

                    newAnalysisBtn.addEventListener('click', () => {
                        const mainLayout = document.querySelector('.style-analysis-main-layout');
                        if (mainLayout) mainLayout.style.gridTemplateColumns = '40% 1fr';
                        
                        if (inputPane) inputPane.style.display = 'flex';
                        if (outputPane) outputPane.style.display = 'none';
                        textInput.value = '';
                        resultsContainer.innerHTML = '<div class="placeholder-text">Analysis results will appear here.</div>';
                        resultsContainer.classList.remove('has-results');
                        newAnalysisBtn.remove();
                    });
                }

            } catch (error) {
                console.error('Error during style analysis:', error);
                resultsContainer.innerHTML = `<p class="error-text">Failed to analyze style: ${error.message}</p>`;
            }
        });
    }
}