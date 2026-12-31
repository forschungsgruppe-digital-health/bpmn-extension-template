// Space between the palette, the diagram and the edges of the canvas, in pixels.
const MARGIN = 20;

/**
 * Shows the whole diagram beside the palette.
 *
 * `fit-viewport` moves a diagram that does not fit at its own position to the
 * left edge of the canvas, under the palette: bpmn-js does not know that the
 * palette lies over the canvas. A diagram that is already clear of the palette
 * keeps its position.
 */
export function showDiagram(canvas) {
  canvas.zoom('fit-viewport');
  const container = canvas.getContainer();
  const palette = container.querySelector('.djs-palette');
  if (!palette) return;

  const { x, scale, inner, outer } = canvas.viewbox();
  const left =
    palette.getBoundingClientRect().right - container.getBoundingClientRect().left + MARGIN;
  if ((inner.x - x) * scale >= left) return;

  const zoom = Math.min(
    1,
    (outer.width - left - MARGIN) / inner.width,
    (outer.height - 2 * MARGIN) / inner.height
  );
  // An empty diagram, or a canvas without room beside the palette.
  if (!(zoom > 0)) return;
  canvas.viewbox({
    x: inner.x - left / zoom,
    y: inner.y - MARGIN / zoom,
    width: outer.width / zoom,
    height: outer.height / zoom
  });
}
