import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => {
    const shared = {
      name: 'Lectora — Traduire, Résumer & Q&A IA',
      short_name: 'Lectora',
      description:
        'Traduisez (en place HTML ou panneau latéral), résumez et interrogez vos pages web avec Ollama local ou toute API compatible OpenAI.',
      version: '1.1.0',
      icons: {
        16: '/icon/16.png',
        32: '/icon/32.png',
        48: '/icon/48.png',
        128: '/icon/128.png',
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      action: {
        default_title: 'Ouvrir Lectora (Alt+L)',
      },
    };

    if (browser === 'firefox') {
      return {
        ...shared,
        permissions: [
          'storage',
          'activeTab',
          'scripting',
          'contextMenus',
          'http://localhost/*',
          'http://127.0.0.1/*',
        ],
        optional_permissions: ['https://*/*', 'http://*/*'],
        commands: {
          _execute_browser_action: {
            suggested_key: { default: 'Alt+L' },
            description: 'Ouvrir le panneau Lectora',
          },
          'translate-page-inline': {
            suggested_key: { default: 'Alt+T' },
            description: 'Traduire la page active en place (HTML)',
          },
          'summarize-page': {
            suggested_key: { default: 'Alt+S' },
            description: 'Résumer la page active',
          },
        },
        sidebar_action: {
          default_panel: 'sidepanel.html',
          default_title: 'Lectora',
          open_at_install: false,
        },
        browser_specific_settings: {
          gecko: {
            id: 'lectora@extension.local',
            strict_min_version: '115.0',
          },
        },
      };
    }

    return {
      ...shared,
      permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'sidePanel'],
      host_permissions: ['http://localhost/*', 'http://127.0.0.1/*'],
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      commands: {
        _execute_action: {
          suggested_key: { default: 'Alt+L' },
          description: 'Ouvrir le panneau Lectora',
        },
        'translate-page-inline': {
          suggested_key: { default: 'Alt+T' },
          description: 'Traduire la page active en place (HTML)',
        },
        'summarize-page': {
          suggested_key: { default: 'Alt+S' },
          description: 'Résumer la page active',
        },
      },
      side_panel: {
        default_path: 'sidepanel.html',
      },
    };
  },
});
