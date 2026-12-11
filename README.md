# Universal AI Reader

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Chrome](https://img.shields.io/badge/Chrome-Supported-4285F4?logo=googlechrome&logoColor=white)
![Edge](https://img.shields.io/badge/Edge-Supported-0078D7)
![Manifest](https://img.shields.io/badge/Manifest-V3-blue)
![Privacy](https://img.shields.io/badge/Privacy-Local--First-green)

**Turn website content into structured, AI-ready documents.**

Universal AI Reader is a browser extension that extracts and organizes content from websites for AI assistants, research, and personal learning. Collect information from multiple pages without manually copying each one, then export it for further analysis.

No external servers, API keys, or subscriptions required.

## Features

- **Content extraction** — capture text, headings, tables, code blocks, and links.
- **Automatic collection** — navigate and collect multiple pages on supported websites.
- **Iframe support** — read accessible embedded content with permission.
- **Flexible selection** — capture an entire visible page, selected text, or a specific CSS selector.
- **Content management** — preview and remove collected pages before exporting.
- **Local storage** — keep collected content in your browser.

## Installation

1. Download the repository using **Code → Download ZIP**.
2. Extract the ZIP file.
3. Open `chrome://extensions/` or `edge://extensions/`.
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the folder containing `manifest.json`.
6. Pin Universal AI Reader to your browser toolbar.

## How to Use

1. Open the website you want to read.
2. Click the extension icon and grant access if requested.
3. Select a collection mode.
4. Collect the current page or start automatic collection after reviewing the proposed navigation.
5. Preview the collected content.
6. Choose an export format and download or copy the result.

Keep the source tab and reader panel open during automatic collection. Upload the exported file to your preferred AI assistant when needed.

## Export Formats

| Format | Use case |
| --- | --- |
| **Markdown** (.md) | AI assistants and readable documents |
| **JSON** (.json) | Structured content and metadata |
| **TXT** (.txt) | Plain text |
| **JSONL** (.jsonl) | Text chunks for RAG pipelines |

---

All extraction and storage take place locally. The extension does not bypass authentication, paywalls, or browser security restrictions. Some websites may require manual navigation.
