export const captureQueuePositions = nodes => new Map(
    nodes.filter(node => node?.dataset.reorderKey).map(node => [node.dataset.reorderKey, node.getBoundingClientRect().top])
);

export const freezeQueueRows = nodes => {
    nodes.forEach(node => {
        if (!node) return;
        node.style.transition = 'none';
        node.style.transform = '';
    });
};

export const animateQueueRowsToNewPositions = (nodes, previousPositions) => {
    nodes.forEach(node => {
        if (!node) return;
        const previousTop = previousPositions.get(node.dataset.reorderKey);
        const offset = previousTop === undefined ? 0 : previousTop - node.getBoundingClientRect().top;
        node.style.transition = 'none';
        node.style.transform = offset ? `translate3d(0, ${offset}px, 0)` : '';
    });

    // Commit the inverse transforms before restoring the transition. The next
    // frame then animates each row from its visible drag position to its slot.
    void nodes.find(Boolean)?.offsetHeight;
    requestAnimationFrame(() => {
        nodes.forEach(node => {
            if (!node) return;
            node.style.transition = '';
            node.style.transform = '';
        });
    });
};

export const findScrollableAncestor = node => {
    let ancestor = node?.parentElement;
    while (ancestor) {
        const { overflowY } = window.getComputedStyle(ancestor);
        if (/(auto|scroll|overlay)/.test(overflowY) && ancestor.scrollHeight > ancestor.clientHeight) {
            return ancestor;
        }
        ancestor = ancestor.parentElement;
    }
    return document.scrollingElement;
};
