import { Window } from "happy-dom";
import React, { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";

let domInstalled = false;

export function ensureDom() {
  if (domInstalled) return;
  const win = new Window();
  const g = globalThis as Record<string, unknown>;
  g.window = win;
  g.document = win.document;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  domInstalled = true;
}

export async function renderHook<TProps, TResult>(
  callback: (props: TProps) => TResult,
  options?: { initialProps?: TProps; strictMode?: boolean },
) {
  ensureDom();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  const result = { current: undefined as unknown as TResult };
  let currentProps = options?.initialProps as TProps;

  function TestComponent({ hookProps }: { hookProps: TProps }) {
    result.current = callback(hookProps);
    return null;
  }

  function renderTree(props: TProps) {
    const element = React.createElement(TestComponent, { hookProps: props });
    return options?.strictMode ? React.createElement(StrictMode, null, element) : element;
  }

  await act(async () => {
    root.render(renderTree(currentProps));
  });

  return {
    result,
    async rerender(nextProps?: TProps) {
      if (arguments.length > 0) {
        currentProps = nextProps as TProps;
      }
      await act(async () => {
        root.render(renderTree(currentProps));
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

export async function renderElement(element: React.ReactElement, strictMode = false) {
  ensureDom();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  await act(async () => {
    root.render(strictMode ? React.createElement(StrictMode, null, element) : element);
  });

  return {
    async rerender(nextElement: React.ReactElement) {
      await act(async () => {
        root.render(strictMode ? React.createElement(StrictMode, null, nextElement) : nextElement);
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}
