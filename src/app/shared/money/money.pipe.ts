import { Pipe, PipeTransform } from '@angular/core';
import { currencyName, currencyUnit, formatMoney } from '../tuition';

/** `{{ total | money: devise }}` : même format que `formatMoney`, tiret pour un montant absent. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(amount: number | null | undefined, currency: string | null | undefined): string {
    return amount == null || !currency ? '—' : formatMoney(amount, currency);
  }
}

/** `{{ devise | currencyLabel }}` : « FCFA » ; `{{ devise | currencyLabel: 'name' }}` : nom complet, pour distinguer XAF et XOF. */
@Pipe({ name: 'currencyLabel' })
export class CurrencyLabelPipe implements PipeTransform {
  transform(currency: string, form: 'unit' | 'name' = 'unit'): string {
    return form === 'name' ? currencyName(currency) : currencyUnit(currency);
  }
}
