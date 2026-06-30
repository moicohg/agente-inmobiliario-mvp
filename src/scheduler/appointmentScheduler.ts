/**
 * Genera 3 horarios ficticios de visita a partir de hoy + offsets.
 * Los slots se formatean como texto natural en español.
 */
export function generateSlots(): string[] {
  const today = new Date();
  const offsets = [1, 2, 4];
  const times   = ['10:00', '14:30', '16:00'];

  return offsets.map((offset, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + offset);
    const dateStr = d.toLocaleDateString('es-MX', {
      weekday: 'long',
      day:     'numeric',
      month:   'long',
    });
    const capitalized = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    return `${capitalized} a las ${times[i]}hrs`;
  });
}

/**
 * Intenta identificar cuál de los 3 slots eligió el usuario.
 * Reconoce "primero/1/opción 1", "segundo/2/opción 2", "tercero/3/opción 3",
 * y también coincidencia parcial con el texto del slot.
 */
export function parseSlotSelection(text: string, slots: string[]): string | null {
  const t = text.toLowerCase();

  if (/primero|primera|opci[oó]n\s*1|\b1\b/.test(t)) return slots[0] ?? null;
  if (/segundo|segunda|opci[oó]n\s*2|\b2\b/.test(t)) return slots[1] ?? null;
  if (/tercero|tercera|opci[oó]n\s*3|\b3\b/.test(t)) return slots[2] ?? null;

  // Coincidencia por palabras clave del slot (día de la semana, hora, etc.)
  for (const slot of slots) {
    const words = slot.toLowerCase().split(/[\s,]+/);
    if (words.some(w => w.length > 4 && t.includes(w))) return slot;
  }

  return null;
}
