/** Uma medida que o painel acompanha entre consultas. Não tem meta nem faixa de bom ou ruim. */
export interface Measure {
  id: string;
  label: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
}
