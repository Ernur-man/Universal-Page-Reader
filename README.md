\# Universal AI Reader



Universal AI Reader is a browser extension designed to extract, organize, and export website content for AI assistants, research, and personal learning.



Instead of manually copying information from multiple web pages, users can collect and export content into a single structured file compatible with ChatGPT, other AI assistants, and RAG systems.



The extension runs locally and does not require external servers, API keys, or paid subscriptions.



\## Features



\- Extract text, headings, lists, tables, code blocks, and links.

\- Collect content from multiple web pages automatically.

\- Detect and extract content from accessible embedded frames (iframes).

\- Extract selected text or specific page elements.

\- Automatically navigate between supported pages.

\- Preview, manage, and delete collected content.

\- Export content in Markdown, JSON, TXT, and JSONL formats.

\- Prepare structured text chunks for RAG applications.

\- Store collected content locally in the browser.



\## Installation



1\. Download or clone this repository.

2\. Open Google Chrome or Microsoft Edge.

3\. Navigate to `chrome://extensions/` or `edge://extensions/`.

4\. Enable \*\*Developer mode\*\*.

5\. Click \*\*Load unpacked\*\*.

6\. Select the Universal AI Reader folder containing `manifest.json`.

7\. Pin the extension to your browser toolbar.



\## How to Use



1\. Open the website you want to extract content from.

2\. Click the Universal AI Reader extension icon.

3\. Grant website access if requested.

4\. Choose your collection mode:

&#x20;  - Full visible page

&#x20;  - Selected text

&#x20;  - Custom CSS selector

5\. Collect the current page or start automatic collection.

6\. Review the extracted content.

7\. Select your preferred export format.

8\. Download or copy the collected content.



You can then upload the exported file to an AI assistant for analysis, summarization, learning, or further processing.



\## Export Formats



| Format | Purpose |

|---|---|

| Markdown (.md) | AI assistants and structured documents |

| JSON (.json) | Structured data and metadata |

| TXT (.txt) | Plain text |

| JSONL (.jsonl) | RAG systems and data processing |



\## Technologies



\- JavaScript

\- HTML5

\- CSS3

\- Chrome Extension API

\- Manifest V3

\- Node.js and Python for testing



\## Privacy and Limitations



All content processing and storage are performed locally. The extension does not send collected information to external servers or AI services.



The extension does not bypass authentication, paywalls, or browser security restrictions. Extraction and automatic navigation may not work on every website.

