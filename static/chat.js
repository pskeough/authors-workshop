/**
 * @file Logic for the "Chat with Document" view.
 */

import { getApiKey } from './state.js';
import { chatWithDocument, generateImages } from './api.js';
import { convertMarkdownToHTML } from './ui.js';
import { getSelectedModelForTask } from './models.js';
import { getActiveContextItemsDetails } from './contextManager.js';
import { getActiveChapterItemsDetails } from './chapterManager.js';

// DOM Elements
const chatDocUploadInput = document.getElementById('chat-doc-upload-input');
const chatDocDirectInput = document.getElementById('chat-doc-direct-input');
const loadChatDocumentBtn = document.getElementById('load-chat-document-btn');
const chatDocumentDisplayArea = document.getElementById('chat-document-display-area');
const chatMessagesDisplay = document.getElementById('chat-messages-display');
const chatUserPromptInput = document.getElementById('chat-user-prompt-input');
const sendChatMessageBtn = document.getElementById('send-chat-message-btn');
const chatLoadingIndicator = document.getElementById('chat-loading-indicator');
const chatErrorContainer = document.getElementById('chat-error-container');
const toggleChatImageOptionsBtn = document.getElementById('toggle-chat-image-options-btn');
const chatImageOptionsPanel = document.getElementById('chat-image-options-panel');
const chatCustomImagePromptInput = document.getElementById('chat-custom-image-prompt-input');
const chatImageCountInput = document.getElementById('chat-image-count-input');
const chatImageUseContextChk = document.getElementById('chat-image-use-context-chk');
const submitChatImageGenerationBtn = document.getElementById('submit-chat-image-generation-btn');
const chatImageGenerationLoadingIndicator = document.getElementById('chat-image-generation-loading-indicator');
const chatImageGenerationError = document.getElementById('chat-image-generation-error');
const chatGeneratedImagesDisplay = document.getElementById('chat-generated-images-display');
const chatImageUseDocumentChk = document.getElementById('chat-image-use-document-chk');
const chatDocumentSetupDiv = document.querySelector('.chat-document-setup');

let currentChatHistory = [];

function performChatReset() {
    if(chatMessagesDisplay) chatMessagesDisplay.innerHTML = '';
    currentChatHistory = [];
    if(chatGeneratedImagesDisplay) chatGeneratedImagesDisplay.innerHTML = '';
    if(chatDocumentDisplayArea) chatDocumentDisplayArea.value = '';
    if(chatErrorContainer) chatErrorContainer.style.display = 'none';
    if(chatImageGenerationError) chatImageGenerationError.style.display = 'none';
    if (chatDocumentSetupDiv && !chatDocumentSetupDiv.classList.contains('minimized') && loadChatDocumentBtn) {
         loadChatDocumentBtn.textContent = 'Load Document';
    }
}

function loadPastedChatDocument() {
    if (!chatDocDirectInput || !chatDocumentDisplayArea || !chatDocumentSetupDiv || !loadChatDocumentBtn) return;

    const directText = chatDocDirectInput.value.trim();
    if (directText) {
        performChatReset();
        chatDocumentDisplayArea.value = directText;
        if (chatDocUploadInput) chatDocUploadInput.value = null;
        chatDocumentSetupDiv.classList.add('minimized');
        loadChatDocumentBtn.textContent = 'Load New Document';
    } else {
        if (chatErrorContainer && !chatDocumentSetupDiv.classList.contains('minimized')) {
            chatErrorContainer.textContent = "Please paste text into the text area to load, or select a file.";
            chatErrorContainer.style.display = 'block';
        }
    }
}

function displayChatMessage(role, text) {
    if (!chatMessagesDisplay) return;
    const messageDiv = document.createElement('div');
    messageDiv.classList.add('chat-message', role === 'user' ? 'user-message' : 'ai-message');
    
    const roleStrong = document.createElement('strong');
    roleStrong.textContent = role === 'user' ? 'You: ' : 'AI: ';
    messageDiv.appendChild(roleStrong);

    if (role === 'user') {
        const textNode = document.createTextNode(text);
        messageDiv.appendChild(textNode);
    } else {
        messageDiv.innerHTML += convertMarkdownToHTML(text);
    }
    
    chatMessagesDisplay.appendChild(messageDiv);
    chatMessagesDisplay.scrollTop = chatMessagesDisplay.scrollHeight;
}

async function handleSendChatMessage() {
    const apiKey = getApiKey();
    if (!apiKey) {
        if(chatErrorContainer) {
            chatErrorContainer.textContent = "API Key is missing.";
            chatErrorContainer.style.display = 'block';
        }
        return;
    }

    const documentText = chatDocumentDisplayArea ? chatDocumentDisplayArea.value.trim() : "";
    const userMessage = chatUserPromptInput ? chatUserPromptInput.value.trim() : "";

    if (!userMessage) {
        if(chatErrorContainer) {
            chatErrorContainer.textContent = "Please enter a message.";
            chatErrorContainer.style.display = 'block';
        }
        return;
    }

    if(chatErrorContainer) chatErrorContainer.style.display = 'none';
    if(chatLoadingIndicator) chatLoadingIndicator.style.display = 'flex';
    if(sendChatMessageBtn) sendChatMessageBtn.disabled = true;

    displayChatMessage('user', userMessage);
    
    const attachContextCheckbox = document.getElementById('attach-context-to-chat');
    const attachChaptersCheckbox = document.getElementById('attach-chapters-to-chat');

    let selectedItems = [];

    if (attachContextCheckbox && attachContextCheckbox.checked) {
        const activeContextItems = await getActiveContextItemsDetails();
        selectedItems.push(...activeContextItems);
    }

    if (attachChaptersCheckbox && attachChaptersCheckbox.checked) {
        const activeChapterItems = await getActiveChapterItemsDetails();
        selectedItems.push(...activeChapterItems);
    }

    const payload = {
        api_key: apiKey,
        document_text: documentText,
        chat_history: [...currentChatHistory],
        user_message: userMessage,
        selected_items: selectedItems,
        model_name: getSelectedModelForTask('chatModelSelector')
    };
    
    currentChatHistory.push({ role: 'user', parts: [{ text: userMessage }] });
    if(chatUserPromptInput) chatUserPromptInput.value = '';

    try {
        const responseData = await chatWithDocument(payload);
        if (responseData.response) {
            const aiMessage = responseData.response;
            displayChatMessage('model', aiMessage);
            currentChatHistory.push({ role: 'model', parts: [{ text: aiMessage }] });
        } else {
            displayChatMessage('model', 'System: Received an unexpected response from the server.');
        }
    } catch (error) {
        displayChatMessage('model', `System Error: ${error.message}`);
    } finally {
        if(chatLoadingIndicator) chatLoadingIndicator.style.display = 'none';
        if(sendChatMessageBtn) sendChatMessageBtn.disabled = false;
    }
}

async function handleChatImageGeneration() {
    const apiKey = getApiKey();
    if (!apiKey) {
        if(chatImageGenerationError) {
            chatImageGenerationError.textContent = "API Key is missing.";
            chatImageGenerationError.style.display = 'block';
        }
        return;
    }

    const customImagePrompt = chatCustomImagePromptInput ? chatCustomImagePromptInput.value.trim() : "";
    const numberOfImages = chatImageCountInput ? parseInt(chatImageCountInput.value, 10) : 1;
    const useContext = chatImageUseContextChk ? chatImageUseContextChk.checked : false;
    const useDocumentForImage = chatImageUseDocumentChk ? chatImageUseDocumentChk.checked : false;
    const documentText = chatDocumentDisplayArea ? chatDocumentDisplayArea.value.trim() : "";
    
    let promptParts = [];
    promptParts.push("Visually represent the following. Create a detailed image. Do not include any text, letters, or words in the image itself. Scene details and mood should be derived from:");

    if (useDocumentForImage && documentText) {
        const docSnippet = documentText.substring(0, 2000); // Increased snippet size
        promptParts.push(`The primary document content to consider: "${docSnippet}..."`);
    }

    let activeContextItems = [];
    if (useContext) {
        const activeContext = await getActiveContextItemsDetails();
        const activeChapters = await getActiveChapterItemsDetails();
        activeContextItems = [...activeContext, ...activeChapters];
        if (activeContextItems.length > 0) {
            const contextForPrompt = activeContextItems.map(item => `Context: ${item.name}\n${item.content.substring(0, 500)}...`).join('\n\n');
            promptParts.push(`Relevant Context:\n${contextForPrompt}`);
        }
    }

    if (customImagePrompt) {
        promptParts.push(`User's specific visual request: ${customImagePrompt}`);
    } else {
        if (currentChatHistory.length > 0) {
            const lastTwoTurns = currentChatHistory.slice(-2);
            const conversationSnippet = lastTwoTurns.map(turn => `${turn.role === 'user' ? 'User' : 'AI'}: ${turn.parts[0].text}`).join('\n');
            promptParts.push(`Based on the recent conversation: ${conversationSnippet}`);
        }
    }
    
    if (promptParts.length === 1) { // Only the base instruction is present
        if(chatImageGenerationError) {
            chatImageGenerationError.textContent = "Please provide a prompt or context for image generation.";
            chatImageGenerationError.style.display = 'block';
        }
        return;
    }

    const finalImagePrompt = promptParts.join('\n\n');
    
    if(chatImageGenerationLoadingIndicator) chatImageGenerationLoadingIndicator.style.display = 'flex';
    if(chatImageGenerationError) chatImageGenerationError.style.display = 'none';
    if(submitChatImageGenerationBtn) submitChatImageGenerationBtn.disabled = true;
    if(chatGeneratedImagesDisplay) chatGeneratedImagesDisplay.innerHTML = '';

    try {
        const payload = {
            apiKey: apiKey,
            prompt: finalImagePrompt,
            numberOfImages: numberOfImages,
            selectedModel: getSelectedModelForTask('chatModelSelector'), // Use the model selector
            activeContextItems: [] // This is handled in the prompt itself now, send empty
        };
        const responseData = await generateImages(payload);
        
        if (Array.isArray(responseData) && responseData.length > 0) {
            const successfulImages = responseData.filter(item => item && item.imageData);
            if (successfulImages.length > 0) {
                createImageDisplayElements(successfulImages, chatGeneratedImagesDisplay);
            } else {
                 throw new Error("The AI could not generate an image for this prompt. It might be due to safety filters or an invalid request.");
            }
        } else {
            throw new Error("No images were generated. The response was empty.");
        }
    } catch (error) {
        if(chatImageGenerationError) {
            chatImageGenerationError.textContent = error.message || "Failed to generate images due to an unknown error.";
            chatImageGenerationError.style.display = 'block';
        }
    } finally {
        if(chatImageGenerationLoadingIndicator) chatImageGenerationLoadingIndicator.style.display = 'none';
        if(submitChatImageGenerationBtn) submitChatImageGenerationBtn.disabled = false;
    }
}

export function initializeChatView() {
    if (loadChatDocumentBtn && chatDocUploadInput && chatDocDirectInput && chatDocumentSetupDiv) {
        loadChatDocumentBtn.addEventListener('click', () => {
            if (chatDocumentSetupDiv.classList.contains('minimized')) {
                chatDocumentSetupDiv.classList.remove('minimized');
                loadChatDocumentBtn.textContent = 'Load Document';
                if (chatDocUploadInput) chatDocUploadInput.value = null;
                if (chatDocDirectInput) chatDocDirectInput.focus();
            } else {
                const directText = chatDocDirectInput.value.trim();
                if (directText) {
                    loadPastedChatDocument();
                } else {
                    chatDocUploadInput.click();
                }
            }
        });
    }

    if (chatDocUploadInput && chatDocumentDisplayArea && chatDocDirectInput && chatDocumentSetupDiv && loadChatDocumentBtn) {
        chatDocUploadInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (file) {
                performChatReset();
                const reader = new FileReader();
                reader.onload = function(e) {
                    if (chatDocumentDisplayArea) chatDocumentDisplayArea.value = e.target.result;
                    if (chatDocDirectInput) chatDocDirectInput.value = '';
                    chatDocumentSetupDiv.classList.add('minimized');
                    loadChatDocumentBtn.textContent = 'Load New Document';
                };
                reader.readAsText(file);
            }
            event.target.value = null;
        });
    }

    if(sendChatMessageBtn) sendChatMessageBtn.addEventListener('click', handleSendChatMessage);
    if(chatUserPromptInput) {
        chatUserPromptInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendChatMessage();
            }
        });
    }

    if (toggleChatImageOptionsBtn && chatImageOptionsPanel) {
        chatImageOptionsPanel.style.display = 'none';
        toggleChatImageOptionsBtn.addEventListener('click', () => {
            const isVisible = chatImageOptionsPanel.style.display === 'block';
            chatImageOptionsPanel.style.display = isVisible ? 'none' : 'block';
        });
    }

    if (submitChatImageGenerationBtn) {
        submitChatImageGenerationBtn.addEventListener('click', handleChatImageGeneration);
    }
}