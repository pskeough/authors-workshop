/**
 * @file Utility functions for the application.
 */

/**
 * Converts a Markdown-like text to HTML.
 * Supports:
 * - Headers (# to ######)
 * - Bold (**text** or __text__)
 * - Italic (*text* or _text_)
 * - Strikethrough (~~text~~)
 * - Inline code (`code`)
 * - Code blocks (```...```)
 * - Unordered lists (*, +, -)
 * - Ordered lists (1., 2.)
 * - Paragraphs (separated by double newlines)
 * @param {string} text The text to convert.
 * @returns {string} The converted HTML.
 */
export function convertMarkdownToHTML(text) {
    if (typeof text !== 'string') {
        return '';
    }

    let html = text;

    // Block elements first

    // Code blocks (```text```)
    html = html.replace(/```([\s\S]*?)```/g, (match, p1) => {
        const escapedCode = p1.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
        return `<pre><code>${escapedCode.trim()}</code></pre>`;
    });

    // Unordered lists
    html = html.replace(/(?:^\s*[*\-+] .*(?:\n|$))+/gm, (match) => {
        const items = match.trim().split('\n').map(item => `<li>${item.replace(/^\s*[*\-+] /, '').trim()}</li>`).join('\n');
        return `<ul>\n${items}\n</ul>\n`;
    });

    // Ordered lists
    html = html.replace(/(?:^\s*\d+\. .*(?:\n|$))+/gm, (match) => {
        const items = match.trim().split('\n').map(item => `<li>${item.replace(/^\s*\d+\. /, '').trim()}</li>`).join('\n');
        return `<ol>\n${items}\n</ol>\n`;
    });
    
    // Headlines (e.g., # H1, ## H2)
    html = html.replace(/^###### (.*$)/gim, '<h6>$1</h6>');
    html = html.replace(/^##### (.*$)/gim, '<h5>$1</h5>');
    html = html.replace(/^#### (.*$)/gim, '<h4>$1</h4>');
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Paragraphs
    html = html.split(/\n\s*\n/).map(p => {
        if (p.startsWith('<ul') || p.startsWith('<ol') || p.startsWith('<pre') || p.startsWith('<h')) {
            return p;
        }
        if (p.trim() === '') return '';
        return `<p>${p.trim()}</p>`;
    }).join('');

    // Inline elements

    // Bold (**text** or __text__)
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');

    // Italic (*text* or _text_)
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.*?)_/g, '<em>$1</em>');
    
    // Strikethrough (~~text~~)
    html = html.replace(/~~(.*?)~~/g, '<del>$1</del>');

    // Inline code (`code`)
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Line breaks within paragraphs
    html = html.replace(/<p>(.*?)<\/p>/g, (match, p1) => {
        return `<p>${p1.replace(/\n/g, '<br>')}</p>`;
    });

    return html;
}