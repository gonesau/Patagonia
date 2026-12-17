import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { configuracionPagosService } from "@/services/configuracionPagosService";
import { cuentasBancariasService } from "@/services/cuentasBancariasService";
import type { CuentaBancariaInput } from "@/types/cuentaBancaria.types";
import { queryKeys } from "./queryKeys";

export function useCuentasBancariasQuery() {
  return useQuery({
    queryKey: queryKeys.cuentasBancarias,
    queryFn: () => cuentasBancariasService.list(),
  });
}

export function useInstruccionesEfectivoQuery() {
  return useQuery({
    queryKey: queryKeys.instruccionesEfectivo,
    queryFn: () => configuracionPagosService.getInstruccionesEfectivo(),
  });
}

export function useCuentasBancariasMutations() {
  const queryClient = useQueryClient();
  const invalidateCuentas = () => queryClient.invalidateQueries({ queryKey: queryKeys.cuentasBancarias });

  const create = useMutation({
    mutationFn: (input: CuentaBancariaInput) => cuentasBancariasService.create(input),
    onSuccess: invalidateCuentas,
  });
  const update = useMutation({
    mutationFn: (variables: { id: string; input: CuentaBancariaInput }) =>
      cuentasBancariasService.update(variables.id, variables.input),
    onSuccess: invalidateCuentas,
  });
  const setActive = useMutation({
    mutationFn: (variables: { id: string; isActive: boolean }) =>
      cuentasBancariasService.setActive(variables.id, variables.isActive),
    onSuccess: invalidateCuentas,
  });
  const saveInstrucciones = useMutation({
    mutationFn: (texto: string) => configuracionPagosService.saveInstruccionesEfectivo(texto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.instruccionesEfectivo }),
  });

  return { create, update, setActive, saveInstrucciones };
}
