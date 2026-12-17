export type TipoCuentaBancaria = "ahorro" | "corriente";

export const ETIQUETA_TIPO_CUENTA: Readonly<Record<TipoCuentaBancaria, string>> = {
  ahorro: "Ahorro",
  corriente: "Corriente",
};

export interface CuentaBancariaInput {
  banco: string;
  titular: string;
  tipoCuenta: TipoCuentaBancaria;
  numeroCuenta: string;
}

export interface CuentaBancaria extends CuentaBancariaInput {
  id: string;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
}
