import { describe, expect, it } from 'vitest';

import { formatElapsed, searchProgress, searchStageText, SEARCH_TIMEOUT_SECONDS } from '@/lib/searching/search-progress';

describe('buscando chofer', () => {
  it('el mensaje cambia a medida que pasa el tiempo', () => {
    expect(searchStageText(0)).toBe('Avisando a los choferes más cercanos…');
    expect(searchStageText(25)).toBe('Esperando que un chofer acepte tu viaje…');
    expect(searchStageText(90)).toBe('Ampliando la búsqueda a más choferes…');
    expect(searchStageText(400)).toMatch(/^Seguimos buscando/);
  });

  it('el progreso llega a 1 en el corte del backend (10 min) y no lo pasa', () => {
    expect(SEARCH_TIMEOUT_SECONDS).toBe(600);
    expect(searchProgress(0)).toBe(0);
    expect(searchProgress(300)).toBe(0.5);
    expect(searchProgress(900)).toBe(1);
    expect(searchProgress(-5)).toBe(0);
  });

  it('muestra el tiempo como minutos y segundos', () => {
    expect(formatElapsed(7)).toBe('0:07');
    expect(formatElapsed(155)).toBe('2:35');
    expect(formatElapsed(600)).toBe('10:00');
    expect(formatElapsed(-3)).toBe('0:00');
  });
});
