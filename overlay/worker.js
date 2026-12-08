function isLetu(url) {
  try {
    const site = new URL(url);
    return site.protocol === 'https:' && ['www.letu.ru', 'letu.ru'].includes(site.hostname);
  } catch {
    return false;
  }
}

chrome.action.onClicked.addListener(async tab => {
  if (tab.id === undefined) return;
  const tabId = tab.id;
  if (!isLetu(tab.url)) {
    await chrome.action.setBadgeText({tabId, text:'RU'});
    await chrome.action.setTitle({tabId, title:'Откройте https://www.letu.ru/ и нажмите снова'});
    return;
  }
  try {
    await chrome.scripting.executeScript({target:{tabId},files:['overlay.js']});
    await chrome.storage.session.set({['sobrano-tab-' + tabId]: true});
    await chrome.action.setBadgeText({tabId,text:''});
    await chrome.action.setTitle({tabId,title:'Открыть помощника покупок'});
  } catch (error) {
    await chrome.action.setBadgeText({tabId,text:'!'});
    await chrome.action.setTitle({tabId,title:'Модуль не открылся. Обновите вкладку ЛЭТУАЛЬ и нажмите снова.'});
    console.warn('Помощник покупок:',error);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== 'complete' || !isLetu(tab.url)) return;
  const key = 'sobrano-tab-' + tabId;
  if (!(await chrome.storage.session.get(key))[key]) return;
  try { await chrome.scripting.executeScript({target: {tabId}, files: ['overlay.js']}); }
  catch { /* A previously granted activeTab permission can expire on navigation. */ }
});

chrome.tabs.onRemoved.addListener(tabId => chrome.storage.session.remove(['sobrano-tab-' + tabId, 'sobrano-picker-' + tabId]));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !isLetu(sender.url)) return;
  if (message?.type === 'load-picker' || message?.type === 'save-picker') {
    if (sender.tab?.id === undefined) return;
    const key = 'sobrano-picker-' + sender.tab.id;
    const task = message.type === 'load-picker'
      ? chrome.storage.session.get(key).then(values => values[key]?.url === sender.url ? values[key].picker : null)
      : chrome.storage.session.set({[key]: {url: sender.url, picker: message.picker ?? null}}).then(() => true);
    task.then(reply, () => reply(null));
    return true;
  }
  if (message?.type !== 'catalog-search-plan' || typeof message.query !== 'string' ||
      message.query.length > 350 || !['product', 'basket', 'gift'].includes(message.intent)) return;
  fetch('http://127.0.0.1:8731/api/search-plan', {
    method: 'POST', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(7500),
    headers: {'Content-Type': 'application/json', 'X-Sobrano-Client': 'chrome-extension'},
    body: JSON.stringify({query: message.query, intent: message.intent})
  }).then(async response => reply(response.ok ? await response.json() : null)).catch(() => reply(null));
  return true;
});
