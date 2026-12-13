// Resultados deducidos de la clasificación oficial.
// A veces la RFFM suma un partido a la clasificación antes de poner su marcador en el calendario.
// Se compara la clasificación actual con una "base" (la última que cuadraba del todo con los
// marcadores del calendario). Si un equipo ha sumado exactamente un partido y solo tiene un
// partido pendiente posible, su marcador sale de la diferencia. Si hay cualquier duda, no se deduce.
// Se recalcula siempre desde la base, así que si la RFFM corrige un resultado, se corrige aquí también.
// Formato de jornadas: [[j, fecha, [[local, visitante, [gl, gv] | null, acta], ...], descansa], ...]
const clave = (j, m) => j + "|" + m[0] + "|" + m[1];
const pts = (a, b) => (a > b ? 3 : a === b ? 1 : 0);

export function deducir({ base, ahora, jAhora, retirados = [], hoy, previos = {} }) {
  const RET = new Set(retirados);
  const marcadores = {};
  for (const [j, , ms] of jAhora) for (const m of ms) if (m[2]) marcadores[clave(j, m)] = m[2];
  const nuevaBase = { clasif: ahora, marcadores };
  if (!Array.isArray(ahora)) return { deducidos: {}, base: base || null };
  if (!base || !Array.isArray(base.clasif)) return { deducidos: {}, base: nuevaBase };

  // Cambio de cada equipo en la clasificación desde la base
  const B = Object.fromEntries(base.clasif.map((r) => [r.t, r]));
  const res = {};
  for (const r of ahora) {
    const b = B[r.t];
    if (!b) return { deducidos: {}, base: nuevaBase }; // cambia la lista de equipos: se empieza de cero
    res[r.t] = { pts: r.pts - b.pts, pj: r.pj - b.pj, gf: r.gf - b.gf, gc: r.gc - b.gc };
  }
  // Se descuentan los marcadores que el calendario ha publicado desde la base
  const resta = (t, gf, gc) => { const d = res[t]; if (!d) return; d.pj--; d.gf -= gf; d.gc -= gc; d.pts -= pts(gf, gc); };
  for (const [j, , ms] of jAhora) for (const m of ms) {
    if (!m[2] || base.marcadores?.[clave(j, m)] || RET.has(m[0]) || RET.has(m[1])) continue;
    resta(m[0], m[2][0], m[2][1]); resta(m[1], m[2][1], m[2][0]);
  }
  // Todo cuadra: la clasificación actual pasa a ser la nueva base
  if (Object.values(res).every((d) => !d.pj && !d.pts && !d.gf && !d.gc)) return { deducidos: {}, base: nuevaBase };

  // Partidos ya jugados que siguen sin marcador
  const pend = [];
  for (const [j, f, ms] of jAhora) {
    if (!f || f > hoy) continue;
    for (const m of ms) if (!m[2] && !RET.has(m[0]) && !RET.has(m[1]) && res[m[0]] && res[m[1]]) pend.push({ k: clave(j, m), h: m[0], a: m[1] });
  }
  const nPend = (t) => pend.filter((p) => p.h === t || p.a === t).length;
  // Si la diferencia no tiene explicación posible, la base no vale: se empieza de nuevo desde ahora
  // (manteniendo los deducidos anteriores que sigan sin marcador)
  if (Object.entries(res).some(([t, d]) => d.pj < 0 || d.pj > nPend(t) || (!d.pj && (d.pts || d.gf || d.gc) && !nPend(t)))) {
    const siguen = {};
    for (const p of pend) if (previos[p.k]) siguen[p.k] = previos[p.k];
    return { deducidos: siguen, base: nuevaBase };
  }
  const deducidos = {};
  for (const p of pend) {
    const H = res[p.h], V = res[p.a];
    if (H.pj !== 1 || V.pj !== 1 || nPend(p.h) !== 1 || nPend(p.a) !== 1) continue;
    const gl = H.gf, gv = H.gc;
    if (gl < 0 || gv < 0 || V.gf !== gv || V.gc !== gl || H.pts !== pts(gl, gv) || V.pts !== pts(gv, gl)) continue;
    deducidos[p.k] = [gl, gv];
  }
  return { deducidos, base };
}
