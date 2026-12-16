import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import type { DatesSetArg, EventClickArg, EventInput } from "@fullcalendar/core";
import esLocale from "@fullcalendar/core/locales/es.js";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsLgDown } from "@/hooks/useBreakpoint";
import { useGuiasQuery } from "@/hooks/queries/useCatalogQueries";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { getEstadoTourColor } from "@/theme/estadoTourStyles";
import { CalendarioFiltros } from "./components/CalendarioFiltros";
import { CalendarioEventoModal } from "./components/CalendarioEventoModal";
import { EstadoTourLegend } from "./components/EstadoTourLegend";
import {
  useCalendarioEventos,
  type CalendarRange,
  type CalendarTourEvent,
} from "./hooks/useCalendarioEventos";

const CALENDAR_PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin];
const MOBILE_TOOLBAR = { left: "prev,next", center: "title", right: "today" };
const DESKTOP_TOOLBAR = { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,listWeek" };

function isSameRange(current: CalendarRange | null, next: CalendarRange): boolean {
  return current?.start.getTime() === next.start.getTime() && current?.end.getTime() === next.end.getTime();
}

function matchesFilters(event: CalendarTourEvent, guiaFilter: string, estadoFilter: string): boolean {
  const matchesGuia = guiaFilter ? event.guiaIds.includes(guiaFilter) : true;
  const matchesEstado = estadoFilter ? event.estado === estadoFilter : true;
  return matchesGuia && matchesEstado;
}

function toCalendarInput(event: CalendarTourEvent): EventInput {
  return {
    id: event.id,
    title: `${event.nombre} (${event.inscritos}/${event.cupoMaximo})`,
    start: event.start,
    end: event.end,
    color: getEstadoTourColor(event.estado),
  };
}

export function CalendarioPage() {
  const { profile } = useAuth();
  const { restrictsAssignedTours, can } = usePermissions();
  const isGuia = restrictsAssignedTours;
  const isMobile = useIsLgDown();
  const [range, setRange] = useState<CalendarRange | null>(null);
  const [guiaFilter, setGuiaFilter] = useState<string>("");
  const [estadoFilter, setEstadoFilter] = useState<string>("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarTourEvent | null>(null);

  const eventsQuery = useCalendarioEventos(range, profile);
  const guiasQuery = useGuiasQuery(!isGuia);

  const guiaOptions = useMemo(
    () => (guiasQuery.data ?? []).map((guia) => ({ value: guia.id, label: `${guia.nombre} ${guia.apellido}` })),
    [guiasQuery.data],
  );

  const events = eventsQuery.data;
  const calendarEvents = useMemo(
    () => (events ?? []).filter((event) => matchesFilters(event, guiaFilter, estadoFilter)).map(toCalendarInput),
    [events, guiaFilter, estadoFilter],
  );

  const handleDatesSet = (arg: DatesSetArg) => {
    const next = { start: arg.start, end: arg.end };
    setRange((current) => (isSameRange(current, next) ? current : next));
  };

  const handleEventClick = (info: EventClickArg) => {
    setSelectedEvent(events?.find((item) => item.id === info.event.id) ?? null);
  };

  return (
    <>
      <PageHeader
        title="Calendario de ocurrencias"
        description="Vista mensual, semanal y en lista con filtros por estado y guía. Pulsa un evento para ver el detalle y las acciones."
        showRouteMark={false}
      />
      <Card>
        <div className="mb-4 space-y-3">
          <CalendarioFiltros
            estadoFilter={estadoFilter}
            guiaFilter={guiaFilter}
            guiaOptions={guiaOptions}
            isGuiaFilterLocked={isGuia}
            onEstadoFilterChange={setEstadoFilter}
            onGuiaFilterChange={setGuiaFilter}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <EstadoTourLegend />
            {eventsQuery.isFetching ? <Spinner label="Cargando tours..." size={16} /> : null}
          </div>
          {eventsQuery.isError ? (
            <AlertMessage message={toServiceErrorMessage(eventsQuery.error)} type="error" />
          ) : null}
          {!eventsQuery.isFetching && events && calendarEvents.length === 0 ? (
            <p className="text-sm text-content-secondary">No hay tours en este periodo.</p>
          ) : null}
        </div>
        <div aria-busy={eventsQuery.isFetching} className="min-w-0 overflow-x-auto">
          <FullCalendar
            key={isMobile ? "fc-mobile" : "fc-desktop"}
            datesSet={handleDatesSet}
            dayMaxEventRows={isMobile ? 2 : 4}
            eventClick={handleEventClick}
            events={calendarEvents}
            buttonText={{ today: "Hoy", month: "Mes", week: "Semana", list: "Agenda" }}
            headerToolbar={isMobile ? MOBILE_TOOLBAR : DESKTOP_TOOLBAR}
            height="auto"
            initialView={isMobile ? "listWeek" : "dayGridMonth"}
            locale={esLocale}
            noEventsContent="No hay tours en este periodo."
            plugins={CALENDAR_PLUGINS}
          />
        </div>
      </Card>

      <CalendarioEventoModal
        canSendNotifications={can("manage", "tours") || can("update", "tours")}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </>
  );
}
