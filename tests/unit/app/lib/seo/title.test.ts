import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import {
  DEFAULT_TITLE,
  setDocumentTitle,
  usePageTitle,
} from '@/lib/seo/title';

describe('seo title helpers', () => {
  it('sets a document title directly', () => {
    setDocumentTitle('测试标题');
    expect(document.title).toBe('测试标题');
    setDocumentTitle(DEFAULT_TITLE);
  });

  it('reactively applies a title and restores the default on dispose', async () => {
    document.title = '旧标题';
    const title = ref<string | null | undefined>('第一话');
    const scope = effectScope();
    scope.run(() => {
      usePageTitle(() => (title.value
        ? `${title.value} · ${DEFAULT_TITLE}`
        : null));
    });
    expect(document.title).toBe(`第一话 · ${DEFAULT_TITLE}`);

    title.value = '第二话';
    await nextTick();
    expect(document.title).toBe(`第二话 · ${DEFAULT_TITLE}`);

    title.value = null;
    await nextTick();
    expect(document.title).toBe(DEFAULT_TITLE);

    title.value = '再次设置';
    await nextTick();
    expect(document.title).toBe(`再次设置 · ${DEFAULT_TITLE}`);
    scope.stop();
    expect(document.title).toBe(DEFAULT_TITLE);
  });
});
