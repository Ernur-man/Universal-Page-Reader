chrome.action.onClicked.addListener(async tab => {
  if (!tab.id) return;
  const url = new URL(chrome.runtime.getURL('reader.html'));
  url.searchParams.set('tab', String(tab.id));
  url.searchParams.set('session', crypto.randomUUID());
  if (tab.url) {
    try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) url.searchParams.set('origin', u.origin); } catch {}
  }
  await chrome.tabs.create({url: url.href});
});
