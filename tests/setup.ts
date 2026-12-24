import { config } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

config.global.stubs = {
  NuxtLink: defineComponent({
    props: {
      to: {
        type: [String, Object],
        required: true,
      },
    },
    setup(props, { slots }) {
      return () => {
        const target = props.to;
        const href = typeof target === 'string'
          ? target
          : `${(target as { path?: string }).path ?? '/'}${(target as { query?: Record<string, string> }).query
            ? `?${new URLSearchParams((target as { query?: Record<string, string> }).query).toString()}`
            : ''}`;
        return h('a', { href }, slots.default?.());
      };
    },
  }),
  NuxtPage: defineComponent({
    setup() {
      return () => h('div', { 'data-test': 'nuxt-page' });
    },
  }),
};
