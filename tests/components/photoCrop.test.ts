/** The crop frame in the chat's «Beskjær bilde(r)»: corners and the whole frame stay inside the photo. */
import { dragRect } from '@/components/PhotoCropEditor';

const FULL = { x: 0, y: 0, w: 300, h: 200 };

test('dragging the top-left corner in makes the frame smaller from that corner', () => {
  expect(dragRect(FULL, 'tl', 50, 20, 300, 200)).toEqual({ x: 50, y: 20, w: 250, h: 180 });
});

test('a corner can not be dragged outside the photo', () => {
  expect(dragRect(FULL, 'br', 80, 80, 300, 200)).toEqual(FULL);
});

test('the frame never gets smaller than the minimum, so it can always be grabbed again', () => {
  const r = dragRect(FULL, 'br', -1000, -1000, 300, 200);
  expect(r.w).toBe(60);
  expect(r.h).toBe(60);
});

test('moving the whole frame keeps its size and stops at the edges', () => {
  const small = { x: 100, y: 50, w: 100, h: 100 };
  expect(dragRect(small, 'move', 500, -500, 300, 200)).toEqual({ x: 200, y: 0, w: 100, h: 100 });
});
