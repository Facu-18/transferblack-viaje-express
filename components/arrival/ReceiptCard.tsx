'use client';

import { useState } from 'react';

import { formatTripDate } from '@/lib/arrival/receipt';
import { formatArs } from '@/lib/rides/money';
import { paymentLabel } from '@/lib/rides/payment-options';
import type { TripDetail } from '@/lib/rides/rides-api';

/** Recibo del viaje: total y forma de pago, con el detalle al tocar "Ver". */
export function ReceiptCard({ trip }: { trip: TripDetail }) {
  const [open, setOpen] = useState(false);
  const total = trip.finalFare ?? trip.estimatedFare;
  const breakdown = trip.fareBreakdown;

  return (
    <div className="rounded-2xl surface-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-ash">Total · {paymentLabel(trip.paymentMethod)}</p>
          <p className="font-display text-xl font-bold text-platinum">{total ? formatArs(total) : '—'}</p>
        </div>
        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="text-sm font-semibold text-gold">
          {open ? 'Ocultar' : 'Ver'}
        </button>
      </div>

      {open && (
        <dl className="mt-4 flex flex-col gap-2 border-t border-charcoal pt-4 text-sm">
          {breakdown && (
            <>
              <Row label="Tarifa base" value={formatArs(breakdown.base)} />
              <Row label="Distancia" value={formatArs(breakdown.distance)} />
              <Row label="Tiempo" value={formatArs(breakdown.time)} />
              {Number(breakdown.discount) > 0 && <Row label="Descuento" value={`- ${formatArs(breakdown.discount)}`} />}
              {Number(breakdown.fees) > 0 && <Row label="Cargos" value={formatArs(breakdown.fees)} />}
            </>
          )}
          {total && <Row label="Total" value={formatArs(total)} strong />}
          <Row label="Forma de pago" value={paymentLabel(trip.paymentMethod)} />
          {trip.serviceName && <Row label="Servicio" value={trip.serviceName} />}
          {trip.pickup && <Row label="Origen" value={trip.pickup.address} />}
          {trip.stops.map((stop, index) => (
            <Row key={index} label={`Parada ${index + 1}`} value={stop.address} />
          ))}
          {trip.dropoff && <Row label="Destino" value={trip.dropoff.address} />}
          {trip.driverName && <Row label="Chofer" value={trip.driverName} />}
          {trip.vehicleSummary && <Row label="Vehículo" value={trip.vehicleSummary} />}
          {trip.finishedAt && <Row label="Fecha" value={formatTripDate(trip.finishedAt)} />}
          <p className="pt-2 text-xs text-ash">Comprobante no válido como factura.</p>
        </dl>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-ash">{label}</dt>
      <dd className={`text-right ${strong ? 'font-semibold text-platinum' : 'text-platinum'}`}>{value}</dd>
    </div>
  );
}
