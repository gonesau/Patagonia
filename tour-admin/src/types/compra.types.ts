export interface Compra {
  id: string;
  nombre: string;
  descripcion: string;
  categoriaId: string;
  categoriaNombreSnapshot: string;
  monto: number;
  fecha: Date;
  tourId: string | null;
  /** Presente solo en compras guardadas en la subcolección antigua `tours/{tourId}/compras`. */
  legacyTourId?: string;
  creadoEn?: Date;
  actualizadoEn?: Date;
}
