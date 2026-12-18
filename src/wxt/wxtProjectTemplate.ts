import JSZip from 'jszip';
import { WXT_CORE_FILES } from './wxtCoreFiles';
import { WXT_ICONS_BASE64, base64ToUint8Array } from './wxtIcons';
import type { WxtFileEntry } from './wxtTypes';
import { WXT_UI_FILES } from './wxtUiFiles';

export type { WxtFileEntry };

export const WXT_PROJECT_FILES: WxtFileEntry[] = [
  ...WXT_CORE_FILES,
  ...WXT_UI_FILES,
];

export async function downloadWxtProjectZip(): Promise<void> {
  const zip = new JSZip();

  for (const file of WXT_PROJECT_FILES) {
    zip.file(file.path, file.content);
  }

  for (const size of ['16', '32', '48', '128'] as const) {
    zip.file(`public/icon/${size}.png`, base64ToUint8Array(WXT_ICONS_BASE64[size]));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'lectora-wxt-chrome-firefox.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
