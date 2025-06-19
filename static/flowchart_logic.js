import {
    getApiKeyForFlowchart,
    initializeMermaid,
    setupModalEventListeners,
    setupFlowchartTypeRadios,
    handleFlowchartGeneration
} from './flowchart_utils.js';

document.addEventListener('DOMContentLoaded', function() {
    console.log("[FLOWCHART SCRIPT] DOMContentLoaded fired from flowchart_logic.js, initializing flowchart logic.");

    if (typeof mermaid !== 'undefined') {
        // Get computed styles for CSS variables
        const computedStyles = getComputedStyle(document.documentElement);
        const bgPrimary = computedStyles.getPropertyValue('--bg-primary').trim();
        const bgSecondary = computedStyles.getPropertyValue('--bg-secondary').trim();
        const textPrimary = computedStyles.getPropertyValue('--text-primary').trim();
        const accentPrimary = computedStyles.getPropertyValue('--accent-primary').trim();
        const textSecondary = computedStyles.getPropertyValue('--text-secondary').trim();
        const fontPrimary = computedStyles.getPropertyValue('--font-primary').trim();

        initializeMermaid(mermaid, computedStyles);
    } else {
        console.error("[FLOWCHART SCRIPT] Mermaid library not loaded!");
    }

    const flowchartModal = document.getElementById('flowchart-generation-modal');
    const openFlowchartBtn = document.getElementById('go-to-flowchart-tool-button');
    const closeFlowchartBtn = document.getElementById('close-flowchart-modal-btn');
    const flowchartTypeRadios = document.querySelectorAll('input[name="flowchart_type"]');
    const customPromptContainer = document.getElementById('flowchart-custom-prompt-container');
    const customPromptInput = document.getElementById('flowchart-custom-prompt-input');
    const generateFlowchartSubmitBtn = document.getElementById('submit-flowchart-generation-btn');
    const flowchartLoadingIndicator = document.getElementById('flowchart-loading-indicator');
    const flowchartErrorContainer = document.getElementById('flowchart-error-container');
    const flowchartDisplayContainer = document.getElementById('flowchart-display-container');

    // It's crucial that getApiKeyFromStorage is accessible. 
    // If it's defined in the main inline script's DOMContentLoaded, it might not be global.
    // For now, assuming it might become global or this script is loaded after it's defined.
    // If errors persist, this function's availability will be a key point to check.


    setupModalEventListeners(
        flowchartModal, openFlowchartBtn, closeFlowchartBtn,
        customPromptInput, customPromptContainer, flowchartTypeRadios,
        flowchartDisplayContainer, flowchartErrorContainer, flowchartLoadingIndicator
    );

    setupFlowchartTypeRadios(flowchartTypeRadios, customPromptContainer);

    if (generateFlowchartSubmitBtn) {
        console.log("[FLOWCHART SCRIPT] Attaching event listener to 'Generate' (submitFlowchartGenerationBtn) button inside modal.");
        generateFlowchartSubmitBtn.addEventListener('click', async () => {
            console.log("[FLOWCHART SCRIPT] 'Generate' (submitFlowchartGenerationBtn) button clicked.");
            const apiKey = getApiKeyForFlowchart(); // Uses imported function
            const manageApiKeyModal = document.getElementById('manage-api-key-modal');

            const flowchartTypeChecked = document.querySelector('input[name="flowchart_type"]:checked');
            if (!flowchartTypeChecked) {
                alert("Please select a flowchart type.");
                return;
            }
            const flowchartType = flowchartTypeChecked.value;
            const customPromptTextValue = customPromptInput ? customPromptInput.value : "";

            // Pass mermaid and svgPanZoom, expected to be in the global scope or available here.
            await handleFlowchartGeneration(
                apiKey,
                flowchartType,
                customPromptTextValue,
                flowchartDisplayContainer,
                flowchartErrorContainer,
                flowchartLoadingIndicator,
                generateFlowchartSubmitBtn,
                typeof mermaid !== 'undefined' ? mermaid : undefined,
                typeof svgPanZoom !== 'undefined' ? svgPanZoom : undefined,
                manageApiKeyModal
            );
        });
    } else {
        console.error("[FLOWCHART SCRIPT] Flowchart generation submit button (submit-flowchart-generation-btn) not found.");
    }
    console.log("[FLOWCHART SCRIPT] Flowchart logic initialization complete.");
});