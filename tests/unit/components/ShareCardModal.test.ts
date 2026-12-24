import type { VueWrapper } from '@vue/test-utils';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import ShareCardModal from '@/components/ShareCardModal.vue';

const mocks = vi.hoisted(() => ({
  drawShareCard: vi.fn(),
}));

vi.mock('naive-ui', () => ({
  NModal: defineComponent({
    name: 'NModal',
    props: {
      show: { type: Boolean, default: false },
      maskClosable: { type: Boolean, default: false },
      closeOnEsc: { type: Boolean, default: false },
      autoFocus: { type: Boolean, default: false },
      trapFocus: { type: Boolean, default: false },
    },
    emits: ['update:show'],
    setup(props, { slots }) {
      return () => (props.show
        ? h('div', { class: 'n-modal-stub' }, slots.default?.())
        : null);
    },
  }),
}));

vi.mock('@/lib/share/drawShareCard', () => ({
  drawShareCard: mocks.drawShareCard,
}));

const baseNavigator = window.navigator;
const originalShareDescriptor = Object.getOwnPropertyDescriptor(baseNavigator, 'share');
const originalCanShareDescriptor = Object.getOwnPropertyDescriptor(baseNavigator, 'canShare');

interface CoverBitmap {
  width: number;
  height: number;
  close: ReturnType<typeof vi.fn>;
}

interface FakeImageInstance {
  src: string;
  crossOrigin: string;
  naturalWidth: number;
  naturalHeight: number;
  width: number;
  height: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

function createBitmap(width = 600, height = 900): CoverBitmap {
  return {
    width,
    height,
    close: vi.fn(),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function imageResponse(
  blob: Blob,
  contentType = 'image/jpeg',
  ok = true,
) {
  return {
    ok,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type'
        ? contentType
        : null),
    },
    blob: vi.fn(async () => blob),
  };
}

function stubNavigator(options: { share?: unknown; canShare?: unknown } = {}): void {
  Object.defineProperty(baseNavigator, 'share', {
    value: options.share,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(baseNavigator, 'canShare', {
    value: options.canShare,
    configurable: true,
    writable: true,
  });
}

function restoreNavigator(): void {
  if (originalShareDescriptor) {
    Object.defineProperty(baseNavigator, 'share', originalShareDescriptor);
  }
  else {
    Reflect.deleteProperty(baseNavigator, 'share');
  }
  if (originalCanShareDescriptor) {
    Object.defineProperty(baseNavigator, 'canShare', originalCanShareDescriptor);
  }
  else {
    Reflect.deleteProperty(baseNavigator, 'canShare');
  }
}

function stubImageLoader(outcome: 'load' | 'error', width = 600, height = 900) {
  const instances: FakeImageInstance[] = [];
  class FakeImage {
    crossOrigin = '';
    naturalWidth = 0;
    naturalHeight = 0;
    width = 0;
    height = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private currentSrc = '';

    constructor() {
      instances.push(this);
    }

    get src(): string {
      return this.currentSrc;
    }

    set src(value: string) {
      this.currentSrc = value;
      queueMicrotask(() => {
        if (outcome === 'load') {
          this.naturalWidth = width;
          this.naturalHeight = height;
          this.width = width;
          this.height = height;
          this.onload?.();
        }
        else {
          this.onerror?.();
        }
      });
    }
  }
  vi.stubGlobal('Image', FakeImage);
  return { instances };
}

function buttonByText(wrapper: VueWrapper, label: string) {
  return wrapper.findAll('button').find(button => button.text() === label);
}

function mountModal(props: Partial<{
  show: boolean;
  albumId: string;
  title: string;
  author: string;
}> = {}) {
  return mount(ShareCardModal, {
    props: {
      show: true,
      albumId: '404884',
      title: '测试漫画',
      author: '作者A / 作者B',
      ...props,
    },
  });
}

async function settle(): Promise<void> {
  await flushPromises();
  await nextTick();
  await flushPromises();
  await nextTick();
}

async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve();
  }
  await nextTick();
}

let fetchMock: ReturnType<typeof vi.fn>;
let createImageBitmapMock: ReturnType<typeof vi.fn>;
let createObjectURL: ReturnType<typeof vi.fn>;
let revokeObjectURL: ReturnType<typeof vi.fn>;
let clickedDownloads: Array<{ download: string; href: string | null }>;

beforeEach(() => {
  mocks.drawShareCard.mockReset().mockImplementation(() => {});
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  createImageBitmapMock = vi.fn();
  vi.stubGlobal('createImageBitmap', createImageBitmapMock);
  stubNavigator();
  createObjectURL = vi.fn(() => 'blob:cover-url');
  revokeObjectURL = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', {
    value: createObjectURL,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: revokeObjectURL,
    configurable: true,
    writable: true,
  });
  clickedDownloads = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clickedDownloads.push({
      download: this.download,
      href: this.getAttribute('href'),
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  restoreNavigator();
});

describe('shareCardModal', () => {
  it('shows generating state, fetches the cover with omitted credentials, then draws preview', async () => {
    const pending = deferred<unknown>();
    fetchMock.mockReturnValueOnce(pending.promise);
    const blob = new Blob(['cover'], { type: 'image/jpeg' });
    const bitmap = createBitmap(1200, 900);
    createImageBitmapMock.mockResolvedValueOnce(bitmap);

    const wrapper = mountModal();

    expect(wrapper.text()).toContain('正在生成卡片…');
    expect(wrapper.find('canvas').isVisible()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/cover/404884');
    expect(init.credentials).toBe('omit');
    expect(init.signal).toBeInstanceOf(AbortSignal);

    pending.resolve(imageResponse(blob));
    await settle();

    expect(createImageBitmapMock).toHaveBeenCalledWith(blob);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    const [canvas, input] = mocks.drawShareCard.mock.calls[0] as [HTMLCanvasElement, unknown];
    const preview = wrapper.get('canvas');
    expect(canvas).toBe(preview.element);
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1800);
    expect(preview.attributes()).toMatchObject({
      width: '1080',
      height: '1800',
    });
    expect(input).toEqual({
      title: '测试漫画',
      author: '作者A / 作者B',
      albumId: '404884',
      cover: { source: bitmap, width: 1200, height: 900 },
    });
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expect(mocks.drawShareCard.mock.invocationCallOrder[0]).toBeLessThan(
      bitmap.close.mock.invocationCallOrder[0]!,
    );
    expect(wrapper.text()).not.toContain('正在生成卡片…');
    expect(preview.isVisible()).toBe(true);
    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
    expect(buttonByText(wrapper, '分享')).toBeUndefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it.each([
    [
      'non-ok response',
      imageResponse(new Blob(['x']), 'image/jpeg', false),
    ],
    [
      'non-image content type',
      imageResponse(new Blob(['x']), 'text/html', true),
    ],
  ])('draws without cover for %s', async (_label, response) => {
    fetchMock.mockResolvedValue(response);

    const wrapper = mountModal();
    await settle();

    expect(response.blob).not.toHaveBeenCalled();
    expect(createImageBitmapMock).not.toHaveBeenCalled();
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    const input = mocks.drawShareCard.mock.calls[0]![1] as { cover: unknown };
    expect(input.cover).toBeNull();
    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('draws without cover when fetching the cover fails', async () => {
    fetchMock.mockRejectedValue(new Error('network failed'));

    mountModal();
    await settle();

    expect(createImageBitmapMock).not.toHaveBeenCalled();
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    expect((mocks.drawShareCard.mock.calls[0]![1] as { cover: unknown }).cover).toBeNull();
  });

  it('times out the cover request after 10 seconds and still draws without cover', async () => {
    vi.useFakeTimers();
    fetchMock.mockReturnValue(new Promise(() => {}));
    const wrapper = mountModal();

    expect(wrapper.text()).toContain('正在生成卡片…');
    await vi.advanceTimersByTimeAsync(9_999);
    await flushMicrotasks();
    expect(mocks.drawShareCard).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    await flushMicrotasks();

    const signal = fetchMock.mock.calls[0]![1]!.signal as AbortSignal;
    expect(signal.aborted).toBe(true);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    expect((mocks.drawShareCard.mock.calls[0]![1] as { cover: unknown }).cover).toBeNull();
    expect(wrapper.text()).not.toContain('正在生成卡片…');
    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
  });

  it('falls back to an object URL image when createImageBitmap rejects', async () => {
    const blob = new Blob(['cover'], { type: 'image/jpeg' });
    fetchMock.mockResolvedValue(imageResponse(blob));
    createImageBitmapMock.mockRejectedValue(new Error('bitmap unavailable'));
    const { instances } = stubImageLoader('load', 600, 900);

    mountModal();
    await settle();

    expect(instances).toHaveLength(1);
    const image = instances[0]!;
    expect(image.crossOrigin).toBe('anonymous');
    expect(image.src).toBe('blob:cover-url');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    const input = mocks.drawShareCard.mock.calls[0]![1] as { cover: unknown };
    expect(input.cover).toEqual({
      source: image,
      width: 600,
      height: 900,
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:cover-url');
    expect(mocks.drawShareCard.mock.invocationCallOrder[0]).toBeLessThan(
      revokeObjectURL.mock.invocationCallOrder[0]!,
    );
  });

  it('draws without cover when bitmap and image decoding both fail', async () => {
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockRejectedValue(new Error('bitmap failed'));
    const { instances } = stubImageLoader('error');

    const wrapper = mountModal();
    await settle();

    expect(instances).toHaveLength(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:cover-url');
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    expect((mocks.drawShareCard.mock.calls[0]![1] as { cover: unknown }).cover).toBeNull();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('shows an error when drawing fails and retries with a fresh generation', async () => {
    fetchMock.mockImplementation(async () => imageResponse(new Blob(['cover'])));
    const bitmaps = [
      createBitmap(),
      createBitmap(),
    ];
    createImageBitmapMock
      .mockResolvedValueOnce(bitmaps[0])
      .mockResolvedValueOnce(bitmaps[1]);
    mocks.drawShareCard.mockImplementationOnce(() => {
      throw new Error('draw failed');
    });

    const wrapper = mountModal();
    await settle();

    expect(wrapper.text()).toContain('卡片生成失败');
    expect(wrapper.find('canvas').exists()).toBe(false);
    expect(buttonByText(wrapper, '下载 PNG')).toBeUndefined();
    expect(bitmaps[0]!.close).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await buttonByText(wrapper, '重试')!.trigger('click');
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).not.toContain('卡片生成失败');
    expect(wrapper.find('canvas').isVisible()).toBe(true);
    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
    expect(bitmaps[1]!.close).toHaveBeenCalledTimes(1);
  });

  it('aborts pending work on close and regenerates on reopen without stale results', async () => {
    const first = deferred<unknown>();
    const secondBlob = new Blob(['second'], { type: 'image/jpeg' });
    const secondBitmap = createBitmap(300, 450);
    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(imageResponse(secondBlob));
    createImageBitmapMock.mockResolvedValueOnce(secondBitmap);

    const wrapper = mountModal();
    await nextTick();
    const firstSignal = fetchMock.mock.calls[0]![1]!.signal as AbortSignal;
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ show: false });
    expect(firstSignal.aborted).toBe(true);
    expect(wrapper.find('.share-card-modal').exists()).toBe(false);

    await wrapper.setProps({ show: true });
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(createImageBitmapMock).toHaveBeenCalledTimes(1);
    expect(createImageBitmapMock).toHaveBeenCalledWith(secondBlob);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
    const input = mocks.drawShareCard.mock.calls[0]![1] as {
      cover: { source: unknown };
    };
    expect(input.cover.source).toBe(secondBitmap);
    expect(secondBitmap.close).toHaveBeenCalledTimes(1);

    first.resolve(imageResponse(new Blob(['first'])));
    await settle();
    expect(createImageBitmapMock).toHaveBeenCalledTimes(1);
    expect(mocks.drawShareCard).toHaveBeenCalledTimes(1);
  });

  it('aborts pending work when unmounted', async () => {
    const pending = deferred<unknown>();
    fetchMock.mockReturnValueOnce(pending.promise);

    const wrapper = mountModal();
    await nextTick();
    const signal = fetchMock.mock.calls[0]![1]!.signal as AbortSignal;

    wrapper.unmount();
    expect(signal.aborted).toBe(true);

    pending.resolve(imageResponse(new Blob(['late'])));
    await settle();
    expect(createImageBitmapMock).not.toHaveBeenCalled();
    expect(mocks.drawShareCard).not.toHaveBeenCalled();
  });

  it('downloads the png with the album filename and shows export errors on failure', async () => {
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());
    const wrapper = mountModal();
    await settle();
    const canvas = wrapper.get('canvas').element as HTMLCanvasElement;
    const png = new Blob(['png'], { type: 'image/png' });
    const toBlob = vi.fn((callback: BlobCallback, _type?: string) => callback(png));
    Object.defineProperty(canvas, 'toBlob', {
      value: toBlob,
      configurable: true,
      writable: true,
    });

    await buttonByText(wrapper, '下载 PNG')!.trigger('click');
    await flushPromises();
    await nextTick();

    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
    expect(createObjectURL).toHaveBeenCalledWith(png);
    expect(clickedDownloads).toEqual([
      { download: 'JM404884-share.png', href: 'blob:cover-url' },
    ]);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:cover-url');
    expect(wrapper.find('.share-card-modal').exists()).toBe(true);
    expect(wrapper.emitted('update:show')).toBeUndefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);

    toBlob.mockImplementation((callback: BlobCallback) => callback(null));
    await buttonByText(wrapper, '下载 PNG')!.trigger('click');
    await flushPromises();
    await nextTick();

    expect(wrapper.get('[role="alert"]').text()).toBe('导出失败，请重试');
    expect(clickedDownloads).toHaveLength(1);
    expect(wrapper.find('.share-card-modal').exists()).toBe(true);
    expect(wrapper.emitted('update:show')).toBeUndefined();

    await wrapper.setProps({ show: false });
    await wrapper.setProps({ show: true });
    await settle();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.find('canvas').isVisible()).toBe(true);
  });

  it('shares the png when supported and handles shared, aborted and failed results', async () => {
    const share = vi.fn(async (_data: ShareData) => {});
    const canShare = vi.fn((_data: ShareData) => true);
    stubNavigator({ share, canShare });
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());

    const wrapper = mountModal();
    await settle();

    expect(canShare).toHaveBeenCalledTimes(1);
    const canShareFile = canShare.mock.calls[0]![0].files![0]!;
    expect(canShareFile.name).toBe('JM404884-share.png');
    expect(canShareFile.type).toBe('image/png');

    const canvas = wrapper.get('canvas').element as HTMLCanvasElement;
    const png = new Blob(['png'], { type: 'image/png' });
    const toBlob = vi.fn((callback: BlobCallback, _type?: string) => callback(png));
    Object.defineProperty(canvas, 'toBlob', {
      value: toBlob,
      configurable: true,
      writable: true,
    });
    const shareButton = buttonByText(wrapper, '分享')!;
    expect(shareButton).toBeDefined();

    await shareButton.trigger('click');
    await flushPromises();
    await nextTick();

    expect(share).toHaveBeenCalledTimes(1);
    const payload = share.mock.calls[0]![0];
    expect(payload.title).toBe('JM404884 分享卡片');
    const sharedFile = payload.files![0]!;
    expect(sharedFile.name).toBe('JM404884-share.png');
    expect(sharedFile.type).toBe('image/png');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);

    share.mockRejectedValueOnce(new Error('denied'));
    await shareButton.trigger('click');
    await flushPromises();
    await nextTick();
    expect(wrapper.get('[role="alert"]').text()).toBe('分享失败，可尝试下载 PNG');

    share.mockRejectedValueOnce(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    await shareButton.trigger('click');
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it.each([
    ['share and canShare are missing', {}],
    [
      'share is missing',
      {
        canShare: vi.fn(() => true),
      },
    ],
    [
      'canShare is missing',
      {
        share: vi.fn(),
      },
    ],
    [
      'canShare returns false',
      {
        share: vi.fn(),
        canShare: vi.fn(() => false),
      },
    ],
    [
      'canShare throws',
      {
        share: vi.fn(),
        canShare: vi.fn(() => {
          throw new Error('unsupported');
        }),
      },
    ],
  ])('hides the share button when %s', async (_label, options) => {
    stubNavigator(options);
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());

    const wrapper = mountModal();
    await settle();

    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
    expect(buttonByText(wrapper, '分享')).toBeUndefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('hides the share button when the File API is unavailable', async () => {
    stubNavigator({
      share: vi.fn(),
      canShare: vi.fn(() => true),
    });
    vi.stubGlobal('File', undefined);
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());

    const wrapper = mountModal();
    await settle();

    expect(buttonByText(wrapper, '下载 PNG')).toBeDefined();
    expect(buttonByText(wrapper, '分享')).toBeUndefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('configures NModal for mask/escape close and focus trapping, and closes from the close button', async () => {
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());
    const wrapper = mountModal();
    await settle();

    const modal = wrapper.findComponent({ name: 'NModal' });
    expect(modal.props()).toMatchObject({
      show: true,
      maskClosable: true,
      closeOnEsc: true,
      autoFocus: true,
      trapFocus: true,
    });
    expect(wrapper.get('h2').text()).toBe('生成分享卡片');

    await wrapper.get('button[aria-label="关闭"]').trigger('click');
    expect(wrapper.emitted('update:show')).toEqual([
      [false],
    ]);
  });

  it('forwards modal update:show events from mask or escape', async () => {
    fetchMock.mockResolvedValue(imageResponse(new Blob(['cover'])));
    createImageBitmapMock.mockImplementation(async () => createBitmap());
    const wrapper = mountModal();
    await settle();

    wrapper.findComponent({ name: 'NModal' }).vm.$emit('update:show', false);
    await nextTick();

    expect(wrapper.emitted('update:show')).toEqual([
      [false],
    ]);
  });
});
