import { describe, expect, it } from 'vitest';

import { vehicleImageUrl } from './vehicle-image';

describe('vehicleImageUrl', () => {
  it('toma imageUrl (camelCase, como lo manda el backend)', () => {
    expect(vehicleImageUrl({ imageUrl: 'https://cdn.example.com/a.png' })).toBe('https://cdn.example.com/a.png');
  });

  it('acepta image_url por compatibilidad', () => {
    expect(vehicleImageUrl({ image_url: 'https://cdn.example.com/b.png' })).toBe('https://cdn.example.com/b.png');
  });

  it('prefiere imageUrl si vienen las dos', () => {
    expect(vehicleImageUrl({ imageUrl: 'https://a/1.png', image_url: 'https://b/2.png' })).toBe('https://a/1.png');
  });

  it.each([
    ['null', { imageUrl: null }],
    ['ausente', {}],
    ['vacia', { imageUrl: '   ' }],
    ['sin http(s)', { imageUrl: 'javascript:alert(1)' }],
    ['ftp', { imageUrl: 'ftp://x/y.png' }],
  ])('devuelve null si la URL es %s', (_name, dto) => {
    expect(vehicleImageUrl(dto)).toBeNull();
  });
});
