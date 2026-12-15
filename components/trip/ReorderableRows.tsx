'use client';

import { useRef, useState, type ReactNode } from 'react';

interface ReorderableRowsProps {
  /** Cantidad de filas. */
  count: number;
  /** Si hay mas de una fila para ordenar; sin esto no se muestran manijas. */
  enabled: boolean;
  /** Nombre de la fila para lectores de pantalla, por ejemplo "Parada 1". */
  labelOf: (index: number) => string;
  /** Al soltar en otra posicion (tambien con las flechas del teclado). */
  onMove: (from: number, to: number) => void;
  /** La fila, con la manija ya armada para ubicarla donde vaya (`null` si no se puede ordenar). */
  renderRow: (index: number, handle: ReactNode) => ReactNode;
}

interface DragState {
  from: number;
  over: number;
  dy: number;
  /** Donde empezo el arrastre y la altura de cada fila en ese momento. */
  startY: number;
  heights: number[];
}

/**
 * Filas que se reordenan arrastrando su manija, con el dedo o el mouse. Mientras
 * se arrastra solo se corren las filas en pantalla; el orden se aplica al soltar,
 * asi se recotiza una sola vez.
 */
export function ReorderableRows({ count, enabled, labelOf, onMove, renderRow }: ReorderableRowsProps) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);

  function begin(index: number, event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const heights = Array.from({ length: count }, (_, i) => rowRefs.current[i]?.offsetHeight ?? 0);
    setDrag({ from: index, over: index, dy: 0, startY: event.clientY, heights });
  }

  function move(event: React.PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    const { heights } = drag;
    const dy = event.clientY - drag.startY;
    // Centro de la fila arrastrada, medido sobre las posiciones originales.
    const tops = heights.map((_, i) => heights.slice(0, i).reduce((sum, h) => sum + h, 0));
    const center = (tops[drag.from] ?? 0) + (heights[drag.from] ?? 0) / 2 + dy;
    let over = drag.from;
    for (let i = 0; i < count; i++) {
      if (center >= (tops[i] ?? 0) && center < (tops[i] ?? 0) + (heights[i] ?? 0)) over = i;
    }
    if (center < 0) over = 0;
    if (center >= tops[count - 1]! + heights[count - 1]!) over = count - 1;
    setDrag({ ...drag, over, dy });
  }

  function end() {
    if (drag && drag.over !== drag.from) onMove(drag.from, drag.over);
    setDrag(null);
  }

  function shiftOf(index: number): number {
    if (!drag || index === drag.from) return 0;
    const height = drag.heights[drag.from] ?? 0;
    if (drag.from < drag.over && index > drag.from && index <= drag.over) return -height;
    if (drag.from > drag.over && index >= drag.over && index < drag.from) return height;
    return 0;
  }

  return (
    <>
      {Array.from({ length: count }, (_, index) => {
        const active = drag?.from === index;
        const handle = enabled ? (
          <button
            type="button"
            aria-label={`Mover ${labelOf(index).toLowerCase()}. Arrastrá o usá las flechas.`}
            onPointerDown={(event) => begin(index, event)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp' && index > 0) {
                event.preventDefault();
                onMove(index, index - 1);
              }
              if (event.key === 'ArrowDown' && index < count - 1) {
                event.preventDefault();
                onMove(index, index + 1);
              }
            }}
            className="-ml-2 flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-ash active:cursor-grabbing"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="9" cy="6" r="1.6" />
              <circle cx="15" cy="6" r="1.6" />
              <circle cx="9" cy="12" r="1.6" />
              <circle cx="15" cy="12" r="1.6" />
              <circle cx="9" cy="18" r="1.6" />
              <circle cx="15" cy="18" r="1.6" />
            </svg>
          </button>
        ) : null;

        return (
          <div
            key={index}
            ref={(element) => {
              rowRefs.current[index] = element;
            }}
            style={{ transform: `translateY(${active ? drag.dy : shiftOf(index)}px)` }}
            className={
              active
                ? 'relative z-10 rounded-2xl bg-field shadow-[0_8px_24px_rgba(0,0,0,0.5)]'
                : drag
                  ? 'relative transition-transform duration-150'
                  : 'relative'
            }
          >
            {renderRow(index, handle)}
          </div>
        );
      })}
    </>
  );
}
