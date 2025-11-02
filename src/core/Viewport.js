/**
 * Viewport helper for clone project
 * Keeps logical resolution stable while scaling the canvas for display.
 */
class Viewport {
    static setup(canvas, ctx, logicalWidth = 800, logicalHeight = 600, container = null) {
        Viewport.canvas = canvas;
        Viewport.ctx = ctx;
        Viewport.logicalWidth = logicalWidth;
        Viewport.logicalHeight = logicalHeight;
        Viewport.container = container || canvas.parentElement || document.body;

        Viewport._applySize();
        window.addEventListener('resize', () => Viewport._applySize());
    }

    static _applySize() {
        if (!Viewport.canvas || !Viewport.ctx) return;

        const containerWidth = Viewport.container.clientWidth || window.innerWidth;
        const containerHeight = Viewport.container.clientHeight || window.innerHeight;

        const scale = Math.min(
            containerWidth / Viewport.logicalWidth,
            containerHeight / Viewport.logicalHeight
        );

        const displayWidth = Math.max(1, Math.floor(Viewport.logicalWidth * scale));
        const displayHeight = Math.max(1, Math.floor(Viewport.logicalHeight * scale));

        Viewport.canvas.style.width = displayWidth + 'px';
        Viewport.canvas.style.height = displayHeight + 'px';

        const dpr = window.devicePixelRatio || 1;
        Viewport.dpr = dpr;

        Viewport.canvas.width = Math.round(Viewport.logicalWidth * dpr);
        Viewport.canvas.height = Math.round(Viewport.logicalHeight * dpr);

        Viewport.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (typeof Viewport.ctx.imageSmoothingEnabled !== 'undefined') {
            Viewport.ctx.imageSmoothingEnabled = false;
        }

        Viewport._displayWidth = displayWidth;
        Viewport._displayHeight = displayHeight;
        Viewport._scale = scale;
    }

    static clientToLogical(clientX, clientY) {
        if (!Viewport.canvas) return { x: clientX, y: clientY };
        const rect = Viewport.canvas.getBoundingClientRect();
        const x = (clientX - rect.left) * (Viewport.logicalWidth / rect.width);
        const y = (clientY - rect.top) * (Viewport.logicalHeight / rect.height);
        return { x: x, y: y };
    }

    static getLogicalWidth() { return Viewport.logicalWidth; }
    static getLogicalHeight() { return Viewport.logicalHeight; }
    static getScale() { return Viewport._scale || 1; }
}
