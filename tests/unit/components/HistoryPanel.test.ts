import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import HistoryPanel from '@/components/HistoryPanel.vue';

const mocks = vi.hoisted(() => ({
  loadHistory: vi.fn(),
  saveHistory: vi.fn(),
}));

vi.mock('@/lib/history/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/history/storage')>();
  return {
    ...actual,
    loadHistory: mocks.loadHistory,
    saveHistory: mocks.saveHistory,
  };
});

vi.mock('naive-ui', () => ({
  NModal: defineComponent({
    name: 'NModal',
    props: {
      show: { type: Boolean, default: false },
    },
    emits: ['update:show'],
    setup(props, { slots }) {
      return () => (props.show
        ? h('div', { class: 'n-modal-stub' }, slots.default?.())
        : null);
    },
  }),
}));

const freshEntry = {
  jmId: '404884',
  name: '最新漫画',
  visitedAt: new Date(2026, 0, 2, 3, 4).getTime(),
};
const olderEntry = {
  jmId: '400222',
  name: '较早漫画',
  visitedAt: new Date(2025, 11, 31, 23, 59).getTime(),
};

beforeEach(() => {
  mocks.loadHistory.mockReset().mockReturnValue([]);
  mocks.saveHistory.mockReset().mockReturnValue(true);
  setActivePinia(createPinia());
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('historyPanel', () => {
  it('shows the empty state and hides the clear button when no history exists', async () => {
    const wrapper = mount(HistoryPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('浏览记录');
    expect(wrapper.text()).toContain('暂无浏览记录');
    expect(wrapper.find('button').exists()).toBe(false);
    expect(wrapper.find('ul').exists()).toBe(false);
  });

  it('renders ordered entries with links and local time, and deletes a single row', async () => {
    mocks.loadHistory.mockReturnValue([freshEntry, olderEntry]);
    const wrapper = mount(HistoryPanel);
    await flushPromises();

    const items = wrapper.findAll('li');
    expect(items).toHaveLength(2);
    const links = wrapper.findAll('a');
    expect(links.map(link => link.attributes('href'))).toEqual([
      '/album/404884',
      '/album/400222',
    ]);
    expect(items[0]!.text()).toContain('JM404884');
    expect(items[0]!.text()).toContain('最新漫画');
    expect(items[0]!.text()).toContain('2026-01-02 03:04');
    expect(items[1]!.text()).toContain('2025-12-31 23:59');

    const deleteButton = wrapper.get('button[aria-label="删除 最新漫画（JM404884）的浏览记录"]');
    await deleteButton.trigger('click');
    expect(wrapper.findAll('li')).toHaveLength(1);
    expect(wrapper.text()).not.toContain('最新漫画');
    expect(mocks.saveHistory).toHaveBeenCalledWith([olderEntry]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks for confirmation before clearing and keeps data on cancel', async () => {
    mocks.loadHistory.mockReturnValue([freshEntry, olderEntry]);
    const wrapper = mount(HistoryPanel);
    await flushPromises();

    await wrapper.get('button.history-panel__clear').trigger('click');
    expect(wrapper.text()).toContain('清空浏览记录');
    expect(wrapper.get('.confirm-dialog__text').text()).toBe('确定清空全部本地历史记录吗？此操作不可撤销。');
    await wrapper.get('.confirm-dialog__button').trigger('click');
    expect(wrapper.find('.confirm-dialog').exists()).toBe(false);
    expect(wrapper.findAll('li')).toHaveLength(2);
    expect(mocks.saveHistory).not.toHaveBeenCalled();

    await wrapper.get('button.history-panel__clear').trigger('click');
    await wrapper.get('.confirm-dialog__button--danger').trigger('click');
    expect(wrapper.findAll('li')).toHaveLength(0);
    expect(wrapper.text()).toContain('暂无浏览记录');
    expect(wrapper.find('button.history-panel__clear').exists()).toBe(false);
    expect(mocks.saveHistory).toHaveBeenLastCalledWith([]);
  });
});
