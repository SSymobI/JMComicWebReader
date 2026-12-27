import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SearchBox from '@/components/SearchBox.vue';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
}));

beforeEach(() => {
  mocks.push.mockReset();
  mocks.push.mockResolvedValue(undefined);
});

describe('searchBox', () => {
  it('submits a valid JM number and navigates to album', async () => {
    const wrapper = mount(SearchBox);
    const input = wrapper.get('input[aria-label="搜索 JM 号或链接"]');
    expect(input.attributes('placeholder')).toBe('输入 JM 号、链接或抽象文本');
    await input.setValue('JM404884');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(mocks.push).toHaveBeenCalledWith('/album/404884');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect((input.element as HTMLInputElement).value).toBe('JM404884');
  });

  it('shows an inline error for invalid input, keeps the value and clears it on edit', async () => {
    const wrapper = mount(SearchBox);
    const input = wrapper.get('input');
    await input.setValue('abc');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(mocks.push).not.toHaveBeenCalled();
    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toBe('请输入有效的 JM 号、链接或抽象文本');
    expect((input.element as HTMLInputElement).value).toBe('abc');

    await input.setValue('abcd');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('treats empty submission as invalid and supports compact/large variants', async () => {
    const compact = mount(SearchBox, {
      props: { variant: 'compact' },
    });
    expect(compact.get('form').classes()).toEqual(expect.arrayContaining([
      'search-box--compact',
      'max-w-[400px]',
      'lg:max-w-[520px]',
    ]));
    const wrapper = mount(SearchBox, {
      props: { variant: 'large' },
    });
    expect(wrapper.get('form').classes()).toContain('search-box--large');
    expect(wrapper.get('button').attributes('aria-label')).toBe('检索');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toBe('请输入有效的 JM 号、链接或抽象文本');
  });

  it('extracts an album id from pasted abstract text and navigates', async () => {
    const wrapper = mount(SearchBox, {
      props: { variant: 'large' },
    });
    await wrapper.get('input').setValue('双刀侠在35分钟内搓了0次背，掉下来234次');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(mocks.push).toHaveBeenCalledWith('/album/350234');
  });
});
