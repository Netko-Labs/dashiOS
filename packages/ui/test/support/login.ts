/** A login screen with nothing chosen but what a test says, and ways to read the tree it sends. */

import type { LoginScreenProps } from "../../src/sign-in/index.ts";

const noop = (): void => {};

export const PEOPLE = [
  { key: "alexk", name: "Alex Kim" },
  { key: "sam", name: "Sam Park" },
];

export function loginProps(changes: Partial<LoginScreenProps> = {}): LoginScreenProps {
  return {
    step: "sign-in",
    day: "Tuesday, December 1",
    time: "9:41",
    display: false,
    cards: [],
    people: PEOPLE,
    chosen: "alexk",
    onChoose: noop,
    value: "",
    onChangeText: noop,
    onSubmit: noop,
    hint: "",
    onWake: noop,
    onBack: noop,
    onKey: noop,
    // The row and the steps are there at once: what moves has its own tests.
    still: true,
    ...changes,
  };
}

export interface SentNode {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[];
}

export const isNode = (child: unknown): child is SentNode => typeof child === "object" && child !== null && "props" in child;

/** The keyboard's stops in a sent tree, in Tab's order: fields and focusable views. */
export function stops(tree: SentNode, out: SentNode[] = []): SentNode[] {
  if (tree.type === "input" || tree.props.focusable === true) out.push(tree);
  for (const child of tree.children ?? []) if (isNode(child)) stops(child, out);
  return out;
}

/** The node with this id in a sent tree. */
export function nodeOf(tree: SentNode, id: string | undefined): SentNode | undefined {
  if (id !== undefined && tree.props.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = isNode(child) ? nodeOf(child, id) : undefined;
    if (found) return found;
  }
  return undefined;
}
