/**
 * @file Manages the Playlist Generation feature.
 */
import { getApiKey, getActiveContextItems, getActiveChapterItems, AVAILABLE_TEXT_MODELS, DEFAULT_TEXT_MODEL_ID } from './state.js';
import { generatePlaylist } from './api.js';
import { createImageDisplayElements } from './image_utils.js';
import { populateModelDropdown } from './models.js';

// DOM Elements
const playlistModal = document.getElementById('playlist-generation-modal');
const openBtn = document.getElementById('go-to-playlist-tool-button');
const closeBtn = document.getElementById('close-playlist-modal-btn');
const textInput = document.getElementById('playlist-text-input');
const promptInput = document.getElementById('playlist-user-prompt');
const generateCoverChk = document.getElementById('playlist-generate-cover-chk');
const generateWithPromptBtn = document.getElementById('submit-playlist-generation-btn');
const resultsContainer = document.getElementById('playlist-results-container');
const fileInput = document.getElementById('playlist-file-input');
const fileDropZone = document.getElementById('playlist-file-drop-zone');
const attachContextChk = document.getElementById('playlist-attach-context-chk');
const attachChaptersChk = document.getElementById('playlist-attach-chapters-chk');
const modelSelector = document.getElementById('playlistModelSelector');


function renderResults(data) {
    resultsContainer.innerHTML = ''; // Clear placeholder/loader
    resultsContainer.classList.add('has-results');

    // 1. Album Art Section
    const albumArtContainer = document.createElement('div');
    albumArtContainer.id = 'playlist-album-art-container';

    if (data.album_art && !data.album_art.error) {
        const artDisplay = document.createElement('div');
        artDisplay.className = 'image-display-container';
        createImageDisplayElements([data.album_art], artDisplay);
        albumArtContainer.appendChild(artDisplay);
    } else {
        const noArt = document.createElement('p');
        noArt.textContent = data.album_art ? data.album_art.error : 'No album art generated.';
        noArt.className = 'info-text';
        albumArtContainer.appendChild(noArt);
    }
    resultsContainer.appendChild(albumArtContainer);

    // 2. Playlist Section
    const playlistListContainer = document.createElement('div');
    playlistListContainer.className = 'playlist-list-container';

    if (data.playlist && data.playlist.length > 0) {
        const list = document.createElement('ul');
        list.className = 'playlist-results-list';
        data.playlist.forEach(item => {
            const li = document.createElement('li');
            li.innerHTML = `<strong>${item.song}</strong> by ${item.artist}`;
            list.appendChild(li);
        });
        playlistListContainer.appendChild(list);
    } else {
        playlistListContainer.innerHTML = '<p class="info-text" style="text-align: center; padding: var(--spacing-lg);">The AI did not return a playlist.</p>';
    }
    resultsContainer.appendChild(playlistListContainer);

    // 3. Actions Section
    const actionsContainer = document.createElement('div');
    actionsContainer.className = 'playlist-actions';

    // Download Button
    if (data.playlist && data.playlist.length > 0) {
        const downloadBtn = document.createElement('a');
        downloadBtn.href = "#";
        downloadBtn.className = 'button button-secondary';
        downloadBtn.textContent = 'Download .txt';
        downloadBtn.onclick = (e) => {
            e.preventDefault();
            const playlistText = data.playlist.map(p => `${p.song} ${p.artist}`).join('\n');
            const blob = new Blob([playlistText], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'playlist.txt';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        };
        actionsContainer.appendChild(downloadBtn);
    }

    // Spotify Import Info
    const instructions = document.createElement('div');
    instructions.className = 'spotify-import-card';
    instructions.innerHTML = `
        <h4 class="card-title" style="font-size: 1rem; margin-bottom: var(--spacing-xs); padding-bottom: var(--spacing-xs); border: none;">Import to Spotify</h4>
        <p class="info-text" style="font-size: 0.85rem;">
            To import this playlist, copy the list and use a third-party service like
            <a href="https://www.tunemymusic.com/transfer" target="_blank" rel="noopener noreferrer">TuneMyMusic</a>
            or a similar tool that supports text-to-playlist conversion.
        </p>
    `;
    actionsContainer.appendChild(instructions);

    resultsContainer.appendChild(actionsContainer);
}

async function handleGeneration() {
    const textToAnalyze = textInput.value.trim();
    const userPrompt = promptInput.value.trim();
    const generateCover = generateCoverChk.checked;
    const apiKey = getApiKey();
    const selectedModel = modelSelector.value;
    const attachContext = attachContextChk.checked;
    const attachChapters = attachChaptersChk.checked;

    if (!textToAnalyze) {
        alert("Please provide some text for analysis (paste, upload, or drag-and-drop).");
        return;
    }
    if (!apiKey) {
        alert("API Key not set.");
        return;
    }

    let selected_context_items = [];
    if (attachContext) {
        selected_context_items.push(...getActiveContextItems());
    }
    if (attachChapters) {
        selected_context_items.push(...getActiveChapterItems());
    }

    resultsContainer.innerHTML = `<div class="loading-banner" style="display: flex;">
                                    <div class="spinner"></div>
                                    <p class="loading-text">Generating playlist...</p>
                                  </div>`;
    
    try {
        const data = await generatePlaylist({
            api_key: apiKey,
            text_to_analyze: textToAnalyze,
            user_prompt: userPrompt,
            generate_album_cover: generateCover,
            model_name: selectedModel,
            selected_context_items: selected_context_items,
        });
        renderResults(data);
    } catch (error) {
        resultsContainer.innerHTML = `<p class="error-text">Error: ${error.message}</p>`;
    }
}

function handleFileSelect(file) {
    if (file && (file.type === "text/plain" || file.type === "text/markdown")) {
        const reader = new FileReader();
        reader.onload = (e) => {
            textInput.value = e.target.result;
        };
        reader.readAsText(file);
    } else {
        alert("Please upload a valid .txt or .md file.");
    }
}

export function initializePlaylistGenerator() {
    if (!playlistModal) return;

    openBtn.addEventListener('click', () => playlistModal.classList.add('visible'));
    closeBtn.addEventListener('click', () => playlistModal.classList.remove('visible'));
    playlistModal.addEventListener('click', (e) => {
        if (e.target === playlistModal) {
            playlistModal.classList.remove('visible');
        }
    });

    generateWithPromptBtn.addEventListener('click', () => handleGeneration());

    // File input and drop zone
    fileDropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
        }
    });

    fileDropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileDropZone.classList.add('dragover');
    });

    fileDropZone.addEventListener('dragleave', () => {
        fileDropZone.classList.remove('dragover');
    });

    fileDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        fileDropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleFileSelect(e.dataTransfer.files[0]);
        }
    });

    // Populate model selector on init
    populateModelDropdown(modelSelector, AVAILABLE_TEXT_MODELS, DEFAULT_TEXT_MODEL_ID);
}