import { getCurrentScope, onScopeDispose, watchEffect } from 'vue';

export const DEFAULT_TITLE = 'JM Reader';

export function setDocumentTitle(title: string): void {
  if (typeof document !== 'undefined') {
    document.title = title;
  }
}

export function usePageTitle(getTitle: () => string | null | undefined): void {
  watchEffect(() => {
    setDocumentTitle(getTitle() ?? DEFAULT_TITLE);
  });
  if (getCurrentScope()) {
    onScopeDispose(() => {
      setDocumentTitle(DEFAULT_TITLE);
    });
  }
}
