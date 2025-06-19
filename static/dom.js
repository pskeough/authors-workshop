/**
 * @file Centralized DOM element selections.
 */

// --- API Key Management ---
export const apiKeyModal = document.getElementById('api-key-modal');
export const apiKeyInput = document.getElementById('gemini-api-key-input');
export const saveApiKeyButton = document.getElementById('save-api-key-button');
export const apiKeyError = document.getElementById('api-key-error');
export const manageApiKeyGlobalBtn = document.getElementById('manage-api-key-global-btn');
export const manageApiKeyModal = document.getElementById('manage-api-key-modal');
export const closeManageApiKeyModalBtn = document.getElementById('close-manage-api-key-modal-btn');
export const manageApiKeyInput = document.getElementById('manage-gemini-api-key-input');
export const toggleManageApiKeyVisibilityBtn = document.getElementById('toggle-manage-api-key-visibility-btn');
export const manageApiKeyFeedback = document.getElementById('manage-api-key-feedback');
export const updateApiKeyBtn = document.getElementById('update-api-key-btn');
export const clearApiKeyBtn = document.getElementById('clear-api-key-btn');

// --- Main Views ---
export const initialChoiceView = document.getElementById('initial-choice-view');
export const generateStoryView = document.getElementById('generate-story-view');
export const viewEditGeneratedStoryView = document.getElementById('view-edit-generated-story-view');
export const editExistingStoryView = document.getElementById('edit-existing-story-view');
export const contextualChapterEditorView = document.getElementById('contextual-chapter-editor-view');
export const chatWithDocumentView = document.getElementById('chat-with-document-view');
export const viewChaptersSectionView = document.getElementById('view-chapters-section-view');
export const bookSplittingView = document.getElementById('book-splitting-view');

// --- Navigation Buttons ---
export const goToGenerateStoryViewButton = document.getElementById('go-to-generate-story-view-button');
export const goToEditExistingViewButton = document.getElementById('go-to-edit-existing-view-button');
export const goToContextualEditorViewButton = document.getElementById('go-to-contextual-editor-view-button');
export const goToChatWithDocumentViewButton = document.getElementById('go-to-chat-with-document-view-button');
export const goToViewChaptersSectionButton = document.getElementById('go-to-view-chapters-section-button');
export const goToBookSplittingViewButton = document.getElementById('go-to-book-splitting-view-button');
export const goToManageContextViewButton = document.getElementById('go-to-manage-context-view-button');
export const backToInitialChoiceFromGenerateButton = document.getElementById('back-to-initial-choice-from-generate-button');
export const backToInitialChoiceFromEditButton = document.getElementById('back-to-initial-choice-from-edit-button');
export const backToInitialChoiceFromViewEditButton = document.getElementById('back-to-initial-choice-from-view-edit-button');
export const backToInitialChoiceFromContextualEditorButton = document.getElementById('back-to-initial-choice-from-contextual-editor-button');
export const backToInitialChoiceFromChatButton = document.getElementById('back-to-initial-choice-from-chat-button');
export const backToInitialChoiceFromViewChaptersButton = document.getElementById('back-to-initial-choice-from-view-chapters-button');
export const backToInitialChoiceFromSplittingButton = document.getElementById('back-to-initial-choice-from-splitting-button');
export const appHeader = document.querySelector('.app-header');

// --- "Generate Story" View Elements ---
export const generateStoryViewToggleHeader = document.getElementById('generate-story-view-toggle-header');
export const generateStoryFormCollapsibleContent = document.getElementById('generate-story-form-collapsible-content');
export const generateStoryViewToggleArrow = generateStoryViewToggleHeader ? generateStoryViewToggleHeader.querySelector('.toggle-arrow') : null;
export const generateStoryForm = document.getElementById('generate-story-form');
export const storyPromptInput = document.getElementById('story-prompt-input');
export const genSnapshotRadio = document.getElementById('gen-snapshot');
export const genFirstChapterRadio = document.getElementById('gen-first-chapter');
export const genCustomCheckbox = document.getElementById('gen-custom');
export const generateStoryButton = document.getElementById('generate-story-button');
export const generationLoadingIndicator = document.getElementById('generation-loading-indicator');
export const generationErrorContainer = document.getElementById('generation-error-container');

// --- "View/Edit Generated Story" View Elements ---
export const generatedStoryDisplay = document.getElementById('generated-story-display');
export const downloadGeneratedStoryButton = document.getElementById('download-generated-story-button');
export const addStoryToContextBtn = document.getElementById('add-story-to-context-btn');
export const reviewGenerationTypeDisplay = document.getElementById('review-generation-type');
export const reviewStoryPromptDisplay = document.getElementById('review-story-prompt');
export const storyReviewLoadingIndicator = document.getElementById('story-review-loading-indicator');
export const generatedStoryReviewContent = document.getElementById('generated-story-review-content');

// --- Story Image Generation Elements ---
export const storyImagePanelToggleHeader = document.getElementById('story-image-panel-toggle-header');
export const storyImagePanelCollapsibleContent = document.getElementById('story-image-panel-collapsible-content');
export const storyImagePanelToggleArrow = storyImagePanelToggleHeader ? storyImagePanelToggleHeader.querySelector('.toggle-arrow') : null;
export const useStoryForImagePromptChk = document.getElementById('use-story-for-image-prompt-chk');
export const storyImageCustomPromptInput = document.getElementById('story-image-custom-prompt-input');
export const storyImageCountInput = document.getElementById('story-image-count-input');
export const useContextForStoryImageChk = document.getElementById('use-context-for-story-image-chk');
export const generateStoryImagesBtn = document.getElementById('generate-story-images-btn');
export const storyImageGenerationLoadingIndicator = document.getElementById('story-image-generation-loading-indicator');
export const storyImageGenerationError = document.getElementById('story-image-generation-error');
export const storyGeneratedImagesDisplay = document.getElementById('story-generated-images-display');

// --- "Contextual Chapter Editor" View Elements ---
export const chapterUploadInput = document.getElementById('chapter-upload-input');
export const originalChapterDisplay = document.getElementById('original-chapter-display');
export const chapterEditingPromptInput = document.getElementById('chapter-editing-prompt-input');
export const generateChapterEditBtn = document.getElementById('generate-chapter-edit-btn');
export const editedChapterDisplay = document.getElementById('edited-chapter-display');
export const downloadEditedChapterBtn = document.getElementById('download-edited-chapter-btn');
export const addEditedChapterToContextBtn = document.getElementById('add-edited-chapter-to-context-btn');
export const contextualEditLoadingIndicator = document.getElementById('contextual-edit-loading-indicator');
export const contextualEditErrorContainer = document.getElementById('contextual-edit-error-container');
export const toggleEditRationaleChk = document.getElementById('toggle-edit-rationale-chk');
export const editRationaleContainer = document.getElementById('edit-rationale-container');
export const editRationaleDisplay = document.getElementById('edit-rationale-display');
export const rationaleLoadingIndicator = document.getElementById('rationale-loading-indicator');
export const rationaleErrorContainer = document.getElementById('rationale-error-container');

// --- "Chat with Document" View Elements ---
export const chatDocumentSetupDiv = document.querySelector('.chat-document-setup');
export const chatDocUploadInput = document.getElementById('chat-doc-upload-input');
export const chatDocDirectInput = document.getElementById('chat-doc-direct-input');
export const loadChatDocumentBtn = document.getElementById('load-chat-document-btn');
export const chatDocumentDisplayArea = document.getElementById('chat-document-display-area');
export const chatMessagesDisplay = document.getElementById('chat-messages-display');
export const chatUserPromptInput = document.getElementById('chat-user-prompt-input');
export const sendChatMessageBtn = document.getElementById('send-chat-message-btn');
export const chatLoadingIndicator = document.getElementById('chat-loading-indicator');
export const chatErrorContainer = document.getElementById('chat-error-container');
export const toggleChatImageOptionsBtn = document.getElementById('toggle-chat-image-options-btn');
export const chatImageOptionsPanel = document.getElementById('chat-image-options-panel');
export const chatCustomImagePromptInput = document.getElementById('chat-custom-image-prompt-input');
export const chatImageCountInput = document.getElementById('chat-image-count-input');
export const chatImageUseContextChk = document.getElementById('chat-image-use-context-chk');
export const submitChatImageGenerationBtn = document.getElementById('submit-chat-image-generation-btn');
export const chatImageGenerationLoadingIndicator = document.getElementById('chat-image-generation-loading-indicator');
export const chatImageGenerationError = document.getElementById('chat-image-generation-error');
export const chatGeneratedImagesDisplay = document.getElementById('chat-generated-images-display');
export const chatImageUseDocumentChk = document.getElementById('chat-image-use-document-chk');

// --- "Analyze Existing Manuscript" View Elements ---
export const mainLoadingIndicator = document.getElementById('main-loading-indicator');
export const mainLoadingText = document.getElementById('main-loading-text');
export const configCard = document.getElementById('config-card');
export const analysisSetupForm = document.getElementById('analysis-setup-form');
export const addCustomPromptBtn = document.getElementById('add-custom-prompt-btn');
export const customPromptsContainer = document.getElementById('custom-prompts-container');
export const fileInput = document.getElementById('file');
export const fileNameDisplayContainer = document.getElementById('file-name-display-container');
export const fileNameDisplay = document.getElementById('file-name-display');
export const analysisNavContainer = document.getElementById('analysis-nav-container');
export const analysisListUl = document.getElementById('analysis-list');
export const newAnalysisButton = document.getElementById('new-analysis-button');
export const currentAnalyzedFileDisplay = document.getElementById('current-analyzed-file-display');
export const contentDisplayArea = document.getElementById('content-display-area');
export const selectPromptMessage = document.getElementById('select-prompt-message');
export const globalErrorContainer = document.getElementById('global-error-container');
export const globalErrorContent = document.getElementById('global-error-content');