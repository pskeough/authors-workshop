/**
 * @file Logic for "Generate Story" and "View/Edit Story" views.
 */

import { getApiKey, SAVED_STORY_PROMPT_KEY, SAVED_STORY_TYPE_KEY, SAVED_GENERATED_STORY_OUTPUT_KEY, DEFAULT_TEXT_MODEL_ID } from './state.js';
import { generateStoryContent, generateStoryReview, generateImages, addContextSnippet, addChapter } from './api.js';
import { showView, showTemporaryConfirmation, convertMarkdownToHTML } from './ui.js';
import { getSelectedModelForTask } from './models.js';
import { getActiveContextItemsDetails } from './contextManager.js';
import { createImageDisplayElements } from './image_utils.js';

// DOM Elements
const generateStoryForm = document.getElementById('generate-story-form');
const storyPromptInput = document.getElementById('story-prompt-input');
const genSnapshotRadio = document.getElementById('gen-snapshot');
const genFirstChapterRadio = document.getElementById('gen-first-chapter');
const genCustomCheckbox = document.getElementById('gen-custom');
const generateStoryButton = document.getElementById('generate-story-button');
const generationLoadingIndicator = document.getElementById('generation-loading-indicator');
const generationErrorContainer = document.getElementById('generation-error-container');
const generatedStoryDisplay = document.getElementById('generated-story-display');
const downloadGeneratedStoryButton = document.getElementById('download-generated-story-button');
const addStoryToContextBtn = document.getElementById('add-story-to-context-btn');
const reviewGenerationTypeDisplay = document.getElementById('review-generation-type');
const reviewStoryPromptDisplay = document.getElementById('review-story-prompt');
const storyReviewLoadingIndicator = document.getElementById('story-review-loading-indicator');
const generatedStoryReviewContent = document.getElementById('generated-story-review-content');
const storyImagePanelToggleHeader = document.getElementById('story-image-panel-toggle-header');
const storyImagePanelCollapsibleContent = document.getElementById('story-image-panel-collapsible-content');
const storyImagePanelToggleArrow = storyImagePanelToggleHeader ? storyImagePanelToggleHeader.querySelector('.toggle-arrow') : null;
const useStoryForImagePromptChk = document.getElementById('use-story-for-image-prompt-chk');
const storyImageCustomPromptInput = document.getElementById('story-image-custom-prompt-input');
const storyImageCountInput = document.getElementById('story-image-count-input');
const useContextForStoryImageChk = document.getElementById('use-context-for-story-image-chk');
const generateStoryImagesBtn = document.getElementById('generate-story-images-btn');
const storyImageGenerationLoadingIndicator = document.getElementById('story-image-generation-loading-indicator');
const storyImageGenerationError = document.getElementById('story-image-generation-error');
const storyGeneratedImagesDisplay = document.getElementById('story-generated-images-display');
const viewEditGeneratedStoryView = document.getElementById('view-edit-generated-story-view');
const addStoryToChapterLibraryBtn = document.getElementById('add-story-to-chapter-library-btn');

let storySuccessfullyGenerated = false;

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

    if (generatedStoryDisplay && viewEditGeneratedStoryView.style.display !== 'none') { 
        sessionStorage.setItem(SAVED_GENERATED_STORY_OUTPUT_KEY, generatedStoryDisplay.innerHTML);
    }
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
        generatedStoryDisplay.innerHTML = savedGeneratedOutput;
    }
}

async function handleGenerateStoryImages() {
    const apiKey = getApiKey();
    if (!apiKey) {
        if(storyImageGenerationError) {
            storyImageGenerationError.textContent = "API Key is missing. Please save your API Key first.";
            storyImageGenerationError.style.display = 'block';
        }
        return;
    }

    let constructedImagePrompt = "";
    const storyText = generatedStoryDisplay ? generatedStoryDisplay.innerText.trim() : "";
    const customImagePromptText = storyImageCustomPromptInput ? storyImageCustomPromptInput.value.trim() : "";

    if (useStoryForImagePromptChk && useStoryForImagePromptChk.checked && storyText) {
        const snippetLength = 300;
        const storySnippet = storyText.length > snippetLength ? storyText.substring(0, snippetLength) + "..." : storyText;
        
        if (!customImagePromptText) {
            constructedImagePrompt = `Generate a thematic image that visually represents the mood, key elements, or central theme of the following story content: ${storySnippet}`;
        } else {
            constructedImagePrompt = `${customImagePromptText}\n\nVisually inspired by the story: ${storySnippet}`;
        }
    } else if (customImagePromptText) {
        constructedImagePrompt = customImagePromptText;
    }
    
    let contextForImagePrompt = "";
    if (useContextForStoryImageChk && useContextForStoryImageChk.checked) {
        const activeContextItems = await getActiveContextItemsDetails();
        if (activeContextItems.length > 0) {
            contextForImagePrompt = "Context:\n" + activeContextItems.map(item => `- ${item.name}: ${item.content.substring(0, 100)}...`).join('\n') + "\n\n";
        }
    }
    
    if (contextForImagePrompt) {
        if (constructedImagePrompt) {
            constructedImagePrompt = contextForImagePrompt + `Based on the above context and the following request, generate an image:\n` + constructedImagePrompt;
        } else {
            constructedImagePrompt = contextForImagePrompt + `Generate an image based on the provided context.`;
        }
    }

    if (!constructedImagePrompt.trim()) {
        if(storyImageGenerationError) {
            storyImageGenerationError.textContent = "Please provide a prompt for image generation (either by using story text or custom input).";
            storyImageGenerationError.style.display = 'block';
        }
        return;
    }

    const numberOfImages = storyImageCountInput ? parseInt(storyImageCountInput.value, 10) : 1;
    if (isNaN(numberOfImages) || numberOfImages < 1 || numberOfImages > 8) {
        if(storyImageGenerationError) {
            storyImageGenerationError.textContent = "Number of images must be between 1 and 8.";
            storyImageGenerationError.style.display = 'block';
        }
        return;
    }

    if(storyImageGenerationError) storyImageGenerationError.style.display = 'none';
    if(storyImageGenerationLoadingIndicator) storyImageGenerationLoadingIndicator.style.display = 'flex';
    if(generateStoryImagesBtn) generateStoryImagesBtn.disabled = true;
    if(storyGeneratedImagesDisplay) storyGeneratedImagesDisplay.innerHTML = '';

    try {
        const responseData = await generateImages({
            apiKey: apiKey,
            prompt: constructedImagePrompt,
            numberOfImages: numberOfImages,
        });
        
        if (Array.isArray(responseData) && responseData.length > 0) {
            const successfulImages = responseData.filter(item => item && item.imageData);
            if (successfulImages.length > 0) {
                createImageDisplayElements(successfulImages, storyGeneratedImagesDisplay);
            } else {
                 throw new Error("No valid image data received.");
            }
        } else {
            throw new Error("No images were generated.");
        }
    } catch (error) {
        if(storyImageGenerationError) {
            storyImageGenerationError.textContent = `Error: ${error.message}`;
            storyImageGenerationError.style.display = 'block';
        }
    } finally {
        if(storyImageGenerationLoadingIndicator) storyImageGenerationLoadingIndicator.style.display = 'none';
        if(generateStoryImagesBtn) generateStoryImagesBtn.disabled = false;
    }
}

async function generateAndDisplayStoryReview(userPrompt, storyText, selectedContextItems = []) {
    const apiKey = getApiKey();
    if (!apiKey || !userPrompt || !storyText || !storyReviewLoadingIndicator || !generatedStoryReviewContent) {
        if(generatedStoryReviewContent) generatedStoryReviewContent.textContent = "Could not generate review (missing API key or content).";
        return;
    }

    storyReviewLoadingIndicator.style.display = 'block';
    generatedStoryReviewContent.innerHTML = '';

    try {
        const reviewResult = await generateStoryReview({
            api_key: apiKey,
            user_story_prompt: userPrompt,
            generated_story_text: storyText,
            selected_context_items: selectedContextItems,
            model_name: DEFAULT_TEXT_MODEL_ID
        });
        generatedStoryReviewContent.innerHTML = convertMarkdownToHTML(reviewResult.review_text || "AI did not provide a review.");
    } catch (error) {
        generatedStoryReviewContent.innerHTML = `<strong>Error generating review:</strong> ${convertMarkdownToHTML(error.message)}`;
    } finally {
        if(storyReviewLoadingIndicator) storyReviewLoadingIndicator.style.display = 'none';
    }
}

export function initializeStoryGenerator() {
    if (generateStoryForm) {
        generateStoryForm.addEventListener('submit', async function(event) {
            event.preventDefault();
            const apiKey = getApiKey();
            if (!apiKey) {
                if(generationErrorContainer) {
                    generationErrorContainer.textContent = "API Key is missing. Please save your API Key first via the main page.";
                    generationErrorContainer.style.display = 'block';
                }
                return;
            }

            const userStoryPrompt = storyPromptInput ? storyPromptInput.value.trim() : "";
            let generationType = genCustomCheckbox && genCustomCheckbox.checked ? 'custom' : (document.querySelector('input[name="generation_type"]:checked')?.value);

            if (!userStoryPrompt || !generationType) {
                if(generationErrorContainer) {
                    generationErrorContainer.textContent = "Please enter a story prompt and select a generation type.";
                    generationErrorContainer.style.display = 'block';
                }
                return;
            }

            if(generationErrorContainer) generationErrorContainer.style.display = 'none';
            if(generationLoadingIndicator) generationLoadingIndicator.style.display = 'flex';
            if(generateStoryButton) generateStoryButton.disabled = true;
            saveGenerateStoryState();

            const chapterLengthInput = document.getElementById('chapter-length-input');
            const chapterLength = chapterLengthInput ? chapterLengthInput.value : 1000;

            try {
                const attachContextCheckbox = document.getElementById('attach-context-to-story-prompt');
                let selectedContextItems = [];
                if (attachContextCheckbox && attachContextCheckbox.checked) {
                    selectedContextItems = await getActiveContextItemsDetails();
                    console.log('Active context items being sent to backend:', selectedContextItems);
                }

                const result = await generateStoryContent({
                    api_key: apiKey,
                    story_prompt: userStoryPrompt,
                    generation_type: generationType,
                    model_name: getSelectedModelForTask('storyModelSelector'),
                    chapter_length: chapterLength,
                    selected_context_items: selectedContextItems
                });
                
                storySuccessfullyGenerated = true;

                if(generatedStoryDisplay) generatedStoryDisplay.innerHTML = convertMarkdownToHTML(result.generated_text || "");
                sessionStorage.setItem(SAVED_GENERATED_STORY_OUTPUT_KEY, generatedStoryDisplay.innerHTML);
                
                if(reviewGenerationTypeDisplay) {
                    let genTypeDisplay = "Unknown";
                    if (generationType === 'snapshot') genTypeDisplay = "Snapshot";
                    else if (generationType === 'first_chapter') genTypeDisplay = "First Chapter";
                    else if (generationType === 'custom') genTypeDisplay = "Custom Prompt";
                    reviewGenerationTypeDisplay.textContent = genTypeDisplay;
                }
                if(reviewStoryPromptDisplay) reviewStoryPromptDisplay.textContent = userStoryPrompt;
                if(generatedStoryReviewContent) generatedStoryReviewContent.innerHTML = '';
                
                showView(viewEditGeneratedStoryView);
                
                generateAndDisplayStoryReview(userStoryPrompt, result.generated_text, selectedContextItems);

                // Set panel to open state after generation
                if (storyImagePanelCollapsibleContent) storyImagePanelCollapsibleContent.style.display = 'block';
                if (storyImagePanelToggleArrow) storyImagePanelToggleArrow.textContent = '▼';
                if (storyImageGenerationError) storyImageGenerationError.style.display = 'none';
                if (storyGeneratedImagesDisplay) storyGeneratedImagesDisplay.innerHTML = '';
                if (storyImageCustomPromptInput) storyImageCustomPromptInput.value = '';

            } catch (error) {
                if(generationErrorContainer) {
                    generationErrorContainer.textContent = `Error: ${error.message}`;
                    generationErrorContainer.style.display = 'block';
                }
            } finally {
                if(generationLoadingIndicator) generationLoadingIndicator.style.display = 'none';
                if(generateStoryButton) generateStoryButton.disabled = false;
            }
        });
    }

    if(genCustomCheckbox) {
        genCustomCheckbox.addEventListener('change', function() {
            if (this.checked) {
                if(genSnapshotRadio) genSnapshotRadio.checked = false;
                if(genFirstChapterRadio) genFirstChapterRadio.checked = false;
            }
        });
    }
    [genSnapshotRadio, genFirstChapterRadio].forEach(radio => {
        if(radio) {
            radio.addEventListener('change', function() {
                if (this.checked && genCustomCheckbox) genCustomCheckbox.checked = false;
                const slider = document.getElementById('first-chapter-length-slider');
                if (slider) {
                    slider.style.display = genFirstChapterRadio.checked ? 'block' : 'none';
                }
            });
        }
    });

    const chapterLengthInput = document.getElementById('chapter-length-input');
    const chapterLengthValue = document.getElementById('chapter-length-value');
    if (chapterLengthInput && chapterLengthValue) {
        chapterLengthInput.addEventListener('input', () => {
            chapterLengthValue.textContent = `${chapterLengthInput.value} words`;
        });
    }

    if(downloadGeneratedStoryButton) {
        downloadGeneratedStoryButton.addEventListener('click', () => {
            const textToDownload = generatedStoryDisplay ? generatedStoryDisplay.innerText : "";
            if (!textToDownload) {
                alert("Nothing to download.");
                return;
            }
            const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'generated_story.txt';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    if (addStoryToContextBtn) {
        addStoryToContextBtn.addEventListener('click', () => {
            if (!generatedStoryDisplay) return;
            const content = generatedStoryDisplay.innerText.trim();
            if (!content) {
                alert("No story content to add.");
                return;
            }
            const name = prompt("Enter a name for this story snippet:", "Generated Story Snippet");
            if (name && name.trim()) {
                addContextSnippet(name.trim(), content)
                    .then(() => showTemporaryConfirmation(addStoryToContextBtn, "Added to Context!"))
                    .catch(error => alert(`Failed to add snippet: ${error.message}`));
            }
        });
    }

    if (generateStoryImagesBtn) {
        generateStoryImagesBtn.addEventListener('click', handleGenerateStoryImages);
    }

    if (storyImagePanelToggleHeader && storyImagePanelCollapsibleContent && storyImagePanelToggleArrow) {
        storyImagePanelToggleHeader.addEventListener('click', () => {
            const isCollapsed = storyImagePanelCollapsibleContent.style.display === 'none' || storyImagePanelCollapsibleContent.style.display === '';
            storyImagePanelCollapsibleContent.style.display = isCollapsed ? 'block' : 'none';
            storyImagePanelToggleArrow.textContent = isCollapsed ? '▼' : '▶';
        });
    }

    if (addStoryToChapterLibraryBtn) {
        addStoryToChapterLibraryBtn.addEventListener('click', () => {
            const content = generatedStoryDisplay ? generatedStoryDisplay.innerText.trim() : "";
            if (!content) { alert("No story content to save."); return; }
            const name = prompt("Enter a name for this chapter:", "New Story Chapter");
            if (name && name.trim()) {
                addChapter(name.trim(), content)
                    .then(() => showTemporaryConfirmation(addStoryToChapterLibraryBtn, "Saved to Chapters!"))
                    .catch(error => alert(`Failed to save chapter: ${error.message}`));
            }
        });
    }
}