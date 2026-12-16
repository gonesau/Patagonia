import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { notificacionesService } from "@/services/notificacionesService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { notify } from "@/services/notify";
import { getEstadoTour } from "@/types/estadoTour.types";
import type { CalendarTourEvent } from "../hooks/useCalendarioEventos";

interface CalendarioEventoModalProps {
  event: CalendarTourEvent | null;
  canSendNotifications: boolean;
  onClose: () => void;
}

const dateTimeFormatter = new Intl.DateTimeFormat("es-SV", { dateStyle: "medium", timeStyle: "short" });

export function CalendarioEventoModal({ event, canSendNotifications, onClose }: CalendarioEventoModalProps) {
  const navigate = useNavigate();
  const [isConfirmingReminder, setIsConfirmingReminder] = useState<boolean>(false);
  const [isSendingReminder, setIsSendingReminder] = useState<boolean>(false);
  const [reminderError, setReminderError] = useState<string | null>(null);

  const handleClose = () => {
    setReminderError(null);
    setIsConfirmingReminder(false);
    onClose();
  };

  const sendReminder = async () => {
    if (!event) {
      return;
    }
    setIsSendingReminder(true);
    setReminderError(null);
    try {
      await notificacionesService.sendManualReminder(event.id, "Recordatorio enviado manualmente desde el calendario.");
      notify.success(`Recordatorio enviado a los inscritos de "${event.nombre}".`);
      handleClose();
    } catch (error) {
      setIsConfirmingReminder(false);
      setReminderError(toServiceErrorMessage(error));
    } finally {
      setIsSendingReminder(false);
    }
  };

  return (
    <>
      <Modal isOpen={event !== null && !isConfirmingReminder} onClose={handleClose} title={event?.nombre ?? "Detalle"}>
        {event ? (
          <div className="space-y-4 text-sm text-content">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-content-secondary">Estado</dt>
              <dd>{getEstadoTour(event.estado).nombre}</dd>
              <dt className="text-content-secondary">Inscripciones</dt>
              <dd>
                {event.inscritos} / {event.cupoMaximo}
              </dd>
              <dt className="text-content-secondary">Inicio</dt>
              <dd>{dateTimeFormatter.format(event.start)}</dd>
              <dt className="text-content-secondary">Fin</dt>
              <dd>{dateTimeFormatter.format(event.end)}</dd>
            </dl>
            {reminderError ? <AlertMessage message={reminderError} type="error" /> : null}
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  navigate(`/tours?tour=${event.id}`);
                  handleClose();
                }}
              >
                Abrir en Tours
              </Button>
              {canSendNotifications ? (
                <Button onClick={() => setIsConfirmingReminder(true)} variant="secondary">
                  Enviar recordatorio
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
      <ConfirmDialog
        confirmLabel="Enviar recordatorio"
        confirmingLabel="Enviando..."
        isConfirming={isSendingReminder}
        isOpen={event !== null && isConfirmingReminder}
        message={`Se enviará un correo a todos los inscritos de "${event?.nombre ?? ""}". Esta acción no se puede deshacer.`}
        onCancel={() => setIsConfirmingReminder(false)}
        onConfirm={() => void sendReminder()}
        title="Enviar recordatorio"
      />
    </>
  );
}
