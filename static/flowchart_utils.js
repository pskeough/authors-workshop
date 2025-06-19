// static/flowchart_utils.js

export function getApiKeyForFlowchart() {
    // Assuming getApiKeyFromStorage might be globally available from another script.
    // If this script is loaded as a module and getApiKeyFromStorage is not,
    // this direct call might fail. The fallback to localStorage is crucial.
    if (typeof getApiKeyFromStorage === 'function') {
        return getApiKeyFromStorage();
    }
    console.warn("[FLOWCHART UTILS] getApiKeyFromStorage function not found. Attempting direct localStorage access.");
    return localStorage.getItem('geminiApiKey'); // Fallback
}

export function initializeMermaid(mermaid, computedStyles) {
    if (!mermaid) {
        console.error("[FLOWCHART UTILS] Mermaid library not passed to initializeMermaid.");
        return;
    }
    if (!computedStyles) {
        console.error("[FLOWCHART UTILS] computedStyles not passed to initializeMermaid.");
        return;
    }
    const bgPrimary = computedStyles.getPropertyValue('--bg-primary').trim();
    const bgSecondary = computedStyles.getPropertyValue('--bg-secondary').trim();
    const textPrimary = computedStyles.getPropertyValue('--text-primary').trim();
    const accentPrimary = computedStyles.getPropertyValue('--accent-primary').trim();
    const textSecondary = computedStyles.getPropertyValue('--text-secondary').trim();
    const fontPrimary = computedStyles.getPropertyValue('--font-primary').trim();

    mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        themeVariables: {
            background: bgPrimary || '#ffffff',
            primaryColor: accentPrimary || '#007bff',
            primaryTextColor: '#ffffff',
            primaryBorderColor: accentPrimary || '#007bff',
            lineColor: textSecondary || '#555555',
            textColor: textPrimary || '#333333',
            fontSize: '16px',
            fontFamily: '"Fira Code", monospace'
        }
    });
    console.log("[FLOWCHART UTILS] Mermaid.js initialized with computed CSS variables.");
}

export function setupModalEventListeners(
    flowchartModal, openFlowchartBtn, closeFlowchartBtn,
    customPromptInput, customPromptContainer, flowchartTypeRadios,
    flowchartDisplayContainer, flowchartErrorContainer, flowchartLoadingIndicator
) {
    if (openFlowchartBtn && flowchartModal && closeFlowchartBtn) {
        openFlowchartBtn.addEventListener('click', () => {
            if (!flowchartModal) {
                console.error("[FLOWCHART UTILS] flowchartModal is null in open click listener.");
                return;
            }
            flowchartModal.classList.add('visible');
            if(customPromptInput) customPromptInput.value = '';
            if(customPromptContainer) customPromptContainer.style.display = 'none';
            if(flowchartTypeRadios && flowchartTypeRadios.length > 0 && flowchartTypeRadios[0].id === 'fc-type-prebaked') {
                flowchartTypeRadios[0].checked = true;
            }
            if(flowchartDisplayContainer) flowchartDisplayContainer.innerHTML = '';
            if(flowchartErrorContainer) flowchartErrorContainer.style.display = 'none';
            if(flowchartLoadingIndicator) flowchartLoadingIndicator.style.display = 'none';
            console.log("[FLOWCHART UTILS] Flowchart modal opened and reset.");
        });

        closeFlowchartBtn.addEventListener('click', () => {
            if (!flowchartModal) return;
            flowchartModal.classList.remove('visible');
            console.log("[FLOWCHART UTILS] Flowchart modal closed by button.");
        });

        flowchartModal.addEventListener('click', (e) => {
            if (e.target === flowchartModal) {
                if (!flowchartModal) return;
                flowchartModal.classList.remove('visible');
                console.log("[FLOWCHART UTILS] Flowchart modal closed by clicking outside.");
            }
        });
    } else {
        console.error("[FLOWCHART UTILS] Critical modal elements (modal, openBtn, or closeBtn) not found for event listeners.");
    }
}

export function setupFlowchartTypeRadios(flowchartTypeRadios, customPromptContainer) {
    if (flowchartTypeRadios && flowchartTypeRadios.length > 0 && customPromptContainer) {
        flowchartTypeRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                const selectedType = document.querySelector('input[name="flowchart_type"]:checked');
                if (customPromptContainer && selectedType) {
                    customPromptContainer.style.display = (selectedType.value === 'custom') ? 'block' : 'none';
                }
            });
        });
    } else {
        console.warn("[FLOWCHART UTILS] Flowchart type radios or custom prompt container not found for setup.");
    }
}

function cleanMermaidSyntax(syntax) {
    let cleaned = typeof syntax === 'string' ? syntax.trim() : '';
    // 1. Remove markdown fences
    if (cleaned.startsWith('```mermaid')) {
        cleaned = cleaned.substring('```mermaid'.length).trimStart();
    }
    if (cleaned.endsWith('```')) {
        cleaned = cleaned.substring(0, cleaned.length - '```'.length).trimEnd();
    }
    cleaned = cleaned.trim();

    // 2. Regex to find node text definitions (e.g., A["text"], B(text), C{text})
    // This regex is designed to be more robust. It captures the node ID, the opening bracket/paren/brace,
    // the content (which might already be quoted), and the closing delimiter.
    const nodeRegex = /(\w+)\s*([(\[{])([\s\S]*?)([)\]}])/g;
    
    cleaned = cleaned.replace(nodeRegex, (match, nodeId, openChar, text, closeChar) => {
        // 3. Sanitize the text *inside* the node.
        let sanitizedText = text;

        // If the text is already quoted, remove the outer quotes first.
        if ((sanitizedText.startsWith('"') && sanitizedText.endsWith('"')) || (sanitizedText.startsWith('`') && sanitizedText.endsWith('`'))) {
            sanitizedText = sanitizedText.substring(1, sanitizedText.length - 1);
        }

        // 4. Escape characters that are problematic for Mermaid.
        // Replace double quotes with the HTML entity " which Mermaid handles correctly inside a quoted string.
        sanitizedText = sanitizedText.replace(/"/g, '"');
        
        // Replace backticks with single quotes as a fallback, as backticks can cause issues.
        sanitizedText = sanitizedText.replace(/`/g, "'");

        // 5. Re-wrap the fully sanitized text in double quotes. This is the most reliable way.
        return `${nodeId}${openChar}"${sanitizedText}"${closeChar}`;
    });

    // 6. Ensure it starts with a graph definition, default to 'graph TD' if not.
    if (!cleaned.toLowerCase().match(/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|journey|requirementDiagram|gitGraph)/)) {
        console.warn("[FLOWCHART UTILS] Mermaid syntax did not start with a recognized graph type. Prepending 'graph TD'. Original:", syntax);
        cleaned = 'graph TD\n' + cleaned;
    }
    
    console.log("[FLOWCHART UTILS] Final cleaned syntax:", cleaned);
    return cleaned;
}

async function renderAndPanZoomFlowchart(mermaidSyntax, flowchartDisplayContainer, flowchartErrorContainer, mermaid, svgPanZoom) {
    if (typeof mermaid === 'undefined' || typeof mermaid.render !== 'function') {
        console.error("[FLOWCHART UTILS] Mermaid library or its render function is not available for rendering.");
        if(flowchartErrorContainer) {
            flowchartErrorContainer.textContent = "Error: Mermaid diagramming library is not loaded correctly.";
            flowchartErrorContainer.style.display = 'block';
        }
        return;
    }
    if (typeof svgPanZoom === 'undefined') {
         console.error("[FLOWCHART UTILS] svg-pan-zoom library not available for rendering.");
        if(flowchartErrorContainer) {
            flowchartErrorContainer.textContent = "Error: SVG pan/zoom library is not loaded.";
            flowchartErrorContainer.style.display = 'block';
        }
        return;
    }

    try {
        const renderId = 'flowchart-svg-' + Date.now();
        console.log(`[FLOWCHART UTILS] Rendering Mermaid with ID: ${renderId}`);
        const { svg } = await mermaid.render(renderId, mermaidSyntax);
        if (flowchartDisplayContainer) {
            flowchartDisplayContainer.innerHTML = svg;
        } else {
            console.error("[FLOWCHART UTILS] flowchartDisplayContainer is null, cannot render SVG.");
            return;
        }

        const svgElement = flowchartDisplayContainer.querySelector('svg');
        if(svgElement) {
            svgElement.style.width = '100%';
            svgElement.style.height = '100%';
            svgPanZoom(svgElement, {
                zoomEnabled: true,
                controlIconsEnabled: true,
                fit: true,
                center: true,
                minZoom: 0.2,
                maxZoom: 10
            });
            console.log("[FLOWCHART UTILS] SVG rendered and pan/zoom enabled.");
        } else {
            console.error("[FLOWCHART UTILS] SVG element not found after Mermaid rendering.");
            if(flowchartErrorContainer) {
                flowchartErrorContainer.textContent = "Error: Could not find the rendered SVG chart to make it interactive.";
                flowchartErrorContainer.style.display = 'block';
            }
        }
    } catch (renderError) {
        console.error("[FLOWCHART UTILS] Error during Mermaid rendering or SVG pan-zoom setup:", renderError);
        if(flowchartErrorContainer) {
            flowchartErrorContainer.textContent = `Error rendering chart: ${renderError.message || renderError}`;
            flowchartErrorContainer.style.display = 'block';
        }
    }
}

export async function handleFlowchartGeneration(
    apiKey,
    flowchartType,
    customPromptTextValue,
    flowchartDisplayContainer,
    flowchartErrorContainer,
    flowchartLoadingIndicator,
    generateFlowchartSubmitBtn,
    mermaid,
    svgPanZoom,
    manageApiKeyModal // Added for API key prompt
) {
    if (flowchartLoadingIndicator) flowchartLoadingIndicator.style.display = 'flex';
    if (flowchartErrorContainer) flowchartErrorContainer.style.display = 'none';
    if (flowchartDisplayContainer) flowchartDisplayContainer.innerHTML = '';
    if (generateFlowchartSubmitBtn) generateFlowchartSubmitBtn.disabled = true;

    if (!apiKey) {
        console.error("[FLOWCHART UTILS] API Key is missing for flowchart generation.");
        alert("API Key is missing. Please set it up via 'Manage API Key'.");
        // Assuming flowchartModal is accessible or passed if needed to hide it
        // For now, directly try to show the API key modal
        if(manageApiKeyModal) manageApiKeyModal.classList.add('visible');
        if (flowchartLoadingIndicator) flowchartLoadingIndicator.style.display = 'none';
        if (generateFlowchartSubmitBtn) generateFlowchartSubmitBtn.disabled = false;
        return;
    }
    console.log("[FLOWCHART UTILS] API Key found for flowchart generation.");


    try {
        console.log("[FLOWCHART UTILS] Attempting to fetch '/api/generate_flowchart'. Payload:", {
            api_key: "********", // Mask API key in logs
            flowchart_type: flowchartType,
            custom_prompt_text: customPromptTextValue,
            model_name: document.getElementById('flowchartModelSelector')?.value || 'gemini-2.5-pro-preview-06-05'
        });
        const response = await fetch('/api/generate_flowchart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                api_key: apiKey,
                flowchart_type: flowchartType,
                custom_prompt_text: customPromptTextValue,
                model_name: document.getElementById('flowchartModelSelector')?.value || 'gemini-2.5-pro-preview-06-05'
            })
        });
        console.log("[FLOWCHART UTILS] Fetch response status:", response.status);

        const result = await response.json();
        console.log("[FLOWCHART UTILS] Fetch response JSON:", result);

        if (!response.ok || result.error) {
            console.error("[FLOWCHART UTILS] Server error or error in result:", result.error || `Server status: ${response.status}`);
            throw new Error(result.error || `Server error: ${response.status}`);
        }

        if (!result.mermaid_syntax) {
            console.error("[FLOWCHART UTILS] No mermaid_syntax found in the server response:", result);
            throw new Error("No flowchart diagram was returned from the server.");
        }

        let mermaidSyntax = cleanMermaidSyntax(result.mermaid_syntax);
        console.log("[FLOWCHART UTILS] Cleaned Mermaid syntax for rendering:", mermaidSyntax);

        await renderAndPanZoomFlowchart(mermaidSyntax, flowchartDisplayContainer, flowchartErrorContainer, mermaid, svgPanZoom);

    } catch (err) {
        console.error("[FLOWCHART UTILS] Error during flowchart generation fetch or processing:", err);
        if(flowchartErrorContainer) {
            flowchartErrorContainer.textContent = `Error: ${err.message}`;
            flowchartErrorContainer.style.display = 'block';
        }
    } finally {
        if (flowchartLoadingIndicator) flowchartLoadingIndicator.style.display = 'none';
        if (generateFlowchartSubmitBtn) generateFlowchartSubmitBtn.disabled = false;
        console.log("[FLOWCHART UTILS] Flowchart generation attempt finished.");
    }
}