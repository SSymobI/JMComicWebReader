import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CarouselBackground from '@/components/CarouselBackground.vue';

describe('carouselBackground', () => {
  it('renders two copies of five unique local backgrounds and hides decoration from assistive tech', () => {
    const wrapper = mount(CarouselBackground);
    expect(wrapper.get('.carousel-background').attributes('aria-hidden')).toBe('true');
    const images = wrapper.findAll('img');
    expect(images).toHaveLength(10);
    const sources = images.map(image => image.attributes('src'));
    const unique = [
      ...new Set(sources),
    ];
    expect(unique).toEqual([
      '/carousel/bg_1.webp',
      '/carousel/bg_2.webp',
      '/carousel/bg_3.webp',
      '/carousel/bg_4.webp',
      '/carousel/bg_5.webp',
    ]);
    expect(sources.filter(source => source === '/carousel/bg_1.webp')).toHaveLength(2);
    expect(sources.some(source => source?.includes('http'))).toBe(false);
    expect(images.every(image => image.attributes('alt') === '')).toBe(true);
  });
});
