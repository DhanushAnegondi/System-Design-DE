// Records the id of every <Cite id="..."> of an MDX file on file.data.cites, in document order.
// A Cite without a literal id cannot be checked against the cards, so it fails the compile.

/** @param {any} node */
const isCite = (node) => (node.type === "mdxJsxTextElement" || node.type === "mdxJsxFlowElement") && node.name === "Cite";

/** @param {any} node @param {string[]} ids */
function visit(node, ids) {
  if (isCite(node)) {
    const id = node.attributes.find((/** @type {any} */ a) => a.name === "id")?.value;
    if (typeof id !== "string" || !id.trim()) {
      throw new Error(`<Cite> needs a literal id (line ${node.position?.start.line ?? "unknown"})`);
    }
    ids.push(id);
  }
  node.children?.forEach((/** @type {any} */ child) => visit(child, ids));
}

export default function remarkCollectCites() {
  return (/** @type {any} */ tree, /** @type {any} */ file) => {
    /** @type {string[]} */
    const ids = [];
    visit(tree, ids);
    file.data.cites = ids;
  };
}
