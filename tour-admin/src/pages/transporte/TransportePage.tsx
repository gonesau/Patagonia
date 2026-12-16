import { useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { Table } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { useAuth } from "@/hooks/useAuth";
import { invalidateTransporteQueries } from "@/hooks/queries/invalidateEntityQueries";
import { useTiposVehiculoActivosQuery, useTransporteQuery } from "@/hooks/queries/useCatalogQueries";
import { transporteService } from "@/services/transporteService";
import { softDeleteWithUndo } from "@/services/softDeleteFeedback";
import { notify } from "@/services/notify";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { transporteFormSchema, type TransporteFormValues } from "@/utils/validaciones";
import type { Transporte } from "@/types/transporte.types";
import { TransporteDetailModal } from "./components/TransporteDetailModal";
import { TransporteFormModal } from "./components/TransporteFormModal";

const defaultValues: TransporteFormValues = {
  tipoVehiculoId: "",
  tipoVehiculoNombreSnapshot: "",
  empresa: "",
  motorista: "",
  telefonoMotorista: "",
  marca: "",
  modelo: "",
  anio: undefined,
  placa: "",
  capacidad: 0,
  activo: true,
};

export function TransportePage() {
  const { profile } = useAuth();
  const transporteQuery = useTransporteQuery();
  const tiposVehiculoQuery = useTiposVehiculoActivosQuery();
  const unidades = transporteQuery.data ?? [];
  const tiposVehiculo = tiposVehiculoQuery.data ?? [];
  const isLoading = transporteQuery.isLoading || tiposVehiculoQuery.isLoading;
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);
  const queryErrorMessage =
    transporteQuery.error || tiposVehiculoQuery.error
      ? toServiceErrorMessage(transporteQuery.error ?? tiposVehiculoQuery.error)
      : null;
  const errorMessage = actionErrorMessage ?? queryErrorMessage;
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [selectedUnidad, setSelectedUnidad] = useState<Transporte | null>(null);
  const [unidadDetail, setUnidadDetail] = useState<Transporte | null>(null);
  const [unidadToDelete, setUnidadToDelete] = useState<Transporte | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const form = useForm<TransporteFormValues>({
    resolver: zodResolver(transporteFormSchema) as Resolver<TransporteFormValues>,
    defaultValues,
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const selectedVehicleTypeId = useWatch({ control: form.control, name: "tipoVehiculoId" }) ?? "";

  const openCreateModal = () => {
    setSelectedUnidad(null);
    form.reset(defaultValues);
    setIsFormModalOpen(true);
  };

  const openEditModal = (unidad: Transporte) => {
    setSelectedUnidad(unidad);
    form.reset({
      empresa: unidad.empresa,
      tipoVehiculoId: unidad.tipoVehiculoId ?? "",
      tipoVehiculoNombreSnapshot: unidad.tipoVehiculoNombreSnapshot ?? "",
      motorista: unidad.motorista,
      telefonoMotorista: unidad.telefonoMotorista ?? "",
      marca: unidad.marca,
      modelo: unidad.modelo,
      anio: unidad.anio,
      placa: unidad.placa,
      capacidad: unidad.capacidad,
      activo: unidad.activo,
    });
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setSelectedUnidad(null);
    form.reset(defaultValues);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      setActionErrorMessage(null);
        const payload = {
        ...values,
        telefonoMotorista: values.telefonoMotorista?.trim() || undefined,
        anio: values.anio,
      };
      if (selectedUnidad) {
        await transporteService.update(selectedUnidad.id, payload);
        notify.success("Unidad actualizada exitosamente.");
      } else {
        await transporteService.create(payload);
        notify.success("Unidad registrada exitosamente.");
      }
      closeFormModal();
      await invalidateTransporteQueries();
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    }
  });

  const handleDelete = async () => {
    if (!unidadToDelete) {
      return;
    }

    try {
      setIsDeleting(true);
      setActionErrorMessage(null);
      const deleted = unidadToDelete;
      setUnidadToDelete(null);
      await softDeleteWithUndo({
        collection: "transporte",
        docId: deleted.id,
        context: {
          usuarioId: profile?.id ?? "sistema",
          usuarioEmail: profile?.email ?? "",
        },
        successMessage: "Unidad eliminada del listado activo.",
        onAfterChange: invalidateTransporteQueries,
      });
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <PageHeader title="Gestión de Transporte" description="Registro de flota y disponibilidad de vehículos." />
      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-heading text-lg">Listado de unidades</h3>
          <Button onClick={openCreateModal}>Agregar unidad</Button>
        </div>
        {errorMessage && !isFormModalOpen ? <p className="mb-3 text-sm text-signal-danger">{errorMessage}</p> : null}
        {isLoading ? (
          <Spinner label="Cargando unidades..." />
        ) : (
          <Table
            emptyMessage="No hay unidades registradas."
            headers={["Empresa", "Placa", "Capacidad", "Estado", "Acciones"]}
            rows={unidades.map((item) => ({
              key: item.id,
              cells: [
                item.empresa,
                item.placa,
                item.capacidad,
                item.activo ? "Activa" : "Inactiva",
                <TableActions
                  key={`actions-${item.id}`}
                  deleteLabel="Desactivar"
                  onDelete={() => setUnidadToDelete(item)}
                  onEdit={() => openEditModal(item)}
                  onView={() => setUnidadDetail(item)}
                />,
              ],
            }))}
          />
        )}
      </Card>
      <TransporteFormModal
        isOpen={isFormModalOpen}
        isEditing={Boolean(selectedUnidad)}
        form={form}
        tiposVehiculo={tiposVehiculo}
        selectedVehicleTypeId={selectedVehicleTypeId}
        errorMessage={isFormModalOpen ? errorMessage : null}
        onClose={closeFormModal}
        onSubmit={(event) => void onSubmit(event)}
      />
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={isDeleting}
        isDestructive
        isOpen={Boolean(unidadToDelete)}
        message={`Se marcará como inactiva la unidad ${unidadToDelete?.placa ?? ""}. Los tours relacionados se conservarán.`}
        title="Desactivar unidad"
        onCancel={() => setUnidadToDelete(null)}
        onConfirm={() => void handleDelete()}
      />
      <TransporteDetailModal unidad={unidadDetail} onClose={() => setUnidadDetail(null)} />
    </>
  );
}
