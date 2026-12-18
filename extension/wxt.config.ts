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
        'Traduisez, résumez et interrogez vos pages web avec Ollama local ou toute API compatible OpenAI.',
      version: '1.0.0',
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      host_permissions: [
        'http://localhost/*',
        'http://127.0.0.1/*',
        'https://*/*',
        'http://*/*',
      ],
      action: {
        default_title: 'Ouvrir Lectora',
      },
    };

    if (browser === 'firefox') {
      return {
        ...shared,
        permissions: ['storage', 'activeTab', 'contextMenus'],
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
      permissions: ['storage', 'activeTab', 'contextMenus', 'sidePanel'],
      side_panel: {
        default_path: 'sidepanel.html',
      },
    };
  },
});
