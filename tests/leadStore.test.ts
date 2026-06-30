/**
 * Tests del almacén localStorage.
 * Jest usa jsdom que incluye localStorage, así que no hay mock manual.
 */
import {
  saveLead,
  getLeads,
  getLeadById,
  updateLead,
  deleteLead,
  getLeadsByPriority,
  getStats,
  exportCSV,
  exportJSON,
  clearAll,
  storageBytes,
  LeadDraft,
} from '../src/storage/leadStore';

// ─── Fixture ──────────────────────────────────────────────────────────────────

const draft: LeadDraft = {
  nombre:          'Ana García',
  telefono:        '55 1234 5678',
  canalPreferido:  'whatsapp',
  zona:            'Polanco',
  presupuesto:     4_500_000,
  tipoInmueble:    'casa',
  horizonteMeses:  2,
  tieneFondos:     true,
  score:           90,
  label:           'CALIFICADO',
  prioridad:       'ALTA',
  notas:           '',
};

// Limpiar localStorage antes de cada test
beforeEach(() => clearAll());

// ─── saveLead / getLeads ───────────────────────────────────────────────────────

describe('saveLead', () => {
  test('guarda un lead y devuelve un ID', () => {
    const id = saveLead(draft);
    expect(typeof id).toBe('string');
    expect(id).toMatch(/^lead_/);
  });

  test('el lead se puede recuperar con getLeads()', () => {
    const id = saveLead(draft);
    const leads = getLeads();
    expect(leads).toHaveLength(1);
    expect(leads[0].id).toBe(id);
    expect(leads[0].nombre).toBe('Ana García');
    expect(leads[0].presupuesto).toBe(4_500_000);
  });

  test('asigna creadoEn como ISO string', () => {
    saveLead(draft);
    const lead = getLeads()[0];
    expect(() => new Date(lead.creadoEn)).not.toThrow();
    expect(new Date(lead.creadoEn).getTime()).toBeLessThanOrEqual(Date.now());
  });

  test('sincronizado es false al crear', () => {
    saveLead(draft);
    expect(getLeads()[0].sincronizado).toBe(false);
  });

  test('múltiples leads se acumulan', () => {
    saveLead(draft);
    saveLead({ ...draft, nombre: 'Carlos López' });
    expect(getLeads()).toHaveLength(2);
  });

  test('cada lead tiene ID único', () => {
    const id1 = saveLead(draft);
    const id2 = saveLead({ ...draft, nombre: 'Otro' });
    expect(id1).not.toBe(id2);
  });
});

// ─── getLeads (orden) ─────────────────────────────────────────────────────────

describe('getLeads — orden', () => {
  test('devuelve leads del más reciente al más antiguo', async () => {
    saveLead({ ...draft, nombre: 'Primero' });
    await new Promise(r => setTimeout(r, 5));
    saveLead({ ...draft, nombre: 'Segundo' });

    const leads = getLeads();
    expect(leads[0].nombre).toBe('Segundo');
    expect(leads[1].nombre).toBe('Primero');
  });
});

// ─── getLeadById ──────────────────────────────────────────────────────────────

describe('getLeadById', () => {
  test('devuelve el lead correcto por ID', () => {
    const id   = saveLead(draft);
    const lead = getLeadById(id);
    expect(lead).not.toBeNull();
    expect(lead?.id).toBe(id);
  });

  test('devuelve null si el ID no existe', () => {
    expect(getLeadById('lead_inexistente')).toBeNull();
  });
});

// ─── updateLead ───────────────────────────────────────────────────────────────

describe('updateLead', () => {
  test('actualiza campos parciales', () => {
    const id = saveLead(draft);
    updateLead(id, { notas: 'Llamar lunes' });
    expect(getLeadById(id)?.notas).toBe('Llamar lunes');
  });

  test('no cambia el ID aunque se intente', () => {
    const id = saveLead(draft);
    updateLead(id, { id: 'lead_hacked' } as any);
    expect(getLeadById(id)?.id).toBe(id);
  });

  test('retorna false si el ID no existe', () => {
    expect(updateLead('no_existe', { notas: 'x' })).toBe(false);
  });

  test('retorna true si el update fue exitoso', () => {
    const id = saveLead(draft);
    expect(updateLead(id, { sincronizado: true })).toBe(true);
  });
});

// ─── deleteLead ───────────────────────────────────────────────────────────────

describe('deleteLead', () => {
  test('elimina el lead', () => {
    const id = saveLead(draft);
    deleteLead(id);
    expect(getLeads()).toHaveLength(0);
  });

  test('retorna true si eliminó', () => {
    const id = saveLead(draft);
    expect(deleteLead(id)).toBe(true);
  });

  test('retorna false si el ID no existe', () => {
    expect(deleteLead('no_existe')).toBe(false);
  });

  test('no afecta otros leads', () => {
    const id1 = saveLead(draft);
    const id2 = saveLead({ ...draft, nombre: 'Otro' });
    deleteLead(id1);
    expect(getLeads()).toHaveLength(1);
    expect(getLeads()[0].id).toBe(id2);
  });
});

// ─── getLeadsByPriority ───────────────────────────────────────────────────────

describe('getLeadsByPriority', () => {
  test('filtra por prioridad ALTA', () => {
    saveLead(draft);
    saveLead({ ...draft, prioridad: 'BAJA', label: 'FRIO', score: 10 });
    const altos = getLeadsByPriority('ALTA');
    expect(altos).toHaveLength(1);
    expect(altos[0].prioridad).toBe('ALTA');
  });
});

// ─── getStats ─────────────────────────────────────────────────────────────────

describe('getStats', () => {
  test('contadores correctos con leads mixtos', () => {
    saveLead({ ...draft, label: 'CALIFICADO', prioridad: 'ALTA' });
    saveLead({ ...draft, label: 'TIBIO',      prioridad: 'MEDIA' });
    saveLead({ ...draft, label: 'FRIO',       prioridad: 'BAJA'  });

    const stats = getStats();
    expect(stats.total).toBe(3);
    expect(stats.calificados).toBe(1);
    expect(stats.tibios).toBe(1);
    expect(stats.frios).toBe(1);
  });

  test('presupuesto promedio calculado correctamente', () => {
    saveLead({ ...draft, presupuesto: 2_000_000 });
    saveLead({ ...draft, presupuesto: 4_000_000 });
    expect(getStats().presupuestoPromedio).toBe(3_000_000);
  });

  test('stats vacíos cuando no hay leads', () => {
    const stats = getStats();
    expect(stats.total).toBe(0);
    expect(stats.ultimoRegistro).toBeNull();
    expect(stats.presupuestoPromedio).toBe(0);
  });
});

// ─── Export ───────────────────────────────────────────────────────────────────

describe('exportCSV', () => {
  test('genera cabecera correcta', () => {
    saveLead(draft);
    const csv = exportCSV();
    expect(csv).toContain('Nombre');
    expect(csv).toContain('Presupuesto');
    expect(csv).toContain('Zona');
  });

  test('incluye datos del lead', () => {
    saveLead(draft);
    const csv = exportCSV();
    expect(csv).toContain('Ana García');
    expect(csv).toContain('Polanco');
    expect(csv).toContain('4500000');
  });
});

describe('exportJSON', () => {
  test('genera JSON válido', () => {
    saveLead(draft);
    const json = exportJSON();
    expect(() => JSON.parse(json)).not.toThrow();
    expect(JSON.parse(json)).toHaveLength(1);
  });
});

// ─── Robustez ─────────────────────────────────────────────────────────────────

describe('robustez de localStorage', () => {
  test('getLeads() retorna array vacío si localStorage está vacío', () => {
    expect(getLeads()).toEqual([]);
  });

  test('getLeads() no falla si localStorage contiene JSON corrupto', () => {
    localStorage.setItem('inmobiliaria_leads_v1', '{corrupto}');
    expect(() => getLeads()).not.toThrow();
    expect(getLeads()).toEqual([]);
  });

  test('storageBytes retorna 0 cuando está vacío', () => {
    expect(storageBytes()).toBe(0);
  });

  test('storageBytes aumenta al guardar leads', () => {
    saveLead(draft);
    expect(storageBytes()).toBeGreaterThan(0);
  });
});
