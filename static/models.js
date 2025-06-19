import { DEFAULT_TEXT_MODEL_ID, AVAILABLE_TEXT_MODELS, taskSelectorIds, taskModelStorageKeys } from './state.js';

export function populateModelDropdown(selectorElement, models, defaultModelId) {
    if (!selectorElement) return;
    selectorElement.innerHTML = '';
    models.forEach(model => {
        const option = document.createElement('option');
        option.value = model.id;
        option.textContent = model.name;
        selectorElement.appendChild(option);
    });
    if (models.some(m => m.id === defaultModelId)) {
        selectorElement.value = defaultModelId;
    } else if (models.length > 0) {
        selectorElement.value = models[0].id;
    }
}

export function initializeTaskModelSelectorsForView(specificViewId = null) {
    let selectorsToConsider = [];

    if (specificViewId) {
        if (specificViewId === 'generate-story-view' || specificViewId === 'view-edit-generated-story-view') selectorsToConsider.push('storyModelSelector');
        else if (specificViewId === 'edit-existing-story-view') selectorsToConsider.push('analysisModelSelector');
        else if (specificViewId === 'contextual-chapter-editor-view') selectorsToConsider.push('editModelSelector');
        else if (specificViewId === 'chat-with-document-view') selectorsToConsider.push('chatModelSelector');
        else if (specificViewId === 'character-deep-dive-view') selectorsToConsider.push('cddModelSelector');
    } else {
        selectorsToConsider = [...taskSelectorIds];
    }
    
    selectorsToConsider.forEach(id => {
        const selector = document.getElementById(id);
        if (selector) {
            const taskSpecificStorageKey = taskModelStorageKeys[id];
            let modelToSelect;

            const savedTaskModel = taskSpecificStorageKey ? localStorage.getItem(taskSpecificStorageKey) : null;

            if (savedTaskModel && AVAILABLE_TEXT_MODELS.some(m => m.id === savedTaskModel)) {
                modelToSelect = savedTaskModel;
            } else {
                if (savedTaskModel) {
                    localStorage.removeItem(taskSpecificStorageKey);
                }
                
                switch (id) {
                    case 'analysisModelSelector':
                    case 'flowchartModelSelector':
                        modelToSelect = 'gemini-2.5-pro';
                        break;
                    default:
                        modelToSelect = DEFAULT_TEXT_MODEL_ID;
                }
            }

            if (selector.options.length === 0) {
                populateModelDropdown(selector, AVAILABLE_TEXT_MODELS, modelToSelect);
            } else {
                if (AVAILABLE_TEXT_MODELS.some(m => m.id === modelToSelect)) {
                    selector.value = modelToSelect;
                } else {
                    selector.value = DEFAULT_TEXT_MODEL_ID;
                }
            }
        }
    });
}

export function getSelectedModelForTask(taskSelectorId) {
    const taskSelector = document.getElementById(taskSelectorId);
    if (taskSelector && taskSelector.value && AVAILABLE_TEXT_MODELS.some(m => m.id === taskSelector.value)) {
        return taskSelector.value;
    }
    return DEFAULT_TEXT_MODEL_ID;
}