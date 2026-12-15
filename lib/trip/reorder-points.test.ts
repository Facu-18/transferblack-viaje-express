import { describe, expect, it } from 'vitest';

import { moveItem, reorderPoints } from '@/lib/trip/reorder-points';

const place = (name: string) => ({ placeId: name, address: name, lat: 0, lng: 0 });

describe('reordenar el recorrido', () => {
  it('mueve un elemento a otra posicion sin tocar la lista original', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('una posicion fuera de la lista no cambia nada', () => {
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });

  it('intercambia dos paradas y deja el destino', () => {
    const result = reorderPoints([place('P1'), place('P2')], place('D'), 0, 1);
    expect(result.stops.map((p) => p.address)).toEqual(['P2', 'P1']);
    expect(result.destination.address).toBe('D');
  });

  it('una parada llevada al final pasa a ser el destino, y el destino pasa a ser parada', () => {
    const result = reorderPoints([place('P1')], place('D'), 0, 1);
    expect(result.stops.map((p) => p.address)).toEqual(['D']);
    expect(result.destination.address).toBe('P1');
  });
});
