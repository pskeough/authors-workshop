/**
 * @file Manages the Character Deep Dive tool functionality.
 */

import { showView } from './ui.js';
import { getApiKey } from './state.js';
import { initializeTaskModelSelectorsForView } from './models.js';
import { generateImages } from './api.js';
import { createImageDisplayElements } from './image_utils.js';

console.log("Character Deep Dive module loaded.");

let uploadedFile = null;
let uploadedFileContent = null; // To store the text content
let comprehensiveAnalysisContent = {};
let characterListCache = null; // Cache for the character list
let currentChatHistory = []; // To store the current chat conversation
let generatedCharacterImageData = null; // To store the generated portrait

// Initialization function
export function initializeCharacterDeepDive() {
    const goToCharacterDeepDiveButton = document.getElementById('go-to-character-deep-dive-tool-button');
    const characterDeepDiveView = document.getElementById('character-deep-dive-view');
    const backToToolkitButton = document.getElementById('back-to-toolkit-from-deep-dive-button');
    const toolkitView = document.getElementById('toolkit-view');

    if (goToCharacterDeepDiveButton) {
        goToCharacterDeepDiveButton.addEventListener('click', () => {
            showView(characterDeepDiveView);
            initializeTaskModelSelectorsForView('character-deep-dive-view');
        });
    }

    if (backToToolkitButton) {
        backToToolkitButton.addEventListener('click', () => {
            showView(toolkitView);
            showUploadStep(); // Reset the view when going back
        });
    }

    const fileUploadInput = document.getElementById('cdd-file-upload-input');
    const fileDropZone = document.getElementById('cdd-file-drop-zone');
    const fileNameDisplayContainer = document.getElementById('cdd-file-name-display-container');
    const fileNameDisplay = document.getElementById('cdd-file-name-display');
    const confirmUploadBtn = document.getElementById('cdd-confirm-upload-btn');

    function handleFileSelect(file) {
        if (file && (file.type === "text/plain" || file.type === "text/markdown")) {
            uploadedFile = file;
            const reader = new FileReader();
            reader.onload = (event) => {
                uploadedFileContent = event.target.result;
                fileNameDisplay.textContent = file.name;
                fileNameDisplayContainer.style.display = 'block';
                confirmUploadBtn.style.display = 'block';
            };
            reader.onerror = () => {
                alert("Failed to read the file.");
            };
            reader.readAsText(file);
        } else {
            alert("Please upload a valid .txt or .md file.");
        }
    }

    fileDropZone.addEventListener('click', () => fileUploadInput.click());

    fileUploadInput.addEventListener('change', (event) => {
        if (event.target.files.length > 0) {
            handleFileSelect(event.target.files[0]);
        }
    });

    fileDropZone.addEventListener('dragover', (event) => {
        event.preventDefault();
        fileDropZone.classList.add('drag-over');
    });

    fileDropZone.addEventListener('dragleave', (event) => {
        event.preventDefault();
        fileDropZone.classList.remove('drag-over');
    });

    fileDropZone.addEventListener('drop', (event) => {
        event.preventDefault();
        fileDropZone.classList.remove('drag-over');
        if (event.dataTransfer.files.length > 0) {
            handleFileSelect(event.dataTransfer.files[0]);
        }
    });

    confirmUploadBtn.addEventListener('click', analyzeAndListCharacters);

    const analyzeNewTextBtn = document.getElementById('cdd-analyze-new-text-btn');
    if (analyzeNewTextBtn) {
        analyzeNewTextBtn.addEventListener('click', () => {
            showUploadStep();
        });
    }
}

async function analyzeAndListCharacters() {
    if (!uploadedFileContent) {
        alert("No file content to analyze.");
        return;
    }

    const uploadStep = document.getElementById('cdd-upload-step');
    const characterListStep = document.getElementById('cdd-character-list-step');
    const loadingIndicator = document.getElementById('cdd-loading-indicator');
    const charactersContainer = document.getElementById('cdd-characters-container');

    uploadStep.style.display = 'none';
    characterListStep.style.display = 'block';
    loadingIndicator.style.display = 'flex';
    charactersContainer.innerHTML = '';

    try {
        const apiKey = getApiKey();
        if (!apiKey) {
            throw new Error("API Key is not set.");
        }
        const response = await fetch('/character_deep_dive/analyze_characters', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ text: uploadedFileContent, api_key: apiKey }),
        });

        if (!response.ok) {
            // Check if the response is JSON before trying to parse it
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.indexOf("application/json") !== -1) {
                const errorData = await response.json();
                throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
            } else {
                // Handle non-JSON responses (like HTML 404 pages)
                throw new Error(`Server returned a non-JSON error. Status: ${response.status}`);
            }
        }

        const characters = await response.json();
        characterListCache = characters; // Cache the results
        loadingIndicator.style.display = 'none';

        if (characters && characters.length > 0) {
            displayCharacterList(characters);
        } else {
            charactersContainer.innerHTML = '<p>No characters were identified in the text.</p>';
        }
        document.getElementById('cdd-analyze-new-text-btn').style.display = 'inline-block';

    } catch (error) {
        loadingIndicator.style.display = 'none';
        charactersContainer.innerHTML = `<p class="error-text">Error analyzing characters: ${error.message}</p>`;
        document.getElementById('cdd-analyze-new-text-btn').style.display = 'inline-block';
    }
}

async function fetchAndDisplayCharacterAnalysis(characterName) {
    const characterListStep = document.getElementById('cdd-character-list-step');
    const analysisStep = document.getElementById('cdd-analysis-step');
    const analysisContentContainer = document.getElementById('cdd-analysis-content-container');
    const chatContainer = document.getElementById('cdd-chat-container');
    const modelSelector = document.getElementById('cddModelSelector');

    characterListStep.style.display = 'none';
    analysisStep.style.display = 'block';
    analysisContentContainer.innerHTML = `
        <div class="content-header">
            <h2 class="card-title">Analysis: ${characterName}</h2>
            <button id="back-to-char-list-btn" class="button button-secondary">Back to Character List</button>
        </div>

        <div id="cdd-analysis-section" class="card">
            <details class="collapsible-section" open>
                <summary class="collapsible-header">Core Analysis <span class="toggle-arrow">▼</span></summary>
                <div id="cdd-analysis-grid" class="analysis-results-grid">
                    <div class="analysis-card placeholder" id="summary-card"><h3>Summary</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                    <div class="analysis-card placeholder" id="role-card"><h3>Role in Story</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                    <div class="analysis-card placeholder" id="voice-card"><h3>Voice</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                    <div class="analysis-card placeholder" id="strengths-weaknesses-card"><h3>Strengths & Weaknesses</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                    <div class="analysis-card placeholder" id="relationships-card"><h3>Relationships</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                    <div class="analysis-card placeholder" id="flaws-card"><h3>Fatal Flaws</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
                </div>
            </details>
            <div class="cdd-step-actions" style="margin-top: var(--spacing-xl);">
                 <button id="view-comprehensive-analysis-btn" class="button button-secondary" disabled>View Full Analysis</button>
            </div>
            <div id="cdd-comprehensive-container" class="card sub-panel" style="display: none; margin-top: var(--spacing-md);">
                 <div class="spinner"></div>
            </div>
        </div>

        <div id="cdd-chat-section" class="card">
            <div id="cdd-character-portrait-container">
                 <div class="analysis-card placeholder" id="portrait-card"><h3>Character Portrait</h3><div class="spinner"></div><p class="loading-text">Loading...</p></div>
            </div>
            <div id="cdd-chat-placeholder" class="cdd-chat-panel">
                <div class="cdd-chat-header">
                    <div class="cdd-chat-avatar-placeholder skeleton"></div>
                    <div class="skeleton skeleton-text skeleton-title"></div>
                </div>
                <div class="cdd-chat-messages">
                    <div class="skeleton skeleton-text"></div>
                    <div class="skeleton skeleton-text"></div>
                    <div class="skeleton skeleton-text skeleton-text-short"></div>
                </div>
                <div class="cdd-chat-input-area">
                    <div class="skeleton skeleton-input"></div>
                    <div class="skeleton skeleton-button"></div>
                </div>
            </div>
        </div>
    `;
    document.getElementById('back-to-char-list-btn').addEventListener('click', showCharacterListStep);

    // Move chat container into the new chat section
    const chatSection = document.getElementById('cdd-chat-section');
    if (chatSection && chatContainer) {
        chatSection.appendChild(chatContainer);
    }
    chatContainer.style.display = 'none'; // Hide chat until ready

    const apiKey = getApiKey();
    if (!apiKey) {
        analysisContentContainer.innerHTML = `<p class="error-text">Error: API Key is not set.</p>`;
        return;
    }
    const selectedModel = modelSelector.value;

    const fullAnalysisData = {};

    try {
        const response = await fetch('/character_deep_dive/character_analysis_all', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                text: uploadedFileContent,
                character_name: characterName,
                api_key: apiKey,
                model_name: selectedModel
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }
            
            buffer += decoder.decode(value, { stream: true });
            
            const parts = buffer.split('\n\n');
            buffer = parts.pop(); // Keep the last (potentially incomplete) part

            for (const part of parts) {
                if (part.startsWith('data: ')) {
                    const jsonString = part.substring(6).trim();
                    if (jsonString) {
                        try {
                            const eventData = JSON.parse(jsonString);
                            const { component, data } = eventData;

                            fullAnalysisData[component] = data;
                            renderComponent(component, data, characterName);

                            // A more robust way would be to check if all expected components are in fullAnalysisData
                            if (Object.keys(fullAnalysisData).length >= 5) { // simplified, comprehensive, relationships, flaws, image_prompt
                                initiateChat(characterName, fullAnalysisData);
                            }
                        } catch (e) {
                            console.error('Error parsing JSON from stream:', e, jsonString);
                        }
                    }
                }
            }
        }
    } catch (error) {
        console.error("Streaming fetch failed:", error);
        analysisContentContainer.innerHTML += `<p class="error-text">An error occurred while streaming the analysis. Please try again.</p>`;
    }
}

function setupCollapsibleCard(cardElement, title, contentHTML, characterName) {
    const cleanContent = (html) => {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        // Replace list items with a dash for better readability in plain text
        tempDiv.querySelectorAll('li').forEach(li => {
            li.textContent = `- ${li.textContent}\n`;
        });
        return tempDiv.textContent || tempDiv.innerText || "";
    };

    cardElement.innerHTML = `
        <div class="analysis-card-header">
            <h3 class="analysis-title">${title}</h3>
            <div class="card-actions">
                <button class="button button-tertiary button-xs save-context-btn" title="Save to Context">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z"/></svg>
                </button>
                <button class="button button-tertiary button-xs collapse-btn" title="Collapse">
                    <span class="toggle-arrow">▼</span>
                </button>
            </div>
        </div>
        <div class="analysis-content-wrapper">
            <div class="analysis-content">${contentHTML}</div>
        </div>
    `;
    cardElement.classList.remove('placeholder');
    cardElement.classList.add('collapsible-card'); // Add a class to manage padding

    const collapseBtn = cardElement.querySelector('.collapse-btn');
    const toggleArrow = cardElement.querySelector('.toggle-arrow');

    collapseBtn.addEventListener('click', () => {
        cardElement.classList.toggle('collapsed');
        if (cardElement.classList.contains('collapsed')) {
            toggleArrow.textContent = '▶';
        } else {
            toggleArrow.textContent = '▼';
        }
    });

    const saveBtn = cardElement.querySelector('.save-context-btn');
    saveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const contextName = `${characterName} - ${title}`;
        const contextContent = cleanContent(contentHTML);

        document.dispatchEvent(new CustomEvent('add-to-context', {
            detail: {
                name: contextName,
                content: contextContent
            }
        }));
    });
}

function renderComponent(componentName, data, characterName) {
    if (data.error) {
        console.error(`Error loading component ${componentName}:`, data.message);
        // Optionally update the UI to show an error for this specific component
        const card = document.getElementById(`${componentName.replace(/_/g, '-')}-card`);
        if (card) {
            card.innerHTML = `<h3>Error</h3><p class="error-text">${data.message}</p>`;
            card.classList.remove('placeholder');
        }
        return;
    }

    switch (componentName) {
        case 'simplified':
            setupCollapsibleCard(document.getElementById('summary-card'), 'Summary', data.summary, characterName);
            setupCollapsibleCard(document.getElementById('role-card'), 'Role in Story', data.role, characterName);
            setupCollapsibleCard(document.getElementById('voice-card'), 'Voice', data.voice, characterName);
            const strengthsWeaknessesHTML = `
                <h4>Strengths</h4>
                <ul>${data.strengths_weaknesses.strengths.map(s => `<li>${s}</li>`).join('')}</ul>
                <h4>Weaknesses</h4>
                <ul>${data.strengths_weaknesses.weaknesses.map(w => `<li>${w}</li>`).join('')}</ul>
            `;
            setupCollapsibleCard(document.getElementById('strengths-weaknesses-card'), 'Strengths & Weaknesses', strengthsWeaknessesHTML, characterName);
            break;
        case 'character_relationships':
            let relationshipsHTML = '<ul>';
            for (const [name, analysis] of Object.entries(data)) {
                relationshipsHTML += `<li><strong>${name}:</strong> ${analysis}</li>`;
            }
            relationshipsHTML += '</ul>';
            setupCollapsibleCard(document.getElementById('relationships-card'), 'Relationships', relationshipsHTML, characterName);
            break;
        case 'character_flaws':
            setupCollapsibleCard(document.getElementById('flaws-card'), 'Fatal Flaws', data.flaws_analysis, characterName);
            break;
        case 'comprehensive':
            const comprehensiveContainer = document.getElementById('cdd-comprehensive-container');
            const viewComprehensiveBtn = document.getElementById('view-comprehensive-analysis-btn');
            comprehensiveContainer.innerHTML = `<pre>${data.content}</pre>`;
            viewComprehensiveBtn.disabled = false;
            viewComprehensiveBtn.addEventListener('click', () => {
                const container = document.getElementById('cdd-comprehensive-container');
                container.style.display = container.style.display === 'none' ? 'block' : 'none';
            });
            break;
        case 'image_prompt':
            const portraitCard = document.getElementById('portrait-card');
            portraitCard.innerHTML = `<h3>Character Portrait</h3><div class="analysis-content"><p>A descriptive prompt for generating a portrait has been created based on the text.</p><button id="generate-portrait-btn" class="button button-primary">Generate Portrait</button></div>`;
            portraitCard.classList.remove('placeholder');
            document.getElementById('generate-portrait-btn').addEventListener('click', () => {
                generateCharacterPortrait(data.image_prompt, portraitCard);
            });
            break;
    }
}

async function generateCharacterPortrait(prompt, cardElement) {
    const contentArea = cardElement.querySelector('.analysis-content');
    contentArea.innerHTML = `<div class="spinner"></div><p class="loading-text">Generating portrait...</p>`;

    try {
        const apiKey = getApiKey();
        if (!apiKey) throw new Error("API Key not set.");

        const payload = {
            apiKey: apiKey,
            prompt: prompt,
            numberOfImages: 1,
            selectedModel: "gemini" // This should match a supported image model key
        };

        const imagesData = await generateImages(payload);

        if (imagesData && imagesData.length > 0 && !imagesData[0].error) {
            generatedCharacterImageData = imagesData[0].imageData; // Store image data
            contentArea.innerHTML = ''; // Clear loading indicator
            createImageDisplayElements(imagesData, contentArea);
        } else {
            throw new Error(imagesData[0]?.error || 'No image data returned.');
        }
    } catch (error) {
        generatedCharacterImageData = null; // Clear on error
        contentArea.innerHTML = `<p class="error-text">Error generating portrait: ${error.message}</p><button id="retry-portrait-btn" class="button button-secondary">Retry</button>`;
        cardElement.querySelector('#retry-portrait-btn').addEventListener('click', () => {
            generateCharacterPortrait(prompt, cardElement);
        });
    }
}

function initiateChat(characterName, analysisData) {
    const chatContainer = document.getElementById('cdd-chat-container');
    const chatPlaceholder = document.getElementById('cdd-chat-placeholder');
    if (chatPlaceholder) {
        chatPlaceholder.style.display = 'none';
    }
    const chatCharacterName = document.getElementById('cdd-chat-character-name');
    const chatMessages = document.getElementById('cdd-chat-messages');
    const sendBtn = document.getElementById('cdd-send-chat-btn');
    const chatInput = document.getElementById('cdd-chat-input');

    currentChatHistory = [];
    chatMessages.innerHTML = '';
    chatCharacterName.textContent = `Chat with ${characterName}`;
    chatContainer.style.display = 'flex';

    // Use the already generated image data for the avatar
    const avatarParent = document.getElementById('cdd-chat-avatar-container');
    if (avatarParent) {
        avatarParent.innerHTML = ''; // Clear previous avatar
        if (generatedCharacterImageData) {
            const img = document.createElement('img');
            img.src = `data:image/png;base64,${generatedCharacterImageData}`;
            img.alt = `${characterName} Portrait`;
            img.className = 'cdd-chat-avatar';
            avatarParent.appendChild(img);
        } else {
            // Fallback to initials if image failed to generate
            const placeholder = document.createElement('div');
            placeholder.className = 'cdd-chat-avatar-placeholder';
            const initials = characterName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            placeholder.textContent = initials;
            avatarParent.appendChild(placeholder);
        }
    }

    const comprehensiveAnalysis = analysisData.comprehensive?.content || "No comprehensive analysis available.";
    const sendMessage = () => handleSendMessage(characterName, comprehensiveAnalysis);
    
    sendBtn.onclick = sendMessage; // Use onclick to avoid multiple listeners
    chatInput.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };
}

async function handleSendMessage(characterName, comprehensiveAnalysis) {
    const chatInput = document.getElementById('cdd-chat-input');
    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    addMessageToChat(userMessage, 'user');
    chatInput.value = '';
    
    const loadingIndicator = document.getElementById('cdd-chat-loading-indicator');
    loadingIndicator.style.display = 'flex';

    try {
        const apiKey = getApiKey();
        const modelSelector = document.getElementById('cddModelSelector');
        const selectedModel = modelSelector.value;

        const response = await fetch('/character_deep_dive/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                character_name: characterName,
                comprehensive_analysis: comprehensiveAnalysis,
                chat_history: currentChatHistory, // Send history BEFORE the new message
                user_message: userMessage, // Send new message separately
                api_key: apiKey,
                model_name: selectedModel
            })
        });

        // Push user message to history AFTER the fetch call
        currentChatHistory.push({ role: 'user', parts: [{ text: userMessage }] });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Chat API request failed.');
        }

        const data = await response.json();
        if (data.response) {
            addMessageToChat(data.response, 'model');
            currentChatHistory.push({ role: 'model', parts: [{ text: data.response }] });
        } else if (data.error) {
            throw new Error(data.error);
        } else {
            throw new Error("Received an unexpected response from the server.");
        }

    } catch (error) {
        addMessageToChat(`Sorry, I seem to be having trouble responding. (${error.message})`, 'model', true);
    } finally {
        loadingIndicator.style.display = 'none';
    }
}

function addMessageToChat(message, role, isError = false) {
    const chatMessages = document.getElementById('cdd-chat-messages');
    const messageEl = document.createElement('div');
    messageEl.classList.add('chat-message', `${role}-message`);
    if (isError) messageEl.classList.add('error-message');
    
    // Basic markdown-to-HTML conversion
    let formattedMessage = message.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    formattedMessage = formattedMessage.replace(/\*(.*?)\*/g, '<em>$1</em>');
    
    messageEl.innerHTML = formattedMessage;
    chatMessages.appendChild(messageEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}


function showUploadStep() {
    document.getElementById('cdd-upload-step').style.display = 'block';
    document.getElementById('cdd-character-list-step').style.display = 'none';
    document.getElementById('cdd-analysis-step').style.display = 'none';
    document.getElementById('cdd-chat-container').style.display = 'none';
    document.getElementById('cdd-analyze-new-text-btn').style.display = 'none';
    
    uploadedFile = null;
    uploadedFileContent = null;
    comprehensiveAnalysisContent = {};
    characterListCache = null;
    currentChatHistory = [];
    generatedCharacterImageData = null; // Reset stored image

    document.getElementById('cdd-file-name-display').textContent = '';
    document.getElementById('cdd-file-name-display-container').style.display = 'none';
    document.getElementById('cdd-confirm-upload-btn').style.display = 'none';
    document.getElementById('cdd-characters-container').innerHTML = '';
}

function showCharacterListStep() {
    document.getElementById('cdd-analysis-step').style.display = 'none';
    document.getElementById('cdd-character-list-step').style.display = 'block';
    if (characterListCache) {
        displayCharacterList(characterListCache);
    }
}

function displayCharacterList(characters) {
    const charactersContainer = document.getElementById('cdd-characters-container');
    charactersContainer.innerHTML = '';
    characters.forEach(name => {
        const charBox = document.createElement('div');
        charBox.className = 'character-box';
        charBox.textContent = name;
        charBox.addEventListener('click', () => fetchAndDisplayCharacterAnalysis(name));
        charactersContainer.appendChild(charBox);
    });
}
