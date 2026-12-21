/* ÓRALE PADRE · admin · datos por día compartidos (Panel → Evolución, Marketing, Costes, Catering)
   Junta, por día y canal, lo facturado CON IVA y el nº de tickets/pedidos:
   - Local: TPV propio (tickets) + Last App (ventas importadas pagadas), vía analisis_diario.
   - Uber y Glovo: delivery_diario.
   OP.serieDiaria(ids, desde, hasta) → { 'AAAA-MM-DD': { local:{eur,n}, uber:{eur,n}, glovo:{eur,n}, porLocal:{id:{local,uber,glovo}} } }
   desde y hasta son 'AAAA-MM-DD', hasta incluido. Guarda en memoria lo ya pedido. */
(function () {
  'use strict';
  const { api } = window.OP;
  const cache = new Map();
  const sumaDia = (f) => ({ fecha: f, local: { eur: 0, n: 0 }, uber: { eur: 0, n: 0 }, glovo: { eur: 0, n: 0 }, porLocal: {} });
  const masUno = f => { const d = new Date(f + 'T12:00'); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };

  async function serieDiaria(ids, desde, hasta) {
    const k = ids.slice().sort().join(',') + '|' + desde + '|' + hasta;
    const h = cache.get(k); if (h && Date.now() - h.t < (hasta < new Date().toLocaleDateString('sv-SE') ? 600000 : 60000)) return h.p;
    const p = (async () => {
      const [locales, deliv] = await Promise.all([
        Promise.all(ids.map(async id => ({ id, dias: await api.analisisDiario(id, desde, masUno(hasta)) }))),
        api.deliveryEntre(desde, hasta),   // si falla, que se vea el error: antes salía «0 €»
      ]);
      const out = {};
      for (let f = desde; f <= hasta; f = masUno(f)) out[f] = sumaDia(f);
      locales.forEach(({ id, dias }) => (dias || []).forEach(r => {
        const o = out[r.fecha]; if (!o) return;
        const eur = (+r.tpv_total || 0) + (+r.la_total || 0), n = (+r.tpv_n || 0) + (+r.la_n || 0);
        o.local.eur += eur; o.local.n += n;
        o.local.coste = (o.local.coste || 0) + (+r.coste_real || 0); o.local.conCoste = (o.local.conCoste || 0) + (+r.venta_con || 0);
        o.local.tpv = (o.local.tpv || 0) + (+r.tpv_total || 0);
        const L = o.porLocal[id] = o.porLocal[id] || { local: { eur: 0, n: 0 }, uber: { eur: 0, n: 0 }, glovo: { eur: 0, n: 0 } };
        L.local.eur += eur; L.local.n += n;
      }));
      deliv.filter(r => ids.includes(r.local)).forEach(r => {
        const o = out[r.fecha]; if (!o || !o[r.plataforma]) return;
        o[r.plataforma].eur += +r.ventas || 0; o[r.plataforma].n += +r.pedidos || 0;
        const P = o[r.plataforma]; P.promos = (P.promos || 0) + (+r.promociones || 0); P.anuncios = (P.anuncios || 0) + (+r.anuncios || 0);
        if (r.neto != null) { P.conNeto = (P.conNeto || 0) + (+r.ventas || 0); P.neto = (P.neto || 0) + (+r.neto || 0); }
        if (r.comision != null) P.comision = (P.comision || 0) + (+r.comision || 0);
        if (+r.comision > 0) P.conCom = (P.conCom || 0) + (+r.ventas || 0);   // ventas de los días que sí traen comisión
        const L = o.porLocal[r.local] = o.porLocal[r.local] || { local: { eur: 0, n: 0 }, uber: { eur: 0, n: 0 }, glovo: { eur: 0, n: 0 } };
        L[r.plataforma].eur += +r.ventas || 0; L[r.plataforma].n += +r.pedidos || 0;
      });
      return out;
    })();
    cache.set(k, { p, t: Date.now() });
    p.catch(() => cache.delete(k));
    return p;
  }
  window.OP.serieDiaria = serieDiaria;
  window.OP.limpiarSerie = () => cache.clear();
  window.OP.masUnDia = masUno;
})();
