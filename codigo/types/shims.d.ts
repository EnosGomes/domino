// Declarações enxutas de React, só com o que o projeto usa. Assim o
// "npm run typecheck" funciona sem instalar pacotes de tipos.
declare module "react" {
  export type ReactNode = any;
  export interface Ref<T> { current: T }
  type Set<T> = (v: T | ((prev: T) => T)) => void;
  export function useState<T>(init: T | (() => T)): [T, Set<T>];
  export function useState<T>(): [T | undefined, Set<T | undefined>];
  export function useEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useLayoutEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(init: T): Ref<T>;
  export function useMemo<T>(fn: () => T, deps: readonly unknown[]): T;
  export function useCallback<T>(fn: T, deps: readonly unknown[]): T;
  export function useSyncExternalStore<T>(subscribe: (fn: () => void) => () => void, get: () => T): T;
  export function memo<T>(component: T): T;
}
declare module "react-dom/client" {
  export function createRoot(el: Element): { render(node: any): void };
}
declare module "react/jsx-runtime" {
  export namespace JSX {
    type Element = any;
    interface IntrinsicElements { [tag: string]: any }
    interface IntrinsicAttributes { key?: any }
    interface ElementChildrenAttribute { children: {} }
  }
  export const jsx: any, jsxs: any, Fragment: any;
}
declare const __PREVIEW__: boolean;
