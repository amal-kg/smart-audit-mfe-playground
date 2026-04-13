declare module 'quill' {
  export interface QuillOptions {
    theme?: string;
    modules?: Record<string, unknown>;
    placeholder?: string;
  }

  export default class Quill {
    constructor(container: HTMLElement, options?: QuillOptions);
    root: HTMLElement;
    on(event: string, handler: (...args: unknown[]) => void): void;
    focus(): void;
    clipboard: {
      dangerouslyPasteHTML(html: string): void;
    };
  }
}
