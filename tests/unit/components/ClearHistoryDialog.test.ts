import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import ClearHistoryDialog from '@/components/ClearHistoryDialog.vue';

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

describe('clearHistoryDialog', () => {
  it('renders nothing while hidden and exposes exact copy when shown', async () => {
    const wrapper = mount(ClearHistoryDialog, {
      props: { show: false },
    });
    expect(wrapper.find('.confirm-dialog').exists()).toBe(false);
    await wrapper.setProps({ show: true });
    expect(wrapper.get('h2').text()).toBe('清空浏览记录');
    expect(wrapper.get('p').text()).toBe('确定清空全部本地历史记录吗？此操作不可撤销。');
    const buttons = wrapper.findAll('button');
    expect(buttons.map(button => button.text())).toEqual(['取消', '清空']);
  });

  it('confirms before closing and cancels without confirming', async () => {
    const wrapper = mount(ClearHistoryDialog, {
      props: { show: true },
    });
    const buttons = wrapper.findAll('button');
    await buttons[1]!.trigger('click');
    expect(wrapper.emitted('confirm')).toHaveLength(1);
    expect(wrapper.emitted('update:show')).toEqual([
      [false],
    ]);

    const cancelWrapper = mount(ClearHistoryDialog, {
      props: { show: true },
    });
    await cancelWrapper.findAll('button')[0]!.trigger('click');
    expect(cancelWrapper.emitted('confirm')).toBeUndefined();
    expect(cancelWrapper.emitted('update:show')).toEqual([
      [false],
    ]);
  });

  it('forwards modal close requests from mask or escape', async () => {
    const wrapper = mount(ClearHistoryDialog, {
      props: { show: true },
    });
    wrapper.findComponent({ name: 'NModal' }).vm.$emit('update:show', false);
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('update:show')).toEqual([
      [false],
    ]);
    expect(wrapper.emitted('confirm')).toBeUndefined();
  });
});
