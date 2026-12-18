import type { ContextTriggerPayload } from '../utils/types';

export default defineBackground(() => {
  const MENU_IDS = {
    TRANSLATE_SELECTION: 'lectora-translate-selection',
    TRANSLATE_PAGE_INLINE: 'lectora-translate-page-inline',
    SUMMARIZE_SELECTION: 'lectora-summarize-selection',
    QA_SELECTION: 'lectora-qa-selection',
    SUMMARIZE_PAGE: 'lectora-summarize-page',
    OPEN_OPTIONS: 'lectora-open-options',
  } as const;

  const getSessionStore = () => browser.storage.session ?? browser.storage.local;

  const openNativeSidebar = async (tab?: chrome.tabs.Tab) => {
    if (import.meta.env.FIREFOX) {
      await browser.sidebarAction.open();
      return;
    }
    if (tab?.windowId !== undefined) {
      await browser.sidePanel.open({ windowId: tab.windowId });
    } else if (tab?.id !== undefined) {
      await browser.sidePanel.open({ tabId: tab.id });
    }
  };

  const dispatchTrigger = async (payload: ContextTriggerPayload, tab?: chrome.tabs.Tab) => {
    await getSessionStore().set({ lectoraPendingTrigger: payload });
    await openNativeSidebar(tab);
    browser.runtime.sendMessage({ type: 'CONTEXT_TRIGGER', payload }).catch(() => {});
  };

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: MENU_IDS.TRANSLATE_SELECTION,
        title: 'Lectora : Traduire la sélection',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.TRANSLATE_PAGE_INLINE,
        title: 'Lectora : Traduire la page en place (HTML)',
        contexts: ['page'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_SELECTION,
        title: 'Lectora : Résumer ce passage',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.QA_SELECTION,
        title: 'Lectora : Poser une question sur ce texte',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_PAGE,
        title: 'Lectora : Résumer toute la page',
        contexts: ['page'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.OPEN_OPTIONS,
        title: 'Lectora : Options & Profils IA (onglet persistant)',
        contexts: ['page', 'selection', 'action'],
      });
    });

    if (!import.meta.env.FIREFOX && browser.sidePanel?.setPanelBehavior) {
      void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  });

  browser.action.onClicked.addListener(async (tab) => {
    await openNativeSidebar(tab);
  });

  browser.commands.onCommand.addListener(async (command) => {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (command === 'translate-page-inline') {
      await dispatchTrigger(
        {
          action: 'translate',
          scope: 'page',
          forceInlineDom: true,
          timestamp: Date.now(),
        },
        activeTab
      );
      return;
    }
    if (command === 'summarize-page') {
      await dispatchTrigger(
        {
          action: 'summarize',
          scope: 'page',
          timestamp: Date.now(),
        },
        activeTab
      );
    }
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === MENU_IDS.OPEN_OPTIONS) {
      await browser.runtime.openOptionsPage();
      return;
    }

    const actionMap: Record<
      string,
      { action: 'translate' | 'summarize' | 'qa'; scope: 'selection' | 'page'; forceInlineDom?: boolean }
    > = {
      [MENU_IDS.TRANSLATE_SELECTION]: { action: 'translate', scope: 'selection' },
      [MENU_IDS.TRANSLATE_PAGE_INLINE]: { action: 'translate', scope: 'page', forceInlineDom: true },
      [MENU_IDS.SUMMARIZE_SELECTION]: { action: 'summarize', scope: 'selection' },
      [MENU_IDS.QA_SELECTION]: { action: 'qa', scope: 'selection' },
      [MENU_IDS.SUMMARIZE_PAGE]: { action: 'summarize', scope: 'page' },
    };

    const mapped = actionMap[String(info.menuItemId)];
    if (!mapped) return;

    await dispatchTrigger(
      {
        action: mapped.action,
        scope: mapped.scope,
        selectionText: info.selectionText || '',
        forceInlineDom: mapped.forceInlineDom,
        timestamp: Date.now(),
      },
      tab
    );
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'OPEN_OPTIONS_PAGE') {
      void browser.runtime.openOptionsPage();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });
});
