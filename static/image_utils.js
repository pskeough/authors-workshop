/**
 * Creates and displays image elements with controls in a given container.
 * @param {Array<{imageData: string, accompanyingText: string | null}>} imageDataList - List of image data objects.
 * @param {HTMLElement} containerElement - The DOM element to display images in.
 */
export function createImageDisplayElements(imageDataList, containerElement) {
    if (!containerElement) {
        console.error("Container element for images not found.");
        return;
    }
    containerElement.innerHTML = ''; // Clear previous content

    if (!imageDataList || imageDataList.length === 0) {
        containerElement.textContent = 'No images to display.';
        return;
    }

    imageDataList.forEach((item, index) => {
        if (!item || !item.imageData) {
            console.warn(`Image data missing for item at index ${index}. Skipping.`);
            return;
        }

        const wrapperDiv = document.createElement('div');
        wrapperDiv.className = 'image-item-wrapper';

        const imgElement = document.createElement('img');
        imgElement.src = `data:image/png;base64,${item.imageData}`;
        imgElement.alt = item.accompanyingText || `Generated Image ${index + 1}`;
        imgElement.title = "Click to view full screen";
        imgElement.style.cursor = 'pointer';
        imgElement.addEventListener('click', () => showImageFullScreenModal(item.imageData));

        wrapperDiv.appendChild(imgElement);

        if (item.accompanyingText) {
            const textElement = document.createElement('p');
            textElement.className = 'image-accompanying-text';
            textElement.textContent = item.accompanyingText;
            wrapperDiv.appendChild(textElement);
        }

        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'image-controls';

        const downloadButton = document.createElement('button');
        downloadButton.textContent = 'Download';
        downloadButton.className = 'image-download-btn';
        downloadButton.addEventListener('click', () => {
            const link = document.createElement('a');
            link.href = `data:image/png;base64,${item.imageData}`;
            link.download = `generated_image_${index + 1}_${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        });

        // The "View Full Screen" button is now handled by clicking the image itself.
        // If a separate button is still desired, it can be added here.
        // const fullScreenButton = document.createElement('button');
        // fullScreenButton.textContent = 'View Full Screen';
        // fullScreenButton.className = 'image-fullscreen-btn';
        // fullScreenButton.addEventListener('click', () => showImageFullScreenModal(item.imageData));
        // controlsDiv.appendChild(fullScreenButton);

        controlsDiv.appendChild(downloadButton);
        wrapperDiv.appendChild(controlsDiv);
        containerElement.appendChild(wrapperDiv);
    });
}

/**
 * Displays a modal with the given image.
 * @param {string} base64ImageData - The base64 encoded image data.
 */
function showImageFullScreenModal(base64ImageData) {
    // Remove existing modal if any
    const existingModal = document.getElementById('image-fullscreen-modal');
    if (existingModal) {
        existingModal.remove();
    }

    const modalDiv = document.createElement('div');
    modalDiv.id = 'image-fullscreen-modal';
    modalDiv.style.position = 'fixed';
    modalDiv.style.left = '0';
    modalDiv.style.top = '0';
    modalDiv.style.width = '100%';
    modalDiv.style.height = '100%';
    modalDiv.style.backgroundColor = 'rgba(0,0,0,0.8)';
    modalDiv.style.display = 'flex';
    modalDiv.style.justifyContent = 'center';
    modalDiv.style.alignItems = 'center';
    modalDiv.style.zIndex = '10000'; // Ensure it's on top

    const imgElement = document.createElement('img');
    imgElement.src = `data:image/png;base64,${base64ImageData}`;
    imgElement.style.maxWidth = '90vw';
    imgElement.style.maxHeight = '90vh';
    imgElement.style.objectFit = 'contain'; // Ensure aspect ratio is maintained

    const closeButton = document.createElement('button');
    closeButton.textContent = 'Close';
    closeButton.style.position = 'absolute';
    closeButton.style.top = '20px';
    closeButton.style.right = '20px';
    closeButton.style.padding = '10px 15px';
    closeButton.style.cursor = 'pointer';
    closeButton.style.backgroundColor = '#fff';
    closeButton.style.border = '1px solid #ccc';
    closeButton.style.borderRadius = '5px';


    closeButton.addEventListener('click', () => {
        modalDiv.remove();
    });
    
    // Close modal on clicking outside the image (on the backdrop)
    modalDiv.addEventListener('click', (event) => {
        if (event.target === modalDiv) { // Check if the click is on the backdrop itself
            modalDiv.remove();
        }
    });

    modalDiv.appendChild(imgElement);
    modalDiv.appendChild(closeButton);
    document.body.appendChild(modalDiv);
}

/**
 * Displays a modal with the given text content.
 * @param {string} textContent - The text to display.
 * @param {string} [titleText="Full Screen Text"] - The title for the modal.
 */
function showTextFullScreenModal(textContent, titleText = "Full Screen Text") {
    // Remove existing modal if any
    const existingModal = document.getElementById('text-fullscreen-modal');
    if (existingModal) {
        existingModal.remove();
    }

    const modalDiv = document.createElement('div');
    modalDiv.id = 'text-fullscreen-modal';
    // Basic overlay styles (similar to image modal, can be enhanced by CSS)
    modalDiv.style.position = 'fixed';
    modalDiv.style.left = '0';
    modalDiv.style.top = '0';
    modalDiv.style.width = '100%';
    modalDiv.style.height = '100%';
    modalDiv.style.backgroundColor = 'rgba(0,0,0,0.8)'; // Dark backdrop
    modalDiv.style.display = 'flex';
    modalDiv.style.justifyContent = 'center';
    modalDiv.style.alignItems = 'center';
    modalDiv.style.zIndex = '20000'; // Ensure it's on top

    const contentWrapper = document.createElement('div');
    contentWrapper.id = 'text-fullscreen-modal-content';
    // Styles for contentWrapper will be primarily from CSS (e.g., width, height, padding, bg)

    const titleElement = document.createElement('h2');
    titleElement.textContent = titleText;

    const preElement = document.createElement('pre');
    preElement.textContent = textContent;
    // Styles for preElement will be primarily from CSS (e.g., font, scroll, padding)

    const closeButton = document.createElement('button');
    closeButton.id = 'text-fullscreen-modal-close-btn';
    closeButton.innerHTML = '&times;'; // Close icon
    // Styles for closeButton will be primarily from CSS

    closeButton.addEventListener('click', () => {
        modalDiv.remove();
    });

    // Close modal on clicking the backdrop
    modalDiv.addEventListener('click', (event) => {
        if (event.target === modalDiv) {
            modalDiv.remove();
        }
    });

    contentWrapper.appendChild(titleElement);
    contentWrapper.appendChild(preElement);
    contentWrapper.appendChild(closeButton); // Close button inside content wrapper for positioning
    modalDiv.appendChild(contentWrapper);
    document.body.appendChild(modalDiv);
}